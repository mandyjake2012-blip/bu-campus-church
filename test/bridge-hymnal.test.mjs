import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const s={window:{}};for(const f of ['bridge-hymnal-data','hymn-catalog','personal-data'])vm.runInNewContext(await readFile('public/'+f+'.js','utf8'),s);
const data=s.window.BRIDGE_HYMNAL,C=s.window.HymnCatalog,P=s.window.PersonalData;
test('Bridge and SDA numbers and alternate versions have independent IDs and backup preferences',()=>{
 const hymns=C.merge([{n:1,t:'Original hymn',v:['Original line']}],[{book:'BRIDGE',n:1,t:'Bridge hymn',v:['Bridge line']},{book:'BRIDGE',n:343,variant:'A',t:'Version A',v:['First version']},{book:'BRIDGE',n:343,variant:'B',t:'Version B',v:['Second version']}]);
 assert.equal(hymns.length,4);assert.equal(new Set(hymns.map(C.key)).size,4);assert.ok(hymns.some(h=>C.key(h)==='1'));assert.ok(hymns.some(h=>C.key(h)==='BRIDGE-1'));assert.ok(hymns.some(h=>C.key(h)==='BRIDGE-343B'));
 const personal=P.normalize({fav:[1,'BRIDGE-1','BRIDGE-343A','BRIDGE-343B'],hy:'BRIDGE-343B',hymnal:'BRIDGE'});const restored=P.readBackup(JSON.stringify({app:'bukcc',version:1,data:personal}));assert.equal(JSON.stringify(restored.fav),JSON.stringify(personal.fav));assert.equal(restored.hy,'BRIDGE-343B');assert.equal(restored.hymnal,'BRIDGE');
});
test('uploaded Bridge PDF yields every numbered hymn and its seven alternate versions',{skip:!data.imported?'Uploaded PDF text is included in the live app, not the public source repository.':false},()=>{
 const hymns=data.hymns;assert.equal(hymns.length,651);assert.equal(new Set(hymns.map(C.key)).size,651);assert.deepEqual([...new Set(hymns.map(h=>h.n))],Array.from({length:644},(_,i)=>i+1));assert.equal(hymns.filter(h=>h.variant).length,8);
 for(const h of hymns){assert.equal(h.book,'BRIDGE');assert.equal(C.key(h),h.id);assert.ok(h.t.trim());assert.ok(h.v.length);assert.ok(h.v.every(v=>v.trim()));assert.ok(!JSON.stringify(h).includes('\uFFFD'));assert.ok(h.sourcePage>=1&&h.sourcePage<=191);}
 const get=id=>hymns.find(h=>h.id==='BRIDGE-'+id);assert.equal(get('1').v.length,4);assert.equal(get('2').v.length,5);assert.ok(get('2').r);assert.equal(get('47').v.length,4);assert.equal(get('96').v.length,5);assert.equal(get('192').v.length,3);assert.ok(get('192A'));assert.ok(get('343A'));assert.ok(get('343B'));assert.equal(get('644').v.length,4);assert.equal(get('274').t,'Under His Wings');
});
