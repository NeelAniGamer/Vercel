const CACHE_NAME = 'col-cache-v23'
const MODEL_CACHE = 'col-traffic-models-v1' // Preserved across HTML/CSS cache bumps so GLBs stay cached!
const SW_VERSION = '2026-12-31-v1'
const OFFLINE_FALLBACK = '/'
const urlsToCache = [
  '/',
  '/home',
  '/col-ui.css',
  '/col-skeleton.css',
  '/col-mobile.css',
  '/mobile-perf.css',
  '/liquid-glass.css',
  '/Traffic/traffic-mobile.css',
  '/col-ui.js',
  '/col-nav.js',
  '/col-router.js',
  '/col-auth.js',
  '/assets/images/Icon.png',
  '/assets/images/bmc-button.svg'
]

const cacheableDestinations = new Set([
  'document',
  'script',
  'style',
  'image',
  'font',
  'manifest',
  'worker',
  'audio',
  'video',
  'track',
  'iframe'
])

function isPrivateOrDynamicPath(pathname) {
  return (
    pathname === '/config.json' ||
    pathname === '/q' ||
    pathname === '/q.html' ||
    pathname.endsWith('/config.json') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_vercel/') ||
    pathname.startsWith('/auth/') ||
    pathname.includes('/rest/v1/')
  )
}

function shouldHandleRequest(request) {
  if (request.method !== 'GET') {return false}
  if (request.headers.has('range')) {return false}

  const url = new URL(request.url)
  // Never intercept local dev — including the Python prod server on :8585,
  // LAN IPs, IPv6 loopback, and file:// so dev never gets the prod SW.
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1' || url.protocol === 'file:') { return false }
  if (url.port === '3000' || url.port === '5173' || url.port === '8585') { return false }
  if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname)) { return false }
  if (url.origin !== self.location.origin) {return false}
  if (isPrivateOrDynamicPath(url.pathname)) {return false}

  return request.mode === 'navigate' || cacheableDestinations.has(request.destination)
}

async function cacheResources() {
  const cache = await caches.open(CACHE_NAME)
  const results = await Promise.allSettled(
    urlsToCache.map(async (url) => {
      try {
        const response = await fetch(url, { cache: 'no-cache' })
        if (!response.ok) {throw new Error('HTTP ' + response.status + ': ' + url)}
        await cache.put(url, response)
        return { url, success: true }
      } catch (err) {
        console.warn('[SW] Failed to cache ' + url + ': ' + err.message)
        return { url, success: false, error: err.message }
      }
    })
  )

  const failed = results.filter((result) => result.status === 'fulfilled' && !result.value.success)
  if (failed.length > 0) {
    console.warn('[SW] ' + failed.length + ' resource(s) failed to cache (SW still activates)')
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheResources().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => Promise.all(cacheNames.filter((name) => name !== CACHE_NAME && name !== MODEL_CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  )
  console.log('[SW] Activated version ' + SW_VERSION + ' (cache ' + CACHE_NAME + ')')
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (!shouldHandleRequest(request)) {return}

  const urlStr = request.url
  const isCoreUpdate =
    request.mode === 'navigate' ||
    urlStr.includes('col-ui.js') ||
    urlStr.includes('col-ui.css') ||
    urlStr.includes('col-skeleton.css') ||
    urlStr.includes('col-auth.js') ||
    urlStr.includes('assets/images/bmc-button.svg') ||
    urlStr.includes('qr-dynamic.js')

  const revalidate = async () => {
    try {
      const response = await fetch(request)
      if (response && response.ok && response.type === 'basic') {
        const cache = await caches.open(CACHE_NAME)
        await cache.put(request, response.clone())
      }
      return response
    } catch (e) {
      return null
    }
  }

  const isModelAsset =
    urlStr.includes('/Traffic/Models/') ||
    urlStr.includes('/Traffic/libs/draco/') ||
    urlStr.endsWith('.glb') ||
    urlStr.endsWith('.gltf') ||
    urlStr.endsWith('.wasm')

  if (isModelAsset) {
    event.respondWith(
      (async () => {
        const mCache = await caches.open(MODEL_CACHE)
        const cached = await mCache.match(request, { ignoreSearch: false })
        if (cached) return cached
        try {
          const response = await fetch(request)
          if (response && response.ok && response.type === 'basic') {
            await mCache.put(request, response.clone())
          }
          return response
        } catch (e) {
          return new Response('Model offline', { status: 503, statusText: 'Offline' })
        }
      })()
    )
    return
  }

  if (isCoreUpdate) {
    // Network-first for navigation HTML and core runtime assets so updates land immediately
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME)
        const networkResponse = await revalidate()
        if (networkResponse) return networkResponse
        const cached = await cache.match(request, { ignoreSearch: true })
        if (cached) return cached
        if (request.mode === 'navigate') {
          const fallback =
            (await cache.match(OFFLINE_FALLBACK, { ignoreSearch: true })) ||
            (await cache.match('/home.html', { ignoreSearch: true }))
          if (fallback) return fallback
        }
        return new Response('Offline', {
          status: 503,
          statusText: 'Offline',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        })
      })()
    )
    return
  }

  // True Stale-While-Revalidate: return cache immediately without blocking on network
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      const cached = await cache.match(request, { ignoreSearch: true })
      const bgUpdate = revalidate()
      event.waitUntil(bgUpdate)
      if (cached) return cached
      const networkResponse = await bgUpdate
      if (networkResponse) return networkResponse
      return new Response('Offline', {
        status: 503,
        statusText: 'Offline',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      })
    })()
  )
})
