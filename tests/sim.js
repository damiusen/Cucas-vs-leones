/* node tests/sim.js — reglas del juego, con la simulación de verdad y sin dependencias. */
'use strict';
var CL = require('../js/sim.js'), K = CL.CFG, DT = 1 / 60, mal = 0, bien = 0;

function grupo(t) { console.log('\n' + t); }
function ok(c, txt) { if (c) bien++; else mal++; console.log((c ? '  ok    ' : '  FALLA ') + txt); }
function cerca(a, b, tol, txt) { ok(Math.abs(a - b) <= tol, txt + ' (' + (Math.round(a * 1000) / 1000) + ', esperado ' + b + ')'); }

// Mapa de pruebas: cada cosa separada, con lugar para medir.
CL.MAPAS.push({ id: '_prueba', nombre: 'Prueba', bajada: '-', grilla: [
  '################################',
  '#C.C.C.C.C..................JJJ#',
  '#...........................JJJ#',
  '#...........................PPP#',
  '#...........................PPP#',
  '#..............................#',
  '#..####D####......####c####....#',
  '#..............................#',
  '#..............................#',
  '#..1..........1................#',
  '#..............................#',
  '#......#.......................#',
  '#.....~~~......................#',
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#..........................L.LL#',
  '################################'] });

/** Escenario: quien = [[rol, x, y], ...]; ids 0,1,2... Sin objetos ni inmunidad salvo que se pida. */
function armar(quien, op) {
  op = op || {};
  var s = new CL.Sim(quien.map(function (q, i) { return { id: i, rol: q[0] === 'L' ? 'leon' : 'cuca' }; }),
    { mapa: op.mapa || '_prueba', meta: op.meta || 99, semilla: op.semilla || 5 });
  quien.forEach(function (q, i) { var e = s.porId[i]; if (q.length > 1) { e.x = q[1]; e.y = q[2]; } if (!op.inmunes) e.inmune = 0; });
  if (!op.objetos) { s.objetos = []; s.porAparecer = []; }
  s.log = [];
  return s;
}
function correr(s, seg, dt, cada) {
  dt = dt || DT;
  for (var i = 0, n = Math.round(seg / dt); i < n; i++) {
    s.paso(dt); s.log = s.log.concat(s.eventos);
    if (cada && cada(s) === false) return;
  }
}
function hubo(s, tipo) { return s.log.filter(function (e) { return e.tipo === tipo; }); }
function boton(s, id) { var e = s.porId[id]; s.entrada(id, e.mx, e.my, (e.toques + 1) & 255); }
/** Pasos hasta que se cumpla algo, en segundos (o -1). */
function hasta(s, f, tope) { for (var t = 0; t < tope; t += DT) { s.paso(DT); s.log = s.log.concat(s.eventos); if (f(s)) return t + DT; } return -1; }
function presa(s, id) { s.capturar(s.leones[0], s.porId[id], 'contacto'); s.pausa = 0; }

// ------------------------------------------------------------------
grupo('Velocidades');
var LEJOS = ['L', 27.5, 14.5];
(function () {
  var s = armar([['L', 2, 8], ['C', 2, 14], ['C', 25, 1.5]]), l = s.porId[0], c = s.porId[1];
  s.entrada(0, 1, 0); s.entrada(1, 1, 0); correr(s, 2);
  cerca(c.x - 2, 10, 0.01, 'la cuca recorre 5 casillas por segundo');
  cerca(l.x - 2, 8, 0.01, 'el león recorre 4 casillas por segundo');
  cerca((c.x - 2) / (l.x - 2), 1.25, 0.001, 'proporción 5:4');
  s = armar([LEJOS, ['C', 11, 12]]); c = s.porId[1]; s.entrada(1, 1, 1); correr(s, 1);
  cerca(Math.sqrt(Math.pow(c.x - 11, 2) + Math.pow(c.y - 12, 2)), 5, 0.02, 'en diagonal no va más rápido');
  s = armar([LEJOS, ['C', 2, 14]]); c = s.porId[1]; s.entrada(1, 0.5, 0); correr(s, 1);
  cerca(c.x - 2, 2.5, 0.01, 'medio stick, media velocidad');
  s.entrada(1, NaN, NaN); var x = c.x; correr(s, 0.5); ok(c.x === x, 'una entrada NaN frena, no rompe');
  s = armar([LEJOS, ['C', 2, 14]]); c = s.porId[1]; s.entrada(1, 1, 0); correr(s, 1, 1 / 30);
  cerca(c.x - 2, 5, 0.01, 'misma velocidad a 30 pasos por segundo');
})();

