// Generated from the public release by scripts/service-worker.cjs.
const prefix = 'gategrid-shell-'
const cacheName = prefix+'__RELEASE__'
const files = new Set([/* PUBLIC_FILES */].map(name=>name==='index.html'?'/':'/'+name))

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache = await caches.open(cacheName)
    await cache.addAll([...files].map(path=>new Request(path,{cache:path.startsWith('/bundles/')?'default':'no-cache',credentials:'omit'})))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name!==cacheName) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const request = event.request
  const url = new URL(request.url)
  // Never capture OAuth callbacks, payment requests, private data or other origins.
  if (request.method!=='GET' || url.origin!==self.location.origin || url.search ||
      request.headers.has('authorization') || request.headers.has('range')) return
  const path = url.pathname==='/index.html' ? '/' : url.pathname
  if (!files.has(path)) return
  event.respondWith((async()=>{
    const cache = await caches.open(cacheName)
    return await cache.match(path) || fetch(request)
  })())
})

const notices = {
  daily:['Your daily study reminder','Take a look at your GateGrid plan for today.'],
  study:['Time to study','Your next study session is starting.'],
  break:['Take a 10-minute break','Rest your eyes, stretch and get some water.'],
  resume:['Break complete','Your next study block starts now.'],
  focusEnd:['Focus session complete','Take a break or review your work.'],
  breakEnd:['Your break is over','Ready for another focus session?'],
  test:['Reminders are working','This device can receive GateGrid notifications.']
}
self.addEventListener('push',event=>{
  let kind
  try { kind = event.data?.json()?.kind } catch { /* Generic fallback below. */ }
  if (!Object.hasOwn(notices,kind)) kind='daily'
  const [title,body] = notices[kind]
  event.waitUntil(self.registration.showNotification(title,{
    body,icon:'/assets/icons/icon-192.png',badge:'/assets/icons/mark.svg',
    tag:'gategrid-'+kind,data:{kind}
  }))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  const timer = ['focusEnd','breakEnd'].includes(event.notification.data?.kind)
  const hash = timer ? '#timer' : '#today'
  event.waitUntil((async()=>{
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true})
    const client = windows.find(c=>{
      const url = new URL(c.url)
      return url.origin===self.location.origin && url.pathname==='/' && !url.search
    })
    if (!client) return self.clients.openWindow('/'+hash)
    await client.focus()
    client.postMessage({type:'gategrid-open',hash})
  })())
})
