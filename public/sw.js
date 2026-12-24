// Hors ligne : le code vient du réseau, sinon du cache ; les gros fichiers (mots, lecture) viennent du cache.
// Une nouvelle base de mots va dans un nouveau dossier public/lex/<version> (voir LEX dans ui/app.js) ; changer alors HEAVY aussi, pour effacer l'ancienne.
const SHELL = "shell", HEAVY = "heavy-12";
const FILES = ["/", "/ui/style.css", "/ui/app.js", "/ui/board.js", "/ui/list.js", "/ui/common.js", "/ui/corrections.js", "/ui/texts.js", "/ui/framer.js", "/core/rules.js", "/core/lexicon.js", "/core/draw.js",
  "/vision/warp.js", "/vision/lattice.js", "/vision/patches.js", "/vision/colors.js", "/vision/words.js", "/vision/snap.js", "/manifest.webmanifest", "/icons/icon-192.png"];
addEventListener("install", e => { skipWaiting(); e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES))) });
addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== HEAVY).map(k => caches.delete(k)))).then(() => clients.claim())));

async function keep(cache, request) {
  const r = await fetch(request);
  if (r.ok) (await caches.open(cache)).put(request, r.clone());
  return r;
}
const isHeavy = url => /^\/(lex|vendor)\//.test(url.pathname) || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);

// À la première visite, la page a tout chargé avant que ce fichier soit actif : elle lui redonne la liste.
addEventListener("message", e => e.waitUntil(Promise.all(e.data.keep.map(u => new URL(u, location)).filter(isHeavy)
  .map(async u => await caches.match(u) ?? keep(HEAVY, new Request(u, { mode: "cors" }))))));

addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (isHeavy(url)) e.respondWith(caches.match(e.request).then(r => r ?? keep(HEAVY, e.request)));
  else if (url.origin === location.origin) e.respondWith(keep(SHELL, e.request).catch(() => caches.match(e.request)));
});
