/* node tests/mapas.js — valida todos los mapas de CL.MAPAS y se prueba a sí mismo con mapas rotos. */
'use strict';
var CL = require('../js/maps.js'), mal = 0;
function ok(c, txt) { console.log((c ? '  ok    ' : '  FALLA ') + txt); if (!c) mal++; }

var ids = {};
CL.MAPAS.forEach(function (def) {
  console.log('\n' + def.nombre + ' (' + def.id + ')');
  ok(!ids[def.id], 'id único'); ids[def.id] = 1;
  ok(def.nombre && def.bajada, 'tiene nombre y bajada');
  var r = CL.validarMapa(def);
  ok(!r.errores.length, 'sin errores' + (r.errores.length ? ':\n          ' + r.errores.join('\n          ') : ''));
  r.avisos.forEach(function (a) { console.log('  aviso ' + a); });
  if (r.errores.length) return;
  var m = CL.cargarMapa(def.id);
  console.log('        ' + m.objetos.length + ' casillas para planes, ' +
    m.objetos.filter(function (o) { return o.d <= CL.CFG.RADIO_CAJA; }).length + ' para cajas, ' +
    m.tuneles.length + ' alcantarillas, ' + m.puertas.length + ' casillas de puerta, ' +
    m.cucas.length + ' apariciones de cuca y ' + m.leones.length + ' de león');
  ok(m.celdas.length >= 8, 'entran 8 o más presas en Comodoro Py (' + m.celdas.length + ')');
  ok(m.objetos.every(function (o) {
    return !m.bloquea(Math.floor(o.x), Math.floor(o.y), true) && !m.bloquea(Math.floor(o.x), Math.floor(o.y), false);
  }), 'los objetos aparecen donde pisan los dos bandos');
});

console.log('\nEl validador se da cuenta de los mapas rotos');
var base = CL.MAPAS[0];
function roto(nombre, cambio) {
  var g = base.grilla.slice(); cambio(g);
  ok(CL.validarMapa({ id: 'x', nombre: 'x', bajada: 'x', grilla: g }).errores.length > 0, nombre);
}
function poner(g, x, y, ch) { g[y] = g[y].slice(0, x) + ch + g[y].slice(x + 1); }
function todo(g, a, b) { for (var i = 0; i < g.length; i++) g[i] = g[i].split(a).join(b); }
roto('borde abierto', function (g) { poner(g, 0, 5, '.'); });
roto('fila corta', function (g) { g[3] = g[3].slice(1); });
roto('letra desconocida', function (g) { poner(g, 5, 5, 'Z'); });
roto('alcantarilla con una sola boca', function (g) { poner(g, 10, 4, '.'); });
roto('sin puerta de Comodoro Py', function (g) { todo(g, 'P', '#'); });
roto('sin leones', function (g) { todo(g, 'L', '.'); });
roto('cañería tapada de un lado', function (g) { poner(g, 7, 7, '#'); });
roto('rincón donde el león no llega', function (g) { poner(g, 2, 7, 'c'); poner(g, 1, 6, '#'); poner(g, 1, 8, '#'); poner(g, 3, 7, '#'); poner(g, 2, 8, '#'); });

console.log(mal ? '\nMAL: ' + mal + ' fallas' : '\nMapas bien.');
process.exit(mal ? 1 : 0);
