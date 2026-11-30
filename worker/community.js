const COMMUNITY_KINDS={notices:'communityNotices',albums:'communityAlbums'};
const communityMedia=/^\/api\/community\/media\/[a-f0-9-]{36}\.(jpg|png|webp)$/;
function communityRecord(body,kind){
 if(!body||typeof body.title!=='string'||!body.title.trim()||body.title.length>150||typeof body.body!=='string'||body.body.length>10000||!/^\d{4}-\d{2}-\d{2}$/.test(body.date||'')||!Number.isFinite(Date.parse(body.date)))return null;
 if(body.expires&&(!/^\d{4}-\d{2}-\d{2}$/.test(body.expires)||!Number.isFinite(Date.parse(body.expires))))return null;
 const photos=body.photos||[];if(!Array.isArray(photos)||photos.length>(kind==='notices'?1:30)||photos.some(p=>!p||!communityMedia.test(p.url||'')||typeof p.caption!=='string'||p.caption.length>300))return null;
 if(kind==='albums'&&!photos.length)return null;
 return {title:body.title.trim(),body:body.body.trim(),date:body.date,expires:kind==='notices'?body.expires||'':'',pinned:kind==='notices'&&body.pinned===true,photos:photos.map(p=>({url:p.url,caption:p.caption.trim()}))};
}
async function communityApi(request,env,url){
 const method=request.method,owner=editor(request,env),parts=url.pathname.split('/').filter(Boolean),kind=parts[2],id=parts[3];
 if(kind==='media'){
  if(['GET','HEAD'].includes(method)&&communityMedia.test(url.pathname)){
   if(!env.BUCKET)return bad('Photo storage is unavailable.',503);
   const file=await env.BUCKET.get('community/'+id);if(!file)return bad('Image not found',404);
   return new Response(method==='HEAD'?null:file.body,{headers:{'Content-Type':file.httpMetadata?.contentType||'image/jpeg','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});
  }
  if(method!=='POST'||id)return bad('Method not allowed',405);
  if(!owner)return bad('Only the church admin can upload images.',403);
  if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return bad('Invalid origin',403);
  if(!env.BUCKET)return bad('Photo storage is unavailable. Please retry later.',503);
  if(Number(request.headers.get('content-length'))>5*1024*1024)return bad('Each image must be smaller than 5 MB.',413);
  const bytes=new Uint8Array(await request.arrayBuffer());if(bytes.length>5*1024*1024)return bad('Each image must be smaller than 5 MB.',413);
  const type=request.headers.get('content-type'),png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71,jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255,webp=new TextDecoder().decode(bytes.slice(0,4))==='RIFF'&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP';
  const ext=type==='image/jpeg'&&jpg?'jpg':type==='image/png'&&png?'png':type==='image/webp'&&webp?'webp':null;
  if(!ext||bytes.length<12)return bad('Upload a JPG, PNG or WebP image.');
  const name=crypto.randomUUID()+'.'+ext;await env.BUCKET.put('community/'+name,bytes,{httpMetadata:{contentType:type}});return json({url:'/api/community/media/'+name},201);
 }
 if(!COMMUNITY_KINDS[kind]||parts.length>4||id&&!/^[a-f0-9-]{36}$/.test(id))return bad('Not found',404);
 if(!env.DB)return bad('Church storage is unavailable.',503);
 const collection=COMMUNITY_KINDS[kind];
 if(method==='GET'){
  const docs=await allDocs(env,collection),today=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Kampala'});
  const items=Object.entries(docs).filter(([p])=>p.startsWith(collection+'/')).map(([p,data])=>({id:p.split('/')[1],...data})).filter(x=>!x.archived&&(owner||!x.expires||x.expires>=today)).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.date.localeCompare(a.date)||b.updatedAt-a.updatedAt);
  return id?(items.find(x=>x.id===id)?json(items.find(x=>x.id===id)):bad('This item is no longer available.',404)):json({items});
 }
 if(!owner)return bad('Only the church admin can publish or edit.',403);
 if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return bad('Invalid origin',403);
 if(!['POST','PUT','DELETE'].includes(method)||method==='POST'&&id||method!=='POST'&&!id)return bad('Method not allowed',405);
 const path=collection+'/'+(id||crypto.randomUUID());
 const previous=id?await env.DB.prepare('SELECT json,deleted FROM church_documents WHERE path = ?').bind(path).first():null;
 if(id&&(!previous||previous.deleted))return bad('Item not found',404);
 let data;
 if(method==='DELETE')data={...JSON.parse(previous.json),archived:true,updatedAt:Date.now()};
 else{
  const text=await request.text();if(new TextEncoder().encode(text).length>25000)return bad('Announcement or album is too large.',413);
  let body;try{body=JSON.parse(text);}catch{return bad('Invalid JSON');}data=communityRecord(body,kind);if(!data)return bad('Add a title, valid date and supported images. Albums need at least one photo.');
  data.createdAt=previous?JSON.parse(previous.json).createdAt:Date.now();data.updatedAt=Date.now();data.archived=false;
 }
 await env.DB.prepare('INSERT INTO church_documents(path,json,deleted) VALUES(?,?,0) ON CONFLICT(path) DO UPDATE SET json=excluded.json,deleted=0').bind(path,JSON.stringify(data)).run();
 return json({ok:true,id:path.split('/')[1]},method==='POST'?201:200);
}