grupo('Puertas y cañerías');
(function () {
  var s = armar([['L', 7.5, 8], ['C', 28, 15]]); s.entrada(0, 0, -1); correr(s, 1.2);
  ok(s.porId[0].y < 5.5, 'el león cruza la puerta pivotante');
  s = armar([LEJOS, ['C', 7.5, 8]]); s.entrada(1, 0, -1); correr(s, 1.2);
  ok(s.porId[1].y > 7.2, 'la cuca no');
  s = armar([LEJOS, ['C', 22.5, 8]]); s.entrada(1, 0, -1); correr(s, 1);
  ok(s.porId[1].y < 5.5, 'la cuca cruza la cañería');
  s = armar([['L', 22.5, 8], ['C', 3, 15]]); s.entrada(0, 0, -1); correr(s, 1.2);
  ok(s.porId[0].y > 7.3, 'el león no');
  s = armar([LEJOS, ['C', 22.8, 8]]); s.entrada(1, 0, -1); correr(s, 1.4);
  ok(s.porId[1].y < 5.5, 'entra a la cañería aunque venga corrida 0,3 (ayuda en esquinas)');
})();

grupo('Captura por contacto');
(function () {
  var s = armar([['L', 10, 14], ['C', 11.5, 14], ['C', 2, 2]]); s.entrada(0, 1, 0); correr(s, 0.5);
  var ev = hubo(s, 'captura')[0];
  ok(ev && ev.via === 'contacto' && ev.cuca === 1 && ev.leon === 0, 'tocar es atrapar');
  ok(s.porId[1].estado === 'presa' && s.mapa.tile(Math.floor(s.porId[1].x), Math.floor(s.porId[1].y)) === 'J', 'va a la celda');
  s = armar([['L', 10, 14], ['C', 10.75, 14]]); correr(s, 0.2); ok(!hubo(s, 'captura').length, 'a 0,75 todavía no (radio 0,72)');
  // Alrededor de una columna: todas las posiciones legales a distancia de captura.
  var r = CL.azar(4), rozan = 0, atraviesan = 0, pares = 0, peor = 0;
  s = armar([['L', 10, 14], ['C', 2, 2]]); var l = s.porId[0], c = s.porId[1];
  function legal(e, R) { var x = Math.max(7, Math.min(e.x, 8)), y = Math.max(11, Math.min(e.y, 12)); return Math.sqrt(Math.pow(e.x - x, 2) + Math.pow(e.y - y, 2)) >= R - 1e-6; }
  while (pares < 20000) {
    l.x = 6 + r() * 3; l.y = 10 + r() * 3; c.x = 6 + r() * 3; c.y = 10 + r() * 3;
    var dd = Math.sqrt(Math.pow(l.x - c.x, 2) + Math.pow(l.y - c.y, 2));
    if (dd > K.RADIO_CAPTURA || !legal(l, K.RADIO_LEON) || !legal(c, K.RADIO_CUCA)) continue;
    pares++;
    for (var i = 1, dentro = 0; i < 200; i++) if (s.mapa.tile(Math.floor(l.x + (c.x - l.x) * i / 200), Math.floor(l.y + (c.y - l.y) * i / 200)) === '#') dentro += dd / 200;
    if (dentro > 0 && s.hayPaso(l, c, false)) { rozan++; if (dentro > 0.11) atraviesan++; peor = Math.max(peor, dentro); }
  }
  ok(!atraviesan, 'no atrapa a través de una esquina (' + pares + ' pares legales, ' + rozan + ' apenas la rozan, máx. ' + peor.toFixed(2) + ')');
  s = armar([['L', 5.5, 7.4], ['C', 5.5, 5.6]]); l = s.porId[0]; c = s.porId[1]; l.y = 7.05; c.y = 6.4; s.contactos();
  ok(c.estado === 'libre', 'ni a través de una pared aunque la distancia dé');
  s = armar([['L', 22.5, 7.4], ['C', 22.5, 6.8]]); correr(s, 0.1); ok(s.porId[1].estado === 'libre', 'adentro de la cañería el contacto no vale');
  s = armar([['L', 10, 14], ['C', 11.5, 14], ['C', 2, 2]]); s.entrada(0, 1, 0);
  hasta(s, function (x) { return hubo(x, 'captura').length; }, 1); var t = s.tiempo; s.paso(DT); s.paso(DT);
  ok(s.tiempo === t && s.pausa > 0, 'micro-pausa: el reloj no corre mientras dura');
  var n = 0; while (s.pausa > 0 && n++ < 60) s.paso(DT); s.paso(DT); ok(s.tiempo < t && n <= 6, 'y termina sola (' + n + ' pasos)');
})();

