// Service worker do Relif: cache do app shell para funcionar offline.
// Ao alterar qualquer arquivo do app, incremente VERSION.
const VERSION = 'relif-v14';
const SHELL = [
  './', './index.html', './manifest.json', './css/app.css', './fonts/inter-latin.woff2',
  './js/app.js', './js/db.js', './js/store.js', './js/util.js', './js/ui.js',
  './js/forms.js', './js/router.js', './js/icons.js', './js/components.js', './js/notify.js', './js/prefs.js',
  './js/views/today.js', './js/views/projects.js', './js/views/project.js',
  './js/views/agenda.js', './js/views/notes.js', './js/views/inbox.js', './js/views/settings.js', './js/views/search.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// stale-while-revalidate para arquivos do próprio app
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      const net = fetch(req).then(res => {
        if (res.ok) caches.open(VERSION).then(c => c.put(req, res.clone()));
        return res;
      }).catch(() => hit || caches.match('./index.html'));
      return hit || net;
    })
  );
});
