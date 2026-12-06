/* GameCash MG — service worker (installation « Installer l'application » depuis le menu ⋮ du navigateur).
   Aucune notification. Ne met jamais en cache : Supabase, paiement, connexion, API. */
const VERSION = "gcmg-v3";
const SHELL = ["/", "/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(VERSION).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;                       // POST (commande, paiement) : jamais touché
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;        // Supabase, CDN, PostHog, Turnstile : réseau direct
  if (req.headers.has("range")) return;

  // Pages : le réseau d'abord (toujours la dernière version), repli hors ligne sur la page d'accueil
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && url.pathname === "/") { const copy = res.clone(); caches.open(VERSION).then((c) => c.put("/", copy)).catch(() => {}); }
          return res;
        })
        .catch(() => caches.match("/").then((r) => r || new Response("Vous êtes hors ligne. Vérifiez votre connexion.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } })))
    );
    return;
  }

  // Fichiers statiques du site : cache puis mise à jour en arrière-plan
  if (/\.(?:png|jpe?g|webp|svg|ico|woff2?|css|js|webmanifest)$/i.test(url.pathname)) {
    e.respondWith(
      caches.open(VERSION).then((c) =>
        c.match(req).then((hit) => {
          const net = fetch(req).then((res) => { if (res && res.ok) c.put(req, res.clone()).catch(() => {}); return res; }).catch(() => hit);
          return hit || net;
        })
      )
    );
  }
});
