// =========================================================
// MOBILE CLINIC — SERVICE WORKER (AUTO-UPDATE + CACHE)
// Bump CACHE_VERSION whenever you deploy new features!
// =========================================================
const CACHE_VERSION = "mc-v2.2.4";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./logo.png",
  "./style.css",
  "./indian-date.js",
  "./app.js",
  "./customers.js",
  "./klp-folder-data.js",
  "./app-workspace.js",
  "./admin-billing.js",
  "./sections-hub.js",
  "./replacement-list.js",
  "./repairing.js",
  "./daily-earnings.js",
  "./kist-ledger.js",
  "./photo-vault.js",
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
          .filter((key) => key !== CACHE_VERSION && key !== "mc-shared-payment")
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Intercept Android Web Share Target image shares so users can pick Bills, Cheques, 2nd Hand Docs, or UPI Scan
  if (req.method === "POST" && url.origin === self.location.origin && url.pathname === "/share-payment") {
    event.respondWith(
      (async () => {
        try {
          const formData = await req.formData();
          const imgFile = formData.get("payment_image") || formData.get("image") || formData.getAll("payment_image")[0];
          if (imgFile) {
            const cache = await caches.open("mc-shared-payment");
            await cache.put(
              "/__shared_payment_image__",
              new Response(imgFile, {
                headers: {
                  "Content-Type": imgFile.type || "image/png",
                  "X-MC-File-Name": encodeURIComponent(imgFile.name || "shared-photo.png")
                }
              })
            );
          }
        } catch {}
        return Response.redirect("/?shared_payment=1", 303);
      })()
    );
    return;
  }

  if (req.method !== "GET") return;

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
