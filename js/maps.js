/* Mapas como datos + validador automático. Para agregar un mapa: sumar una
   entrada a CL.MAPAS con 18 filas de 32 letras y correr `node tests/mapas.js`.

   Leyenda
     #  edificio / pared          M  parada del Metrobús (sólida)
     T  árbol o cantero           O  hito central (sólido)
     ~  agua o cantero bajo: nadie pasa, pero la mano del león sí
     .  piso                      i  interior (piso; se llega por puertas)
     D  puerta pivotante: solo leones
     c  cañería / reja: solo cucas
     1-9 alcantarilla: dos bocas con el mismo número, unidas por abajo
     J  celda de Comodoro Py      P  puerta de Comodoro Py (acá se libera)
     L  aparición de león         C  aparición de cuca */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  if (typeof module !== 'undefined' && module.exports && !CL.CFG) require('./config.js');

  CL.ANCHO = 32; CL.ALTO = 18;

  CL.MAPAS = [
    {
      id: '9dejulio',
      nombre: 'Av. 9 de Julio',
      bajada: 'Carriles abiertos: territorio de león. Las alcantarillas te salvan.',
      grilla: [
        '################################',
        '#C.C..#iiiiii#....#iiiiii##JJJJ#',
        '#.....DiiiiiiD....Diiiiii##JJJJ#',
        '#.C...###DD###....###DD###.PPPP#',
        '#.........1..........2.....PPPP#',
        '#..C...........................#',
        '#...MMMcMMM..........MMMcMMM...#',
        '#..............OO..............#',
        '#.C..T.........OO.........T....#',
        '#....T.........OO.........T..L.#',
        '#..............OO..............#',
        '#...MMMcMMM..........MMMcMMM...#',
        '#..C...........................#',
        '#.........1..........2.......L.#',
        '#.C...###DD###....###DD###.....#',
        '#.....DiiiiiiD....DiiiiiiD.....#',
        '#C.C..#iiiiii#....#iiiiii#...L.#',
        '################################'
      ]
    },
    {
      id: 'plazademayo',
      nombre: 'Casa Rosada y Plaza de Mayo',
      bajada: 'Rejas para las cucas, puertas de la Rosada para el león.',
      grilla: [
        '################################',
        '#C..C.#####iiiiiiiiii######JJJJ#',
        '#.....#####iiiiiiiiii######JJJJ#',
        '#.C...#######DD##DD#######.PPPP#',
        '#....C.....................PPPP#',
        '#...#DD##c####....####c##DD#...#',
        '#...#......................#...#',
        '#...#..~~~............~~~..#...#',
        '#...D..~~~.....OO.....~~~..D.L.#',
        '#.C.c..........OO..........c...#',
        '#...D..~~~.....OO.....~~~..D.L.#',
        '#...#..~~~............~~~..#...#',
        '#...#......................#...#',
        '#...#DD##c####....####c##DD#...#',
        '#....C.........................#',
        '#.C...###DD###....###DD###...L.#',
        '#C..C.DiiiiiiD....DiiiiiiD.....#',
        '################################'
      ]
    }
  ];

  var SOLIDO = { '#': 1, 'M': 1, 'T': 1, 'O': 1, '~': 1, 'J': 1 };

  function esBoca(ch) { return ch >= '1' && ch <= '9'; }

  /** Convierte la grilla en un mapa listo para simular. Se cachea por id. */
  var cache = {};
  CL.cargarMapa = function (id) {
    if (cache[id]) return cache[id];
    for (var i = 0; i < CL.MAPAS.length; i++)
      if (CL.MAPAS[i].id === id) return (cache[id] = CL.compilarMapa(CL.MAPAS[i]));
    return CL.cargarMapa(CL.MAPAS[0].id);
  };

  CL.compilarMapa = function (def) {
    var g = def.grilla, H = g.length, W = g[0].length, x, y, ch;
    var m = {
      id: def.id, nombre: def.nombre, bajada: def.bajada, grilla: g, W: W, H: H,
      leones: [], cucas: [], celdas: [], puertaCarcel: [], tuneles: [], puertas: [],
      centro: { x: W / 2, y: H / 2 }, objetos: []
    };
    var bocas = {};
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      ch = g[y].charAt(x);
      var c = { x: x + 0.5, y: y + 0.5 };
      if (ch === 'L') m.leones.push(c);
      else if (ch === 'C') m.cucas.push(c);
      else if (ch === 'J') m.celdas.push(c);
      else if (ch === 'P') m.puertaCarcel.push(c);
      else if (ch === 'D') m.puertas.push(c);
      else if (esBoca(ch)) (bocas[ch] = bocas[ch] || []).push(c);
    }
    for (var k in bocas) if (bocas[k].length === 2) {
      var a = bocas[k][0], b = bocas[k][1], dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy);
      m.tuneles.push({ n: k, a: a, b: b, largo: L, ux: dx / L, uy: dy / L });
    }
    m.tile = function (tx, ty) {
      return tx < 0 || ty < 0 || tx >= W || ty >= H ? '#' : g[ty].charAt(tx);
    };
    m.bloquea = function (tx, ty, esLeon) {
      var t = m.tile(tx, ty);
      if (SOLIDO[t]) return true;
      return esLeon ? t === 'c' : t === 'D';
    };
    // Lo que frena la mano del león (el agua y las puertas no).
    m.frenaMano = function (tx, ty) {
      var t = m.tile(tx, ty);
      return !!SOLIDO[t] && t !== '~';
    };
    // Zona de objetos: piso al que llegan los dos bandos, lejos de la cárcel.
    var rc = CL.alcance(m, false), rl = CL.alcance(m, true);
    m.alcanceCuca = rc; m.alcanceLeon = rl;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      ch = g[y].charAt(x);
      if ((ch === '.' || ch === 'L' || ch === 'C') && rc[y * W + x] && rl[y * W + x])
        m.objetos.push({ x: x + 0.5, y: y + 0.5,
          d: Math.sqrt(Math.pow(x + 0.5 - W / 2, 2) + Math.pow(y + 0.5 - H / 2, 2)) });
    }
    return m;
  };

  /** Casillas alcanzables desde las apariciones del bando (1 = alcanza). */
  CL.alcance = function (m, esLeon, desde) {
    var W = m.W, H = m.H, v = new Uint8Array(W * H), cola = [], i;
    var ini = desde ? [desde] : (esLeon ? m.leones.slice(0, 1) : m.cucas.slice(0, 1));
    function meter(x, y) {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      if (v[y * W + x] || m.bloquea(x, y, esLeon)) return;
      v[y * W + x] = 1; cola.push([x, y]);
    }
    for (i = 0; i < ini.length; i++) meter(Math.floor(ini[i].x), Math.floor(ini[i].y));
    while (cola.length) {
      var p = cola.pop();
      meter(p[0] + 1, p[1]); meter(p[0] - 1, p[1]); meter(p[0], p[1] + 1); meter(p[0], p[1] - 1);
      if (!esLeon) for (i = 0; i < m.tuneles.length; i++) {
        var t = m.tuneles[i];
        if (Math.floor(t.a.x) === p[0] && Math.floor(t.a.y) === p[1]) meter(Math.floor(t.b.x), Math.floor(t.b.y));
        if (Math.floor(t.b.x) === p[0] && Math.floor(t.b.y) === p[1]) meter(Math.floor(t.a.x), Math.floor(t.a.y));
      }
    }
    return v;
  };

  /** Devuelve { errores: [], avisos: [] }. Sin errores = mapa jugable. */
  CL.validarMapa = function (def) {
    var e = [], w = [], g = def.grilla, x, y, i, ch, cuenta = {};
    if (g.length !== CL.ALTO) e.push('tiene ' + g.length + ' filas, van ' + CL.ALTO);
    for (y = 0; y < g.length; y++) {
      if (g[y].length !== CL.ANCHO) e.push('fila ' + y + ': ' + g[y].length + ' letras, van ' + CL.ANCHO);
      for (x = 0; x < g[y].length; x++) {
        ch = g[y].charAt(x);
        if ('#MTO~.iDcJPLC123456789'.indexOf(ch) < 0) e.push('letra desconocida "' + ch + '" en ' + x + ',' + y);
        if ((x === 0 || y === 0 || x === CL.ANCHO - 1 || y === CL.ALTO - 1) && ch !== '#') e.push('borde abierto en ' + x + ',' + y);
        cuenta[ch] = (cuenta[ch] || 0) + 1;
      }
    }
    if (e.length) return { errores: e, avisos: w };
    var m = CL.compilarMapa(def), W = m.W, H = m.H, C = m.alcanceCuca, L = m.alcanceLeon;
    if (m.leones.length < 3) e.push('hacen falta 3 apariciones de león');
    if (m.cucas.length < 5) e.push('hacen falta al menos 5 apariciones de cuca');
    for (i = 1; i <= 9; i++) if (cuenta[i] && cuenta[i] !== 2) e.push('la alcantarilla ' + i + ' tiene que tener dos bocas');
    function en(v, p) { return v[Math.floor(p.y) * W + Math.floor(p.x)]; }
    m.cucas.forEach(function (p) { if (!en(C, p)) e.push('aparición de cuca aislada en ' + p.x + ',' + p.y); });
    m.leones.forEach(function (p) { if (!en(L, p)) e.push('aparición de león aislada en ' + p.x + ',' + p.y); });
    m.cucas.forEach(function (c) { m.leones.forEach(function (l) {
      if (Math.abs(c.x - l.x) + Math.abs(c.y - l.y) < 10) e.push('una cuca aparece pegada a un león en ' + c.x + ',' + c.y);
    }); });
    if (!m.puertaCarcel.length || !m.celdas.length) e.push('falta Comodoro Py');
    m.puertaCarcel.forEach(function (p) {
      if (!en(C, p)) e.push('las cucas no llegan a la puerta de Comodoro Py');
      if (!en(L, p)) e.push('los leones no llegan a la puerta de Comodoro Py');
    });
    var rinconesOk = true;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      ch = g[y].charAt(x);
      if (C[y * W + x] && ch !== 'c' && !L[y * W + x]) { rinconesOk = false; e.push('rincón intocable para la cuca en ' + x + ',' + y); }
    }
    // Cada cañería tiene que tener dos salidas como mínimo.
    var visto = {};
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (g[y].charAt(x) === 'c' && !visto[x + ',' + y]) {
      var pila = [[x, y]], bocas = {}, n = 0; visto[x + ',' + y] = 1;
      while (pila.length) {
        var p = pila.pop(); n++;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          var a = p[0] + d[0], b = p[1] + d[1], t = m.tile(a, b), k = a + ',' + b;
          if (t === 'c') { if (!visto[k]) { visto[k] = 1; pila.push([a, b]); } }
          else if (!m.bloquea(a, b, false)) bocas[k] = 1;
        });
      }
      if (Object.keys(bocas).length < 2) e.push('cañería sin dos salidas en ' + x + ',' + y);
    }
    m.tuneles.forEach(function (t) {
      if (t.largo / CL.CFG.VEL_CUCA > CL.CFG.GAS_MAX * 0.8) e.push('alcantarilla ' + t.n + ' demasiado larga: la fumigan antes de salir');
    });
    m.puertas.forEach(function (p) { if (!en(L, p)) e.push('puerta que no lleva a ningún lado en ' + p.x + ',' + p.y); });
    var cerca = m.objetos.filter(function (o) { return o.d <= CL.CFG.RADIO_CAJA; }).length;
    if (cerca < 8) e.push('casi no hay lugar para cajas cerca del centro (' + cerca + ')');
    // Callejones: pisos con una sola salida para la cuca.
    for (y = 1; y < H - 1; y++) for (x = 1; x < W - 1; x++) if (C[y * W + x] && g[y].charAt(x) !== 'c') {
      var s = 0;
      if (!m.bloquea(x + 1, y, false)) s++; if (!m.bloquea(x - 1, y, false)) s++;
      if (!m.bloquea(x, y + 1, false)) s++; if (!m.bloquea(x, y - 1, false)) s++;
      if (s < 2) w.push('callejón sin salida en ' + x + ',' + y);
    }
    return { errores: e, avisos: w };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CL;
})(typeof window !== 'undefined' ? window : global);
