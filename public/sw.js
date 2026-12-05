// Lightweight Service Worker for Noa AI PWA (H. Saban Building Materials)
const CACHE_NAME = "noa-saban-pwa-v1"
const STATIC_ASSETS = [
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png",
  "/assets/noa-profile.png",
  "/products/default-building-material.svg",
]

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting()
  }
})

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Always go straight to network for API routes and Next.js HMR/chunks
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_next/")) {
    return
  }

  // Network-first for HTML pages (avoid stale UI), cache-first for static icons/images
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("/chat") || Response.error())
    )
    return
  }

  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res && res.ok) {
              const clone = res.clone()
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
            }
            return res
          })
      )
    )
  }
})
