/* node tests/balance.js            — cientos de partidas entre bots con el config.js actual (~1 minuto)
   Opciones: --partidas=N por mapa y tamaño (si no, todas las que entren en --segundos=50)  --jugadores=3,6,9  --estricto (falla si el balance se va de rango)

   Los bots se sortean entre torpes y muy buenos, así que miden un promedio de familia, no un torneo.
   Falla (código 1) si una partida no termina, un bot se traba, alguien se queda en el gas o piensan caro. */
'use strict';
var cp = require('child_process'), os = require('os');
var CL = require('../js/bots.js'), K = CL.CFG;

var op = {}; process.argv.slice(2).forEach(function (a) { var p = a.replace(/^--/, '').split('='); op[p[0]] = p[1] === undefined ? true : p[1]; });
var DT = 1 / 30;      // alcanza para el balance y es el doble de rápido; las reglas se prueban a 1/60 en sim.js

function partida(mapa, n, semilla) {
  var L = CL.cuantosLeones(n), jug = [], i, r = CL.azar(semilla * 977 + n);
  for (i = 0; i < n; i++) jug.push({ id: i, rol: i < L ? 'leon' : 'cuca' });
  var meta = CL.metaSugerida(n), sim = new CL.Sim(jug, { mapa: mapa, meta: meta, semilla: semilla });
  var bots = jug.map(function (j) { return new CL.Bot(sim, j.id, semilla * 131 + j.id, { habilidad: 0.2 + r() * 0.7 }); });
  var o = { cap: 0, zar: 0, pif: 0, lib: 0, gas: 0, tun: 0, pasos: 0, quieto: 0, piso: 0 };
  while (!sim.fin && o.pasos < 400 * 30) {
    for (i = 0; i < n; i++) bots[i].pensar(DT);
    sim.paso(DT); o.pasos++; o.piso += sim.objetos.length;
    sim.eventos.forEach(function (e) {
      if (e.tipo === 'captura') { o.cap++; if (e.via === 'zarpazo') o.zar++; } else if (e.tipo === 'pifia') o.pif++;
      else if (e.tipo === 'libera') o.lib++; else if (e.tipo === 'gas') o.gas++; else if (e.tipo === 'tunel' && e.entra) o.tun++;
    });
  }
  o.trabas = 0; bots.forEach(function (b) { o.trabas += b.trabas; });
  o.t = sim.t; o.puntos = sim.puntos; o.meta = meta; o.fin = sim.fin ? sim.fin.motivo : 'infinita'; o.gente = n;
  return o;
}

if (op.hijo) {
  var a = JSON.parse(op.hijo), sale = [];
  for (var s = 0; s < a.partidas; s++) sale.push(partida(a.mapa, a.n, a.desde + s));
  process.stdout.write(JSON.stringify(sale));
} else principal();

