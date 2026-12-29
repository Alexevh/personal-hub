/*
 * Service worker del hub: guarda los archivos propios para funcionar sin conexión.
 *
 * Cache Storage se comparte entre todas las apps del mismo origen, y alguna puede borrar cachés ajenas.
 * Por eso este worker: (1) solo borra las que empiezan con su prefijo y (2) en cada visita
 * vuelve a guardar lo que falte.
 */
const PREFIX = 'personal-hub-';
const FILES = self.__WB_MANIFEST;
const hash = [...JSON.stringify(FILES)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const CACHE = PREFIX + (hash >>> 0).toString(36);
const URLS = new Set(FILES.map((f) => new URL(f.url, self.registration.scope).href));
const HOME = new URL('index.html', self.registration.scope).href;

const store = (cache, url) => cache.add(new Request(url, { cache: 'reload' }));

async function repair() {
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map((r) => r.url));
  await Promise.allSettled([...URLS].filter((u) => !have.has(u)).map((u) => store(cache, u)));
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((cache) => Promise.all([...URLS].map((u) => store(cache, u)))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  const key = url.href.endsWith('/') ? `${url.href}index.html` : url.href;
  if (!URLS.has(key)) return;
  if (request.mode === 'navigate') e.waitUntil(repair());
  e.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(key))
      .then((hit) => hit ?? fetch(request))
      .catch(async (error) => (request.mode === 'navigate' && (await caches.match(HOME))) || Promise.reject(error)),
  );
});
