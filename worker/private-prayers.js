async function privatePrayerApi(request,env,url) {
 const owner=editor(request,env),user=request.headers.get('oai-authenticated-user-id'),method=request.method;
 if(method==='GET') {
  if(!owner)return bad('Only the church admin can read these submissions.',403,'permission_denied');
  const offset=Number(url.searchParams.get('offset')||0);if(!Number.isInteger(offset)||offset<0||offset>100000)return bad('Invalid page');
  const rows=(await env.DB.prepare('SELECT id,kind,name,message,created_at,status FROM prayer_requests ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?').bind(offset).all()).results;
  return json({requests:rows.slice(0,50),next:rows.length>50?offset+50:null});
 }
 if(!user)return bad('Sign in to send a private submission.',401,'permission_denied');
 if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return bad('Invalid origin',403);
 if(!['POST','PUT'].includes(method))return bad('Method not allowed',405);
 if(method==='PUT'&&!owner)return bad('Admin access required',403,'permission_denied');
 const text=await request.text();if(new TextEncoder().encode(text).length>12000)return bad('Submission too long',413);
 let body;try{body=JSON.parse(text);}catch{return bad('Invalid JSON');}
 if(method==='PUT') {
  if(!/^[a-zA-Z0-9-]{16,80}$/.test(body.id||'')||!['new','prayed','acknowledged'].includes(body.status))return bad('Invalid status');
  const r=await env.DB.prepare('UPDATE prayer_requests SET status = ? WHERE id = ?').bind(body.status,body.id).run();
  return (r.meta?.changes??r.changes)?json({ok:true}):bad('Submission not found',404);
 }
 if(!body||!['prayer','thanksgiving'].includes(body.kind)||typeof body.message!=='string'||body.message.trim().length<3||body.message.length>4000||typeof body.name!=='string'||body.name.length>80||!/^[a-zA-Z0-9-]{16,80}$/.test(body.id||''))return bad('Choose a type and write between 3 and 4,000 characters.');
 const existing=await env.DB.prepare('SELECT user_id FROM prayer_requests WHERE id = ?').bind(body.id).first();
 if(existing)return existing.user_id===user?json({ok:true}):bad('Choose a new submission ID',409);
 const now=Date.now();
 const r=await env.DB.prepare("INSERT INTO prayer_requests(id,user_id,kind,name,message,created_at,status) SELECT ?,?,?,?,?,?,'new' WHERE (SELECT COUNT(*) FROM prayer_requests WHERE user_id = ? AND created_at > ?) < 5").bind(body.id,user,body.kind,body.name.trim(),body.message.trim(),now,user,now-3600000).run();
 if(!(r.meta?.changes??r.changes))return bad('Please wait before sending another submission. Five can be sent per hour.',429,'rate_limited');
 return json({ok:true},201);
}
