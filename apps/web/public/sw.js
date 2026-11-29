/*
 * Service worker de XLiveMetro (F25, ADR 0022), écrit à la main, sans bibliothèque.
 * - Fichiers statiques versionnés (/_next/static, icônes, polices) : cache d'abord.
 * - Pages : réseau d'abord, dernière version en cache sinon.
 * - Référentiel de l'API (lignes, tracés, gares) : depuis le cache, puis rafraîchi.
 * - Tout le reste (temps réel, départs, itinéraires, adresses) : jamais mis en cache.
 */
// À changer à chaque modification de ce fichier OU de ses en-têtes (next.config.ts) :
// le navigateur ne réinstalle le worker que si son contenu change, et sa CSP est fixée à
// l'installation.
const VERSION = 'v2';
const STATIC = `xlm-static-${VERSION}`;
const PAGES = `xlm-pages-${VERSION}`;
const REFERENTIAL = `xlm-ref-${VERSION}`;
const REFERENTIAL_PATHS = ['/lines', '/lines.geojson', '/stations.geojson'];

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('xlm-') && !k.endsWith(VERSION))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) (await caches.open(STATIC)).put(request, res.clone());
  return res;
}

async function networkFirst(request) {
  try {
    const res = await fetch(request);
    if (res.ok) (await caches.open(PAGES)).put(request, res.clone());
    return res;
  } catch (err) {
    const hit = (await caches.match(request)) ?? (await caches.match('/'));
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(REFERENTIAL);
  const hit = await cache.match(request);
  const refresh = fetch(request).then((res) => {
    if (res.ok) cache.put(request, res.clone());
    return res;
  });
  if (hit) {
    refresh.catch(() => {}); // hors ligne : la version en cache suffit
    return hit;
  }
  return refresh; // ni cache ni réseau : l'erreur remonte (la carte réessaie)
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (
    sameOrigin &&
    (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/'))
  ) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === 'navigate' && sameOrigin) {
    event.respondWith(networkFirst(request));
  } else if (!sameOrigin && REFERENTIAL_PATHS.includes(url.pathname) && url.search === '') {
    // API publique (autre origine) : seulement le référentiel, sans paramètre
    event.respondWith(staleWhileRevalidate(request));
  }
  // Le reste passe directement au réseau : rien de temps réel ni de personnel en cache
});
