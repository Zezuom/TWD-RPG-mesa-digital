/* Service Worker leve — Cache offline para ativos estáticos (PWA) */
const CACHE_NAME = "twd-rpg-mesa-v1";
const PRECACHE_URLS = [
    "./",
    "./index.html",
    "./tela.html",
    "./manifest.json",
    "./assets/css/style.css",
    "./assets/imagens/logo.png"
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws") || url.pathname.startsWith("/__lan_info")) return;

    event.respondWith(
        fetch(req)
            .then((resp) => {
                if (resp && resp.status === 200 && resp.type === "basic") {
                    const copia = resp.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, copia)).catch(() => {});
                }
                return resp;
            })
            .catch(() => caches.match(req))
    );
});
