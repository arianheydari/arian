/*
 * Arian service worker.
 *
 * The shell is cached, the data is not. Since the log moved to Supabase every
 * read and write is a network call, so offline the app opens and then cannot
 * read anything. SUPABASE.md section 11: that is the accepted cost, and the
 * banner in the app is what says so.
 *
 * Two rules are enough:
 *   1. Navigations: serve the stored page, refresh it in the background.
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

/*
 * This page, from the phone, now. Then the network, quietly, for next time.
 *
 * It used to ask the network first and fall back to the cache, so every open
 * of a page already stored here waited a round trip to be told nothing had
 * changed — on gym signal that is the difference between opening and
 * loading. Serving the stored copy shows nothing stale: these pages hold no
 * training data, every number on them is read after they boot, and the fresh
 * copy is written behind them and is what opens next time.
 *
 * Only an exact match will do. Falling back to the shell for a page that has
 * never been visited would answer /history with the page last stored, which
 * is not slow, it is wrong. The shell stays what it always was: the last
 * resort when there is no signal and no stored copy of the route.
 */
async function pageFirst(event) {
  const cache = await caches.open(CACHE);

  const fresh = fetch(event.request)
    .then((res) => {
      if (res.ok) cache.put(event.request, res.clone());
      return res;
    })
    .catch(() => null);

  // Held open past the response, or the browser is free to stop the worker
  // before the refresh lands and the app never updates.
  event.waitUntil(fresh);

  const stored = await cache.match(event.request);
  if (stored) return stored;
  return (await fresh) ?? (await cache.match(SHELL)) ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(pageFirst(event));
    return;
  }

  if (url.pathname.startsWith("/_next/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request));
  }
});
