import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
const worker=(await import('data:text/javascript;base64,'+Buffer.from(await readFile('dist/server/index.js','utf8')).toString('base64'))).default;
const db=new DatabaseSync(':memory:');
for(const file of ['0000_church_documents.sql','0001_push_subscriptions.sql','0002_personal_rhythm_and_private_prayers.sql'])db.exec(await readFile('drizzle/'+file,'utf8'));
try{for(const doc of JSON.parse(await readFile('library-data/books.json','utf8')))db.prepare('INSERT INTO church_documents(path,json,deleted) VALUES(?,?,0)').run(doc.path,JSON.stringify(doc.data));}catch(e){if(e.code!=='ENOENT')throw e;}
const DB={prepare(sql){const s=db.prepare(sql);let a=[];return {bind(...args){a=args;return this},async first(){return s.get(...a)||null},async all(){return {results:s.all(...a)}},async run(){return s.run(...a)}}},async batch(stmts){const out=[];for(const s of stmts)out.push(await s.run());return out;}};
const mediaFiles=new Map(),BUCKET={async put(k,b,o){mediaFiles.set(k,{bytes:b,httpMetadata:o.httpMetadata});},async get(k){const f=mediaFiles.get(k);return f?{body:f.bytes,httpMetadata:f.httpMetadata}:null;}};
http.createServer(async(req,res)=>{try{const chunks=[];for await(const c of req)chunks.push(c);const headers={...req.headers};if(process.env.PREVIEW_EDITOR==='1'){headers['oai-authenticated-user-id']='preview-owner';headers['oai-authenticated-user-email']='preview-owner@example.test';}const r=await worker.fetch(new Request('http://127.0.0.1:3104'+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}),{DB,BUCKET,EDITOR_EMAIL:'preview-owner@example.test'});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch{res.writeHead(500);res.end('Preview failed');}}).listen(3104,'127.0.0.1',()=>console.log('Local companion preview: http://127.0.0.1:3104'));
