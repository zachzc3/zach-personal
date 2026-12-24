// Lets Daily Habits open offline. It never touches saved habits, which live in localStorage.
// Change the number when an icon or the manifest changes. index.html updates by itself.
const PREFIX = 'habits-', CACHE = PREFIX + 'v1'; // other sites here share cache storage, so keep the prefix
const FILES = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
const PAGE = new URL('./', self.location).href;
const WAIT = 4000; // on a slow connection, open the saved page after this long

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache:'reload'})))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url); url.search = ''; url.hash = '';
  if (e.request.method !== 'GET') return;
  if (url.href === PAGE || url.href === PAGE + 'index.html') e.respondWith(page(e));
  else if (FILES.some(f => new URL(f, PAGE).href === url.href)) e.respondWith(caches.open(CACHE).then(c => c.match(url.href)).then(r => r || fetch(e.request)));
});

// Newest page when online, saved page when offline or slow.
async function page(e){
  const cache = await caches.open(CACHE), saved = await cache.match(PAGE);
  const fresh = fetch(PAGE, {cache:'no-cache'}).then(async r => {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    await cache.put(PAGE, r.clone());
    return r;
  });
  if (!saved) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return Promise.race([fresh.catch(() => saved), new Promise(done => setTimeout(done, WAIT, saved))]);
}

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window'}).then(list => {
    const open = list.find(c => c.url.startsWith(PAGE));
    return open ? open.focus() : self.clients.openWindow(PAGE);
  }));
});
