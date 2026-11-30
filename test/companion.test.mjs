import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {createECDH,hkdfSync,createDecipheriv} from 'node:crypto';
import vm from 'node:vm';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker,encryptPush,dueRoutines,dispatchRoutines}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {encryptPush,dueRoutines,dispatchRoutines};').toString('base64'));
function database(){const db=new DatabaseSync(':memory:');return {db,DB:{prepare(sql){const s=db.prepare(sql);let a=[];return {bind(...v){a=v;return this},async first(){return s.get(...a)||null},async all(){return {results:s.all(...a)}},async run(){return s.run(...a)}}}}};}
async function fixture(){const {db,DB}=database();for(const name of ['0000_church_documents','0001_push_subscriptions','0002_personal_rhythm_and_private_prayers'])db.exec(await readFile('drizzle/'+name+'.sql','utf8'));const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);return {db,DB,EDITOR_EMAIL:'owner@test.example',COMPANION_SCHEDULER_READY:'true',PUSH_SITE_ORIGIN:'https://church.test',PUSH_VAPID_JWK:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey))};}
const headers=(id='reader')=>({'oai-authenticated-user-id':id,'oai-authenticated-user-email':id==='owner'?'owner@test.example':id+'@test.example','Content-Type':'application/json',Origin:'https://church.test'});
const request=(path,method='GET',data,identity='reader')=>new Request('https://church.test'+path,{method,headers:identity?headers(identity):{},body:data===undefined?undefined:JSON.stringify(data)});
const schedule={timezone:'Africa/Kampala',items:Object.fromEntries(['bible','devotion','lesson','prayer'].map(id=>[id,{enabled:id==='bible',time:'07:00',days:[0,1,2,3,4,5,6]}]))};
const sample={id:'request-1234567890123456',kind:'prayer',name:'Private reader',message:'A private request that must never be public.'};
test('private submissions can be written by readers but only read and updated by the admin',async()=>{
 const env=await fixture();assert.equal((await worker.fetch(request('/api/private-prayers','POST',sample,null),env)).status,401);
 assert.equal((await worker.fetch(request('/api/private-prayers','POST',sample),env)).status,201);
 assert.equal((await worker.fetch(request('/api/private-prayers','POST',sample),env)).status,200);
 for(const id of [null,'reader','other'])assert.equal((await worker.fetch(request('/api/private-prayers','GET',undefined,id),env)).status,403);
 const admin=await (await worker.fetch(request('/api/private-prayers','GET',undefined,'owner'),env)).json();assert.equal(admin.requests.length,1);assert.equal(admin.requests[0].message,sample.message);assert.ok(!('user_id'in admin.requests[0]));
 assert.equal((await worker.fetch(request('/api/private-prayers','PUT',{id:sample.id,status:'prayed'}),env)).status,403);
 assert.equal((await worker.fetch(request('/api/private-prayers','PUT',{id:sample.id,status:'prayed'},'owner'),env)).status,200);
 const pub=await (await worker.fetch(request('/api/backup','GET',undefined,'owner'),env)).json();assert.ok(!JSON.stringify(pub).includes(sample.message));
 for(const c of ['prayer_requests','private-prayers','prayers']){const list=await (await worker.fetch(request('/api/list?collection='+c),env)).text();assert.ok(!list.includes(sample.message));}
});
test('private submissions validate content, reject foreign origins and bound repeated posts',async()=>{
 const env=await fixture();let req=request('/api/private-prayers','POST',sample);req=new Request(req,{headers:{...headers(),Origin:'https://other.test'}});assert.equal((await worker.fetch(req,env)).status,403);
 assert.equal((await worker.fetch(request('/api/private-prayers','POST',{...sample,message:'x'.repeat(4001)}),env)).status,400);
 for(let i=0;i<5;i++)assert.equal((await worker.fetch(request('/api/private-prayers','POST',{...sample,id:sample.id+i,kind:i%2?'thanksgiving':'prayer'}),env)).status,201);
 assert.equal((await worker.fetch(request('/api/private-prayers','POST',{...sample,id:sample.id+'six'}),env)).status,429);
});
test('personal schedules are isolated by identity and enforce timezone, days and time',async()=>{
 const env=await fixture();assert.equal((await worker.fetch(request('/api/routines','PUT',schedule,null),env)).status,401);
 assert.equal((await worker.fetch(request('/api/routines','PUT',schedule),env)).status,200);
 const mine=await (await worker.fetch(request('/api/routines'),env)).json(),other=await (await worker.fetch(request('/api/routines','GET',undefined,'other'),env)).json();assert.deepEqual(mine.settings,schedule);assert.equal(other.settings,null);
 assert.equal((await worker.fetch(request('/api/routines','PUT',{...schedule,timezone:'Made/Up'}),env)).status,400);
 assert.equal((await worker.fetch(request('/api/routines','PUT',{...schedule,items:{...schedule.items,bible:{enabled:true,time:'25:00',days:[1]}}}),env)).status,400);
 assert.deepEqual(dueRoutines(schedule,Date.parse('2026-12-01T04:00:00Z')),[{id:'bible',day:'2026-12-01'}]);
 assert.deepEqual(dueRoutines(schedule,Date.parse('2026-12-01T03:59:00Z')),[]);assert.deepEqual(dueRoutines(schedule,Date.parse('2026-12-01T05:00:00Z')),[]);
 const la={...schedule,timezone:'America/Los_Angeles'};assert.deepEqual(dueRoutines(la,Date.parse('2026-12-01T15:00:00Z')),[{id:'bible',day:'2026-12-01'}]);
});
test('encrypted Web Push messages decrypt with an independent native RFC8291 derivation',async()=>{
 const client=createECDH('prime256v1');const ua=client.generateKeys(),auth=crypto.getRandomValues(new Uint8Array(16));const message={type:'bible',title:'Bible reading',url:'#rhythm-bible'};
 const packet=Buffer.from(await encryptPush(message,{p256dh:ua.toString('base64url'),auth:Buffer.from(auth).toString('base64url')}));
 const salt=packet.subarray(0,16),pub=packet.subarray(21,86),secret=client.computeSecret(pub),info=Buffer.concat([Buffer.from('WebPush: info\0'),ua,pub]);
 const ikm=Buffer.from(hkdfSync('sha256',secret,auth,info,32)),key=hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16),nonce=hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12);
 const decipher=createDecipheriv('aes-128-gcm',key,nonce);decipher.setAuthTag(packet.subarray(-16));const plain=Buffer.concat([decipher.update(packet.subarray(86,-16)),decipher.final()]);assert.equal(plain.at(-1),2);assert.deepEqual(JSON.parse(plain.subarray(0,-1)),message);assert.ok(!packet.includes(Buffer.from(message.title)));
});
test('personal push registrations preserve daily-event opt-in and concurrent dispatch sends once',async()=>{
 const env=await fixture(),client=createECDH('prime256v1'),pub=client.generateKeys(),keys={p256dh:pub.toString('base64url'),auth:Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url')},endpoint='https://fcm.googleapis.com/send/personal';
 await worker.fetch(request('/api/routines','PUT',schedule),env);
 assert.equal((await worker.fetch(request('/api/routines/device','POST',{endpoint,keys}),env)).status,200);
 assert.equal(env.db.prepare('SELECT daily_event FROM push_subscriptions').get().daily_event,0);
 assert.equal((await worker.fetch(request('/api/routines/device','POST',{endpoint,keys},'other'),env)).status,409);
 let calls=0;const send=async(url,options)=>{calls++;assert.equal(options.headers['Content-Encoding'],'aes128gcm');assert.ok(options.body.length>100);return new Response('',{status:201});};
 await Promise.all([dispatchRoutines(env,Date.parse('2026-12-01T04:01:00Z'),send),dispatchRoutines(env,Date.parse('2026-12-01T04:01:00Z'),send)]);assert.equal(calls,1);
 await dispatchRoutines(env,Date.parse('2026-12-01T04:06:00Z'),send);assert.equal(calls,1);
});
test('rewards count explicit once-per-day check-ins and normalize imported personal data',async()=>{
 const context={window:{},Intl,Date};vm.runInNewContext(await readFile('public/rhythm-data.js','utf8'),context);const R=context.window.RhythmData,s=R.normalize({timezone:'Africa/Kampala',done:{'2026-12-01:bible':true,'2026-11-30:prayer':true,'2026-11-29:lesson':true,'bad':true}});const reward=R.rewards(s,Date.parse('2026-12-01T04:00:00Z'));assert.equal(reward.points,30);assert.equal(reward.streak,3);assert.equal(reward.today,1);assert.equal(Object.keys(s.done).length,3);
});
