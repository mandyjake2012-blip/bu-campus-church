async function updateDispatch(env,now=Date.now(),send=fetch){
 if(!env.PUSH_VAPID_JWK)return {ready:false,sent:0,failed:0};
 const lock=await env.DB.prepare("INSERT INTO reminder_state(id,last_checked,result) VALUES('app-updates',?,'{}') ON CONFLICT(id) DO UPDATE SET last_checked=excluded.last_checked WHERE reminder_state.last_checked < ?").bind(now,now-60000).run();
 if(!(lock.meta?.changes??lock.changes))return {throttled:true};
 await env.DB.prepare('DELETE FROM usage_events WHERE rowid IN (SELECT rowid FROM usage_events WHERE at < ? LIMIT 1000)').bind(now-90*86400000).run();
 const rows=(await env.DB.prepare('SELECT endpoint,p256dh,auth FROM update_subscriptions WHERE last_release != ? AND claim_until < ? LIMIT 100').bind(RELEASE.id,now).all()).results;
 let sent=0,failed=0;
 for(const row of rows){
  const claim=await env.DB.prepare('UPDATE update_subscriptions SET claim_until = ? WHERE endpoint = ? AND last_release != ? AND claim_until < ?').bind(now+120000,row.endpoint,RELEASE.id,now).run();if(!(claim.meta?.changes??claim.changes))continue;
  try{
   const r=await pushSend(row.endpoint,env,send,{keys:{p256dh:row.p256dh,auth:row.auth},message:{type:'update',title:'BU Church update',body:RELEASE.title,release:RELEASE.id}});
   if(r.status===404||r.status===410){await env.DB.prepare('DELETE FROM update_subscriptions WHERE endpoint = ?').bind(row.endpoint).run();continue;}
   if(!r.ok)throw Error('Push not accepted');
   await env.DB.prepare('UPDATE update_subscriptions SET last_release = ?,claim_until = 0 WHERE endpoint = ?').bind(RELEASE.id,row.endpoint).run();sent++;
  }catch{await env.DB.prepare('UPDATE update_subscriptions SET claim_until = 0 WHERE endpoint = ?').bind(row.endpoint).run();failed++;}
 }
 return {ready:true,sent,failed};
}
async function updatesApi(request,env,url){
 const route=url.pathname,method=request.method,user=request.headers.get('oai-authenticated-user-id');
 if(route==='/api/release'&&method==='GET')return json(RELEASE);
 if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return bad('Invalid origin',403);
 if(route==='/api/updates/dispatch'&&method==='POST'){
  if((await request.text()).trim())return bad('Update clock accepts no content');return json(await updateDispatch(env));
 }
 if(!user)return bad('Sign in to manage update notifications.',401,'permission_denied');
 if(!['POST','DELETE'].includes(method))return bad('Method not allowed',405);
 const text=await request.text();if(text.length>4000)return bad('Subscription too large',413);let data;try{data=JSON.parse(text);}catch{return bad('Invalid JSON');}
 if(!pushEndpoint(data.endpoint))return bad('Unsupported notification provider');
 if(route==='/api/updates/device'){
  const row=await env.DB.prepare('SELECT endpoint FROM update_subscriptions WHERE endpoint = ? AND user_id = ?').bind(data.endpoint,user).first();return json({enabled:!!row});
 }
 if(route!=='/api/updates/subscription')return bad('Not found',404);
 const existing=await env.DB.prepare('SELECT user_id FROM update_subscriptions WHERE endpoint = ?').bind(data.endpoint).first();
 if(existing&&existing.user_id!==user)return bad('This device is linked to another sign-in.',409);
 if(method==='DELETE'){await env.DB.prepare('DELETE FROM update_subscriptions WHERE endpoint = ? AND user_id = ?').bind(data.endpoint,user).run();return json({ok:true});}
 if(!env.PUSH_VAPID_JWK)return bad('Notifications are unavailable.',503);
 try{if(unb64(data.keys?.auth||'').length!==16||unb64(data.keys?.p256dh||'').length!==65)throw Error();await crypto.subtle.importKey('raw',unb64(data.keys.p256dh),{name:'ECDH',namedCurve:'P-256'},false,[]);}catch{return bad('Invalid device subscription keys');}
 await env.DB.prepare('INSERT INTO update_subscriptions(endpoint,user_id,p256dh,auth,last_release) VALUES(?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh,auth=excluded.auth').bind(data.endpoint,user,data.keys.p256dh,data.keys.auth,RELEASE.id).run();return json({ok:true});
}
