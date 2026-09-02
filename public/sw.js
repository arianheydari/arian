/*
 * Arian service worker.
 *
 * The shell is cached, the data is not. Since the log moved to Supabase every
 * read and write is a network call, so offline the app opens and then cannot
 * read anything. SUPABASE.md section 11: that is the accepted cost, and the
 * banner in the app is what says so.
 *
 * Two rules are enough:
 *   1. Navigations: try the network, fall back to the cached shell.
 *   2. Build assets and icons: serve from cache, refresh in the background.
 *
 * Nothing is precached at install time because Next.js chunk names are hashed.
 * The first online visit fills the cache. After that the shell still opens in
 * aeroplane mode, but nothing can be logged until there is signal.
 */

const CACHE = "arian-v1";
const SHELL = "/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.add(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) {
    // Refresh in the background. A failure here is expected when offline.
    fetch(request)
      .then((res) => res.ok && cache.put(request, res.clone()))
      .catch(() => {});
    return hit;
  }
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function networkFirstShell(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) {
      // Store under both keys: the exact route, and the shell as a last resort.
      cache.put(request, res.clone());
      cache.put(SHELL, res.clone());
    }
    return res;
  } catch {
    return (await cache.match(request)) ?? (await cache.match(SHELL)) ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstShell(request));
    return;
  }

  if (url.pathname.startsWith("/_next/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request));
  }
});
