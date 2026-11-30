(function(root){
'use strict';
const types={bible:{title:'Bible reading',time:'07:00',url:'#bible'},devotion:{title:'Devotion',time:'06:30',url:'#kneeling-devotional'},lesson:{title:'Lesson reading',time:'19:00',url:'#lessons'},prayer:{title:'Prayer time',time:'21:00',url:'#kneeling-prayer'}};
function timezone(v){try{if(typeof v==='string'&&v.length<81){new Intl.DateTimeFormat('en',{timeZone:v});return v;}}catch{}return Intl.DateTimeFormat().resolvedOptions().timeZone||'Africa/Kampala';}
function normalize(raw={}) {
 const out={timezone:timezone(raw?.timezone),angel:raw?.angel!==false,items:{},done:{}};
 for(const [id,t] of Object.entries(types)){const r=raw?.items?.[id]||{};out.items[id]={enabled:r.enabled===true,time:/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time||'')?r.time:t.time,days:Array.isArray(r.days)&&r.days.length?r.days.filter(d=>Number.isInteger(d)&&d>=0&&d<7):[0,1,2,3,4,5,6]};}
 if(raw?.done&&typeof raw.done==='object')for(const [key,value] of Object.entries(raw.done).slice(-4000))if(/^\d{4}-\d{2}-\d{2}:(bible|devotion|lesson|prayer)$/.test(key)&&value===true)out.done[key]=true;
 return out;
}
function clock(zone,now=Date.now()) {
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)).map(x=>[x.type,x.value]));
 const day=`${p.year}-${p.month}-${p.day}`;return {day,minutes:+p.hour*60+ +p.minute,weekday:new Date(day+'T12:00:00Z').getUTCDay()};
}
function due(state,now=Date.now()){const c=clock(state.timezone,now);return Object.entries(state.items).filter(([id,r])=>{const [h,m]=r.time.split(':').map(Number),age=c.minutes-h*60-m;return r.enabled&&r.days.includes(c.weekday)&&age>=0&&age<60&&!state.done[c.day+':'+id];}).map(([id])=>id);}
function rewards(state,now=Date.now()) {
 const c=clock(state.timezone,now),keys=Object.keys(state.done).filter(k=>state.done[k]),days=new Set(keys.map(k=>k.slice(0,10)));let streak=0;
 let cursor=Date.parse(c.day+'T12:00:00Z');if(!days.has(c.day))cursor-=86400000;
 while(days.has(new Date(cursor).toISOString().slice(0,10))){streak++;cursor-=86400000;}
 return {points:keys.length*10,streak,today:Object.keys(types).filter(id=>state.done[c.day+':'+id]).length,badges:[keys.length>0?'First step':null,streak>=3?'3-day rhythm':null,streak>=7?'7-day rhythm':null,keys.length>=30?'30 moments':null].filter(Boolean)};
}
const api={types,normalize,clock,due,rewards};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RhythmData=api;
})(typeof window==='undefined'?globalThis:window);
