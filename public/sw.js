/**
 * Service Worker Bale Durian PWA
 * - App Shell (HTML, CSS, JS, Ikon): Network-First dengan fallback Cache saat offline.
 * - Backend API (Google Apps Script / POST / domain eksternal): Network-Only (tidak di-cache) agar data stok & reservasi selalu akurat.
 */
var CACHE_NAME = 'bale-durian-shell-v1';
var APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/admin',
  '/admin.html',
  '/styles.css',
  '/config.js',
  '/app_public.js',
  '/app_admin.js',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(
        APP_SHELL_URLS.map(function (url) {
          return cache.add(url).catch(function () {
            return null;
          });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key.indexOf('bale-durian-shell-') === 0 && key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return Promise.resolve();
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (!req || req.method !== 'GET') {
    return;
  }

  var reqUrl;
  try {
    reqUrl = new URL(req.url);
  } catch (e) {
    return;
  }

  // Bypass Network-Only untuk API Google Apps Script, Googleusercontent, dan origin eksternal
  if (
    reqUrl.origin !== self.location.origin ||
    reqUrl.hostname.indexOf('script.google.com') !== -1 ||
    reqUrl.hostname.indexOf('googleusercontent.com') !== -1
  ) {
    return;
  }

  // Strategi Network-First dengan Cache Fallback untuk App Shell
  event.respondWith(
    fetch(req)
      .then(function (networkResponse) {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          var copy = networkResponse.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return networkResponse;
      })
      .catch(function () {
        return caches.match(req).then(function (cached) {
          if (cached) {
            return cached;
          }
          if (req.mode === 'navigate') {
            var fallbackPath = reqUrl.pathname.indexOf('/admin') === 0 ? '/admin.html' : '/index.html';
            return caches.match(fallbackPath);
          }
          return new Response('Offline — Koneksi internet dibutuhkan untuk memuat halaman ini.', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        });
      })
  );
});