grupo('Zarpazo');
(function () {
  function tiro(d, ang) {
    var s = armar([['L', 10, 14], ['C', 10 + d, 14], ['C', 2, 2]]); s.porId[0].ang = ang || 0;
    boton(s, 0); correr(s, 1.2); return s;
  }
  ok(hubo(tiro(2.5), 'captura').length === 1, 'agarra a 2,5 casillas');
  ok(hubo(tiro(2.9), 'captura').length === 1, 'y hasta 2,95 con el ancho de la mano');
  ok(!hubo(tiro(3.05), 'captura').length, 'a 3,05 no llega');
  ok(hubo(tiro(2.2, 0.4), 'captura').length === 1, 'ayuda de puntería con 0,4 rad de error');
  ok(!hubo(tiro(2.2, 0.9), 'captura').length, 'con 0,9 rad de error pifia');
  ok(hubo(tiro(2), 'captura')[0].via === 'zarpazo', 'queda anotado como zarpazo');

  var s = armar([['L', 10, 14], ['C', 2, 2]]), l = s.porId[0]; boton(s, 0);
  cerca(hasta(s, function () { return l.fase === 'estira'; }, 1), 0.2, 0.02, 'aviso de 0,2 s antes de soltar');
  ok(hubo(s, 'aviso').length === 1 && hubo(s, 'zarpazo').length === 1, 'eventos aviso y zarpazo, uno cada uno');
  hasta(s, function () { return l.fase === 'clavado'; }, 1); ok(hubo(s, 'pifia').length === 1, 'pifia si no agarra a nadie');
  s.entrada(0, 1, 0); var x = l.x, dur = hasta(s, function () { return l.fase === 'nada'; }, 1);
  cerca(dur, 0.5, 0.03, 'clavado 0,5 s'); cerca(l.x, x, 0.1, 'clavado no se mueve');
  s = armar([['L', 10, 14], ['C', 11.9, 14], ['C', 2, 2]]); l = s.porId[0]; l.ang = 0; boton(s, 0);
  hasta(s, function () { return hubo(s, 'captura').length; }, 1); hasta(s, function () { return l.fase !== 'vuelve'; }, 1);
  ok(l.fase === 'nada', 'si acierta no queda clavado');

  s = armar([['L', 10, 14], ['C', 2, 2]]); boton(s, 0); correr(s, 5.5); boton(s, 0); correr(s, 0.45);
  ok(hubo(s, 'aviso').length === 1, 'a los 5,9 s sigue en cooldown'); correr(s, 0.2);
  ok(hubo(s, 'aviso').length === 1, 'un toque hecho mucho antes de la recarga no se guarda'); boton(s, 0); correr(s, 0.05);
  ok(hubo(s, 'aviso').length === 2, 'a los 6 s sale otro');
  s = armar([['L', 10, 14], ['C', 2, 2]]); boton(s, 0); correr(s, 5.85); boton(s, 0); correr(s, 0.3); ok(hubo(s, 'aviso').length === 2, 'un toque apenas antes de la recarga sí sale');
  s = armar([LEJOS, ['C', 2, 2], ['C', 5, 5]]); presa(s, 1); correr(s, K.CONDENA_MAX - 1); ok(s.porId[1].estado === 'presa', 'sigue presa antes de cumplir'); correr(s, 1.2); ok(s.porId[1].estado === 'libre', 'a los 40 s sale sola');

  s = armar([['L', 5.4, 7.5], ['C', 5.4, 5.3]]); s.porId[0].ang = -Math.PI / 2; boton(s, 0); correr(s, 1);
  ok(!hubo(s, 'captura').length, 'la pared frena la mano');
  s = armar([['L', 7.5, 7.5], ['C', 7.5, 5.4]]); s.porId[0].ang = -Math.PI / 2; boton(s, 0); correr(s, 1);
  ok(hubo(s, 'captura').length === 1, 'la puerta pivotante no');
  s = armar([['L', 8.5, 13.5], ['C', 8.5, 11.4]]); s.porId[0].ang = -Math.PI / 2; boton(s, 0); correr(s, 1);
  ok(hubo(s, 'captura').length === 1, 'pasa por arriba del agua');
  s = armar([['L', 22.5, 7.6], ['C', 22.5, 6.5]]); s.porId[0].ang = -Math.PI / 2; boton(s, 0); correr(s, 1);
  ok(hubo(s, 'captura').length === 1, 'entra una casilla en la cañería');
  s = armar([['L', 10, 14], ['C', 11, 14.0]]); s.porId[1].inmune = 5; boton(s, 0); correr(s, 1);
  ok(!hubo(s, 'captura').length, 'a una inmune no la agarra');
})();

