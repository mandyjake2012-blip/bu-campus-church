import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const sqlite=new DatabaseSync(':memory:');
sqlite.exec(await readFile('drizzle/0000_church_documents.sql','utf8'));
const DB={prepare(sql){let values=[]; const stmt=sqlite.prepare(sql); return {bind(...v){values=v;return this},async first(){return stmt.get(...values)||null},async all(){return {results:stmt.all(...values)}},async run(){return stmt.run(...values)}}}};
const env={DB,EDITOR_EMAIL:'owner@example.test'};
const headers={'oai-authenticated-user-id':'site-owner','oai-authenticated-user-email':'owner@example.test'};
const request=(path,options={})=>new Request('https://church.test'+path,options);
async function get(path){return (await worker.fetch(request(path),env)).json()}
async function write(path,method,data,extra=headers) {return worker.fetch(request('/api/doc?path='+encodeURIComponent(path),{method,headers:{...extra,'Content-Type':'application/json',Origin:'https://church.test'},body:data?JSON.stringify({data}):undefined}),env)}
test('full quarter and thirteen lessons are served as text',async()=>{
  assert.equal((await get('/api/doc?path=quarters/2026-Q4')).data.title,'The Gift of Prophecy');
  const lessons=(await get('/api/list?collection=quarters/2026-Q4/lessons')).docs;
  assert.equal(lessons.length,13);
  assert.ok(JSON.stringify(lessons).length>200000);
});
test('only the configured authenticated owner can edit or back up',async()=>{
  assert.deepEqual(await get('/api/me'),{editor:false,hosted:true,signedIn:false});
  assert.equal((await worker.fetch(request('/api/me',{headers}),env)).status,200);
  assert.equal((await write('events/test','PUT',{title:'Denied'},{})).status,403);
  assert.equal((await write('events/test','PUT',{title:'Denied'},{...headers,'oai-authenticated-user-email':'other@example.test'})).status,403);
  assert.equal((await worker.fetch(request('/api/backup'),env)).status,403);
});
test('saved edits survive Worker reload, list correctly, and tombstones hide seeded lessons',async()=>{
  assert.equal((await write('events/example','PUT',{title:'Saved event'})).status,200);
  const reloaded=(await import('data:text/javascript;base64,'+Buffer.from(source+'\n// reloaded').toString('base64'))).default;
  const read=await reloaded.fetch(request('/api/doc?path=events/example'),env);
  assert.equal((await read.json()).data.title,'Saved event');
  assert.ok((await get('/api/list?collection=events')).docs.some(d=>d.id==='example'));
  assert.equal((await write('quarters/2026-Q4/lessons/01','DELETE')).status,200);
  assert.equal((await get('/api/doc?path=quarters/2026-Q4/lessons/01')).exists,false);
  assert.equal((await get('/api/list?collection=quarters/2026-Q4/lessons')).docs.length,12);
  assert.equal((await write('quarters/2026-Q4/lessons/01','PUT',{title:'Restored'})).status,200);
  assert.equal((await get('/api/doc?path=quarters/2026-Q4/lessons/01')).data.title,'Restored');
});
test('rejects invalid paths, oversized data, and cross-origin writes',async()=>{
  assert.equal((await write('events/../content/church','PUT',{})).status,400);
  assert.equal((await write('events/large','PUT',{text:'a'.repeat(310000)})).status,413);
  assert.equal((await worker.fetch(request('/api/doc?path=events/test',{method:'PUT',headers:{...headers,Origin:'https://evil.test'},body:'{"data":{}}'}),env)).status,403);
});
test('embedded app and Bible assets decode correctly',async()=>{
  const home=await worker.fetch(request('/'),env); assert.equal(home.status,200); assert.match(await home.text(),/BU/);
  const bible=await worker.fetch(request('/bible/66.json'),env); assert.equal(bible.status,200); assert.ok((await bible.text()).includes('Amen'));
  const app=await worker.fetch(request('/app.js'),env); assert.match(await app.text(),/HOSTED = !!j.hosted/);
  assert.equal((await worker.fetch(request('/missing'),env)).status,404);
});
