import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const code=await readFile('public/hymn-audio.js','utf8'),catalog=await readFile('public/hymn-audio-data.js','utf8');
class Storage {caches=new Map();async open(name){if(!this.caches.has(name)){const rows=new Map();this.caches.set(name,{async match(k){return rows.get(k)?.clone()},async put(k,r){rows.set(k,r.clone())},async delete(k){return rows.delete(k)}});}return this.caches.get(name);}}
function load(extra={}){const s={Response,Blob,URL,fetch,...extra};vm.runInNewContext(catalog,s);vm.runInNewContext(code,s);return s;}
test('all 695 recordings map to numbered source files at a pinned version',()=>{
 const s=load(),urls=new Set();assert.equal(Object.keys(s.HYMN_AUDIO.hymns).length,695);assert.match(s.HYMN_AUDIO.commit,/^[a-f0-9]{40}$/);
 for(let n=1;n<=695;n++){const h=s.HYMN_AUDIO.hymns[n];assert.ok(h.bytes>1000&&h.bytes<30*1048576);assert.ok(h.path.startsWith('mp3/'+String(n).padStart(3,'0')+' '));assert.ok(h.title);const url=s.HymnAudio.source(h);assert.ok(url.startsWith('https://raw.githubusercontent.com/cevr/sda-hymns/'+s.HYMN_AUDIO.commit+'/mp3/'));assert.ok(!urls.has(url));urls.add(url);}
 assert.equal(s.HymnAudio.recording({n:1,book:'OTHER'}),null);assert.match(s.HymnAudio.controls({n:1,t:'Praise to the Lord'}),/audio controls preload="none"/);assert.equal(s.HymnAudio.recording({n:695}).title,'Praise God, From Whom All Blessings');
 const original={n:192,t:'All That Thrills My Soul',v:['Wrong duplicate']},fixed=s.HymnAudio.prepareHymn(original);assert.equal(fixed.t,'O Shepherd Divine');assert.equal(fixed.v.length,0);assert.equal(original.v.length,1);assert.equal(s.HymnAudio.prepareHymn({n:189}).n,189);
});
test('complete audio saves once and is retrieved after a fresh load without a connection',async()=>{
 const storage=new Storage(),s=load(),item={...s.HYMN_AUDIO.hymns[1],bytes:8},progress=[];
 await s.HymnAudio.download(item,{storage,fetcher:async()=>new Response('MP3-data'),onProgress:n=>progress.push(n)});
 const fresh=load({caches:storage,fetch:async()=>{throw Error('offline');}});const response=await fresh.HymnAudio.saved(item);assert.equal(await response.text(),'MP3-data');assert.equal(response.headers.get('Content-Type'),'audio/mpeg');assert.equal(progress.at(-1),100);
 await assert.rejects(s.HymnAudio.download(item,{storage,fetcher:async()=>new Response('partial',{status:206})}));await assert.rejects(s.HymnAudio.download(item,{storage,fetcher:async()=>new Response('short')}));assert.equal(await (await s.HymnAudio.saved(item,storage)).text(),'MP3-data');
});
test('audio controls use a saved local blob and release playback on navigation',async()=>{
 const storage=new Storage(),s=load({caches:storage}),item=s.HYMN_AUDIO.hymns[1];await (await storage.open(s.HymnAudio.CACHE)).put(s.HymnAudio.source(item),new Response('saved audio'));
 const fields=new Map(),get=k=>{if(!fields.has(k))fields.set(k,{textContent:'',hidden:false,disabled:false});return fields.get(k);};let paused=0,released=0,loaded=0;const handlers={};
 const audio={paused:true,pause(){paused++},removeAttribute(){},load(){loaded++},addEventListener(k,f){handlers[k]=f}},el={dataset:{hymnAudio:'1'},querySelector:k=>k==='audio'?audio:get(k)};
 const fresh=load({caches:storage,URL:{createObjectURL:()=> 'blob:saved',revokeObjectURL:()=>released++}});await fresh.HymnAudio.bind({querySelector:()=>el});assert.equal(audio.src,'blob:saved');assert.equal(get('[data-audio-save]').disabled,true);handlers.play();assert.equal(el.dataset.audioActive,'true');get('[data-audio-speed]').onchange({target:{value:'0.75'}});assert.equal(audio.playbackRate,.75);fresh.HymnAudio.stop();assert.equal(paused,1);assert.equal(loaded,1);assert.equal(released,1);
});
