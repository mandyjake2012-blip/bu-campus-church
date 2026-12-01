// Sites authenticates visitors before invoking this Worker. Owner authorization
// uses the identity header and a private runtime variable, never client state.
const json = (data,status=200,extra={}) => new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const bad=(message,status=400,code='invalid_argument')=>json({message,code},status);
function validPath(p,even) {
  if(typeof p!=='string'||p.length>1000) return false;
  const s=p.split('/');
  return s.length<=16&&s.every(x=>/^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(x)&&x!=='.'&&x!=='..')&&(s.length%2===(even?0:1));
}
function editor(request,env) {
  const email=request.headers.get('oai-authenticated-user-email');
  return !!request.headers.get('oai-authenticated-user-id')&&!!email&&!!env.EDITOR_EMAIL&&email.toLowerCase()===env.EDITOR_EMAIL.toLowerCase();
}
async function allDocs(env,collection) {
  const docs=Object.assign(Object.create(null),SEED);
  const rows=collection
    ? await env.DB.prepare('SELECT path, json, deleted FROM church_documents WHERE path LIKE ?').bind(collection+'/%').all()
    : await env.DB.prepare('SELECT path, json, deleted FROM church_documents').all();
  for(const r of rows.results) { if(r.deleted) delete docs[r.path]; else docs[r.path]=JSON.parse(r.json); }
  return docs;
}
async function api(request,env,url) {
  const owner=editor(request,env), method=request.method, route=url.pathname;
  if(route==='/api/me'&&method==='GET') return json({editor:owner,hosted:true,signedIn:!!request.headers.get('oai-authenticated-user-id')});
  if(route==='/api/login'||route==='/api/logout') return bad('Use your private ChatGPT sign-in to access church editor tools.',403,'permission_denied');
  if(!env.DB) return bad('Church storage is unavailable.',503,'unavailable');
  if(route==='/api/doc') {
    const p=url.searchParams.get('path');
    if(!validPath(p,true)) return bad('Invalid document path');
    if(method==='GET') {
      const row=await env.DB.prepare('SELECT json, deleted FROM church_documents WHERE path = ?').bind(p).first();
      const exists=row ? !row.deleted : Object.hasOwn(SEED,p);
      return json(exists?{exists:true,data:row?JSON.parse(row.json):SEED[p]}:{exists:false});
    }
    if(!['PUT','DELETE'].includes(method)) return bad('Method not allowed',405);
    if(!owner) return bad('Only the church editor can save changes.',403,'permission_denied');
    if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin) return bad('Invalid request origin',403);
    if(method==='DELETE') {
      await env.DB.prepare('INSERT INTO church_documents(path,json,deleted) VALUES(?,NULL,1) ON CONFLICT(path) DO UPDATE SET json=NULL,deleted=1').bind(p).run();
      return json({ok:true});
    }
    if(Number(request.headers.get('content-length'))>307200) return bad('Document is too large',413);
    const text=await request.text();
    if(new TextEncoder().encode(text).length>307200) return bad('Document is too large',413);
    let body; try {body=JSON.parse(text);} catch {return bad('Invalid JSON');}
    if(!body||!body.data||typeof body.data!=='object'||Array.isArray(body.data)) return bad('A document object is required');
    const count=await env.DB.prepare('SELECT COUNT(*) AS count FROM church_documents').first();
    if(count.count>=25000&&!await env.DB.prepare('SELECT path FROM church_documents WHERE path = ?').bind(p).first()) return bad('Church storage is full',507,'quota_exceeded');
    await env.DB.prepare('INSERT INTO church_documents(path,json,deleted) VALUES(?,?,0) ON CONFLICT(path) DO UPDATE SET json=excluded.json,deleted=0').bind(p,JSON.stringify(body.data)).run();
    return json({ok:true});
  }
  if(route==='/api/list'&&method==='GET') {
    const c=url.searchParams.get('collection');
    if(!validPath(c,false)) return bad('Invalid collection path');
    const docs=await allDocs(env,c),prefix=c+'/',depth=c.split('/').length+1;
    return json({docs:Object.keys(docs).filter(p=>p.startsWith(prefix)&&p.split('/').length===depth).sort().map(p=>({id:p.slice(prefix.length),data:docs[p]}))});
  }
  if(route==='/api/backup'&&method==='GET') {
    if(!owner) return bad('Editor access required',403,'permission_denied');
    return json(await allDocs(env),200,{'Content-Disposition':'attachment; filename="church-backup.json"'});
  }
  return bad('Not found',404,'not_found');
}
export default {
  async fetch(request,env) {
    try {
      const url=new URL(request.url);
      if(url.pathname.startsWith('/api/usage')) return await usageApi(request,env,url);
      if(url.pathname==='/api/release'||url.pathname.startsWith('/api/updates/')) return await updatesApi(request,env,url);
      if(url.pathname.startsWith('/api/community/')) return await communityApi(request,env,url);
      if(url.pathname==='/api/private-prayers') return await privatePrayerApi(request,env,url);
      if(url.pathname.startsWith('/api/routines')) return await routinesApi(request,env,url);
      if(url.pathname==='/api/library/import') return await libraryImport(request,env,url);
      if(url.pathname.startsWith('/api/reminders/')) return await remindersApi(request,env,url);
      if(url.pathname.startsWith('/api/')) return await api(request,env,url);
      if(!['GET','HEAD'].includes(request.method)) return bad('Method not allowed',405);
      const asset=ASSETS[url.pathname==='/'?'/index.html':url.pathname];
      if(!asset) return new Response('Not found',{status:404});
      const bytes=Uint8Array.from(atob(asset.gzip),c=>c.charCodeAt(0));
      const body=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(request.method==='HEAD'?null:body,{headers:{'Content-Type':asset.type,'Cache-Control':'private, no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Vary':'Cookie'}});
    } catch {return bad('The server could not complete this request. Please try again.',503,'unavailable');}
  }
};

