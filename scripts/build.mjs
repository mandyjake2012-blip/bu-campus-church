import {readFile, writeFile, mkdir, readdir, copyFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import path from 'node:path';
const assets = {};
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg'};
async function walk(dir, prefix='') {
  for(const entry of await readdir(dir,{withFileTypes:true})) {
    const file=path.join(dir,entry.name), key=prefix+'/'+entry.name;
    if(entry.isDirectory()) await walk(file,key);
    else assets[key]={type:types[path.extname(file)]||'application/octet-stream',gzip:gzipSync(await readFile(file)).toString('base64')};
  }
}
const seed=JSON.parse(await readFile('seed/church.json','utf8'));
const moduleNames=['reminders','push-encryption','routines','private-prayers','library','community','usage','updates','index'];
const modules=await Promise.all(moduleNames.map(m=>readFile('worker/'+m+'.js','utf8')));
const hash=createHash('sha256');
async function fingerprint(dir){for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const f=path.join(dir,entry.name);if(entry.isDirectory())await fingerprint(f);else if(entry.name!=='build-info.js'){let bytes=await readFile(f);if(f===path.join('public','sw.js'))bytes=Buffer.from(bytes.toString().replace(/const CACHE = '[^']+';/,"const CACHE = 'BUILD';"));hash.update(f);hash.update(bytes);}}}
await fingerprint('public');hash.update(JSON.stringify(seed));modules.forEach(m=>hash.update(m));
const id=hash.digest('hex').slice(0,16),notes=JSON.parse(await readFile('public/release-notes.json','utf8'));
let previous;try{previous=JSON.parse((await readFile('public/build-info.js','utf8')).replace(/^window.APP_RELEASE=/,'').replace(/;\s*$/,''));}catch{}
const release={id,title:notes.title,changes:notes.changes,publishedAt:previous?.id===id?previous.publishedAt:new Date().toISOString()};
await writeFile('public/build-info.js','window.APP_RELEASE='+JSON.stringify(release)+';\n');
const sw=await readFile('public/sw.js','utf8');await writeFile('public/sw.js',sw.replace(/const CACHE = '[^']+';/,`const CACHE = 'bukcc-v21-${id}';`));
await walk('public');
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js',`const ASSETS=${JSON.stringify(assets)};\nconst SEED=${JSON.stringify(seed)};\nconst RELEASE=${JSON.stringify(release)};\n`+modules.join('\n'));
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
console.log(`Built ${Object.keys(assets).length} assets and ${Object.keys(seed).length} church documents`);
