(function(root){
'use strict';
const CACHE='bukcc-readings-v1',BIBLE_CACHE='bukcc-bible-v1';
function descriptor(input,origin){
 let u;try{u=new URL(typeof input==='string'?input:input.url,origin);}catch{return null;}
 if(u.origin!==new URL(origin).origin||input?.method&&input.method!=='GET')return null;
 const doc=u.pathname==='/api/doc',list=u.pathname==='/api/list';if(!doc&&!list)return null;
 const p=u.searchParams.get(doc?'path':'collection');
 const valid=doc?/^(?:quarters\/\d{4}-Q[1-4](?:\/lessons\/\d{2})?|library\/(?:stc|doa|tgc|pp|pk|aa)\/chapters\/(?:front|\d{2}))$/.test(p||''):/^(?:quarters(?:\/\d{4}-Q[1-4]\/lessons)?|library\/(?:stc|doa|tgc|pp|pk|aa)\/chapters)$/.test(p||'');
 return valid?{kind:doc?'doc':'list',path:p,origin:u.origin}:null;
}
const key=d=>new URL('/__reading_cache__/'+d.kind+'/'+encodeURIComponent(d.path),d.origin).href;
const response=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json; charset=utf-8','X-Reading-Saved-At':String(Date.now())}});
async function save(storage,d,data){
 if(!d)return false;const cache=await storage.open(CACHE);
 if(d.kind==='doc'){
  if(data?.exists===false){await cache.delete(key(d));return false;}
  if(data?.exists!==true||!data.data||typeof data.data!=='object')return false;
 }else if(!Array.isArray(data?.docs))return false;
 await cache.put(key(d),response(data));
 if(d.kind==='list')for(const row of data.docs){if(typeof row.id!=='string'||!row.data||typeof row.data!=='object')continue;const path=d.path+'/'+row.id,child=descriptor(new URL('/api/doc?path='+encodeURIComponent(path),d.origin).href,d.origin);if(child)await cache.put(key(child),response({exists:true,data:row.data}));}
 return true;
}
async function saved(storage,d){if(!d)return undefined;try{return await (await storage.open(CACHE)).match(key(d));}catch{return undefined;}}
async function read(input,{origin,storage,fetcher=fetch,options={}}){
 const d=descriptor(input,origin);if(!d||options.method&&options.method!=='GET')return fetcher(input,options);
 try{
  const r=await fetcher(input,options);
  if(r.ok){try{await save(storage,d,await r.clone().json());}catch{}return r;}
  if(r.status>=500){const old=await saved(storage,d);if(old)return old;}
  return r;
 }catch(err){const old=await saved(storage,d);if(old)return old;throw err;}
}
async function migrateBible(storage,origin){
 const target=await storage.open(BIBLE_CACHE),keep=new Set();
 for(const name of await storage.keys()){if(!name.startsWith('bukcc-v'))continue;const cache=await storage.open(name);for(const request of await cache.keys()){const u=new URL(request.url);if(u.origin===new URL(origin).origin&&/^\/bible\/\d{2}\.json$/.test(u.pathname)){try{if(!await target.match(request)){const r=await cache.match(request);if(r)await target.put(request,r);}}catch{keep.add(name);}}}}
 return keep;
}
root.OfflineReadingStore={CACHE,BIBLE_CACHE,descriptor,key,save,saved,read,migrateBible};
})(globalThis);