grupo('Botón con contador');
(function () {
  var s = armar([['L', 10, 14], ['C', 2, 2]]), l = s.porId[0];
  l.toques = l.toquesVistos = 255; s.entrada(0, 0, 0, 0); correr(s, 0.05);
  ok(hubo(s, 'aviso').length === 1, 'de 255 a 0 cuenta como toque');
  s = armar([['L', 10, 14], ['C', 2, 2]]); s.entrada(0, 0, 0, 0); correr(s, 0.05); ok(!hubo(s, 'aviso').length, 'repetir el mismo número no');
  s.entrada(0, 0, 0, 3); correr(s, 0.05); ok(hubo(s, 'aviso').length === 1, 'si se pierden paquetes y salta de 0 a 3, sale uno');
  s = armar([['L', 10, 14], ['C', 2, 2]]); s.entrada(0, 1, 0); correr(s, 0.05); ok(!hubo(s, 'aviso').length, 'mover sin mandar contador no dispara');
  s = armar([['L', 10, 14], ['C', 2, 2]]); s.entrada(1, 0, 0, 7); correr(s, 0.1); ok(!s.log.length, 'el botón de una cuca no hace nada');
  s.entrada('nadie', 1, 1, 9); ok(true, 'una entrada de un id desconocido se ignora');
})();

grupo('Gas');
(function () {
  var s = armar([LEJOS, ['C', 22.5, 7.5]]), c = s.porId[1]; s.entrada(1, 0, -1);
  hasta(s, function () { return c.enCano; }, 1); s.entrada(1, 0, 0);
  cerca(hasta(s, function () { return hubo(s, 'gas').length; }, 5), 3, 0.05, 'la fumigan a los 3 s');
  ok(!c.enCano && c.y > 7 && s.mapa.tile(Math.floor(c.x), Math.floor(c.y)) === '.', 'la expulsa por donde entró');
  s.entrada(1, 1, 0); var x = c.x; correr(s, 0.5); ok(c.x === x, 'queda mareada'); correr(s, 0.3); ok(c.x > x, 'y después se mueve');
  s = armar([LEJOS, ['C', 22.5, 7.5]]); c = s.porId[1]; s.entrada(1, 0, -1); hasta(s, function () { return c.enCano; }, 1);
  s.entrada(1, 0, 0); correr(s, 2); s.entrada(1, 0, -1); correr(s, 1); s.entrada(1, 0, 0); correr(s, 1.8);
  ok(!hubo(s, 'gas').length && c.gas === 0, 'si sale a tiempo el gas baja a cero');
})();

