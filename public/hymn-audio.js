(function(root){
'use strict';
const CACHE='bukcc-hymn-audio-v1';let current=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function recording(h){return (h.book||'SDAH')==='SDAH'?root.HYMN_AUDIO?.hymns[String(h.n)]:null;}
function prepareHymn(h){return h&&(h.book||'SDAH')==='SDAH'&&h.n===192&&/all\s+that\s+thrills/i.test(h.t)?{...h,t:'O Shepherd Divine',v:[],r:'',refrains:[],author:'',key:'',textPending:true}:h;}
function source(item){return `https://raw.githubusercontent.com/cevr/sda-hymns/${root.HYMN_AUDIO.commit}/${item.path.split('/').map(encodeURIComponent).join('/')}`;}
function controls(h){const item=recording(h);if(!item)return '';return `<section class="g card col hymn-audio" data-hymn-audio="${h.n}"><h2>Listen to this hymn</h2><audio controls preload="none" aria-label="Recording of ${esc(h.t)}"></audio><label>Playback speed<select class="ain g" data-audio-speed><option value="0.75">Slower · 75%</option><option value="1" selected>Normal · 100%</option><option value="1.25">Faster · 125%</option></select></label><div class="row"><button class="btn gl" data-audio-save>Save audio offline</button><button class="btn gl" data-audio-remove hidden>Remove offline audio</button><span class="mute sm">${(item.bytes/1048576).toFixed(1)} MB</span></div><p class="mute sm" role="status" data-audio-status>Checking offline audio…</p><p class="mute xs">Recordings from <a href="https://github.com/cevr/sda-hymns/tree/main/mp3" target="_blank" rel="noopener noreferrer">cevr/sda-hymns</a> · original source: sdahymnals.com</p></section>`;}
async function saved(item,storage=root.caches){try{return await (await storage.open(CACHE)).match(source(item));}catch{return null;}}
async function download(item,{storage=root.caches,fetcher=fetch,onProgress=()=>{}}={}){
 if(!storage)throw Error('Offline storage is unavailable in this browser.');
 const response=await fetcher(source(item),{mode:'cors',cache:'no-store'});if(response.status!==200)throw Error('Could not download the complete recording. Reconnect and retry.');
 let blob;if(response.body?.getReader){const reader=response.body.getReader(),chunks=[];let length=0;while(true){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>item.bytes||length>30*1048576){await reader.cancel();throw Error('The recording download was incomplete. Please retry.');}chunks.push(value);onProgress(Math.min(99,Math.floor(length/item.bytes*100)));}blob=new Blob(chunks,{type:'audio/mpeg'});}else blob=await response.blob();
 if(blob.size!==item.bytes)throw Error('The recording download was incomplete. Please retry.');
 await (await storage.open(CACHE)).put(source(item),new Response(blob,{headers:{'Content-Type':'audio/mpeg'}}));onProgress(100);return blob;
}
function stop(){if(current){current.dispose();current=null;}}
async function bind(rootEl=document){const el=rootEl.querySelector('[data-hymn-audio]');if(!el)return;const item=root.HYMN_AUDIO.hymns[el.dataset.hymnAudio],url=source(item),audio=el.querySelector('audio'),status=el.querySelector('[data-audio-status]'),save=el.querySelector('[data-audio-save]'),remove=el.querySelector('[data-audio-remove]');let blobUrl=null,local=false,disposed=false;
 const tell=s=>{if(!disposed)status.textContent=s;};
 const useBlob=blob=>{if(disposed)return;if(blobUrl)root.URL.revokeObjectURL(blobUrl);blobUrl=root.URL.createObjectURL(blob);audio.src=blobUrl;};
 const markSaved=()=>{local=true;remove.hidden=false;save.textContent='Audio saved offline';save.disabled=true;tell('Available offline on this device.');};
 current={el,dispose(){disposed=true;audio.pause();audio.removeAttribute('src');audio.load();if(blobUrl)root.URL.revokeObjectURL(blobUrl);}};
 audio.addEventListener('play',()=>{el.dataset.audioActive='true';if(!el.dataset.usagePlayed){el.dataset.usagePlayed='true';root.UsageStats?.action('audio','hymn:'+el.dataset.hymnAudio,'hymns');}});audio.addEventListener('pause',()=>{el.dataset.audioActive='false';});audio.addEventListener('ended',()=>{el.dataset.audioActive='false';});audio.addEventListener('error',()=>tell(local?'This saved recording could not play. Remove it and save it again while connected.':'Could not load the recording. Check your connection and try Play again.'));
 el.querySelector('[data-audio-speed]').onchange=e=>{audio.playbackRate=Number(e.target.value);};
 save.onclick=async()=>{save.disabled=true;remove.disabled=true;try{if(!root.isSecureContext)throw Error('Offline saving needs HTTPS or localhost.');try{await navigator.storage?.persist?.();}catch{}const blob=await download(item,{onProgress:n=>tell(`Saving audio… ${n}%`)});if(disposed)return;if(audio.paused)useBlob(blob);markSaved();root.UsageStats?.action('download','hymn:'+el.dataset.hymnAudio,'hymns');}catch(e){tell(e.name==='QuotaExceededError'?'Device storage is full. Free space and retry.':e.message==='Failed to fetch'?'Download interrupted. Reconnect and retry.':e.message);if(!disposed){save.textContent='Retry audio download';save.disabled=false;}}finally{if(!disposed)remove.disabled=false;}};
 remove.onclick=async()=>{remove.disabled=true;try{await (await root.caches.open(CACHE)).delete(url);if(disposed)return;local=false;remove.hidden=true;save.disabled=false;save.textContent='Save audio offline';if(audio.paused){if(blobUrl){root.URL.revokeObjectURL(blobUrl);blobUrl=null;}audio.src=url;}tell('Offline copy removed. Connect to play or save it again.');}catch{tell('Could not remove the offline copy. Please retry.');}finally{if(!disposed)remove.disabled=false;}};
 try{const copy=await saved(item);if(disposed)return;if(copy){useBlob(await copy.blob());markSaved();}else{audio.src=url;tell('Ready to play online. Save this recording once to listen offline.');}}catch{if(!disposed){audio.src=url;tell('Ready to play online.');}}
}
root.HymnAudio={CACHE,controls,bind,stop,recording,prepareHymn,source,saved,download};
})(globalThis);
