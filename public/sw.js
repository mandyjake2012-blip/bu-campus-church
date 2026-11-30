'use strict';
const CACHE = 'bukcc-v11-sda-symbol';
const SHELL = ['./assets/adventist-symbol.svg', './install.js', './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/icons/maskable-512.png', './assets/icons/apple-touch-icon.png', './library.css', './library-catalog.js', './assets/library/stc.webp','./assets/library/doa.webp','./assets/library/tgc.webp','./assets/library/pp.webp','./assets/library/pk.webp','./', './index.html', './app.js', './kneeling.js', './kneeling-data.js', './kneeling.css', './light-theme.css', './unslop.css', './content.js', './personal-data.js', './hymn-catalog.js', './hymnals-data.js', './enhancements.css', './mobile-design.css', './books.json', './manifest.webmanifest', './icon.svg', './assets/covers/hymnal.webp', './assets/covers/bible.webp', './assets/covers/quarterly-2026-q4.webp', './assets/banners/children.webp', './assets/banners/study-guide.webp', './assets/banners/ellen-white.webp'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('bukcc-') && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(event.request);
    if (/\/bible\/\d{2}\.json$/.test(url.pathname) && cached) return cached;
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch (e) {
      if (cached) return cached;
      if (event.request.mode === 'navigate') return await cache.match('./index.html');
      return Response.error();
    }
  })());
});
self.addEventListener('push',event=>{
 event.waitUntil(self.registration.showNotification('Kneeling Hearts · Daily Devotional',{
 body:'Take a moment for Scripture, prayer and today’s affirmation. Open the Daily Devotional event for the latest details.',
 icon:'icon.svg',badge:'icon.svg',tag:'kneeling-daily-devotional',data:{url:new URL('./#kneeling-devotional',self.registration.scope).href}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const url=new URL('./#kneeling-devotional',self.registration.scope).href;
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const tab of tabs)if(new URL(tab.url).origin===self.location.origin){await tab.navigate(url);return tab.focus();}
  return self.clients.openWindow(url);
 })());
});



