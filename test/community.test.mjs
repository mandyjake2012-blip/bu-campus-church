import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
const worker=(await import('data:text/javascript;base64,'+Buffer.from(await readFile('dist/server/index.js','utf8')).toString('base64'))).default;
async function setup(){const db=new DatabaseSync(':memory:');db.exec(await readFile('drizzle/0000_church_documents.sql','utf8'));const files=new Map(),DB={prepare(sql){const s=db.prepare(sql);let a=[];return {bind(...args){a=args;return this},async first(){return s.get(...a)||null},async all(){return {results:s.all(...a)}},async run(){return s.run(...a)}}}};const env={DB,EDITOR_EMAIL:'owner@example.test',BUCKET:{async put(k,bytes,options){files.set(k,{bytes,httpMetadata:options.httpMetadata})},async get(k){const f=files.get(k);return f?{body:f.bytes,httpMetadata:f.httpMetadata}:null}}};return {env,db};}
function req(path,method='GET',body,owner=false,origin='https://church.test'){return new Request('https://church.test/api/community/'+path,{method,headers:{origin,...(owner?{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'}:{}),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});}
const notice={title:'Church family announcement',body:'A complete public notice.',date:'2026-11-30',expires:'',pinned:false,photos:[]};
test('community notices enforce admin writes, pin order, expiry and archive across reloads',async()=>{const {env,db}=await setup();try{
 assert.equal((await worker.fetch(req('notices','POST',notice),env)).status,403);assert.equal((await worker.fetch(req('notices','POST',notice,true,'https://elsewhere.test'),env)).status,403);
 const create=async d=>(await (await worker.fetch(req('notices','POST',d,true),env)).json()).id;
 const ordinary=await create(notice),pinned=await create({...notice,title:'Pinned',pinned:true,date:'2026-01-01'});await create({...notice,title:'Expired',expires:'2000-01-01'});
 let list=await (await worker.fetch(req('notices'),env)).json();assert.deepEqual(list.items.map(x=>x.id),[pinned,ordinary]);assert.equal((await (await worker.fetch(req('notices','GET',null,true),env)).json()).items.length,3);
 assert.equal((await worker.fetch(req('notices/'+ordinary,'PUT',{...notice,title:'Edited'},true),env)).status,200);assert.equal((await (await worker.fetch(req('notices/'+ordinary),env)).json()).title,'Edited');
 await worker.fetch(req('notices/'+pinned,'DELETE',null,true),env);assert.equal((await worker.fetch(req('notices/'+pinned),env)).status,404);assert.equal(JSON.parse(db.prepare('SELECT json FROM church_documents WHERE path=?').get('communityNotices/'+pinned).json).archived,true);
 }finally{db.close();}});
test('image upload validates format and ownership and serves durable images to visitors',async()=>{const {env,db}=await setup();try{
 const bytes=await readFile('public/assets/icons/icon-192.png'),upload=(owner,type='image/png',body=bytes)=>new Request('https://church.test/api/community/media',{method:'POST',headers:{'Content-Type':type,...(owner?{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'}:{})},body});
 assert.equal((await worker.fetch(upload(false),env)).status,403);assert.equal((await worker.fetch(upload(true,'image/svg+xml'),env)).status,400);assert.equal((await worker.fetch(upload(true,'image/png',Buffer.from('not an image')),env)).status,400);
 const result=await worker.fetch(upload(true),env);assert.equal(result.status,201);const {url}=await result.json();const image=await worker.fetch(new Request('https://church.test'+url),env);assert.equal(image.headers.get('content-type'),'image/png');assert.deepEqual(Buffer.from(await image.arrayBuffer()),bytes);
 const album={...notice,title:'Sabbath memories',photos:[{url,caption:'Church family'}]};const saved=await worker.fetch(req('albums','POST',album,true),env);assert.equal(saved.status,201);const {id}=await saved.json();assert.equal((await (await worker.fetch(req('albums/'+id),env)).json()).photos[0].caption,'Church family');
 assert.equal((await worker.fetch(req('albums','POST',{...album,photos:[{url:'https://elsewhere.test/photo.jpg',caption:''}]},true),env)).status,400);assert.equal((await worker.fetch(req('albums','POST',{...album,photos:[]},true),env)).status,400);
 }finally{db.close();}});
