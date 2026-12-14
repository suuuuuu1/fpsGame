const root=self.registration.scope, key='skybreak-offline-v1'
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 if(e.request.mode!=='navigate')return
 const u=new URL(e.request.url),path=u.origin+u.pathname
 if(path===root){
   e.respondWith(caches.open(key).then(async c=>(await c.match(root))||fetch(e.request)))
 }else if(path===root+'index.html'){
   // The explicit installer URL must never return an old copy of the game.
   e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>new Response(
     '<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
     '<title>SKYBREAK</title><body style="background:#132841;color:#eff7ff;margin:12vh auto;padding:20px;font:16px/1.8 system-ui;max-width:28rem">'+
     '<h1>SKYBREAK</h1><p>更新するにはインターネットに接続してください。</p><a href="./" style="color:#ffd458">保存済みのゲームを開く</a></body></html>',
     {headers:{'Content-Type':'text/html;charset=utf-8'}})))
 }
})
