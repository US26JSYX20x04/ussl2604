// 230Rund3 – Offline-Speicher
// v5: Die gespeicherte Seite startet sofort, auch bei schlechtem Netz. Ob es eine neue Version gibt, fragt die Seite danach selbst (neuGibt/neuHolen).
// Sofort gestartet wird nur mit dem Merker __sofort. Ihn setzt die Seite, wenn sie richtig gestartet ist. Fehlt er (ältere Seite, neue oder defekte
// Version), gilt: zuerst Internet, nach 5 s ohne Antwort die gespeicherte Seite. So kann niemand auf einer kaputten Version hängen bleiben.
// Merker __neu: Die Seite hat gerade eine neue Version gespeichert (neuHolen, seiteAblegen). Genau ein Start läuft dann aus dem Speicher, auch ohne Internet.
// Startet die neue Version richtig, setzt sie __sofort; tut sie es nicht, gilt beim nächsten Öffnen wieder „zuerst Internet“.
// Diese Datei muss bei neuen Spielversionen NICHT geändert werden.
const CACHE = 'rund3-v5';
const PEER = /^https:\/\/(unpkg\.com|cdn\.jsdelivr\.net)\/(npm\/)?peerjs@/;
const adr = p => new URL(p, self.registration.scope).href;

// Einrichten: Seite und PeerJS speichern. Eine schon gespeicherte Seite bleibt: Sie kann neuer sein als die auf GitHub (direkt von der Spielleitung). Klappt das Laden nicht, die Kopien des vorigen Speichers übernehmen.
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const k of await caches.keys()) if (k !== CACHE && /^rund3/.test(k)) { const a = await caches.open(k); for (const q of await a.keys()) { const r = await a.match(q); if (r) await c.put(q, r); } }
    await Promise.all([['./', './index.html'], ['peerjs.min.js', 'peerjs.min.js'], ['manifest.webmanifest', 'manifest.webmanifest'], ['icon-192.png', 'icon-192.png']].map(async ([von, als]) => als === './index.html' && await c.match(adr(als)) ? 0 : fetch(adr(von), { cache: 'no-cache' }).then(r => r.ok ? c.put(adr(als), r) : 0).catch(() => {})));
  })());
});
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && /^rund3/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

// Aus dem Netz holen und speichern.
const holen = async (req, key) => { const r = await fetch(req); if (r.ok) { const k = r.clone(); caches.open(CACHE).then(c => c.put(key, k)).catch(() => {}); } return r; };

// Seite öffnen.
async function seite(e) {
  const key = adr('./index.html'), c = await caches.open(CACHE), hit = await c.match(key);
  if (hit && await c.match(adr('./__sofort'))) return hit;
  if (hit && await c.delete(adr('./__neu'))) return hit;
  const netz = holen(e.request, key);
  if (!hit) return netz.catch(() => new Response('<!doctype html><meta charset="utf-8"><p style="font:16px sans-serif;padding:20px">Ohne Internet und noch nicht gespeichert. Bitte einmal mit Internet öffnen.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  e.waitUntil(netz.catch(() => {}));
  return Promise.race([netz.catch(() => hit), new Promise(f => setTimeout(() => f(hit), 5000))]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    // Nur die Spielseite selbst; andere Dateien (z. B. lizenzen.txt) normal öffnen
    if (url.href.split(/[?#]/)[0] === adr('./') || url.pathname.endsWith('/index.html')) e.respondWith(seite(e));
    return;
  }
  if (!PEER.test(req.url) && url.origin !== self.location.origin) return;
  // Versionsprüfung und Laden einer neuen Version: direkt ans Netz
  if (req.cache === 'no-store' || req.headers.get('x-frisch')) return;
  // Schriften, PeerJS, Symbole: aus dem Speicher, sonst holen und merken
  e.respondWith(caches.open(CACHE).then(c => c.match(req.url)).then(hit => hit || holen(req, req.url)));
});
