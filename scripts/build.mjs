import {readFile, writeFile, mkdir, readdir, copyFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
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
await walk('public');
const seed=JSON.parse(await readFile('seed/church.json','utf8'));
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
const modules=await Promise.all(['reminders','push-encryption','routines','private-prayers','library','community','index'].map(m=>readFile('worker/'+m+'.js','utf8')));
await writeFile('dist/server/index.js',`const ASSETS=${JSON.stringify(assets)};\nconst SEED=${JSON.stringify(seed)};\n`+modules.join('\n'));
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
console.log(`Built ${Object.keys(assets).length} assets and ${Object.keys(seed).length} church documents`);
