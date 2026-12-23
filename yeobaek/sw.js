const namePrefix = "yeobaek-shell-";
const current = namePrefix + "e3a69464d0bbd972";
const files = ["index.html","manifest.webmanifest","icon-180.png","icon-192.png","icon-512.png"];
self.addEventListener("install",(event)=>{
  self.skipWaiting();
  event.waitUntil(caches.open(current).then((cache)=>
    cache.addAll(files.map((f)=>new Request(f,{cache:"reload"})))));
});
self.addEventListener("activate",(event)=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())
      if(key.startsWith(namePrefix)&&key!==current) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch",(event)=>{
  if(event.request.method!=="GET"||!event.request.url.startsWith(self.registration.scope)) return;
  const file = event.request.mode==="navigate" ? "index.html"
    : event.request.url.slice(self.registration.scope.length);
  if(files.includes(file))
    event.respondWith(caches.open(current).then(async(cache)=>
      (await cache.match(file))||fetch(event.request)));
});