grupo('Alcantarillas');
(function () {
  var s = armar([LEJOS, ['C', 2.6, 9.5]]), c = s.porId[1]; s.entrada(1, 1, 0);
  hasta(s, function () { return c.tunel; }, 1); ok(!!c.tunel, 'pisar la boca es meterse');
  var t = hasta(s, function () { return !c.tunel; }, 5);
  cerca(t, 11 / 5, 0.05, 'cruza a 5 casillas por segundo'); cerca(c.x, 14.5, 0.1, 'sale por la otra boca');
  s.paso(DT); ok(!c.tunel, 'no se vuelve a meter al salir'); correr(s, 0.5); ok(!c.tunel && c.x > 15.8, 'sigue de largo');
  s.entrada(1, -1, 0); hasta(s, function () { return c.tunel; }, 2); hasta(s, function () { return !c.tunel; }, 5);
  cerca(c.x, 3.5, 0.1, 'vuelta: sale por la primera');
  s = armar([LEJOS, ['C', 2.6, 9.5]]); c = s.porId[1]; s.entrada(1, 1, 0); correr(s, 0.9); s.entrada(1, -1, 0);
  hasta(s, function () { return !c.tunel; }, 3); cerca(c.x, 3.5, 0.1, 'puede arrepentirse y pegar la vuelta');
  s = armar([['L', 8, 9.5], ['C', 2.6, 9.5]]); s.entrada(1, 1, 0); correr(s, 1.6); ok(s.porId[1].estado === 'libre', 'por abajo no la atrapan');
  s = armar([['L', 3, 9.5], ['C', 28, 1.5]]); s.entrada(0, 1, 0); correr(s, 1); cerca(s.porId[0].x, 7, 0.05, 'el león camina por arriba de la boca');
  s = armar([LEJOS, ['C', 2.6, 9.5]]); c = s.porId[1]; s.entrada(1, 1, 0); hasta(s, function () { return c.tunel; }, 1); correr(s, 0.5); s.entrada(1, 0, 0); correr(s, 3);
  ok(hubo(s, 'gas').length === 1 && !c.tunel, 'quedarse adentro también tiene gas'); cerca(c.x, 3.5, 0.01, 'sale por la boca más cercana');
  s = armar([LEJOS, ['C', 2.6, 9.5]]); c = s.porId[1]; s.objetos = [{ n: 9, tipo: 'plan', x: 8.5, y: 9.5, desde: 0 }]; s.entrada(1, 1, 0); correr(s, 2);
  ok(s.puntos === 0, 'por abajo no junta planes');
})();

grupo('Comodoro Py');
(function () {
  var s = armar([LEJOS, ['C', 28.5, 4], ['C', 5, 5], ['C', 6, 5], ['C', 2, 14]]); presa(s, 2); presa(s, 3);
  ok(s.porId[2].celda !== s.porId[3].celda, 'cada presa en su celda');
  s.entrada(2, 1, 0); correr(s, 0.1); ok(s.porId[2].estado === 'presa' && s.porId[2].vel === 0, 'una presa no se escapa sola');
  cerca(0.1 + hasta(s, function () { return hubo(s, 'libera').length; }, 3), 1.5, 0.04, 'libera en 1,5 s');
  var ev = hubo(s, 'libera')[0];
  ok(ev.cuantas === 2 && ev.cuca === 1 && s.cucas.every(function (c) { return c.estado === 'libre'; }), 'salen todas juntas');
  ok(s.mapa.tile(Math.floor(s.porId[2].x), Math.floor(s.porId[2].y)) === 'P' && s.porId[2].inmune > 0 && s.porId[1].inmune > 0, 'salen por la puerta con inmunidad (la que libera también)');
  ok(s.porId[1].stats.liberadas === 2, 'se anota en las estadísticas');
  s = armar([LEJOS, ['C', 28.5, 4], ['C', 5, 5]]); presa(s, 2); correr(s, 1.4); ok(!hubo(s, 'libera').length && s.liberando > 0.9, 'a los 1,4 s todavía no');
  s.entrada(1, 0, 1); correr(s, 0.6); ok(s.liberando < 0.8, 'si se va, el progreso baja');
  s = armar([['L', 28.5, 3.5], ['C', 5, 5], ['C', 5, 14]]); presa(s, 1); correr(s, 2); ok(!hubo(s, 'libera').length && s.liberando === 0, 'el león no libera a nadie');
  s = armar([LEJOS, ['C', 28.5, 4], ['C', 5, 5]]); correr(s, 2); ok(s.liberando === 0, 'sin presas no pasa nada');
})();

