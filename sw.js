/* Guarda el juego en el dispositivo: si internet está lenta o caída, abre lo guardado.
   Siempre intenta primero la versión nueva, pero no la espera más de 2,5 s. */
'use strict';
var CAJA = 'cucas-v1', ESPERA = 2500;
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET' || r.url.indexOf(self.location.origin) !== 0) return;
  var clave = r.url.replace(/[?#].*$/, '');          // ?sala=XXXX no cambia el contenido
  e.respondWith(caches.open(CAJA).then(function (caja) {
    return caja.match(clave).then(function (guardado) {
      var red = fetch(r).then(function (res) { if (res.ok) caja.put(clave, res.clone()); return res; });
      if (!guardado) return red;
      return new Promise(function (listo) {
        var t = setTimeout(function () { listo(guardado); }, ESPERA);
        red.then(function (res) { clearTimeout(t); listo(res.ok ? res : guardado); }, function () { clearTimeout(t); listo(guardado); });
      });
    });
  }));
});
