// Keeps a copy of the app on the phone so it opens without internet. Scores never pass through here.
var CACHE = 'bizhackathon-2.0.0';
var FILES = ['./', 'index.html', 'app.css', 'config.js', 'icons.js', 'core.js', 'evaluator.js', 'admin.js', 'start.js', 'manifest.json',
  'vendor/jsqr.js', 'vendor/qrcode.js', 'img/logo.png', 'img/logo-light.png', 'img/uiu-logo.png', 'img/favicon.png',
  'fonts/inter-latin-400-normal.woff2', 'fonts/inter-latin-500-normal.woff2', 'fonts/inter-latin-600-normal.woff2',
  'fonts/inter-latin-700-normal.woff2', 'fonts/inter-latin-800-normal.woff2'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return n.indexOf('bizhackathon-') === 0 && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
// Newest version first. If the network is slow or missing, use the copy on the phone.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || /\.apk$/.test(e.request.url)) return;
  e.respondWith(new Promise(function (resolve, reject) {
    var done = false;
    function saved() {
      return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined); });
    }
    var timer = setTimeout(function () { saved().then(function (r) { if (r && !done) { done = true; resolve(r); } }); }, 2500);
    fetch(e.request).then(function (r) {
      clearTimeout(timer);
      if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
      if (!done) { done = true; resolve(r); }
    }, function (err) {
      clearTimeout(timer);
      saved().then(function (r) { if (!done) { done = true; if (r) resolve(r); else reject(err); } });
    });
  }));
});
