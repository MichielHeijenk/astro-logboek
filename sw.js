// Bewaart de app zelf op het apparaat, zodat hij ook zonder internet opent. Je gegevens lopen hier niet langs.
const NAAM='astro-app-v11',APP=['./','index.html','stijl.css','nachtstand.js','catalogus.js','sterrenkunde.js','fits.js','advies.js','weer.js','opslag.js','app.js','manifest.webmanifest','icoon-192.png','icoon-512.png'];
addEventListener('install',e=>e.waitUntil(caches.open(NAAM).then(c=>c.addAll(APP.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('astro-app-')&&x!=NAAM).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!='GET')return;
 if(u.origin==location.origin)e.respondWith(caches.open(NAAM).then(async c=>{try{const r=await fetch(e.request.url,{cache:'no-cache',signal:AbortSignal.timeout(5000)});if(r.ok)c.put(e.request,r.clone());return r}catch{return await c.match(e.request,{ignoreSearch:true})||(e.request.mode=='navigate'?await c.match('index.html'):null)||Response.error()}}));
 else if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.host))e.respondWith(caches.open(NAAM).then(async c=>await c.match(e.request)||fetch(e.request).then(r=>{c.put(e.request,r.clone());return r})))});
