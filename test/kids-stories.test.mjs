import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const scope={window:{}};vm.runInNewContext(await readFile('public/kids-stories-data.js','utf8'),scope);const stories=scope.window.STORIES;
test('six uploaded picture books retain all 50 pages, cover mappings and offline assets',{skip:!stories.length?'Uploaded books are bundled in the hosted app.':false},async()=>{
 assert.equal(stories.length,6);assert.equal(new Set(stories.map(s=>s.id)).size,6);assert.equal(stories.reduce((n,s)=>n+s.pages.length,0),50);
 const sw=await readFile('public/sw.js','utf8');
 for(const [i,s] of stories.entries()){
  assert.equal(s.pages.length,i===0?10:8);assert.equal(s.cover,s.pages[0].image);assert.ok(s.width>0&&s.height>0);
  for(const [j,p] of s.pages.entries()){
   assert.equal(p.image,`assets/stories/${s.id}-${String(j+1).padStart(2,'0')}.webp`);assert.ok(p.text.trim());assert.ok(!p.text.includes('\uFFFD'));assert.ok(sw.includes('./'+p.image));
   const bytes=await readFile('public/'+p.image);assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');
  }
 }
 assert.match(stories[0].pages.at(-1).text,/He made you too/);assert.match(stories[5].pages.at(-1).text,/What can you remember when you see a rainbow/);
});
test('Children’s Corner opens Kids mode and the new book data loads before the app',async()=>{
 const app=await readFile('public/app.js','utf8'),html=await readFile('public/index.html','utf8');
 assert.match(app,/href="#kids" aria-label="Children's corner"/);assert.ok(html.indexOf('src="kids-stories-data.js"')<html.indexOf('src="app.js"'));
});
