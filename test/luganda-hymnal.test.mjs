import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const s={window:{}};for(const f of ['luganda-hymnal-data','hymn-catalog','personal-data'])vm.runInNewContext(await readFile('public/'+f+'.js','utf8'),s);
const data=s.window.LUGANDA_HYMNAL,C=s.window.HymnCatalog,P=s.window.PersonalData;
test('Luganda hymn numbers, alternatives and saved preferences stay independent',()=>{
 const hymns=C.merge([{n:1,t:'SDA',v:['SDA']}],[{book:'BRIDGE',n:1,t:'Bridge',v:['Bridge']},{book:'LUGANDA',n:1,t:'Luganda',v:['Luganda']},{book:'LUGANDA',n:26,variant:'A',t:'Alternative',v:['Alternative']}]);
 assert.equal(new Set(hymns.map(C.key)).size,4);
 const p=P.normalize({fav:[1,'BRIDGE-1','LUGANDA-1','LUGANDA-26A'],hy:'LUGANDA-26A',hymnal:'LUGANDA'});
 const restored=P.readBackup(JSON.stringify({app:'bukcc',version:1,data:p}));
 assert.equal(JSON.stringify(restored.fav),JSON.stringify(p.fav));assert.equal(restored.hymnal,'LUGANDA');assert.equal(restored.hy,'LUGANDA-26A');
});
test('Luganda import includes only numbers 1–250 with exact duplicates removed',{skip:!data.imported?'Uploaded lyrics are included in the live app.':false},()=>{
 const hymns=data.hymns;assert.equal(hymns.length,252);assert.equal(new Set(hymns.map(C.key)).size,252);
 assert.deepEqual([...new Set(hymns.map(h=>h.n))],Array.from({length:250},(_,i)=>i+1));
 const get=id=>hymns.find(h=>h.id==='LUGANDA-'+id);
 for(const h of hymns){assert.equal(h.book,'LUGANDA');assert.equal(h.id,C.key(h));assert.ok(h.t.trim());assert.ok(!JSON.stringify(h).includes('\uFFFD'));if(!h.textPending)assert.ok(h.v.length&&h.v.every(v=>v.trim()));}
 assert.equal(get('39').v.length,4);assert.equal(get('234').v.length,3);assert.equal(get('250').v.length,4);assert.ok(get('250').r);
 assert.ok(get('12A'));assert.ok(get('26A'));assert.equal(hymns.filter(h=>h.textPending).length,1);assert.equal(get('105').v.length,0);assert.match(get('105').textNote,/hymn 17/);
});
test('Luganda data loads before the app and is cached for offline reading',async()=>{
 const html=await readFile('public/index.html','utf8'),sw=await readFile('public/sw.js','utf8');
 assert.ok(html.indexOf('luganda-hymnal-data.js')<html.indexOf('src="app.js"'));assert.ok(sw.includes("'./luganda-hymnal-data.js'"));
});
