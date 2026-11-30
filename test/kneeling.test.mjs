import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker,dueReminder,dispatchReminders,pushSend}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {dueReminder,dispatchReminders,pushSend};').toString('base64'));
const database=new DatabaseSync(':memory:');
database.exec(await readFile('drizzle/0000_church_documents.sql','utf8'));
database.exec(await readFile('drizzle/0001_push_subscriptions.sql','utf8'));
database.exec(await readFile('drizzle/0002_personal_rhythm_and_private_prayers.sql','utf8'));
const DB={prepare(sql){let v=[];const s=database.prepare(sql);return {bind(...a){v=a;return this},async first(){return s.get(...v)||null},async all(){return {results:s.all(...v)}},async run(){return s.run(...v)}}}};
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const env={DB,EDITOR_EMAIL:'owner@example.test',PUSH_SITE_ORIGIN:'https://church.test',PUSH_SCHEDULER_READY:'true',PUSH_VAPID_JWK:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey))};
const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test','Content-Type':'application/json'};
const req=(path,options={})=>new Request('https://church.test'+path,options);
test('31 complete devotions and affirmations preserve the first and last PDF readings',async()=>{
 const context={window:{}};vm.runInNewContext(await readFile('public/kneeling-data.js','utf8'),context);
 const readings=context.window.KNEELING_DATA.readings;assert.equal(readings.length,31);
 assert.equal(readings[0].title,'Even the Strong Have Breaking Points');
 assert.equal(readings.at(-1).date,'2026-12-31');
 for(const r of readings){assert.ok(r.body.join(' ').length>1000);assert.ok(r.prayer.length>50);assert.ok(r.affirmation.length>20);assert.ok(r.reflection.length>20);assert.ok(!r.body.join(' ').includes('THE KNEELING HEART PRAYER GROUP'));}
});
test('VAPID request uses a valid signature and provider audience',async()=>{
 let captured;await pushSend('https://fcm.googleapis.com/send/example',env,async(url,options)=>{captured=options;return new Response('',{status:201});});
 const jwt=captured.headers.Authorization.match(/t=([^,]+)/)[1],parts=jwt.split('.');
 const decode=s=>Buffer.from(s,'base64url');
 assert.equal(JSON.parse(decode(parts[1])).aud,'https://fcm.googleapis.com');
 assert.equal(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pair.publicKey,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])),true);
 assert.equal(captured.method,'POST');assert.equal(captured.redirect,'error');
});
test('subscriptions require identity, supported providers and respect unsubscribe ownership',async()=>{
 const body=JSON.stringify({endpoint:'https://fcm.googleapis.com/send/test'});
 assert.equal((await worker.fetch(req('/api/reminders/subscription',{method:'POST',body}),env)).status,401);
 assert.equal((await worker.fetch(req('/api/reminders/subscription',{method:'POST',headers:owner,body:JSON.stringify({endpoint:'https://127.0.0.1/admin'})}),env)).status,400);
 assert.equal((await worker.fetch(req('/api/reminders/subscription',{method:'POST',headers:owner,body}),env)).status,200);
 assert.equal(database.prepare('SELECT COUNT(*) n FROM push_subscriptions').get().n,1);
 assert.equal((await worker.fetch(req('/api/reminders/subscription',{method:'DELETE',headers:{...owner,'oai-authenticated-user-id':'other'},body}),env)).status,200);
 assert.equal(database.prepare('SELECT COUNT(*) n FROM push_subscriptions').get().n,1);
});
test('reminders use the edited admin time, stop when paused, and send only once per day',async()=>{
 const event={title:'Daily Devotional',date:'2026-12-01',time:'06:00',repeat:'daily',enabled:true};
 const now=Date.parse('2026-12-01T06:05:00+03:00');
 assert.equal(dueReminder(event,now),'2026-12-01');assert.equal(dueReminder({...event,time:'07:00'},now),null);assert.equal(dueReminder({...event,enabled:false},now),null);
 database.prepare('INSERT INTO church_documents(path,json,deleted) VALUES(?,?,0)').run('events/daily-devotional',JSON.stringify({...event,time:'07:00'}));
 assert.equal((await dispatchReminders(env,now)).due,false);
 database.prepare('UPDATE church_documents SET json=? WHERE path=?').run(JSON.stringify(event),'events/daily-devotional');
 let calls=0;const send=async()=>{calls++;return new Response('',{status:201})};
 assert.equal((await dispatchReminders(env,now,send)).sent,1);
 assert.equal((await dispatchReminders(env,now,send)).sent,0);assert.equal(calls,1);
});
test('service worker shows and deep-links background push notifications',async()=>{
 const listeners={},notices=[],windows=[];
 const scope={importScripts(){},self:{location:{origin:'https://church.test'},registration:{scope:'https://church.test/',showNotification:async(...a)=>notices.push(a)},addEventListener:(name,fn)=>listeners[name]=fn,clients:{matchAll:async()=>[],openWindow:async u=>windows.push(u)}},URL};
 vm.runInNewContext(await readFile('public/sw.js','utf8'),scope);
 let wait;listeners.push({waitUntil:p=>wait=p});await wait;assert.match(notices[0][0],/Daily Devotional/);
 listeners.notificationclick({notification:{close(){}},waitUntil:p=>wait=p});await wait;assert.equal(windows[0],'https://church.test/#kneeling-devotional');
});
