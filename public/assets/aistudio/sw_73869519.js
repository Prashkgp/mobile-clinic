// =========================================================
// MOBILE CLINIC — SERVICE WORKER (AUTO-UPDATE + CACHE)
// Bump CACHE_VERSION whenever you deploy new features!
// =========================================================
const CACHE_VERSION = "mc-v1.4.2";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./app-workspace.js",
  "./admin-billing.js",
  "./kist-ledger.js",
  "./scanner.js",
  "./pin-lock.js",
  "./supabase-config.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_ASSETS))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Let Firestore, Google APIs, Firebase Auth, and all cross-origin requests go straight to the network
  if (url.origin !== self.location.origin) return;

  // Network-first for same-origin app files, only caching valid 200 responses
  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200 && networkRes.type === "basic") {
          const clone = networkRes.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, clone));
        }
        return networkRes;
      })
      .catch(() => caches.match(req))
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
