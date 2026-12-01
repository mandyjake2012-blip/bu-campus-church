import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker,updateDispatch}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {updateDispatch};').toString('base64'));
async function fixture(){
 const db=new DatabaseSync(':memory:');for(const name of ['0000_church_documents','0001_push_subscriptions','0002_personal_rhythm_and_private_prayers','0003_usage_and_updates'])db.exec(await readFile('drizzle/'+name+'.sql','utf8'));
 const DB={prepare(sql){const q=db.prepare(sql);let a=[];return {bind(...v){a=v;return this;},async first(){return q.get(...a)||null;},async all(){return {results:q.all(...a)};},async run(){return q.run(...a);}}},async batch(qs){return Promise.all(qs.map(q=>q.run()));}};
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 return {db,DB,EDITOR_EMAIL:'owner@test.example',PUSH_SITE_ORIGIN:'https://church.test',PUSH_VAPID_JWK:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey))};
}
const req=(path,method='GET',data,user=null,origin='https://church.test')=>new Request('https://church.test'+path,{method,headers:{Origin:origin,...(data?{'Content-Type':'application/json'}:{}),...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user==='owner'?'owner@test.example':user+'@test.example'}:{})},body:data===undefined?undefined:JSON.stringify(data)});
const event=(patch={})=>({id:crypto.randomUUID(),session:crypto.randomUUID(),at:Date.now(),kind:'view',section:'hymns',target:'hymn:655',seconds:0,...patch});
test('anonymous activity sync is idempotent, ignores private fields and limits reports to the owner',async()=>{
 const env=await fixture(),visitor=crypto.randomUUID(),first=event({at:Date.now()-2*86400000}),second=event({target:'book:stc',section:'library'}),body={visitor,events:[first,second]};
 assert.equal((await worker.fetch(req('/api/usage','POST',body),env)).status,200);assert.equal((await worker.fetch(req('/api/usage','POST',body),env)).status,200);
 assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM usage_events').get().n,2);
 const withText=event({message:'PRIVATE PRAYER',notes:'PRIVATE NOTE',email:'PRIVATE EMAIL'});await worker.fetch(req('/api/usage','POST',{visitor,events:[withText]}),env);
 assert.ok(!JSON.stringify(env.db.prepare('SELECT * FROM usage_events').all()).includes('PRIVATE'));
 for(const user of [null,'reader'])assert.equal((await worker.fetch(req('/api/usage/report','GET',undefined,user),env)).status,403);
 const data=await (await worker.fetch(req('/api/usage/report','GET',undefined,'owner'),env)).json();assert.equal(data.visitors,1);assert.equal(data.newVisitors,1);assert.equal(data.returningVisitors,0);assert.equal(data.views,3);assert.ok(data.sections.some(s=>s.section==='hymns'));assert.ok(data.content.some(s=>s.target==='book:stc'));assert.ok(!JSON.stringify(data).includes(visitor));
 const before=env.db.prepare('SELECT COUNT(*) AS n FROM usage_events').get().n;await worker.fetch(req('/api/usage','POST',{visitor,events:[event()]},'owner'),env);assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM usage_events').get().n,before);
 assert.equal((await worker.fetch(req('/api/usage','POST',body,null,'https://other.test'),env)).status,403);
 for(const patch of [{target:'prayer:secret'},{target:'search:private'},{section:'settings'},{seconds:100},{at:Date.now()-8*86400000}])assert.equal((await worker.fetch(req('/api/usage','POST',{visitor,events:[event(patch)]}),env)).status,400);
 assert.equal((await worker.fetch(req('/api/usage/report?from=2020-01-01&to=2026-12-01','GET',undefined,'owner'),env)).status,400);
});
test('update notifications require opt-in, preserve other reminders, retry failures and send once per release',async()=>{
 const env=await fixture(),pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),p256dh=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url'),auth=Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
 const sub={endpoint:'https://fcm.googleapis.com/test-update',keys:{p256dh,auth}},release=await (await worker.fetch(req('/api/release'),env)).json();assert.match(release.id,/^[a-f0-9]{16}$/);
 assert.equal((await worker.fetch(req('/api/updates/subscription','POST',sub),env)).status,401);assert.equal((await worker.fetch(req('/api/updates/subscription','POST',sub,'reader'),env)).status,200);
 let calls=0;const send=async()=>{calls++;return new Response(null,{status:201});};const now=Date.now();await updateDispatch(env,now,send);assert.equal(calls,0);
 env.db.prepare('UPDATE update_subscriptions SET last_release = ?').run('old');await updateDispatch(env,now+61000,send);assert.equal(calls,1);await updateDispatch(env,now+122000,send);assert.equal(calls,1);
 assert.equal((await worker.fetch(req('/api/updates/subscription','DELETE',{endpoint:sub.endpoint},'other'),env)).status,409);
 env.db.prepare('INSERT INTO push_subscriptions(endpoint,user_id,daily_event,routine_enabled) VALUES(?,?,1,1)').run(sub.endpoint,'reader');
 await worker.fetch(req('/api/updates/subscription','DELETE',{endpoint:sub.endpoint},'reader'),env);assert.equal(env.db.prepare('SELECT daily_event,routine_enabled FROM push_subscriptions').get().routine_enabled,1);assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM update_subscriptions').get().n,0);
 await worker.fetch(req('/api/updates/subscription','POST',sub,'reader'),env);env.db.prepare('UPDATE update_subscriptions SET last_release = ?').run('old');
 let result=await updateDispatch(env,now+183000,async()=>new Response(null,{status:503}));assert.equal(result.failed,1);result=await updateDispatch(env,now+244000,send);assert.equal(result.sent,1);assert.equal(calls,2);
 assert.equal((await worker.fetch(req('/api/updates/dispatch','POST',{message:'untrusted'}),env)).status,400);
});
test('analytics route classifier excludes private areas and the release cache is tied to the build',async()=>{
 const scope={window:{}};vm.runInNewContext(await readFile('public/usage.js','utf8'),scope);const profile=scope.window.UsageStats.profile;
 for(const h of ['#admin','#admin-prayers','#kneeling-prayer','#kneeling-thanksgiving','#saved','#search','#settings','#my-rhythm'])assert.equal(profile(h),null);
 assert.equal(profile('#hymn-LUGANDA-250').target,'hymn:LUGANDA-250');assert.equal(profile('#kstory-3').target,'story:3');assert.equal(profile('#bible-0-1').target,'bible:0');
 const sw=await readFile('public/sw.js','utf8'),build=await readFile('public/build-info.js','utf8'),data=JSON.parse(build.replace(/^window.APP_RELEASE=/,'').replace(/;\s*$/,''));
 assert.ok(sw.includes('bukcc-v21-'+data.id));assert.match(sw,/ACTIVATE_UPDATE/);assert.ok(!sw.includes('.then(()=>self.skipWaiting())'));assert.ok(sw.includes("notice.type==='update'"));
});
test('offline activity survives a fresh load, syncs once on reconnection, and respects opt-out',async()=>{
 const rows=new Map(),sessions=new Map(),storage=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}),navigator={onLine:false};let calls=0,body;
 const create=async()=>{const scope={window:{},crypto,Date,Set,JSON,navigator,localStorage:storage(rows),sessionStorage:storage(sessions),document:{visibilityState:'visible',addEventListener(){}},addEventListener(){},setInterval(){},fetch:async(_url,request)=>{calls++;body=JSON.parse(request.body);return {ok:true,status:200};}};vm.runInNewContext(await readFile('public/usage.js','utf8'),scope);scope.window.UsageStats.init({admin:()=>false});return scope.window.UsageStats;};
 const a=await create();a.route('#bible-0-1');a.route('#kneeling-prayer');a.route('#hymn-655');assert.equal(calls,0);assert.equal(JSON.parse(rows.get('bukcc-usage')).events.length,2);
 const b=await create();navigator.onLine=true;await b.flush();assert.equal(calls,1);assert.equal(body.events.length,2);assert.equal(JSON.parse(rows.get('bukcc-usage')).events.length,0);await b.flush();assert.equal(calls,1);
 rows.set('bukcc-usage-sharing','off');b.route('#library');assert.equal(JSON.parse(rows.get('bukcc-usage')).events.length,0);
});
test('release push opens the updates screen instead of a devotional reminder',async()=>{
 const listeners={},notices=[],opened=[];const scope={URL,importScripts(){},self:{location:{origin:'https://church.test'},registration:{scope:'https://church.test/',showNotification:async(...args)=>notices.push(args)},addEventListener:(name,fn)=>listeners[name]=fn,clients:{matchAll:async()=>[],openWindow:async u=>opened.push(u)}}};
 vm.runInNewContext(await readFile('public/sw.js','utf8'),scope);let pending;listeners.push({data:{json:()=>({type:'update',body:'New features'})},waitUntil:p=>pending=p});await pending;assert.equal(notices[0][0],'BU Church update');assert.equal(notices[0][1].data.hash,'#updates');
 listeners.notificationclick({notification:{data:{hash:'#updates'},close(){}},waitUntil:p=>pending=p});await pending;assert.equal(opened[0],'https://church.test/#updates');
});
