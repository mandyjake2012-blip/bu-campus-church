// Empty Web Push messages wake the service worker without exposing devotional
// text to the push provider. VAPID follows RFC 8292 (ES256, P-256).
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const utf8=s=>new TextEncoder().encode(s);
function pushEndpoint(s) {
  try {const u=new URL(s);return u.protocol==='https:'&&u.port===''&&!u.username&&!u.password&&['fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com','web.push.apple.com'].some(h=>u.hostname===h||u.hostname.endsWith('.'+h));} catch{return false;}
}
async function pushSend(endpoint,env,send=fetch,delivery=null) {
  const jwk=JSON.parse(env.PUSH_VAPID_JWK);
  const pub=b64url(Uint8Array.from([4,...Uint8Array.from(atob(jwk.x.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),...Uint8Array.from(atob(jwk.y.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))]));
  const header=b64url(utf8(JSON.stringify({typ:'JWT',alg:'ES256'})));
  const payload=b64url(utf8(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:new URL(env.PUSH_SITE_ORIGIN).origin})));
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,utf8(header+'.'+payload));
  const headers={Authorization:`vapid t=${header}.${payload}.${b64url(signature)}, k=${pub}`,TTL:'3600',Urgency:'normal'};
  const body=delivery?await encryptPush(delivery.message,delivery.keys):undefined;
  if(body){headers['Content-Encoding']='aes128gcm';headers['Content-Type']='application/octet-stream';}
  return send(endpoint,{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(15000)});
}
async function reminderEvent(env) {
  const row=await env.DB.prepare('SELECT json, deleted FROM church_documents WHERE path = ?').bind('events/daily-devotional').first();
  return row?(row.deleted?null:JSON.parse(row.json)):SEED['events/daily-devotional'];
}
function dueReminder(event,now=Date.now()) {
  if(!event||event.enabled===false||!/^\d{4}-\d{2}-\d{2}$/.test(event.date||'')||!/^\d{2}:\d{2}$/.test(event.time||'')) return null;
  const local=new Date(now+10800000).toISOString(),day=local.slice(0,10);
  if(day<event.date||event.repeat!=='daily'&&day!==event.date) return null;
  const due=Date.parse(day+'T'+event.time+':00+03:00');
  // Catch a delayed scheduler for an hour; never send yesterday's reminder.
  if(!Number.isFinite(due)||now<due||now-due>=3600000) return null;
  return day; // Editing the event cannot send a second notification the same day.
}
async function dispatchDueReminders(env,now=Date.now(),send=fetch) {
  const day=dueReminder(await reminderEvent(env),now);
  if(!day) return {due:false,sent:0,failed:0};
  if(!env.PUSH_VAPID_JWK) throw new Error('Push configuration missing');
  const rows=(await env.DB.prepare('SELECT endpoint FROM push_subscriptions WHERE daily_event = 1 AND last_sent != ? AND (claim_until IS NULL OR claim_until < ?) LIMIT 100').bind(day,now).all()).results;
  let sent=0,failed=0;
  for(const row of rows) {
    const claim=await env.DB.prepare('UPDATE push_subscriptions SET claim_until = ? WHERE endpoint = ? AND last_sent != ? AND (claim_until IS NULL OR claim_until < ?)').bind(now+120000,row.endpoint,day,now).run();
    if(!(claim.meta?.changes??claim.changes)) continue;
    try {
      const r=await pushSend(row.endpoint,env,send);
      if(r.status===404||r.status===410) await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(row.endpoint).run();
      else if(r.ok) {await env.DB.prepare('UPDATE push_subscriptions SET last_sent = ?, claim_until = NULL WHERE endpoint = ?').bind(day,row.endpoint).run();sent++;}
      else {await env.DB.prepare('UPDATE push_subscriptions SET claim_until = NULL WHERE endpoint = ?').bind(row.endpoint).run();failed++;}
    } catch {await env.DB.prepare('UPDATE push_subscriptions SET claim_until = NULL WHERE endpoint = ?').bind(row.endpoint).run();failed++;}
  }
  return {due:true,sent,failed};
}
async function dispatchReminders(env,now=Date.now(),send=fetch) {
 const result=await dispatchDueReminders(env,now,send);
 await env.DB.prepare('INSERT INTO reminder_state(id,last_checked,result) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET last_checked=excluded.last_checked,result=excluded.result').bind('daily-devotional',now,JSON.stringify(result)).run();
 return result;
}
async function remindersApi(request,env,url) {
  const user=request.headers.get('oai-authenticated-user-id');
  if(url.pathname==='/api/reminders/device'&&request.method==='POST') {
    if(!user)return bad('Sign in to check this device',401);
    if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return bad('Invalid origin',403);
    const text=await request.text();if(text.length>3000)return bad('Invalid device');let body;try{body=JSON.parse(text);}catch{return bad('Invalid JSON');}
    const row=await env.DB.prepare('SELECT daily_event,routine_enabled FROM push_subscriptions WHERE endpoint = ? AND user_id = ?').bind(String(body.endpoint||''),user).first();
    return json({dailyEvent:!!row?.daily_event,personal:!!row?.routine_enabled});
  }
  if(url.pathname==='/api/reminders/status'&&request.method==='GET') {
    const row=await env.DB.prepare('SELECT last_checked,result FROM reminder_state WHERE id = ?').bind('daily-devotional').first();
    return json(row?{lastChecked:row.last_checked,...JSON.parse(row.result)}:{lastChecked:null});
  }
  if(url.pathname==='/api/reminders/config'&&request.method==='GET') {
    if(!env.PUSH_VAPID_JWK) return json({ready:false});
    const jwk=JSON.parse(env.PUSH_VAPID_JWK);
    const pub=b64url(Uint8Array.from([4,...Uint8Array.from(atob(jwk.x.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),...Uint8Array.from(atob(jwk.y.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))]));
    return json({ready:env.PUSH_SCHEDULER_READY==='true',publicKey:pub});
  }
  if(url.pathname==='/api/reminders/dispatch'&&request.method==='POST') {
    // A public clock tick may only send an already-due, admin-authored event.
    // It accepts no content or timing input; subscription claims prevent duplicates.
    if(user&&!editor(request,env)) return bad('Owner access required',403,'permission_denied');
    if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin) return bad('Invalid origin',403);
    if((await request.text()).trim()) return bad('Dispatch does not accept event data');
    const recent=await env.DB.prepare('SELECT last_checked,result FROM reminder_state WHERE id = ?').bind('daily-devotional').first();
    if(recent&&Date.now()-recent.last_checked<60000)return json({throttled:true});
    return json(await dispatchReminders(env));
  }
  if(url.pathname!=='/api/reminders/subscription') return bad('Not found',404);
  if(!user) return bad('Sign in to manage notifications',401,'permission_denied');
  if(!['POST','DELETE'].includes(request.method)) return bad('Method not allowed',405);
  if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin) return bad('Invalid origin',403);
  if(Number(request.headers.get('content-length'))>8192) return bad('Subscription too large',413);
  const text=await request.text();if(text.length>8192)return bad('Subscription too large',413);
  let data;try{data=JSON.parse(text);}catch{return bad('Invalid subscription');}
  if(!pushEndpoint(data.endpoint))return bad('Unsupported notification provider');
  if(request.method==='DELETE') {
    const row=await env.DB.prepare('SELECT routine_enabled FROM push_subscriptions WHERE endpoint = ? AND user_id = ?').bind(data.endpoint,user).first();
    if(row?.routine_enabled){await env.DB.prepare('UPDATE push_subscriptions SET daily_event = 0 WHERE endpoint = ? AND user_id = ?').bind(data.endpoint,user).run();return json({ok:true,keepDevice:true});}
    await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?').bind(data.endpoint,user).run();
  }
  else {
    if(!env.PUSH_VAPID_JWK||env.PUSH_SCHEDULER_READY!=='true')return bad('Background reminders are being set up. Please try again later.',503,'unavailable');
    const existing=await env.DB.prepare('SELECT user_id FROM push_subscriptions WHERE endpoint = ?').bind(data.endpoint).first();
    if(existing&&existing.user_id!==user)return bad('This device is linked to another sign-in.',409);
    await env.DB.prepare("INSERT INTO push_subscriptions(endpoint,user_id,last_sent,daily_event) VALUES(?,?,'',1) ON CONFLICT(endpoint) DO UPDATE SET daily_event=1").bind(data.endpoint,user).run();
  }
  return json({ok:true});
}
