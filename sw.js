// Increment this release for every change to the shell, index or bundled decks.
const SCOPE = self.registration.scope;
const PREFIX = 'taaltrainer:' + SCOPE + ':';
const CACHE_NAME = PREFIX + 'v21';
const SHELL = ['./', './index.html', './app.js', './trainer.js', './data.js',
  './manifest.json', './icons.svg', './logo.svg', './landscape.svg'];
const INDEX = new URL('./decks.json', SCOPE).href;

function deckUrls(index) {
  if (!Array.isArray(index) || !index.length) throw new Error('Empty deck index');
  return index.map(entry => {
    const url = new URL(entry.file, SCOPE);
    if (!url.href.startsWith(SCOPE) || !url.pathname.endsWith('.json')) throw new Error('Invalid deck path');
    return url.href;
  });
}

async function install() {
  const response = await fetch(INDEX, { cache: 'reload' });
  if (!response.ok) throw new Error('Could not load the deck index');
  const index = await response.clone().json();
  const urls = deckUrls(index);
  const files = await Promise.all(urls.map(async (url, i) => {
    const file = await fetch(url, { cache: 'reload' });
    if (!file.ok) throw new Error('Could not load a deck');
    const deck = await file.clone().json();
    if (deck.id !== index[i].id || !Array.isArray(deck.items) || !deck.items.length) {
      throw new Error('Invalid bundled deck');
    }
    return file;
  }));
  // A failed update must leave the previous working installation in control.
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(SHELL.map(file => new Request(new URL(file, SCOPE), { cache: 'reload' })));
  await cache.put(INDEX, response);
  await Promise.all(files.map((file, i) => cache.put(urls[i], file)));
  await self.skipWaiting();
}

self.addEventListener('install', event => event.waitUntil(install()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data !== 'offline-status' || !event.ports[0]) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const index = await cache.match(INDEX);
    const urls = index && [...SHELL.map(f => new URL(f, SCOPE).href), ...deckUrls(await index.json())];
    const complete = urls && (await Promise.all(urls.map(url => cache.match(url)))).every(Boolean);
    event.ports[0].postMessage(complete ? 'ready' : 'incomplete');
  })());
});

// Online, the app always loads its newest files, so a fix or a lesson link works on the first visit.
// The cached copy is used offline, on a server error, or when the network takes too long.
const TIMEOUT = 4000;

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(SCOPE)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true }) ||
      (request.mode === 'navigate' ? await cache.match(new URL('./index.html', SCOPE).href) : undefined);
    const network = fetch(request, { cache: 'no-cache' }).then(response => {
      if (!response.ok && cached) throw new Error('Server error');
      return response;
    });
    if (!cached) return network;
    let timer;
    const slow = new Promise(resolve => { timer = setTimeout(() => resolve(cached), TIMEOUT); });
    return Promise.race([network.catch(() => cached), slow]).finally(() => clearTimeout(timer));
  })());
});
