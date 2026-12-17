/* Offline-first app shell for Karen Rooznama. No cache access to sibling apps. */
const VERSION="karen-rooznama-v0.6.8";
const NAVIGATION_TIMEOUT_MS=2500;
const SHELL=[
 "./","./index.html","./app.js","./daily-message.mjs","./owner-public.mjs","./nowruz.mjs","./style.css","./core.mjs","./events.mjs",
 "./notes.mjs","./notes-store.mjs","./tasks.mjs","./tasks-store.mjs","./data/years/1405.json","./data/years/1406.json",
 "./assets/faravahar.svg","./icons/faravahar-192.png",
 "./icons/faravahar-512.png","./icons/faravahar-maskable-512.png",
 "./manifest.webmanifest","./visit.js"
];
const scope=new URL(self.registration.scope);
const indexURL=new URL("./index.html",scope);
const shellURLs=new Set(SHELL.map(path=>new URL(path,scope).href));
self.addEventListener("install",event=>{
 event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
 event.waitUntil(Promise.all([
  caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("karen-rooznama-v")&&k!==VERSION).map(k=>caches.delete(k)))),
  self.clients.claim()
 ]));
});
self.addEventListener("fetch",event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 const navigation=request.mode==="navigate";
 event.respondWith((async()=>{
  const cache=await caches.open(VERSION);
  // Navigation uses network first to discover fresh releases, but works offline.
  if(navigation){
   // A hanging connection must not block the cached calendar indefinitely.
   const controller=new AbortController();
   const deadline=setTimeout(()=>controller.abort(),NAVIGATION_TIMEOUT_MS);
   try{
    const response=await fetch(request,{signal:controller.signal});
    // An online host can still fail. Use the saved app only at its entry
    // points; keep normal 4xx responses and non-app URLs visible.
    if(response.status>=500&&response.status<600&&
      (url.pathname===scope.pathname||url.pathname===indexURL.pathname)){
     const saved=await cache.match(request)||await cache.match(indexURL.href);
     if(saved)return saved;
    }
    if(response.ok&&shellURLs.has(url.href))event.waitUntil(cache.put(request,response.clone()));
    return response;
   }catch{
    return await cache.match(request)||await cache.match(indexURL.href)||Response.error();
   }finally{
    clearTimeout(deadline);
   }
  }
  // Core modules + annual source load instantly from their installed offline copy.
  // New versions are prepared atomically during the next service-worker install.
  if(shellURLs.has(url.href)){
   const hit=await cache.match(request);
   if(hit)return hit;
  }
  try{
   const response=await fetch(request);
   if(response.ok&&shellURLs.has(url.href))event.waitUntil(cache.put(request,response.clone()));
   return response;
  }catch{
   return await cache.match(request)||Response.error();
  }
 })());
});
