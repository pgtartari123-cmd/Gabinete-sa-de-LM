const CACHE_NAME='gabinete-lm-shell-v93';
const APP_SHELL=['./','./index.html','./manifest.webmanifest?v=3010','./style.css?v=2014'];
self.addEventListener('message',event=>{if(event.data&&event.data.type==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(APP_SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',event=>{if(event.request.method!=='GET')return;const url=new URL(event.request.url);if(url.origin!==self.location.origin)return;
const isApp=/\/app\.js$/i.test(url.pathname),isBanco=/\/banco-v6\.js$/i.test(url.pathname),isAniv=/\/aniversarios-fix-v1\.js$/i.test(url.pathname),isImp=/\/controle-pastas-impressao-v1\.js$/i.test(url.pathname),isNewFeature=/\/(?:melhorias-completas-v1|mapa-eleitoral-resultados-v1|mapa-eleitoral-tse-live-v1|importacao-documentos-v1)\.js$/i.test(url.pathname)||/\/index\.html$/i.test(url.pathname);
if(isBanco||isNewFeature){event.respondWith(fetch(new Request(event.request,{cache:'no-store'})));return}
if(isImp){event.respondWith(fetch(new Request(event.request,{cache:'no-store'})).catch(()=>caches.match(event.request)));return}
if(isApp||isAniv){event.respondWith((async()=>{try{const response=await fetch(new Request(event.request,{cache:'no-store'}));const original=await response.text();const p2=await(await fetch('./resgate-final-v5.js?v=5008',{cache:'no-store'})).text();const p9=await(await fetch('./roteamento-retroativo-v1.js?v=1001',{cache:'no-store'})).text();if(isAniv){const override=`\n(function(){'use strict';window.GabineteDB=window.GabineteDB||{};if(window.GabineteDB.resgateFinalV5){window.GabineteDB.resgatarTudo=window.GabineteDB.resgateFinalV5;window.GabineteDB.resgatarDemandas=window.GabineteDB.resgateFinalV5;window.GabineteDB.sincronizarResgate=window.GabineteDB.resgateFinalV5;}})();`;return new Response(original+'\n;\n'+p2+'\n;\n'+p9+'\n;\n'+override,{status:response.status,statusText:response.statusText,headers:{'content-type':'application/javascript; charset=utf-8'}})}const p3=await(await fetch('./dados-integridade-v1.js?v=1004',{cache:'no-store'})).text();const p4=await(await fetch('./demanda-visual-fix-v1.js?v=1006',{cache:'no-store'})).text();const p5=await(await fetch('./origem-cidadao-fix-v1.js?v=1007',{cache:'no-store'})).text();const p6=await(await fetch('./ios-compat-v1.js?v=1003',{cache:'no-store'})).text();const p7=await(await fetch('./sincronizacao-estavel-v1.js?v=1003',{cache:'no-store'})).text();const p8=await(await fetch('./cadastro-demanda-estavel-v1.js?v=1002',{cache:'no-store'})).text();const p10=await(await fetch('./impressao-fallback-v2.js?v=2001',{cache:'no-store'})).text();const mobile=`\n/* Sincronização móvel controlada pelo banco-v6.js; evita polling agressivo e requisições concorrentes. */\n`;const override=`\n(function(){'use strict';window.GabineteDB=window.GabineteDB||{};if(window.GabineteDB.resgateFinalV5){window.GabineteDB.resgatarTudo=window.GabineteDB.resgateFinalV5;window.GabineteDB.resgatarDemandas=window.GabineteDB.resgateFinalV5;window.GabineteDB.sincronizarResgate=window.GabineteDB.resgateFinalV5;}})();`;return new Response(original+'\n;\n'+p2+'\n;\n'+p3+'\n;\n'+p4+'\n;\n'+p5+'\n;\n'+p6+'\n;\n'+p7+'\n;\n'+p8+'\n;\n'+p9+'\n;\n'+p10+'\n;\n'+mobile+'\n;\n'+override,{status:response.status,statusText:response.statusText,headers:{'content-type':'application/javascript; charset=utf-8'}})}catch(e){return fetch(new Request(event.request,{cache:'no-store'}))}})());return}
const isCodeAsset=/\.(?:js|css|webmanifest)$/i.test(url.pathname);if(isCodeAsset){event.respondWith(fetch(new Request(event.request,{cache:'no-store'})).catch(()=>caches.match(event.request).then(r=>r||Response.error())));return}
event.respondWith(fetch(event.request).catch(()=>caches.match(event.request).then(r=>{if(r)return r;if(event.request.mode==='navigate')return caches.match('./index.html');return Response.error()})))});
self.addEventListener('push',event=>{
 let data={title:'Gabinete Lene Martins',body:'Você tem um novo lembrete.',url:'./'};
 try{if(event.data){const parsed=event.data.json();data={...data,...parsed}}}catch(_){try{if(event.data)data.body=event.data.text()}catch(__){}}
 event.waitUntil(self.registration.showNotification(data.title||'Gabinete Lene Martins',{body:data.body||'Você tem um novo lembrete.',icon:'./icons/icon-192.svg',badge:'./icons/icon-192.svg',tag:data.tag||'gabinete-push',data:{url:data.url||'./'},renotify:false}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const scope=self.registration.scope;
 const requested=new URL(event.notification.data?.url||'./',scope);
 const target=requested.href.startsWith(scope)?requested.href:scope;
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
  for(const client of list){if(client.url.startsWith(scope)&&'focus'in client){return client.navigate(target).then(navigated=>(navigated||client).focus())}}
  return self.clients.openWindow?self.clients.openWindow(target):undefined;
 }));
});
