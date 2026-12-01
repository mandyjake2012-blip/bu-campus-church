(function(root){
'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let registration=null,latest=null,installing=false,checking=false,reloading=false;
async function api(path,method='GET',body){const r=await fetch(path,{method,cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const d=await r.json();if(!r.ok)throw Object.assign(Error(d.message||'Could not complete this request'),{status:r.status});return d;}
function notes(r){return `<h2>${esc(r.title||'App update')}</h2><ul>${(r.changes||[]).map(c=>`<li>${esc(c)}</li>`).join('')}</ul>`;}
function banner(force=false){
 if(!latest||latest.id===root.APP_RELEASE?.id)return;
 try{if(!force&&sessionStorage.getItem('bukcc-update-later')===latest.id)return;}catch{}
 let el=document.getElementById('app-update-banner');if(!el){el=document.createElement('aside');el.id='app-update-banner';el.className='update-banner';el.setAttribute('aria-label','App update');el.setAttribute('role','status');document.body.append(el);}
 const ready=!!registration?.waiting;
 el.innerHTML=`<h2>A new update is ${ready?'ready':'downloading'}</h2><p>${ready?'Your reading is safe. Choose when to load the latest version.':'Keep reading while the new version is saved for offline use.'}</p><details><summary>What’s new</summary>${notes(latest)}</details><div class="row"><button class="btn sp" data-update-now ${ready?'':'disabled'}>${ready?'Update now':'Downloading…'}</button><button class="btn gl" data-update-later>Later</button></div><p class="mute sm" data-update-error></p>`;
 el.querySelector('[data-update-later]').onclick=()=>{try{sessionStorage.setItem('bukcc-update-later',latest.id);}catch{}el.remove();};
 el.querySelector('[data-update-now]').onclick=()=>{if(!registration?.waiting)return;installing=true;el.querySelector('[data-update-now]').disabled=true;el.querySelector('[data-update-now]').textContent='Updating…';registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});};
}
function watch(worker){if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='installed')banner();if(worker.state==='redundant'){const out=document.querySelector('[data-update-error]');if(out)out.textContent='The download was interrupted. Reconnect and use Check for updates in Settings.';}});}
async function check(force=false){
 if(checking)return;checking=true;
 try{if(!navigator.onLine)throw Error('You’re offline. Your saved app still works; reconnect to check for updates.');latest=await api('/api/release');if(registration){await registration.update();watch(registration.installing);}banner(force);const out=document.getElementById('update-check-status');if(out)out.textContent=latest.id===root.APP_RELEASE?.id?'You have the latest version.':registration?.waiting?'An update is ready. Choose Update now in the banner.':'Downloading the latest version. Keep this app connected for a moment.';}
 catch(e){const out=document.getElementById('update-check-status');if(out)out.textContent=e.message;}
 finally{checking=false;}
}
async function init(){
 if(!('serviceWorker'in navigator)||!isSecureContext)return;
 try{
  registration=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});
  registration.addEventListener('updatefound',()=>watch(registration.installing));watch(registration.installing);
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(installing&&!reloading){reloading=true;location.reload();}});
  addEventListener('online',()=>check());document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check();});setInterval(()=>{if(document.visibilityState==='visible')check();},15*60000);
  await check(location.hash==='#updates');
 }catch{}
}
function settings(){return `<section class="g card col" style="gap:12px"><h2>App updates</h2><p class="mute sm">Installed version ${esc(root.APP_RELEASE?.id?.slice(0,8)||'loading')} · New versions download while online. Choose when to apply them.</p><button class="btn gl" id="check-app-updates">Check for updates</button><p class="sm" id="update-check-status" role="status"></p><details><summary>What’s new in this version</summary>${notes(root.APP_RELEASE||{})}</details><h3>Update notifications</h3><p class="sm">Get a device notification about future releases, even when the app is closed. This is separate from devotional and reading reminders.</p><button class="btn" id="update-notify-enable">Enable update notifications</button><button class="btn gl" id="update-notify-disable">Turn off update notifications</button><p class="sm" id="update-notify-status" role="status">Checking this device…</p><p class="mute sm">Sign-in and browser notification permission are required. On iPhone or iPad, install on the Home Screen first. Delivery depends on your connection and device settings.</p></section>`;}
async function bind(){
 const button=document.getElementById('check-app-updates'),out=document.getElementById('update-notify-status');if(!button)return;
 button.onclick=()=>check(true);const enable=document.getElementById('update-notify-enable'),disable=document.getElementById('update-notify-disable');
 const signin=()=>{out.innerHTML='<a class="btn gl" href="/signin-with-chatgpt?return_to=%2F%23updates" target="_top">Sign in for update notifications</a>';};
 const message=e=>{if(e.status===401)signin();else out.textContent=e.message;};
 if(!('Notification'in root)||!('PushManager'in root)){enable.disabled=disable.disabled=true;out.textContent='This browser does not support push notifications. Update banners still work.';return;}
 enable.onclick=async()=>{enable.disabled=true;let created=false,sub;try{const me=await api('/api/me');if(!me.signedIn){signin();return;}const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Notifications are blocked. You can still use update banners.');const config=await api('/api/reminders/config');if(!config.publicKey)throw Error('Notifications are unavailable. Try again later.');registration||=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});await navigator.serviceWorker.ready;sub=await registration.pushManager.getSubscription();created=!sub;if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(config.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))});await api('/api/updates/subscription','POST',sub.toJSON());out.textContent='Update notifications are on for future releases on this device.';}catch(e){if(created&&sub)await sub.unsubscribe().catch(()=>{});message(e);}finally{enable.disabled=false;}};
 disable.onclick=async()=>{disable.disabled=true;try{const reg=registration||await navigator.serviceWorker.getRegistration(),sub=reg&&await reg.pushManager.getSubscription();if(sub)await api('/api/updates/subscription','DELETE',{endpoint:sub.endpoint});out.textContent='Update notifications are off. Your other reminders are unchanged.';}catch(e){message(e);}finally{disable.disabled=false;}};
 try{const reg=registration||await navigator.serviceWorker.getRegistration(),sub=reg&&await reg.pushManager.getSubscription();if(!sub){out.textContent='Update notifications are off on this device.';return;}const d=await api('/api/updates/device','POST',{endpoint:sub.endpoint});if(out.isConnected)out.textContent=d.enabled?'Update notifications are on.':'Update notifications are off on this device.';}catch(e){if(out.isConnected)message(e);}
}
root.AppUpdates={init,check,settings,bind};
})(window);
