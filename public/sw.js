const CACHE = 'krikbuzz-shell-v1'
const shell = ['/', '/mark.svg', '/manifest.webmanifest']
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    await cache.addAll(shell)
    const page = await cache.match('/')
    const html = await page.text()
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1])
    await cache.addAll([...new Set(assets)])
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('krikbuzz-') && key !== CACHE)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  const navigation = event.request.mode === 'navigate'
  const asset = url.pathname.startsWith('/assets/') || shell.includes(url.pathname) || url.pathname === '/.netlify/images'
  if (!navigation && !asset) return
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok) {
      const copy = response.clone()
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(navigation ? '/' : event.request, copy)))
    }
    return response
  }).catch(async () => {
    const cached = await caches.match(navigation ? '/' : event.request)
    return cached ?? Response.error()
  }))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/'))
})
