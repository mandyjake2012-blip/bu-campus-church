const usageSections=['home','bible','hymns','lessons','kneeling','library','kids','community','events'];
const usageUuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function usageTarget(t){return t===''||/^(?:bible:[0-9]{1,2}|hymn:(?:[A-Z0-9]+-)?[1-9][0-9]{0,3}[AB]?|lesson:\d{4}-Q[1-4]:\d{1,2}|book:(?:stc|doa|tgc|pp|pk|aa)|story:[0-5]|guide:\d{1,2}|download:(?:bible|books|quarters|quarter:\d{4}-Q[1-4]))$/.test(t);}
function usageEvent(e,now){
 if(!e||!usageUuid.test(e.id)||!usageUuid.test(e.session)||!Number.isSafeInteger(e.at)||e.at<now-7*86400000||e.at>now+300000||!['view','engagement','audio','download'].includes(e.kind)||!usageSections.includes(e.section)||typeof e.target!=='string'||!usageTarget(e.target))return null;
 if(!Number.isInteger(e.seconds)||e.seconds<0||e.seconds>60||e.kind!=='engagement'&&e.seconds!==0)return null;
 return {id:e.id,session:e.session,at:Math.min(e.at,now),kind:e.kind,section:e.section,target:e.target,seconds:e.seconds};
}
async function usageApi(request,env,url){
 if(url.pathname==='/api/usage'&&request.method==='POST'){
  if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return bad('Invalid origin',403);
  if(editor(request,env))return json({ok:true,ignored:true});
  if(Number(request.headers.get('content-length'))>24000)return bad('Batch too large',413);
  const text=await request.text();if(text.length>24000)return bad('Batch too large',413);
  let body;try{body=JSON.parse(text);}catch{return bad('Invalid JSON');}
  if(!body||!usageUuid.test(body.visitor)||!Array.isArray(body.events)||!body.events.length||body.events.length>40)return bad('Invalid anonymous activity batch');
  const now=Date.now(),events=body.events.map(e=>usageEvent(e,now));if(events.some(e=>!e))return bad('Only anonymous content activity is accepted');
  const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM usage_events WHERE visitor = ? AND at >= ?').bind(body.visitor,now-86400000).first();
  if(count.n>=3000)return bad('Daily activity limit reached',429);
  const queries=events.map(e=>env.DB.prepare('INSERT OR IGNORE INTO usage_events(id,visitor,session,at,kind,section,target,seconds) VALUES(?,?,?,?,?,?,?,?)').bind(e.id,body.visitor,e.session,e.at,e.kind,e.section,e.target,e.seconds));
  await env.DB.batch(queries);
  await env.DB.prepare('DELETE FROM usage_events WHERE rowid IN (SELECT rowid FROM usage_events WHERE at < ? LIMIT 1000)').bind(now-90*86400000).run();
  return json({ok:true});
 }
 if(url.pathname!=='/api/usage/report'||request.method!=='GET')return bad('Not found',404);
 if(!editor(request,env))return bad('Church admin access required',403,'permission_denied');
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kampala',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const endDate=url.searchParams.get('to')||today,beginDate=url.searchParams.get('from')||new Date(Date.parse(endDate+'T12:00:00Z')-29*86400000).toISOString().slice(0,10);
 if(![beginDate,endDate].every(s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))))return bad('Choose valid dates');
 const start=Date.parse(beginDate+'T00:00:00+03:00'),end=Date.parse(endDate+'T00:00:00+03:00')+86400000;
 if(start>=end||end-start>90*86400000||end>Date.now()+86400000||start<Date.now()-91*86400000)return bad('Choose a range within the last 90 days');
 const scalar=async(sql,...args)=>(await env.DB.prepare(sql).bind(...args).first()).n;
 const all=async(sql,...args)=>(await env.DB.prepare(sql).bind(...args).all()).results;
 const active=days=>scalar('SELECT COUNT(DISTINCT visitor) AS n FROM usage_events WHERE at >= ? AND at < ?',end-days*86400000,end);
 const [daily,weekly,monthly,visitors,sessions,views,seconds,audio,downloads,newVisitors,sections,content,trend]=await Promise.all([
  active(1),active(7),active(30),scalar('SELECT COUNT(DISTINCT visitor) AS n FROM usage_events WHERE at >= ? AND at < ?',start,end),
  scalar('SELECT COUNT(DISTINCT session) AS n FROM usage_events WHERE kind = ? AND at >= ? AND at < ?','view',start,end),
  scalar('SELECT COUNT(*) AS n FROM usage_events WHERE kind = ? AND at >= ? AND at < ?','view',start,end),
  scalar('SELECT COALESCE(SUM(seconds),0) AS n FROM usage_events WHERE at >= ? AND at < ?',start,end),
  scalar('SELECT COUNT(*) AS n FROM usage_events WHERE kind = ? AND at >= ? AND at < ?','audio',start,end),
  scalar('SELECT COUNT(*) AS n FROM usage_events WHERE kind = ? AND at >= ? AND at < ?','download',start,end),
  scalar('SELECT COUNT(*) AS n FROM (SELECT visitor,MIN(at) AS first_seen FROM usage_events GROUP BY visitor HAVING first_seen >= ? AND first_seen < ?)',start,end),
  all("SELECT section,COUNT(*) AS views,COUNT(DISTINCT visitor) AS users FROM usage_events WHERE kind = 'view' AND at >= ? AND at < ? GROUP BY section ORDER BY views DESC",start,end),
  all("SELECT target,section,COUNT(*) AS views FROM usage_events WHERE kind = 'view' AND target != '' AND at >= ? AND at < ? GROUP BY target,section ORDER BY views DESC LIMIT 20",start,end),
  all("SELECT date(at/1000,'unixepoch','+3 hours') AS day,COUNT(DISTINCT visitor) AS users FROM usage_events WHERE at >= ? AND at < ? GROUP BY day ORDER BY day",start,end)
 ]);
 return json({from:beginDate,to:endDate,timezone:'Africa/Kampala',daily,weekly,monthly,visitors,sessions,views,seconds,audio,downloads,newVisitors,returningVisitors:Math.max(0,visitors-newVisitors),sections,content,trend});
}