grupo('Inmunidad');
(function () {
  var s = armar([['L', 10, 14], ['C', 10.5, 14], ['C', 2, 2]]); s.porId[1].inmune = K.INMUNIDAD_LIBERADO;
  cerca(hasta(s, function () { return hubo(s, 'captura').length; }, 5), K.INMUNIDAD_LIBERADO, 0.05, 'mientras dura no la atrapan; después sí');
  s = armar([LEJOS, ['C', 2, 2]], { inmunes: true }); ok(s.porId[1].inmune === K.INMUNIDAD_INICIO, 'arrancan con inmunidad de inicio');
})();

grupo('Final de la partida');
(function () {
  var s = armar([LEJOS, ['C', 10, 14]], { meta: 3 });
  s.objetos = [{ n: 1, tipo: 'plan', x: 10.2, y: 14, desde: 0 }, { n: 2, tipo: 'caja', x: 12, y: 14, desde: 0 }];
  s.paso(DT); ok(s.puntos === 1 && !s.fin, 'el plan social vale 1'); s.entrada(1, 1, 0); correr(s, 0.6);
  ok(s.puntos === 3 && s.fin && s.fin.gana === 'cucas' && s.fin.motivo === 'meta', 'la caja vale 2 y con la meta ganan las cucas');
  ok(hubo(s, 'fin').length === 1, 'un solo evento de fin'); var t = s.t, x = s.porId[1].x; correr(s, 1); ok(s.t === t && s.porId[1].x === x, 'después del final no se mueve nada');
  s = armar([LEJOS, ['C', 2, 2]]); correr(s, K.DURACION - 0.1); ok(!s.fin, 'a las 4:59,9 sigue'); correr(s, 0.2);
  ok(s.fin && s.fin.gana === 'leones' && s.fin.motivo === 'tiempo' && s.tiempo === 0, 'a los 5:00 ganan los leones');
  s = armar([['L', 10, 14], ['C', 5, 5], ['C', 11.4, 14]]); presa(s, 1); s.entrada(0, 1, 0); correr(s, 0.5);
  ok(s.fin && s.fin.gana === 'leones' && s.fin.motivo === 'presas', 'con todas presas ganan los leones');
  ok(K.DURACION === 300, 'la partida dura 5 minutos');
})();

