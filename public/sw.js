/* Lets every screen of Daylog open without a connection. The app keeps its own data; this keeps its files. */
const CACHE = 'daylog';
/** The folder this file is served from: '' at the top of a site, '/DayLog' on GitHub Pages. */
const ROOT = new URL('.', self.location.href).pathname.slice(0, -1);
const HOME = `${ROOT}/`;
const FILE = /\/(?:_expo\/static|assets)\/[^"'\\ ?]+\.(?:js|css|woff2)/g;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(collect().catch(() => {}));
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

let collecting = null;
const collect = () => (collecting ??= download().finally(() => (collecting = null)));

/**
 * Follows the page to its scripts, and those to the screens and fonts they name. The page itself is
 * replaced last, so what is kept always fits together even if the connection drops halfway.
 */
async function download() {
  const cache = await caches.open(CACHE);
  const page = await fetch(HOME, { cache: 'no-cache' });
  if (!page.ok) return;
  const wanted = new Set();
  const visit = async (text) => {
    const found = [...new Set(text.match(FILE) ?? [])].map((path) => ROOT + path).filter((path) => !wanted.has(path));
    found.forEach((path) => wanted.add(path));
    await Promise.all(
      found.map(async (path) => {
        const response = await file(path);
        if (!response.ok) throw new Error(`${path}: ${response.status}`);
        if (path.endsWith('.js')) await visit(await response.text());
      }),
    );
  };
  await visit(await page.clone().text());
  await cache.put(HOME, page);
  for (const { url } of await cache.keys()) {
    const { pathname } = new URL(url);
    if (pathname !== HOME && !wanted.has(pathname)) await cache.delete(url);
  }
}

/** Built files carry a hash in their name, so a kept copy is never out of date. */
async function file(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

/** The newest page when online, the kept one when not. */
async function page(event) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(event.request);
    if (response.ok) event.waitUntil(refresh(response.clone(), cache));
    return response;
  } catch (error) {
    const kept = await cache.match(HOME);
    if (kept) return kept;
    throw error;
  }
}

async function refresh(response, cache) {
  const kept = await cache.match(HOME);
  if (!kept || (await kept.text()) !== (await response.text())) await collect().catch(() => {});
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(page(event));
  else if (url.pathname.startsWith(HOME) && url.pathname.slice(ROOT.length).search(FILE) === 0) event.respondWith(file(request));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window' })
      .then(([open]) => (open ? open.focus() : self.clients.openWindow(HOME))),
  );
});
