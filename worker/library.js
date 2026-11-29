// Library writes require a verified editor even when the site is public.
const libraryCounts={stc:13,doa:87,tgc:42,pp:73,pk:60,aa:58};
async function libraryImport(request,env,url) {
  if(request.method!=='POST') return bad('Method not allowed',405);
  if(!editor(request,env)) return bad('Editor sign-in required',403);
  if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin) return bad('Invalid origin',403);
  const text=await request.text();
  if(new TextEncoder().encode(text).length>2000000) return bad('Import batch is too large',413);
  let docs;try{docs=JSON.parse(text).documents;}catch{return bad('Invalid JSON');}
  if(!Array.isArray(docs)||!docs.length||docs.length>12) return bad('Use batches of 1 to 12 sections');
  for(const doc of docs) {
    const m=typeof doc.path==='string'&&doc.path.match(/^library\/(stc|doa|tgc|pp|pk|aa)\/chapters\/(front|\d{2})$/),d=doc.data;
    if(!m||m[2]!=='front'&&(+m[2]<1||+m[2]>libraryCounts[m[1]])) return bad('Invalid library section');
    if(!d||d.bookId!==m[1]||d.chapterId!==m[2]||typeof d.title!=='string'||d.title.length>200||!Array.isArray(d.paragraphs)||!d.paragraphs.length||d.paragraphs.some(p=>typeof p!=='string'||p.length>50000)||new TextEncoder().encode(JSON.stringify(d)).length>307200) return bad('Invalid chapter content');
  }
  await env.DB.batch(docs.map(d=>env.DB.prepare('INSERT INTO church_documents(path,json,deleted) VALUES(?,?,0) ON CONFLICT(path) DO UPDATE SET json=excluded.json,deleted=0').bind(d.path,JSON.stringify(d.data))));
  // Read back persisted content so the importer can verify every section.
  const saved=[];
  for(const doc of docs) saved.push({path:doc.path,data:JSON.parse((await env.DB.prepare('SELECT json FROM church_documents WHERE path = ?').bind(doc.path).first()).json)});
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(saved))))).map(b=>b.toString(16).padStart(2,'0')).join('');
  return json({count:saved.length,sha256:digest});
}
