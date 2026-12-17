/* UNVOX phase 4: cache ONLY public, generic offline files. */
const CACHE='unvox-phase4-public-v1';
const FILES=['/unvox-offline.html','/unvox-live/phase4-offline.css','/unvox-live/phase4-offline.js','/unvox-phase4.webmanifest','/unvox-live/phase4-icon-192.png','/unvox-live/phase4-icon-512.png'];
self.addEventListener('install',event=>{event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(FILES.map(p=>new Request(p,{cache:'reload',credentials:'omit'})));await self.skipWaiting();})());});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('unvox-phase4-public-')&&k!==CACHE)await caches.delete(k);await self.clients.claim();})());});
self.addEventListener('fetch',event=>{const req=event.request,u=new URL(req.url);if(req.method!=='GET'||u.origin!==self.location.origin||req.headers.has('Authorization'))return;
// No caching of API, authenticated pages, uploaded files or user-specific responses.
if(FILES.includes(u.pathname)&&!u.search){event.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(u.pathname)||fetch(req);})());return;}
if(req.mode==='navigate'&&(u.pathname==='/'||u.pathname==='/index.html'))event.respondWith((async()=>{try{const response=await fetch(req);return response;}catch(e){const c=await caches.open(CACHE);return await c.match('/unvox-offline.html')||Response.error();}})());});