import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const db=new DatabaseSync(':memory:');db.exec(await readFile('drizzle/0000_church_documents.sql','utf8'));
const DB={prepare(sql){const stmt=db.prepare(sql);let args=[];return {bind(...v){args=v;return this},async first(){return stmt.get(...args)||null},async run(){return stmt.run(...args)}}},async batch(stmts){db.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}};
const env={DB,EDITOR_EMAIL:'owner@example.test'};
const docs=[{path:'library/stc/chapters/01',data:{bookId:'stc',chapterId:'01',title:'God’s Love for Man',paragraphs:['Nature and revelation alike testify of God’s love.']}}];
const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'};
const send=(documents=docs,headers=owner)=>worker.fetch(new Request('https://church.test/api/library/import',{method:'POST',headers,body:JSON.stringify({documents})}),env);
test('library import persists exact text, verifies readback and is idempotent',async()=>{
 for(let i=0;i<2;i++){const r=await send();assert.equal(r.status,200);assert.deepEqual(await r.json(),{count:1,sha256:createHash('sha256').update(JSON.stringify(docs)).digest('hex')});}
 const r=await worker.fetch(new Request('https://church.test/api/doc?path=library/stc/chapters/01'),env);assert.deepEqual((await r.json()).data,docs[0].data);
 assert.equal(db.prepare('SELECT COUNT(*) AS count FROM church_documents').get().count,1);
});
test('library import rejects other identities, cross-origin requests and invalid sections before writing',async()=>{
 assert.equal((await send(docs,{})).status,403);
 assert.equal((await send(docs,{'oai-authenticated-user-id':'other','oai-authenticated-user-email':'other@example.test'})).status,403);
 assert.equal((await send(docs,{origin:'https://other.test'})).status,403);
 assert.equal((await send([{...docs[0],path:'library/stc/chapters/99'}])).status,400);
 assert.equal((await send([{...docs[0],path:'events/example'}])).status,400);
 assert.equal((await send([{...docs[0],data:{...docs[0].data,paragraphs:[]}}])).status,400);
});
test('six supplied books have ordered covers and all 333 chapters',async()=>{
 const context={window:{}};vm.runInNewContext(await readFile('public/library-catalog.js','utf8'),context);
 const books=context.window.LIBRARY_BOOKS;assert.equal(books.map(b=>b.id).join(','),'stc,doa,tgc,pp,pk,aa');assert.equal(books.reduce((n,b)=>n+b.chapters.length-1,0),333);
 for(const b of books){assert.equal(b.chapters[0].id,'front');assert.ok((await readFile('public/'+b.cover)).length>1000);}
});
