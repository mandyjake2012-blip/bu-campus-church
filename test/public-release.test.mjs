import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('dist/server/index.js','utf8');
const worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
test('public manifest has installable PNG icons and standalone launch',async()=>{
 const manifest=JSON.parse(await readFile('public/manifest.webmanifest','utf8'));
 assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'./');
 for(const size of [192,512]){const icon=manifest.icons.find(i=>i.sizes===`${size}x${size}`&&i.purpose==='any');assert.ok(icon);const r=await worker.fetch(new Request('https://church.test/'+icon.src),{});assert.equal(r.headers.get('content-type'),'image/png');const bytes=Buffer.from(await r.arrayBuffer());assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);}
});
test('anonymous visitors can read but cannot import or back up shared content',async()=>{
 const env={DB:{prepare(){return {bind(){return this},async first(){return null}}}}};
 assert.equal((await worker.fetch(new Request('https://church.test/'),env)).status,200);
 assert.equal((await worker.fetch(new Request('https://church.test/api/doc?path=quarters/2026-Q4'),env)).status,200);
 for(const [path,method] of [['/api/library/import','POST'],['/api/backup','GET'],['/api/doc?path=events/test','PUT']])assert.equal((await worker.fetch(new Request('https://church.test'+path,{method}),env)).status,403);
});
test('public reminder clock rejects supplied event data and throttles repeated ticks',async()=>{
 const env={DB:{prepare(){return {bind(){return this},async first(){return {last_checked:Date.now(),result:'{}'}}}}}};
 const req=body=>new Request('https://church.test/api/reminders/dispatch',{method:'POST',body});
 assert.equal((await worker.fetch(req('{"time":"now"}'),env)).status,400);
 assert.deepEqual(await (await worker.fetch(req(),env)).json(),{throttled:true});
});
