const routineKinds={bible:{title:'Bible reading',url:'#bible'},devotion:{title:'Devotion',url:'#kneeling-devotional'},lesson:{title:'Lesson reading',url:'#lessons'},prayer:{title:'Prayer time',url:'#kneeling-prayer'}};
function validateRoutineSettings(s) {
 if(!s||typeof s.timezone!=='string'||s.timezone.length>80||!s.items||typeof s.items!=='object')return null;
 try{new Intl.DateTimeFormat('en',{timeZone:s.timezone});}catch{return null;}
 const items={};
 for(const id of Object.keys(routineKinds)) {
  const r=s.items[id];if(!r||typeof r.enabled!=='boolean'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time||'')||!Array.isArray(r.days)||r.days.length>7||r.days.some(d=>!Number.isInteger(d)||d<0||d>6)||r.enabled&&!r.days.length)return null;
  items[id]={enabled:r.enabled,time:r.time,days:[...new Set(r.days)].sort()};
 }
 return {timezone:s.timezone,items};
}
function localRoutineClock(timezone,now) {
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)).map(x=>[x.type,x.value]));
 const day=`${p.year}-${p.month}-${p.day}`;
 return {day,weekday:new Date(day+'T12:00:00Z').getUTCDay(),minutes:Number(p.hour)*60+Number(p.minute)};
}
function dueRoutines(settings,now) {
 const s=validateRoutineSettings(settings);if(!s)return [];
 const c=localRoutineClock(s.timezone,now);
 return Object.entries(s.items).filter(([,r])=>{const [h,m]=r.time.split(':').map(Number),elapsed=c.minutes-h*60-m;return r.enabled&&r.days.includes(c.weekday)&&elapsed>=0&&elapsed<60;}).map(([id])=>({id,day:c.day}));
}
async function dispatchRoutines(env,now=Date.now(),send=fetch) {
 if(env.COMPANION_SCHEDULER_READY!=='true')return {ready:false,sent:0,failed:0};
 // A fixed-size page and claims make overlapping public clock ticks harmless.
 const cursorState=await env.DB.prepare('SELECT result FROM reminder_state WHERE id = ?').bind('routine-cursor').first();
 let cursor='';try{cursor=JSON.parse(cursorState?.result||'{}').cursor||'';}catch{}
 const page=after=>env.DB.prepare('SELECT p.endpoint,p.p256dh,p.auth,r.settings FROM push_subscriptions p JOIN personal_routines r ON r.user_id = p.user_id WHERE p.routine_enabled = 1 AND p.p256dh IS NOT NULL AND p.endpoint > ? ORDER BY p.endpoint LIMIT 250').bind(after).all();
 let rows=(await page(cursor)).results;if(!rows.length&&cursor)rows=(await page('')).results;
 let sent=0,failed=0;
 for(const row of rows)for(const due of dueRoutines(JSON.parse(row.settings),now)) {
  const claim=await env.DB.prepare('INSERT INTO routine_deliveries(endpoint,kind,day,claim_until,sent) VALUES(?,?,?,?,0) ON CONFLICT(endpoint,kind,day) DO UPDATE SET claim_until=excluded.claim_until WHERE routine_deliveries.sent = 0 AND routine_deliveries.claim_until < ?').bind(row.endpoint,due.id,due.day,now+120000,now).run();
  if(!(claim.meta?.changes??claim.changes))continue;
  try {
   const r=await pushSend(row.endpoint,env,send,{keys:{p256dh:row.p256dh,auth:row.auth},message:{title:routineKinds[due.id].title+' · BU Church',body:'Your little angel has a gentle reminder. Take a moment with God.',type:due.id,url:'#rhythm-'+due.id}});
   if(r.status===404||r.status===410){await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(row.endpoint).run();continue;}
   else if(!r.ok)throw Error('Push not accepted');
   await env.DB.prepare('UPDATE routine_deliveries SET sent = 1,claim_until = 0 WHERE endpoint = ? AND kind = ? AND day = ?').bind(row.endpoint,due.id,due.day).run();sent++;
  }catch{await env.DB.prepare('UPDATE routine_deliveries SET claim_until = 0 WHERE endpoint = ? AND kind = ? AND day = ?').bind(row.endpoint,due.id,due.day).run();failed++;}
 }
 await env.DB.prepare("INSERT INTO reminder_state(id,last_checked,result) VALUES('routine-cursor',?,?) ON CONFLICT(id) DO UPDATE SET last_checked=excluded.last_checked,result=excluded.result").bind(now,JSON.stringify({cursor:rows.length===250?rows.at(-1).endpoint:''})).run();
 const cutoff=new Date(now-60*86400000).toISOString().slice(0,10);
 await env.DB.prepare('DELETE FROM routine_deliveries WHERE rowid IN (SELECT rowid FROM routine_deliveries WHERE day < ? LIMIT 500)').bind(cutoff).run();
 return {ready:true,sent,failed};
}
async function routinesApi(request,env,url) {
 const user=request.headers.get('oai-authenticated-user-id'),route=url.pathname,method=request.method;
 if(route==='/api/routines/dispatch') {
  if(method!=='POST')return bad('Method not allowed',405);
  if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return bad('Invalid origin',403);
  if((await request.text()).trim())return bad('Clock ticks do not accept settings');
  const row=await env.DB.prepare('SELECT last_checked FROM reminder_state WHERE id = ?').bind('personal-routines').first();
  if(row&&Date.now()-row.last_checked<60000)return json({throttled:true});
  // Atomically claim the global minute to keep concurrent scheduler calls bounded.
  const now=Date.now(),claim=await env.DB.prepare("INSERT INTO reminder_state(id,last_checked,result) VALUES('personal-routines',?,'{}') ON CONFLICT(id) DO UPDATE SET last_checked=excluded.last_checked WHERE reminder_state.last_checked < ?").bind(now,now-60000).run();
  if(!(claim.meta?.changes??claim.changes))return json({throttled:true});
  const result=await dispatchRoutines(env,now);await env.DB.prepare('UPDATE reminder_state SET result = ? WHERE id = ?').bind(JSON.stringify(result),'personal-routines').run();return json(result);
 }
 if(!user)return bad('Sign in to save personal reminders.',401,'permission_denied');
 if(route==='/api/routines'&&method==='GET') {
  const r=await env.DB.prepare('SELECT settings FROM personal_routines WHERE user_id = ?').bind(user).first();
  return json({settings:r?JSON.parse(r.settings):null,ready:env.COMPANION_SCHEDULER_READY==='true'});
 }
 if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return bad('Invalid origin',403);
 if(!['PUT','POST','DELETE'].includes(method))return bad('Method not allowed',405);
 const text=await request.text();if(text.length>8000)return bad('Settings too large',413);let body;try{body=JSON.parse(text);}catch{return bad('Invalid JSON');}
 if(route==='/api/routines'&&method==='PUT') {
  const settings=validateRoutineSettings(body);if(!settings)return bad('Choose a valid timezone, time and days.');
  await env.DB.prepare('INSERT INTO personal_routines(user_id,settings,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET settings=excluded.settings,updated_at=excluded.updated_at').bind(user,JSON.stringify(settings),Date.now()).run();return json({ok:true});
 }
 if(route!=='/api/routines/device'||!['POST','DELETE'].includes(method))return bad('Not found',404);
 if(!pushEndpoint(body.endpoint))return bad('Unsupported notification provider');
 const existing=await env.DB.prepare('SELECT user_id,daily_event FROM push_subscriptions WHERE endpoint = ?').bind(body.endpoint).first();
 if(existing&&existing.user_id!==user)return bad('This device is linked to another sign-in. Reset its notification subscription first.',409);
 if(method==='DELETE') {
  if(existing?.daily_event){await env.DB.prepare('UPDATE push_subscriptions SET routine_enabled = 0 WHERE endpoint = ? AND user_id = ?').bind(body.endpoint,user).run();return json({ok:true,keepDevice:true});}
  await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?').bind(body.endpoint,user).run();return json({ok:true,keepDevice:false});
 }
 if(!env.PUSH_VAPID_JWK||env.COMPANION_SCHEDULER_READY!=='true')return bad('Background reminders are still being set up.',503);
 try{if(!body.keys||unb64(body.keys.auth).length!==16||unb64(body.keys.p256dh).length!==65)throw Error();await crypto.subtle.importKey('raw',unb64(body.keys.p256dh),{name:'ECDH',namedCurve:'P-256'},false,[]);}catch{return bad('Invalid device subscription keys');}
 await env.DB.prepare("INSERT INTO push_subscriptions(endpoint,user_id,last_sent,p256dh,auth,daily_event,routine_enabled) VALUES(?,?,'',?,?,0,1) ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh,auth=excluded.auth,routine_enabled=1").bind(body.endpoint,user,body.keys.p256dh,body.keys.auth).run();return json({ok:true});
}