function principal() {
  var N = +op.partidas || 200, LIMITE = op.partidas ? 1e9 : (+op.segundos || 50) * 1000, tam = op.jugadores ? String(op.jugadores).split(',').map(Number) : [3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  var mapas = CL.MAPAS.map(function (m) { return m.id; }), tareas = [], res = {}, vivos = 0, t0 = Date.now(), TANDA = 10, roto = 0;
  tam.forEach(function (n) { mapas.forEach(function (m) { res[n + m] = []; }); });
  for (var d = 0; d < N; d += TANDA) tam.forEach(function (n) { mapas.forEach(function (m) { tareas.push({ n: n, mapa: m, desde: 1 + d, partidas: Math.min(TANDA, N - d) }); }); });
  console.log('Balance con ' + 'config.js' + ', bots de habilidad 0,2 a 0,9');
  (function seguir() {
    if (Date.now() - t0 > LIMITE) tareas = [];
    while (vivos < Math.max(2, os.cpus().length) && tareas.length) lanzar(tareas.shift());
    if (!vivos && !tareas.length) informe();
    function lanzar(t) {
      vivos++;
      var args = [__filename, '--hijo=' + JSON.stringify(t)];
      cp.execFile(process.execPath, args, { maxBuffer: 1 << 24 }, function (e, sal, err) {
        vivos--;
        if (e) { roto++; console.log('FALLA la tanda ' + JSON.stringify(t) + '\n' + err); } else res[t.n + t.mapa] = res[t.n + t.mapa].concat(JSON.parse(sal));
        seguir();
      });
    }
  })();

  function informe() {
    var todas = [], fuera = [], mal = roto;
    function p(v, a) { v = String(v); while (v.length < a) v = ' ' + v; return v; }
    function prom(l, f) { return l.reduce(function (s, o) { return s + f(o); }, 0) / l.length; }
    function pct(l, f) { return Math.round(100 * prom(l, function (o) { return f(o) ? 1 : 0; })); }
    function reloj(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + s % 60; }
    function fila(rot, l) {
      var d = l.map(function (o) { return o.t; }).sort(function (x, y) { return x - y; }), q = function (k) { return reloj(d[Math.floor((d.length - 1) * k)]); };
      console.log(p(rot, 18) + p(l[0].meta, 6) + p(pct(l, function (o) { return o.fin === 'meta'; }) + '%', 8) + p(q(0.5), 8) + p(q(0.1) + '-' + q(0.9), 12) +
        p(prom(l, function (o) { return o.puntos; }).toFixed(1), 8) + p(prom(l, function (o) { return o.cap; }).toFixed(1), 7) + p(prom(l, function (o) { return o.zar; }).toFixed(1), 7) +
        p(prom(l, function (o) { return o.pif; }).toFixed(1), 7) + p(prom(l, function (o) { return o.lib; }).toFixed(1), 6) +
        p(pct(l, function (o) { return o.fin === 'presas'; }) + '/' + pct(l, function (o) { return o.fin === 'tiempo'; }), 12) + p((prom(l, function (o) { return o.piso / o.pasos; })).toFixed(1), 7));
    }
    console.log('\n' + p('', 18) + p('meta', 6) + p('cucas', 8) + p('dura', 8) + p('10-90%', 12) + p('puntos', 8) + p('capt.', 7) + p('zarp.', 7) + p('pifias', 7) + p('lib.', 6) + p('presas/t.', 12) + p('en piso', 8));
    tam.forEach(function (n) {
      var L = CL.cuantosLeones(n), junto = [];
      console.log(n + ' jugadores: ' + (n - L) + ' cucas, ' + L + (L > 1 ? ' leones' : ' león'));
      mapas.forEach(function (m) { if (!res[n + m].length) return; fila(m, res[n + m]); junto = junto.concat(res[n + m]); });
      if (!junto.length) return;
      fila('los dos', junto); todas = todas.concat(junto);
      var g = pct(junto, function (o) { return o.fin === 'meta'; }), d = junto.map(function (o) { return o.t; }).sort(function (x, y) { return x - y; })[junto.length >> 1];
      if (g < 45 || g > 60) fuera.push(n + ' jugadores: ganan cucas ' + g + '%'); if (d < 120) fuera.push(n + ' jugadores: dura ' + reloj(d));
    });
    console.log('');
    function control(c, t) { console.log((c ? '  ok    ' : '  FALLA ') + t); if (!c) mal++; }
    if (todas.length) {
      var min = prom(todas, function (o) { return o.t * o.gente; }) / 60, trabas = prom(todas, function (o) { return o.trabas; }) / min;
      control(!pct(todas, function (o) { return o.fin === 'infinita'; }), todas.length + ' partidas (' + tam.map(function (n) { return n + ': ' + mapas.reduce(function (s, m) { return s + res[n + m].length; }, 0); }).join(', ') + '), todas terminan');
      control(trabas < 0.05, 'los bots casi no se traban: ' + trabas.toFixed(4) + ' veces por minuto de bot');
      control(prom(todas, function (o) { return o.gas; }) / min < 0.05, 'no se quedan en el gas: ' + (prom(todas, function (o) { return o.gas; }) / min).toFixed(4) + ' fumigadas por minuto de bot');
      control(prom(todas, function (o) { return o.tun; }) > 0, 'usan las alcantarillas: ' + prom(todas, function (o) { return o.tun; }).toFixed(2) + ' por partida');
      var ms = costo(); control(ms < 0.5, '12 bots piensan en ' + ms.toFixed(3) + ' ms por paso en esta máquina');
    }
    if (fuera.length) { console.log('\n' + (op.estricto ? '  FALLA ' : '  aviso ') + 'fuera de rango (45 a 60% y 2 minutos o más):\n          ' + fuera.join('\n          ')); if (op.estricto) mal++; }
    console.log('\n' + (mal ? 'MAL: ' + mal + ' fallas' : 'Bots bien') + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)');
    process.exit(mal ? 1 : 0);
  }
}

function costo() {
  var jug = [], i, t = 0, n = 0; for (i = 0; i < 12; i++) jug.push({ id: i, rol: i < 3 ? 'leon' : 'cuca' });
  var sim = new CL.Sim(jug, { mapa: '9dejulio', meta: 1e9, semilla: 3 }), bots = jug.map(function (j) { return new CL.Bot(sim, j.id, j.id); });
  for (i = 0; i < 6000 && !sim.fin; i++) { var a = process.hrtime(); bots.forEach(function (b) { b.pensar(DT); }); a = process.hrtime(a); t += a[0] * 1e3 + a[1] / 1e6; n++; sim.paso(DT); }
  return t / n;
}
