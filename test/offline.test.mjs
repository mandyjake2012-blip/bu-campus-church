import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const script=await readFile('public/offline-reading-store.js','utf8');
const scope={URL,Request,Response,Date,Set,fetch};vm.runInNewContext(script,scope);const S=scope.OfflineReadingStore,origin='https://church.test';
class MemoryCache {rows=new Map();async put(k,r){this.rows.set(typeof k==='string'?k:k.url,r.clone());}async match(k){return this.rows.get(typeof k==='string'?k:k.url)?.clone();}async delete(k){return this.rows.delete(typeof k==='string'?k:k.url);}async keys(){return [...this.rows.keys()].map(k=>new Request(k));}}
class MemoryStorage {rows=new Map();async open(name){if(!this.rows.has(name))this.rows.set(name,new MemoryCache());return this.rows.get(name);}async keys(){return [...this.rows.keys()];}async delete(name){return this.rows.delete(name);}}
const url=(kind,path)=>origin+'/api/'+(kind==='doc'?'doc?path=':'list?collection=')+encodeURIComponent(path);
const fail=async()=>{throw new TypeError('offline');};

test('all 66 Bible books remain readable after a fresh app load without network',async()=>{
 const storage=new MemoryStorage(),client=await readFile('public/offline-reading.js','utf8');let calls=0;
 const make=fetcher=>{const env={OfflineReadingStore:S,URL,location:{origin,href:origin+'/#bible'},caches:storage,window:{},fetch:fetcher};vm.runInNewContext(client,env);return env.window.ReadingOffline;};
 const online=make(async u=>{calls++;return Response.json([['Complete book '+new URL(u).pathname]]);});
 for(let i=0;i<66;i++)await online.bibleBook(i);
 assert.equal(calls,66);const offline=make(fail);
 for(let i=0;i<66;i++)assert.equal((await offline.bibleBook(i))[0][0],`Complete book /bible/${String(i+1).padStart(2,'0')}.json`);
});
test('only public lesson and library reads are eligible for offline storage',()=>{
 for(const path of ['quarters/2026-Q4','quarters/2026-Q4/lessons/01','library/aa/chapters/01','library/stc/chapters/front'])assert.ok(S.descriptor(url('doc',path),origin));
 for(const path of ['quarters','quarters/2026-Q4/lessons','library/aa/chapters'])assert.ok(S.descriptor(url('list',path),origin));
 for(const path of ['/api/me','/api/backup','/api/private-prayers','/api/routines','/api/reminders/device','/api/doc?path=content%2Fchurch','/api/list?collection=prayer_requests','/api/doc?path=library%2Funknown%2Fchapters%2F01'])assert.equal(S.descriptor(origin+path,origin),null);
 assert.equal(S.descriptor('https://other.test/api/doc?path=quarters/2026-Q4',origin),null);
 assert.equal(S.descriptor(new Request(url('doc','quarters/2026-Q4'),{method:'PUT'}),origin),null);
});
test('a complete downloaded book can be read chapter by chapter without a network',async()=>{
 const storage=new MemoryStorage(),collection='library/aa/chapters',data={docs:[{id:'front',data:{title:'Edition information',paragraphs:['Original front matter.']}},{id:'01',data:{title:'God’s Purpose for His Church',paragraphs:['The complete first chapter.']}},{id:'58',data:{title:'The Church Triumphant',paragraphs:['The complete final chapter.']}}]};
 await S.read(url('list',collection),{origin,storage,fetcher:async()=>Response.json(data)});
 for(const doc of data.docs){const r=await S.read(url('doc',collection+'/'+doc.id),{origin,storage,fetcher:fail});assert.equal((await r.json()).data.paragraphs[0],doc.data.paragraphs[0]);}
 assert.equal((await (await S.read(url('list',collection),{origin,storage,fetcher:fail})).json()).docs.length,3);
});
test('cached quarter metadata and every lesson survive reload and refresh online',async()=>{
 const storage=new MemoryStorage();await S.read(url('doc','quarters/2026-Q4'),{origin,storage,fetcher:async()=>Response.json({exists:true,data:{title:'The Gift of Prophecy'}})});
 await S.read(url('list','quarters/2026-Q4/lessons'),{origin,storage,fetcher:async()=>Response.json({docs:[{id:'01',data:{title:'Lesson one',days:[{body:'Full reading'}]}}]})});
 const reloaded={URL,Request,Response,Date,Set,fetch};vm.runInNewContext(script,reloaded);const fresh=reloaded.OfflineReadingStore;
 assert.equal((await (await fresh.read(url('doc','quarters/2026-Q4'),{origin,storage,fetcher:fail})).json()).data.title,'The Gift of Prophecy');
 assert.equal((await (await fresh.read(url('doc','quarters/2026-Q4/lessons/01'),{origin,storage,fetcher:fail})).json()).data.days[0].body,'Full reading');
 await fresh.read(url('doc','quarters/2026-Q4/lessons/01'),{origin,storage,fetcher:async()=>Response.json({exists:true,data:{title:'Admin revision',days:[{body:'Updated full reading'}]}})});
 assert.equal((await (await fresh.read(url('doc','quarters/2026-Q4/lessons/01'),{origin,storage,fetcher:fail})).json()).data.title,'Admin revision');
});
test('identity and private data never fall back to caches, and forbidden responses remain forbidden',async()=>{
 const storage=new MemoryStorage(),d=S.descriptor(url('doc','library/aa/chapters/01'),origin);await S.save(storage,d,{exists:true,data:{paragraphs:['Saved reading']}});
 const denied=await S.read(url('doc','library/aa/chapters/01'),{origin,storage,fetcher:async()=>new Response('Forbidden',{status:403})});assert.equal(denied.status,403);
 await assert.rejects(S.read(origin+'/api/me',{origin,storage,fetcher:fail}));await assert.rejects(S.read(origin+'/api/private-prayers',{origin,storage,fetcher:fail}));
 await S.read(url('doc','library/aa/chapters/01'),{origin,storage,fetcher:async()=>Response.json({exists:false})});assert.equal(await S.saved(storage,d),undefined);
});
test('service-worker updates preserve reading downloads and migrate existing Bible files',async()=>{
 const storage=new MemoryStorage(),reading=S.descriptor(url('doc','library/stc/chapters/01'),origin);await S.save(storage,reading,{exists:true,data:{paragraphs:['Saved book']}});
 const old=await storage.open('bukcc-v13-bible-home');await old.put(origin+'/bible/01.json',Response.json([['Genesis text']]));await old.put(origin+'/app.js',new Response('old shell'));
 const audio=await storage.open('bukcc-hymn-audio-v1');await audio.put('https://audio.test/001.mp3',new Response('Saved audio'));
 const current=(await readFile('public/sw.js','utf8')).match(/const CACHE = '([^']+)'/)[1];await storage.open(current);
 const listeners={},swScope={importScripts(){},OfflineReadingStore:S,caches:storage,URL,Response,fetch,self:{location:{origin},clients:{claim:async()=>{}},addEventListener:(name,fn)=>listeners[name]=fn}};
 vm.runInNewContext(await readFile('public/sw.js','utf8'),swScope);let work;listeners.activate({waitUntil:p=>work=p});await work;
 assert.ok(await S.saved(storage,reading));assert.ok(await (await storage.open(S.BIBLE_CACHE)).match(origin+'/bible/01.json'));assert.ok(!(await storage.keys()).includes('bukcc-v13-bible-home'));
 assert.equal(await (await (await storage.open('bukcc-hymn-audio-v1')).match('https://audio.test/001.mp3')).text(),'Saved audio');
});

