(function(root){
'use strict';
const KEY='bukcc-usage',PREF='bukcc-usage-sharing',SECTIONS={home:'Home',bible:'Bible',hymns:'Hymns',lessons:'Lessons',kneeling:'Kneeling Hearts',library:'Library',kids:'Kids’ Mode',community:'Church updates',events:'Events'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let context={},lastRoute='',current=null,lastActivity=Date.now(),lastBeat=Date.now(),sending=false,memory=null,session=null;
function profile(hash){
 const h=String(hash||'home').replace(/^#/,'');let m;
 if((m=h.match(/^bible-(\d+)-\d+(?:-\d+)?$/)))return {section:'bible',target:'bible:'+m[1]};
 if((m=h.match(/^hymn-((?:[A-Z0-9]+-)?\d+[AB]?)$/)))return {section:'hymns',target:'hymn:'+m[1]};
 if((m=h.match(/^ssx-(\d{4}-Q[1-4])-(\d+)-[0-8]$/)))return {section:'lessons',target:`lesson:${m[1]}:${Number(m[2])}`};
 if((m=h.match(/^ssday-(\d+)-[0-8]$/)))return {section:'lessons',target:`lesson:2026-Q4:${Number(m[1])}`};
 if((m=h.match(/^egw-(stc|doa|tgc|pp|pk|aa)(?:-(?:front|\d{2}))?$/)))return {section:'library',target:'book:'+m[1]};
 if((m=h.match(/^(?:kstory|story)-([0-5])$/)))return {section:'kids',target:'story:'+m[1]};
 if((m=h.match(/^guide-(\d+)$/)))return {section:'lessons',target:'guide:'+m[1]};
 if(/^kneeling(?:-(?:devotional|affirmation|verses))?$/.test(h)||h==='devotion')return {section:'kneeling',target:''};
 if(/^community(?:-pictorials|-album-[a-f0-9-]{36})?$/.test(h))return {section:'community',target:''};
 if(['home','bible','hymns','lessons','library','kids','events'].includes(h))return {section:h,target:''};
 if(/^ssq-\d{4}-Q[1-4]$/.test(h))return {section:'lessons',target:''};
 return null;
}
function enabled(){try{return localStorage.getItem(PREF)!=='off';}catch{return false;}}
function state(){if(memory)return memory;try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s?.visitor&&Array.isArray(s.events))return memory=s;}catch{}return memory={visitor:crypto.randomUUID(),events:[]};}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state()));}catch{}}
function sessionId(){try{const old=JSON.parse(sessionStorage.getItem(KEY)||'null');if(old&&Date.now()-old.at<1800000)session=old.id;else session=null;session||=crypto.randomUUID();sessionStorage.setItem(KEY,JSON.stringify({id:session,at:Date.now()}));}catch{session||=crypto.randomUUID();}return session;}
function record(kind,p=current,seconds=0){if(!enabled()||context.admin?.()||!p)return;const s=state();s.events=s.events.filter(e=>e.at>Date.now()-7*86400000).slice(-399);s.events.push({id:crypto.randomUUID(),session:sessionId(),at:Date.now(),kind,section:p.section,target:p.target,seconds});save();}
async function flush(){if(sending||!enabled()||context.admin?.()||!navigator.onLine)return;const s=state();if(!s.events.length)return;sending=true;const batch=s.events.slice(0,40);try{const r=await fetch('/api/usage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({visitor:s.visitor,events:batch}),keepalive:true});if(r.ok||r.status===400){const ids=new Set(batch.map(e=>e.id));s.events=s.events.filter(e=>!ids.has(e.id));save();}}catch{}finally{sending=false;}}
function beat(){const now=Date.now(),seconds=Math.min(60,Math.floor((now-lastBeat)/1000));lastBeat=now;if(document.visibilityState==='visible'&&now-lastActivity<120000&&seconds>=5)record('engagement',current,seconds);}
function route(hash){if(hash===lastRoute)return;beat();lastRoute=hash;current=profile(hash);lastActivity=lastBeat=Date.now();record('view');flush();}
function action(kind,target,section){if(!['audio','download'].includes(kind))return;record(kind,{target,section});flush();}
function settings(){return `<section class="g card col" style="gap:12px"><h2>Anonymous app usage</h2><p class="sm">Help the church understand which sections people use. We count a random device ID, content opens, active time, audio plays and downloads. We don’t collect names, searches, prayer requests, notes or answers. Records are kept for up to 90 days.</p><label class="row"><input type="checkbox" id="usage-sharing" ${enabled()?'checked':''}> Share anonymous usage</label><p class="mute sm">Offline activity waits on this device and syncs when connected. Device counts are estimates, not named people.</p></section>`;}
function bindSettings(){const box=document.getElementById('usage-sharing');if(box)box.onchange=()=>{localStorage.setItem(PREF,box.checked?'on':'off');if(!box.checked){localStorage.removeItem(KEY);memory=null;}else{record('view');flush();}};}
function adminView(){return `<form id="usage-range" class="g card col" style="gap:12px"><div class="row"><label class="col sp">From<input class="ain g" type="date" id="usage-from" required></label><label class="col sp">To<input class="ain g" type="date" id="usage-to" required></label></div><div class="row"><button type="button" class="chip" data-usage-days="7">7 days</button><button type="button" class="chip" data-usage-days="30">30 days</button><button type="button" class="chip" data-usage-days="90">90 days</button><button class="btn" type="submit">Show usage</button></div></form><p class="mute sm">Anonymous device estimates, excluding the signed-in admin. Dates use Kampala time. New and returning counts use the retained 90-day history. Active time is an estimate while the app is visible and in use.</p><div id="usage-report" role="status">Loading app usage…</div>`;}
const number=n=>Number(n||0).toLocaleString();
function table(title,rows){return `<section class="g card col"><h2>${title}</h2>${rows.length?`<table class="usage-table"><thead><tr><th scope="col">Content</th><th scope="col">Opens</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.label)}</td><td>${number(r.views)}</td></tr>`).join('')}</tbody></table>`:'<p class="mute sm">No activity recorded in this period yet.</p>'}</section>`;}
async function afterAdmin(){
 const form=document.getElementById('usage-range'),out=document.getElementById('usage-report');if(!form)return;
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Kampala',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const range=days=>{form.querySelector('#usage-to').value=today;form.querySelector('#usage-from').value=new Date(Date.parse(today+'T12:00:00Z')-(days-1)*86400000).toISOString().slice(0,10);};range(30);
 let run=0;
 const load=async()=>{const ticket=++run;out.textContent='Loading app usage…';try{const q=new URLSearchParams({from:form.querySelector('#usage-from').value,to:form.querySelector('#usage-to').value}),r=await fetch('/api/usage/report?'+q,{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.message||'Could not load usage');if(!out.isConnected||ticket!==run)return;
 const cards=[['Daily active devices',d.daily],['Weekly active devices',d.weekly],['Monthly active devices',d.monthly],['Devices in selected period',d.visitors],['New devices',d.newVisitors],['Returning devices',d.returningVisitors],['Sessions',d.sessions],['Content opens',d.views],['Active minutes',Math.round(d.seconds/60)],['Audio plays',d.audio],['Offline downloads',d.downloads]];
 out.innerHTML=`<div class="usage-cards">${cards.map(([l,n])=>`<div class="g card"><strong>${number(n)}</strong><span>${l}</span></div>`).join('')}</div><p class="mute sm">Active counts end on ${esc(d.to)}. Selected period: ${esc(d.from)} to ${esc(d.to)}.</p>`+table('Most used sections',d.sections.map(s=>({...s,label:SECTIONS[s.section]||s.section})))+table('Most opened content',d.content.map(s=>({...s,label:context.title?.(s.target)||s.target})))+`<section class="g card col"><h2>Daily active devices</h2>${d.trend.length?`<table class="usage-table"><thead><tr><th>Date</th><th>Devices</th></tr></thead><tbody>${d.trend.map(t=>`<tr><td>${esc(t.day)}</td><td>${number(t.users)}</td></tr>`).join('')}</tbody></table>`:'<p class="mute sm">Your usage history starts with this release.</p>'}</section>`;
 }catch(e){if(out.isConnected)out.textContent=e.message;}};
 form.onsubmit=e=>{e.preventDefault();load();};form.querySelectorAll('[data-usage-days]').forEach(b=>b.onclick=()=>{range(Number(b.dataset.usageDays));load();});await load();
}
function init(c){context=c;for(const event of ['pointerdown','keydown','scroll'])document.addEventListener(event,()=>{lastActivity=Date.now();},{passive:true});setInterval(()=>{beat();flush();},60000);addEventListener('online',flush);document.addEventListener('visibilitychange',()=>{beat();flush();});}
root.UsageStats={profile,init,route,action,settings,bindSettings,adminView,afterAdmin,flush};
})(window);
