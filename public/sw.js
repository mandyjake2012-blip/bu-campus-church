'use strict';
importScripts('offline-reading-store.js');
const CACHE = 'bukcc-v21-060febf223395b84';
const SHELL = ['./build-info.js','./usage.js','./app-updates.js','./app-insights.css','./kids-stories-data.js','./kids-stories.css','./luganda-hymnal-data.js','./bridge-hymnal-data.js','./bridge-hymnal.css','./hymn-audio-data.js','./hymn-audio.js','./hymn-audio.css','./community.js','./community.css','./offline-reading-store.js', './offline-reading.js', './rhythm.js', './rhythm-data.js', './private-prayers.js', './rhythm.css', './companion-visuals.css', './sabbath-walker.svg', './angel-scene.js', './assets/angel-notification.svg', './vendor/three.module.min.js', './vendor/three.core.min.js', './assets/adventist-symbol.svg', './install.js', './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/icons/maskable-512.png', './assets/icons/apple-touch-icon.png', './library.css', './library-catalog.js',  './', './index.html', './app.js', './kneeling.js', './kneeling-data.js', './kneeling.css', './light-theme.css', './unslop.css', './content.js', './personal-data.js', './hymn-catalog.js', './hymnals-data.js', './enhancements.css', './mobile-design.css', './books.json', './manifest.webmanifest', './icon.svg', './assets/covers/hymnal.webp', './assets/covers/bible.webp', './assets/covers/quarterly-2026-q4.webp', './assets/banners/children.webp', './assets/banners/study-guide.webp', './assets/banners/ellen-white.webp'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL))));
self.addEventListener('message',event=>{if(event.data?.type==='ACTIVATE_UPDATE')self.skipWaiting();});
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keep=await OfflineReadingStore.migrateBible(caches,self.location.origin);
  for (const key of await caches.keys()) if (key.startsWith('bukcc-v') && key !== CACHE && !keep.has(key)) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if(url.pathname.startsWith('/api/')) {
    if(OfflineReadingStore.descriptor(event.request,self.location.origin))event.respondWith(OfflineReadingStore.read(event.request,{origin:self.location.origin,storage:caches}));
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(event.request);
    const bible=/\/bible\/\d{2}\.json$/.test(url.pathname);
    const bibleCache=bible?await caches.open(OfflineReadingStore.BIBLE_CACHE):null;
    if(bible){const saved=await bibleCache.match(event.request);if(saved)return saved;if(cached){await bibleCache.put(event.request,cached.clone());return cached;}}
    if(cached)return cached;
    try {
      const response = await fetch(event.request);
      if (response.ok) await (bibleCache||cache).put(event.request, response.clone());
      return response;
    } catch (e) {
      if (cached) return cached;
      if (event.request.mode === 'navigate') return await cache.match('./index.html');
      return Response.error();
    }
  })());
});
self.addEventListener('push',event=>{
 let notice={};try{notice=event.data?event.data.json():{};}catch{}
 if(notice.type==='update'){event.waitUntil(self.registration.showNotification('BU Church update',{body:String(notice.body||'A new app version is ready.').slice(0,180),icon:'assets/icons/icon-192.png',badge:'assets/icons/icon-192.png',tag:'bukcc-update',data:{hash:'#updates'}}));return;}
 const type=['bible','devotion','lesson','prayer'].includes(notice.type)?notice.type:null;
 const hash=type?'#rhythm-'+type:'#kneeling-devotional';
 event.waitUntil(self.registration.showNotification(type?String(notice.title).slice(0,100):'Kneeling Hearts · Daily Devotional',{
 body:type?'Your little angel has a gentle reminder. Take a moment with God.':'Take a moment for Scripture, prayer and today’s affirmation. Open the Daily Devotional event for the latest details.',
 icon:type?'assets/angel-notification.svg':'icon.svg',badge:'assets/icons/icon-192.png',tag:type?'rhythm-'+type:'kneeling-daily-devotional',data:{hash}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const raw=event.notification.data?.hash,hash=(raw==='#updates'||/^#rhythm-(bible|devotion|lesson|prayer)$/.test(raw||''))?raw:'#kneeling-devotional';
  const url=new URL('./'+hash,self.registration.scope).href;
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const tab of tabs)if(new URL(tab.url).origin===self.location.origin){await tab.navigate(url);return tab.focus();}
  return self.clients.openWindow(url);
 })());
});

