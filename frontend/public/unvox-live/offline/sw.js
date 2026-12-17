const NAME='unvox-offline-v5-lifeline-access';
const FILES=["index.html", "offline.css", "offline.js",'lifeline.js','lifeline.css', "audio/en-1.mp3", "audio/en-2.mp3", "audio/en-3.mp3", "audio/en-4.mp3", "audio/en-5.mp3", "audio/en-6.mp3", "audio/bn-1.mp3", "audio/bn-2.mp3", "audio/bn-3.mp3", "audio/bn-4.mp3", "audio/bn-5.mp3", "audio/bn-6.mp3", "audio/hi-1.mp3", "audio/hi-2.mp3", "audio/hi-3.mp3", "audio/hi-4.mp3", "audio/hi-5.mp3", "audio/hi-6.mp3"].map(x=>new URL(x,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(NAME);await c.addAll(FILES);await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{await Promise.all((await caches.keys()).filter(k=>k.startsWith('unvox-offline-')&&k!==NAME).map(k=>caches.delete(k)));await self.clients.claim()})()));
async function cached(request,url){
 const c=await caches.open(NAME),r=await c.match(url);
 if(!r)return fetch(request);
 // Audio clients may request byte ranges; return them from the cached full MP3.
 const range=request.headers.get('range');
 if(!range||!url.endsWith('.mp3'))return r;
 const bytes=await r.arrayBuffer(),length=bytes.byteLength,m=/^bytes=(\d*)-(\d*)$/.exec(range);
 if(!m||(!m[1]&&!m[2]))return r;
 const start=m[1]?Number(m[1]):Math.max(0,length-Number(m[2]));
 const end=m[1]&&m[2]?Math.min(Number(m[2]),length-1):length-1;
 if(start>=length||start>end)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${length}`}});
 return new Response(bytes.slice(start,end+1),{status:206,headers:{'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Content-Range':`bytes ${start}-${end}/${length}`}});
}
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url);if(u.origin!==location.origin)return;const url=u.href;
 if(e.request.mode==='navigate'&&(url===self.registration.scope||url===FILES[0])){e.respondWith(cached(e.request,FILES[0]));return;}
 if(FILES.includes(url))e.respondWith(cached(e.request,url));});
