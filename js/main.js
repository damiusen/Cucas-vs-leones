/* ¿Tele o celular? Con ?sala=ABCD es joystick; un celular sin código elige; todo lo demás es pantalla. */
(function (root) {
  'use strict';
  var CL = root.CL, d = root.document, ua = root.navigator.userAgent;
  var esTele = /TV|Tizen|Web0S|WebOS|BRAVIA|CrKey|AFT|Viera|VIDAA|Hbb/i.test(ua);
  var esCelu = !esTele && /iPhone|iPod|Android.*Mobile/i.test(ua);
  var sala = CL.param('sala').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  var pantalla = CL.param('pantalla') || (!sala && !esCelu);
  d.body.className = pantalla ? 'modo-tele' : 'modo-pad';
  if (pantalla) CL.tele = new CL.Tele(d.getElementById('tele'));
  else CL.PadApp.iniciar(d.getElementById('pad'), sala);
  // Copia local para la próxima vez (solo con https; si no se puede, no pasa nada).
  if (root.navigator.serviceWorker && root.location.protocol === 'https:') {
    root.addEventListener('load', function () { root.navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})(window);