grupo('Leones por cantidad de jugadores');
ok([3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(CL.cuantosLeones).join('') === '1112223333', '3 a 5: uno · 6 a 8: dos · 9 a 12: tres');
ok([3, 4, 5, 6, 7, 8, 9, 10, 11, 12].every(function (n) { var m = CL.metaSugerida(n); return m >= K.META_MIN && m <= K.META_MAX; }), 'meta sugerida válida para cada tamaño de grupo');

grupo('Objetos en zonas válidas (con cucas moviéndose al azar)');
(function () {
  CL.MAPAS.forEach(function (def) {
    if (def.id[0] === '_') return;
    [3, 12].forEach(function (n) {
      var L = CL.cuantosLeones(n), q = [], malos = 0, cajasLejos = 0, cajas2 = 0, tope = n - L <= 4 ? 3 : 4, sobran = 0, vistos = {}, tot = 0, encimados = 0, minimo = 9;
      for (var i = 0; i < n; i++) q.push([i < L ? 'L' : 'C']);
      var s = armar(q, { mapa: def.id, meta: 1e9, objetos: true, semilla: n }), r = CL.azar(3), m = s.mapa;
      ok(s.objetos.length === tope, def.id + ' con ' + n + ': arranca con ' + tope + ' objetos');
      for (var k = 0; k < 60 * 240 && !s.fin; k++) {
        if (k % 20 === 0) s.cucas.forEach(function (c) { var a = r() * 6.3; s.entrada(c.id, Math.cos(a), Math.sin(a)); c.inmune = 9; });
        s.paso(DT);
        // Se junta uno a dedo cada tanto para que haya mucha rotación.
        if (k % 30 === 0 && s.objetos.length) { var c = s.cucas[0], o0 = s.objetos[0]; if (c.estado === 'libre' && !c.tunel) { c.x = o0.x; c.y = o0.y; } }
        if (s.objetos.length > tope) sobran++;
        if (s.objetos.filter(function (o) { return o.tipo === 'caja'; }).length > K.MAX_CAJAS) cajas2++;
        s.objetos.forEach(function (o) {
          if (vistos[o.n]) return; vistos[o.n] = 1; tot++;
          var tx = Math.floor(o.x), ty = Math.floor(o.y), ch = m.tile(tx, ty), d = Math.sqrt(Math.pow(o.x - m.centro.x, 2) + Math.pow(o.y - m.centro.y, 2));
          if ('.LC'.indexOf(ch) < 0 || !m.alcanceCuca[ty * m.W + tx] || !m.alcanceLeon[ty * m.W + tx]) malos++;
          if (o.tipo === 'caja' && d > K.RADIO_CAJA) cajasLejos++;
          s.objetos.forEach(function (b) { if (b !== o && Math.sqrt(Math.pow(b.x - o.x, 2) + Math.pow(b.y - o.y, 2)) < K.DIST_ENTRE_OBJETOS - 1e-9) encimados++; });
        });
        minimo = Math.min(minimo, s.objetos.length + s.porAparecer.length);
      }
      ok(tot > 60 && !malos && !cajasLejos && !cajas2 && !sobran && !encimados, tot + ' objetos: en piso de los dos bandos, cajas cerca del centro, una caja por vez, nunca más de ' + tope);
      ok(minimo === tope, 'ningún objeto se pierde (siempre ' + tope + ' entre los que están y los que vienen)');
    });
  });
  var s = armar([LEJOS, ['C', 10, 14]]); s.objetos = [{ n: 1, tipo: 'plan', x: 10, y: 14, desde: 0 }]; s.paso(DT);
  cerca(hasta(s, function () { return s.objetos.length; }, 60), K.REAPARICION, 0.05, 'el siguiente aparece a los ' + K.REAPARICION + ' s');
})();

grupo('Nadie termina adentro de una pared');
(function () {
  var total = 0;
  CL.MAPAS.forEach(function (def) {
    if (def.id[0] === '_') return;
    var peor = 0, malos = [], pasos = 0, salidas = 0, saltos = 0;
    [1 / 60, 1 / 30, 1 / 20].forEach(function (dt, v) {
      for (var g = 0; g < 4; g++) {
        var q = [], i, r = CL.azar(100 * v + g), prev = {};
        for (i = 0; i < 12; i++) q.push([i < 3 ? 'L' : 'C']);
        var s = armar(q, { mapa: def.id, meta: 1e9, objetos: true, semilla: g + 1 }), m = s.mapa;
        for (var k = 0; k < 6000; k++) {
          s.gente.forEach(function (e, n) {
            // Rumbos sostenidos contra las paredes, más algún temblequeo.
            if ((k + n * 7) % (10 + n * 9) === 0) { var a = r() < 0.5 ? Math.floor(r() * 8) * Math.PI / 4 : r() * 6.3; s.entrada(e.id, Math.cos(a), Math.sin(a), r() < 0.2 ? (e.toques + 1) & 255 : e.toques); }
          });
          s.paso(dt); pasos++;
          if (s.fin) { s.fin = null; s.cucas.forEach(function (c, n) { c.estado = 'libre'; c.x = m.cucas[n % m.cucas.length].x; c.y = m.cucas[n % m.cucas.length].y; }); prev = {}; }
          var tele = {}; s.eventos.forEach(function (e) { if (e.cuca !== undefined) tele[e.cuca] = 1; (e.presas || []).forEach(function (p) { tele[p] = 1; }); });
          s.gente.forEach(function (e) {
            if (!isFinite(e.x + e.y + e.ang)) malos.push('NaN'); if (e.estado === 'presa' || e.tunel) { prev[e.id] = null; return; }
            var leon = e.rol === 'leon', R = leon ? K.RADIO_LEON : K.RADIO_CUCA, tx = Math.floor(e.x), ty = Math.floor(e.y);
            if (m.bloquea(tx, ty, leon)) { salidas++; if (malos.length < 5) malos.push(e.rol + ' en ' + e.x.toFixed(2) + ',' + e.y.toFixed(2) + ' ' + m.tile(tx, ty)); }
            for (var y = ty - 1; y <= ty + 1; y++) for (var x = tx - 1; x <= tx + 1; x++) if (m.bloquea(x, y, leon)) {
              var cx = Math.max(x, Math.min(e.x, x + 1)), cy = Math.max(y, Math.min(e.y, y + 1));
              peor = Math.max(peor, R - Math.sqrt(Math.pow(e.x - cx, 2) + Math.pow(e.y - cy, 2)));
            }
            var p = prev[e.id]; if (p && !tele[e.id] && Math.sqrt(Math.pow(e.x - p[0], 2) + Math.pow(e.y - p[1], 2)) > 5 * dt * 2.05) saltos++;
            prev[e.id] = [e.x, e.y];
          });
        }
      }
    });
    total += pasos;
    ok(!salidas && !malos.length, def.id + ': ' + pasos + ' pasos con 12 jugadores al azar, nadie en una pared' + (malos.length ? ' → ' + malos.join(' | ') : ''));
    ok(peor < 0.1, def.id + ': lo máximo que alguien se incrusta de costado es ' + peor.toFixed(3) + ' casillas');
    ok(!saltos, def.id + ': nadie pega saltos (' + saltos + ')');
  });
})();

grupo('Determinismo y premios');
(function () {
  function una(sem) {
    var q = [['L'], ['L'], ['C'], ['C'], ['C'], ['C']], s = armar(q, { mapa: '9dejulio', objetos: true, semilla: sem }), r = CL.azar(8);
    for (var k = 0; k < 4000; k++) { if (k % 15 === 0) s.gente.forEach(function (e) { var a = r() * 6.3; s.entrada(e.id, Math.cos(a), Math.sin(a), Math.floor(k / 200)); }); s.paso(DT); }
    return JSON.stringify([s.t, s.puntos, s.gente.map(function (e) { return [e.x, e.y, e.estado]; }), s.objetos, s.premios()]);
  }
  ok(una(3) === una(3), 'misma semilla, misma partida'); ok(una(3) !== una(4), 'otra semilla, otra partida');
  var s = armar([['L', 10, 14], ['C', 5, 5], ['C', 6, 14]]); presa(s, 1); correr(s, 6);
  var p = s.premios(); ok(p.some(function (x) { return x.premio === 'motosierra' && x.id === 0 && x.detalle === '1 captura'; }), 'premio de la motosierra con singular correcto');
  ok(p.some(function (x) { return x.premio === 'noqui'; }), 'siempre hay ñoqui del mes');
})();

console.log(mal ? '\nMAL: ' + mal + ' fallas, ' + bien + ' bien' : '\nReglas bien (' + bien + ' comprobaciones).');
process.exit(mal ? 1 : 0);
