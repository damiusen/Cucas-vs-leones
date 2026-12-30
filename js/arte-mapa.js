/* Los escenarios: se dibujan enteros una sola vez (estatico) y por cuadro solo
   lo que se mueve (animado). Todo sale de la grilla: componentes y vecinos.
   Adentro de este archivo se dibuja siempre con casillas de 54; T entra como escala.

   Idioma visual:  contorno grueso + sombra = no se pasa
                   dorado y bordó con zarpa = solo león
                   verde agua oscuro con cuquita = solo cuca */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};

  var U = 54, PI = Math.PI, PI2 = PI * 2;
  var TINTA = '#1c2340', BLANCO = '#fffaf0', CELESTE = '#74c7ec', CELESTE2 = '#bfe6f7', NOCHE = '#22356b',
      DORADO = '#f6b40e', DORADO2 = '#c47f00', ROJO = '#d7263d', VEREDA = '#d9d2c3';
  var AGUA = { hondo: '#0c4248', medio: '#17686b', vivo: '#35cdbd', claro: '#b5f5e9' };   // el color de las cucas
  var ALFOMBRA = '#93464f', ALFOMBRA2 = '#a85a61';
  var PAREJA = ['#ff9f86', '#cdb0ff', '#d3ee74', '#ffffff', '#9fd0ff', '#ffb3dc'];         // una por alcantarilla
  var FUENTE = '"Lilita One", "Arial Black", sans-serif';

  // ---------- Herramientas ----------
  function azar(x, y, n) {          // 0..1 fijo por casilla
    var h = (x * 374761393 + y * 668265263 + (n || 0) * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function trazo(c, color, ancho) { c.strokeStyle = color; c.lineWidth = ancho; c.stroke(); }
  function relleno(c, color) { c.fillStyle = color; c.fill(); }
  function caja(c, x, y, w, h, r, color, ancho, borde) {
    rr(c, x, y, w, h, r); relleno(c, color);
    if (ancho) trazo(c, borde || TINTA, ancho);
  }
  function rect(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(x, y, w, h); }
  function linea(c, x0, y0, x1, y1, color, ancho) {
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); trazo(c, color, ancho);
  }
  function circulo(c, x, y, r, color, ancho, borde) {
    c.beginPath(); c.arc(x, y, r, 0, PI2);
    if (color) relleno(c, color);
    if (ancho) trazo(c, borde || TINTA, ancho);
  }
  function poli(c, p) {
    c.beginPath(); c.moveTo(p[0], p[1]);
    for (var i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
  }
  function texto(c, s, x, y, tam, color, borde, ancho, max) {
    c.font = tam + 'px ' + FUENTE; c.textAlign = 'center'; c.textBaseline = 'middle';
    var w = c.measureText(s).width, k = max && w > max ? max / w : 1;
    c.save(); c.translate(x, y + tam * 0.04); c.scale(k, 1);
    if (borde) { c.strokeStyle = borde; c.lineWidth = ancho; c.strokeText(s, 0, 0); }
    c.fillStyle = color; c.fillText(s, 0, 0); c.restore();
    return w * k;
  }

  /** Camino del borde de un conjunto de casillas (con agujeros), esquinas redondeadas. */
  function contorno(c, W, H, es, r) {
    var seg = {}, x, y, k;
    function en(a, b) { return a >= 0 && b >= 0 && a < W && b < H && es(a, b); }
    function ad(ax, ay, bx, by) { k = ax + ',' + ay; (seg[k] = seg[k] || []).push([bx, by]); }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (en(x, y)) {
      if (!en(x, y - 1)) ad(x, y, x + 1, y);
      if (!en(x + 1, y)) ad(x + 1, y, x + 1, y + 1);
      if (!en(x, y + 1)) ad(x + 1, y + 1, x, y + 1);
      if (!en(x - 1, y)) ad(x, y + 1, x, y);
    }
    c.beginPath();
    Object.keys(seg).forEach(function (ini) {
      while (seg[ini] && seg[ini].length) {
        var p = ini.split(',').map(Number), v = [p], q = seg[ini].pop();
        while (q[0] !== p[0] || q[1] !== p[1]) { v.push(q); q = seg[q[0] + ',' + q[1]].pop(); }
        var e = v.filter(function (a, i) {          // solo las esquinas
          var b = v[(i + v.length - 1) % v.length], d = v[(i + 1) % v.length];
          return (a[0] - b[0]) * (d[1] - a[1]) !== (a[1] - b[1]) * (d[0] - a[0]);
        });
        var n = e.length, u = e[n - 1];
        c.moveTo((u[0] + e[0][0]) / 2 * U, (u[1] + e[0][1]) / 2 * U);
        for (var i = 0; i < n; i++) { var d = e[(i + 1) % n]; c.arcTo(e[i][0] * U, e[i][1] * U, d[0] * U, d[1] * U, r); }
        c.closePath();
      }
    });
  }

  // ---------- Pictogramas ----------
  /** Zarpa de león (mira hacia arriba). s = ancho total. */
  function zarpa(c, x, y, s, color, ang) {
    c.save(); c.translate(x, y); if (ang) c.rotate(ang); c.scale(s / 40, s / 40); c.fillStyle = color;
    c.beginPath(); c.moveTo(0, -3); c.bezierCurveTo(9, -3, 14, 6, 13, 12); c.bezierCurveTo(12, 18, 5, 16, 0, 15);
    c.bezierCurveTo(-5, 16, -12, 18, -13, 12); c.bezierCurveTo(-14, 6, -9, -3, 0, -3); c.fill();
    var d = [-15, -4, 4.4, -5.5, -12, 5, 5.5, -12, 5, 15, -4, 4.4];
    for (var i = 0; i < 12; i += 3) { c.beginPath(); c.arc(d[i], d[i + 1], d[i + 2] + 0.4, 0, PI2); c.fill(); }
    c.restore();
  }
  /** Cuquita vista de arriba (mira hacia arriba). s = largo total. */
  function cuquita(c, x, y, s, color, ang) {
    c.save(); c.translate(x, y); if (ang) c.rotate(ang); c.scale(s / 40, s / 40);
    c.strokeStyle = c.fillStyle = color; c.lineCap = 'round'; c.lineWidth = 2.8; c.beginPath();
    for (var k = -1; k < 2; k += 2) {
      c.moveTo(k * 3, -11); c.quadraticCurveTo(k * 5, -18, k * 11, -20);
      c.moveTo(k * 6, -3); c.lineTo(k * 13, -7);
      c.moveTo(k * 7, 4); c.lineTo(k * 15, 5);
      c.moveTo(k * 6, 11); c.lineTo(k * 12, 18);
    }
    c.stroke();
    c.beginPath(); c.arc(0, -9, 5, 0, PI2); c.fill();
    c.beginPath(); c.moveTo(0, -7); c.bezierCurveTo(10, -6, 10, 17, 0, 18); c.bezierCurveTo(-10, 17, -10, -6, 0, -7); c.fill();
    c.restore();
  }
  function llave(c, x, y, s, color) {
    c.save(); c.translate(x, y); c.scale(s / 60, s / 60); c.strokeStyle = c.fillStyle = color; c.lineCap = 'butt';
    c.beginPath(); c.arc(-17, 0, 9.5, 0, PI2); c.lineWidth = 7; c.stroke();
    c.fillRect(-7, -3.5, 37, 7); c.fillRect(13, 0, 6, 13); c.fillRect(23, 0, 7, 16);
    c.restore();
  }
  /** Voluta de fileteado: rulo con hojita. dir = 1 / -1 */
  function voluta(c, x, y, s, dir, color) {
    c.save(); c.translate(x, y); c.scale(s / 20 * dir, s / 20); c.lineCap = 'round';
    c.beginPath(); c.moveTo(16, 0); c.bezierCurveTo(10, -10, -4, -10, -5, -1); c.bezierCurveTo(-5, 5, 4, 5, 4, 0);
    c.bezierCurveTo(4, -2, 1, -3, 0, -1); trazo(c, color, 2.6);
    c.beginPath(); c.moveTo(14, 1); c.bezierCurveTo(9, 8, 2, 10, -4, 9); c.bezierCurveTo(3, 6, 8, 2, 14, 1); relleno(c, color);
    c.restore();
  }
  function cartel(c, cx, cy, w, h, s, fondo, letra, tam) {
    var x = cx - w / 2, y = cy - h / 2;
    caja(c, x, y + 3, w, h, 11, 'rgba(28,35,64,.35)');
    caja(c, x, y, w, h, 11, fondo, 4);
    rr(c, x + 5, y + 5, w - 10, h - 10, 7); trazo(c, BLANCO, 1.8);
    var tw = texto(c, s, cx, cy, tam, letra, TINTA, 6, w - 74);
    var lado = (w - tw) / 2;
    if (lado > 32) { voluta(c, cx - tw / 2 - 23, cy, 18, 1, BLANCO); voluta(c, cx + tw / 2 + 23, cy, 18, -1, BLANCO); }
  }

  // En la tele el marcador tapa la primera fila: ahí el nombre va tejido en la alfombra
  // y el cartel de arriba queda solo para la miniatura.
  var enMiniatura = false;

  // ---------- Análisis de la grilla ----------
  var EXT = '.LCP123456789';
  var analisis = {}, cuantos = 0;
  function componentes(m, es) {
    var v = {}, out = [];
    for (var y = 0; y < m.H; y++) for (var x = 0; x < m.W; x++) if (es(x, y) && !v[x + ',' + y]) {
      var z = { celdas: [], x0: x, y0: y, x1: x, y1: y }, pila = [[x, y]]; v[x + ',' + y] = 1;
      while (pila.length) {
        var p = pila.pop(), a = p[0], b = p[1];
        z.celdas.push(p); z.x0 = Math.min(z.x0, a); z.x1 = Math.max(z.x1, a); z.y0 = Math.min(z.y0, b); z.y1 = Math.max(z.y1, b);
        [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]].forEach(function (q) {
          var k = q[0] + ',' + q[1];
          if (q[0] >= 0 && q[1] >= 0 && q[0] < m.W && q[1] < m.H && !v[k] && es(q[0], q[1])) { v[k] = 1; pila.push(q); }
        });
      }
      out.push(z);
    }
    return out;
  }

  function analizar(m) {
    var clave = m.id + m.grilla.join('|');
    if (analisis[clave]) return analisis[clave];
    var W = m.W, H = m.H, t = m.tile, zona = {}, A = { zona: zona, plaza: m.id === 'plazademayo', n: cuantos++ };
    function tipo(s) { return function (x, y) { return s.indexOf(t(x, y)) >= 0; }; }
    function ext(x, y) { return x >= 0 && y >= 0 && x < W && y < H && EXT.indexOf(t(x, y)) >= 0; }
    A.ext = ext;
    A.carceles = componentes(m, tipo('J')); A.interiores = componentes(m, tipo('i'));
    A.puertasP = componentes(m, tipo('P')); A.agua = componentes(m, tipo('~')); A.hitos = componentes(m, tipo('O'));
    A.canos = componentes(m, tipo('c')); A.arboles = componentes(m, tipo('T'));
    function rodear(z) {
      z.celdas.forEach(function (p) {
        for (var dy = -1; dy < 2; dy++) for (var dx = -1; dx < 2; dx++) {
          var x = p[0] + dx, y = p[1] + dy, k = x + ',' + y;
          if ((t(x, y) === '#' || t(x, y) === 'D') && x >= 0 && y >= 0 && x < W && y < H && !zona[k]) zona[k] = z;
        }
      });
    }
    A.carceles.forEach(function (z) { z.tipo = 'carcel'; rodear(z); });
    A.interiores.forEach(function (z) {
      z.tipo = 'edificio'; z.arriba = z.y0 < H / 2; z.izq = (z.x0 + z.x1) / 2 < W / 2 - 0.5;
      z.estilo = A.plaza ? (z.arriba ? 'rosada' : z.izq ? 'cabildo' : 'banco')
        : (z.arriba ? (z.izq ? 'hotel' : 'teatro') : (z.izq ? 'acomodo' : 'rosca'));
      z.celdas.forEach(function (p) { zona[p[0] + ',' + p[1]] = z; });
      rodear(z);
    });
    // El borde del mapa que da al piso no es parte de ningún edificio.
    function borde(x, y) { return x === 0 || y === 0 || x === W - 1 || y === H - 1; }
    function suelto(x, y) {
      var a = Math.max(1, Math.min(W - 2, x)), b = Math.max(1, Math.min(H - 2, y));
      return borde(x, y) && '#iDJ'.indexOf(t(a, b)) < 0;
    }
    var cola = Object.keys(zona).filter(function (k) { return zona[k].tipo === 'edificio'; });
    while (cola.length) {
      var p = cola.shift().split(',').map(Number), z = zona[p[0] + ',' + p[1]];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var x = p[0] + d[0], y = p[1] + d[1], k = x + ',' + y;
        if (x < 0 || y < 0 || x >= W || y >= H || zona[k] || t(x, y) !== '#' || suelto(x, y)) return;
        zona[k] = z; cola.push(k);
      });
    }
    A.interiores.forEach(function (z) {       // caja que ocupa el edificio entero
      z.X0 = W; z.X1 = 0;
      Object.keys(zona).forEach(function (k) { if (zona[k] === z) { var x = +k.split(',')[0]; z.X0 = Math.min(z.X0, x); z.X1 = Math.max(z.X1, x); } });
    });
    A.rejas = []; A.bordes = [];
    componentes(m, function (x, y) { return t(x, y) === '#' && !zona[x + ',' + y]; }).forEach(function (z) {
      var b = z.celdas.some(function (p) { return borde(p[0], p[1]); });
      z.tipo = b ? 'borde' : 'reja'; (b ? A.bordes : A.rejas).push(z);
      z.celdas.forEach(function (p) { zona[p[0] + ',' + p[1]] = z; });
    });
    A.paradas = [];
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (t(x, y) === 'M') {
      var x1 = x; while (t(x1 + 1, y) === 'M') x1++;
      A.paradas.push({ x: x, y: y, n: x1 - x + 1 }); x = x1;
    }
    A.puertas = m.puertas.map(function (p) {
      var a = Math.floor(p.x), b = Math.floor(p.y);
      return { x: p.x, y: p.y, lateral: t(a - 1, b) === 'i' || t(a + 1, b) === 'i', ang: 0, vel: 0 };
    });
    if (!A.plaza) {
      var ys = A.paradas.map(function (q) { return q.y; });
      A.av = ys.length ? { y0: Math.min.apply(0, ys) - 1, y1: Math.max.apply(0, ys) + 2 } : { y0: H / 2 - 4, y1: H / 2 + 4 };
      // La calle que cruza pasa por el hueco entre los edificios de cada vereda.
      var ed = A.interiores.filter(function (z) { return z.arriba; }).sort(function (a, b) { return a.x0 - b.x0; });
      A.cruce = ed.length > 1 && ed[1].X0 - ed[0].X1 > 2 ? { x0: ed[0].X1 + 1, x1: ed[1].X0 } : { x0: W / 2 - 2, x1: W / 2 + 2 };
    }
    A.calle = function (x, y) {
      return !A.plaza && ((y >= A.av.y0 && y < A.av.y1) || (x >= A.cruce.x0 && x < A.cruce.x1));
    };
    return (analisis[clave] = A);
  }

  // ---------- Pisos ----------
  function pisoAvenida(c, m, A) {
    var W = m.W * U, H = m.H * U, x, y, av0 = A.av.y0 * U, av1 = A.av.y1 * U, cx0 = A.cruce.x0 * U, cx1 = A.cruce.x1 * U;
    rect(c, 0, 0, W, H, VEREDA);
    for (y = 0; y < m.H; y++) for (x = 0; x < m.W; x++) {      // baldosas vainilla, apenas marcadas
      if (A.calle(x, y)) continue;
      rect(c, x * U, y * U, U, U, 'rgba(120,96,60,' + (azar(x, y) * 0.05).toFixed(3) + ')');
      c.beginPath();
      for (var i = 1; i < 3; i++) { c.moveTo(x * U + i * 18, y * U + 3); c.lineTo(x * U + i * 18, y * U + U - 3); }
      trazo(c, 'rgba(90,74,52,.07)', 2);
      c.strokeStyle = 'rgba(90,74,52,.13)'; c.lineWidth = 2; c.strokeRect(x * U, y * U, U, U);
    }
    // Asfalto con cordón
    function asfalto(e, color) { rect(c, 0, av0 - e, W, av1 - av0 + e * 2, color); rect(c, cx0 - e, 0, cx1 - cx0 + e * 2, H, color); }
    asfalto(8, '#a79f90'); asfalto(5, '#f1ece0'); asfalto(0, '#858c9f');
    for (i = 0; i < 90; i++) {          // manchas y parches de brea
      x = azar(i, 1) * W; y = av0 + 10 + azar(i, 2) * (av1 - av0 - 20);
      c.save(); c.translate(x, y); c.scale(1, 0.4); circulo(c, 0, 0, 8 + azar(i, 3) * 26, i % 2 ? 'rgba(28,35,64,.035)' : 'rgba(255,255,255,.035)'); c.restore();
    }
    var raya = 'rgba(255,255,255,.5)', mitad = (av0 + av1) / 2;
    // Carriles: uno por casilla en la zona central; enteros junto al Metrobús
    for (y = A.av.y0 + 1; y < A.av.y1; y++) {
      var doble = Math.abs(y * U - mitad) < 1;
      c.setLineDash(doble ? [] : [34, 38]);
      if (doble) { linea(c, 0, y * U - 4, W, y * U - 4, raya, 3); linea(c, 0, y * U + 4, W, y * U + 4, raya, 3); }
      else linea(c, 18, y * U, W, y * U, 'rgba(255,255,255,.4)', 4);
    }
    c.setLineDash([]);
    // Boca de la calle que cruza: sin rayas, y las sendas peatonales
    rect(c, cx0 - 84, av0, cx1 - cx0 + 168, av1 - av0, '#858c9f');
    function senda(x, y, w, h, vert) {
      rect(c, x, y, w, h, '#858c9f'); c.fillStyle = 'rgba(255,255,255,.62)';
      if (vert) for (var a = y + 9; a < y + h - 12; a += 27) c.fillRect(x, a, w, 15);
      else for (a = x + 9; a < x + w - 12; a += 27) c.fillRect(a, y, 15, h);
    }
    senda(cx0 - 76, av0, 48, av1 - av0, true); senda(cx1 + 28, av0, 48, av1 - av0, true);
    senda(cx0, av0 - 50, cx1 - cx0, 42, false); senda(cx0, av1 + 8, cx1 - cx0, 42, false);
    c.setLineDash([26, 24]);
    linea(c, (cx0 + cx1) / 2, 60, (cx0 + cx1) / 2, av0 - 62, 'rgba(255,255,255,.4)', 4);
    linea(c, (cx0 + cx1) / 2, av1 + 62, (cx0 + cx1) / 2, H - 60, 'rgba(255,255,255,.4)', 4);
    c.setLineDash([]);
    // Letras pintadas en el asfalto, bien tenues
    c.save(); c.globalAlpha = 0.3;
    texto(c, 'AV. 9 DE JULIO', 3 * U + 4, (A.av.y0 + 0.5) * U, 28, '#fff');
    texto(c, 'SOLO BONDI', (m.W - 3) * U, (A.av.y1 - 0.5) * U, 28, '#fff');
    c.restore();
    function flecha(x, y, d) {
      c.save(); c.translate(x, y); c.scale(d, 1); poli(c, [-26, -4, 6, -4, 6, -12, 26, 0, 6, 12, 6, 4, -26, 4]); relleno(c, 'rgba(255,255,255,.34)'); c.restore();
    }
    flecha(3 * U, (A.av.y0 + 3.5) * U, 1); flecha(3 * U, (A.av.y0 + 4.5) * U, -1);
    flecha((m.W - 11) * U, (A.av.y0 + 3.5) * U, 1); flecha((m.W - 11) * U, (A.av.y0 + 4.5) * U, -1);
    // Plazoletas (planas: se camina por encima)
    A.hitos.forEach(function (z) {
      var a = (z.x0 + z.x1 + 1) / 2 * U, b = (z.y0 + z.y1 + 1) / 2 * U, w = (z.x1 - z.x0 + 1) * U + 150, h = (z.y1 - z.y0 + 1) * U + 26;
      caja(c, a - w / 2, b - h / 2, w, h, 90, '#e2dccf', 5, '#f1ece0');
      rr(c, a - w / 2 + 14, b - h / 2 + 14, w - 28, h - 28, 78); trazo(c, '#c3d3a6', 14);
      c.save(); rr(c, a - w / 2 + 24, b - h / 2 + 24, w - 48, h - 48, 70); c.clip(); c.beginPath();
      for (var i = -12; i < 13; i++) { c.moveTo(a + i * 27 - 200, b - 200); c.lineTo(a + i * 27 + 200, b + 200); c.moveTo(a + i * 27 + 200, b - 200); c.lineTo(a + i * 27 - 200, b + 200); }
      trazo(c, 'rgba(90,74,52,.09)', 2); c.restore();
    });
    A.arboles.forEach(function (z) {
      if (!A.calle(z.x0, z.y0)) return;
      caja(c, z.x0 * U - 15, z.y0 * U - 17, (z.x1 - z.x0 + 1) * U + 30, (z.y1 - z.y0 + 1) * U + 34, 40, '#e2dccf', 5, '#f1ece0');
    });
  }

  function pisoPlaza(c, m, A) {
    var W = m.W * U, H = m.H * U, x, y, h = A.hitos[0];
    var a = h ? (h.x0 + h.x1 + 1) / 2 * U : W / 2, b = h ? (h.y0 + h.y1 + 1) / 2 * U : H / 2;
    rect(c, 0, 0, W, H, '#ddd3c1');
    for (y = 0; y < m.H; y++) for (x = 0; x < m.W; x++) {
      if ((x + y) % 2) rect(c, x * U, y * U, U, U, 'rgba(120,96,60,.045)');
      c.strokeStyle = 'rgba(90,74,52,.1)'; c.lineWidth = 2; c.strokeRect(x * U, y * U, U, U);
    }
    if (!A.rejas.length) return;
    var r = { x0: 99, y0: 99, x1: 0, y1: 0 };
    A.rejas.forEach(function (z) { r.x0 = Math.min(r.x0, z.x0); r.y0 = Math.min(r.y0, z.y0); r.x1 = Math.max(r.x1, z.x1); r.y1 = Math.max(r.y1, z.y1); });
    rect(c, a - 23, (r.y0 - 1) * U, 46, (r.y1 - r.y0 + 3) * U, '#d3c6af');
    // El recinto de la plaza: baldosa clara, veredones hacia la Pirámide
    c.save(); c.beginPath(); c.rect(r.x0 * U, r.y0 * U, (r.x1 - r.x0 + 1) * U, (r.y1 - r.y0 + 1) * U); c.clip();
    rect(c, 0, 0, W, H, '#ebe3d3');
    c.beginPath();
    for (var i = -40; i < 41; i++) { c.moveTo(a + i * U - H, b - H); c.lineTo(a + i * U + H, b + H); c.moveTo(a + i * U + H, b - H); c.lineTo(a + i * U - H, b + H); }
    trazo(c, 'rgba(90,74,52,.075)', 2.5);
    c.strokeStyle = '#ded0b8'; c.lineWidth = 46;
    c.beginPath(); c.moveTo(a - W, b); c.lineTo(a + W, b); c.moveTo(a, b - H); c.lineTo(a, b + H); c.stroke();
    circulo(c, a, b, 168, '#ded0b8'); circulo(c, a, b, 142, '#efe8da');
    c.beginPath();
    for (i = 0; i < 24; i++) { c.moveTo(a, b); c.lineTo(a + Math.cos(i * PI / 12) * 142, b + Math.sin(i * PI / 12) * 142); }
    trazo(c, 'rgba(90,74,52,.09)', 2.5);
    circulo(c, a, b, 104, null, 9, '#d5e0bb');
    c.restore();
  }

  // Lo que va pintado en el piso y explica reglas.
  function pinturas(c, m, A) {
    // Caño que une las dos bocas: guiones del color de la pareja
    m.tuneles.forEach(function (t, i) {
      c.save(); c.globalAlpha = 0.5; c.lineCap = 'round'; c.setLineDash([2, 17]);
      linea(c, t.a.x * U + t.ux * 34, t.a.y * U + t.uy * 34, t.b.x * U - t.ux * 34, t.b.y * U - t.uy * 34, PAREJA[i % PAREJA.length], 7);
      c.restore();
    });
    // Huellas que llevan a la puerta (zarpas) y a la cañería (cuquitas)
    function huella(x, y, dibujar) {      // una por salida, centrada
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(function (d) {
        var a = Math.floor(x), b = Math.floor(y);
        while (m.tile(a, b) === m.tile(Math.floor(x), Math.floor(y))) { a += d[0]; b += d[1]; }
        if (m.tile(a, b) === '.' || m.tile(a, b) === 'L' || m.tile(a, b) === 'C') dibujar((d[0] ? a + 0.5 - d[0] * 0.14 : x) * U, (d[1] ? b + 0.5 - d[1] * 0.14 : y) * U, Math.atan2(-d[1], -d[0]) + PI / 2);
      });
    }
    A.puertas.forEach(function (p) { huella(p.x, p.y, function (x, y, g) { zarpa(c, x, y, 22, 'rgba(160,84,10,.62)', g); }); });
    A.canos.forEach(function (z) { huella((z.x0 + z.x1 + 1) / 2, (z.y0 + z.y1 + 1) / 2, function (x, y, g) { cuquita(c, x, y, 25, 'rgba(12,96,98,.75)', g); }); });
  }

  function zonaLiberar(c, z) {
    var x = z.x0 * U, y = z.y0 * U, w = (z.x1 - z.x0 + 1) * U, h = (z.y1 - z.y0 + 1) * U;
    rr(c, x + 5, y + 7, w - 10, h - 13, 14); relleno(c, '#8fd0ea'); trazo(c, NOCHE, 4);
    c.save(); rr(c, x + 5, y + 7, w - 10, h - 13, 14); c.clip(); c.beginPath();
    for (var i = -4; i < 14; i++) { c.moveTo(x + i * 32, y + h); c.lineTo(x + i * 32 + h, y); }
    trazo(c, 'rgba(255,255,255,.2)', 12); c.restore();
    c.setLineDash([15, 9]); rr(c, x + 13, y + 15, w - 26, h - 29, 8); trazo(c, BLANCO, 4); c.setLineDash([]);
    llave(c, x + w / 2, y + h * 0.34, 64, NOCHE);
    texto(c, 'LIBERAR', x + w / 2, y + h * 0.68, 38, BLANCO, NOCHE, 7, w - 40);
  }

  function sombras(c, m, A) {
    c.save(); c.beginPath();
    for (var y = 0; y < m.H; y++) for (var x = 0; x < m.W; x++) if (A.ext(x, y)) c.rect(x * U, y * U, U, U);
    c.clip(); c.beginPath();
    for (y = 0; y < m.H; y++) for (x = 0; x < m.W; x++) if ('#MTODJ'.indexOf(m.tile(x, y)) >= 0) {
      var dx = 11, dy = 15, a = x * U, b = y * U;
      c.moveTo(a, b); c.lineTo(a + U, b); c.lineTo(a + U + dx, b + dy); c.lineTo(a + U + dx, b + U + dy); c.lineTo(a + dx, b + U + dy); c.lineTo(a, b + U); c.closePath();
    }
    relleno(c, 'rgba(28,35,64,.2)'); c.restore();
  }

  // ---------- Edificios ----------
  var ESTILO = {
    hotel:   { techo: '#a8664f', techo2: '#bd7c63', pared: '#f0dcb9', toldo: ROJO,      nombre: 'HOTEL GRAN CASTA',    fondo: '#a3203a' },
    teatro:  { techo: '#8b90a5', techo2: '#a5aabd', pared: '#f3e8cf', toldo: '#6a3550', nombre: 'TEATRO COLÓN',        fondo: '#5a2f55' },
    acomodo: { techo: '#55719c', techo2: '#6d8ab5', pared: '#dbe6ec', toldo: '#3a76b8', nombre: 'HOTEL EL ACOMODO',    fondo: '#22457f' },
    rosca:   { techo: '#6f8f63', techo2: '#88a87b', pared: '#f7e2d2', toldo: '#3d8a55', nombre: 'CONFITERÍA LA ROSCA', fondo: '#256b45' },
    rosada:  { techo: '#d8818c', techo2: '#e89ba3', pared: '#f6adb4', toldo: '#fff',    nombre: 'CASA ROSADA',         fondo: '#a2385a' },
    cabildo: { techo: '#c26a4c', techo2: '#d58365', pared: '#fbf7ec', toldo: '#7a4a35', nombre: 'CABILDO',             fondo: '#2f6b8f' },
    banco:   { techo: '#76809a', techo2: '#8f99b1', pared: '#e4dfd2', toldo: '#445',    nombre: 'BANCO LA BICICLETA',  fondo: '#3b4668' }
  };

  function arco(c, x, y, w, h, color, ancho) {      // y = base
    c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x - w / 2, y - h + w / 2); c.arc(x, y - h + w / 2, w / 2, PI, 0); c.lineTo(x + w / 2, y); c.closePath();
    relleno(c, color); if (ancho) trazo(c, TINTA, ancho);
  }
  function toldo(c, x, y, w, h, color) {
    c.save(); poli(c, [x + 3, y, x + w - 3, y, x + w, y + h, x, y + h]); c.clip(); rect(c, x, y, w, h, BLANCO);
    for (var i = 0; i < w; i += 18) rect(c, x + i, y, 9, h, color);
    c.restore(); poli(c, [x + 3, y, x + w - 3, y, x + w, y + h, x, y + h]); trazo(c, TINTA, 2.5);
  }

  /** Una casilla de frente: cornisa arriba y la pared con su abertura. */
  function frente(c, z, x, y, i) {
    var e = ESTILO[z.estilo], X = x * U, Y = y * U, cx = X + U / 2, b = Y + U;
    rect(c, X, Y + 12, U, 42, e.pared); rect(c, X, Y, U, 12, e.techo2);
    rect(c, X, Y + 49, U, 5, 'rgba(28,35,64,.16)');
    linea(c, X, Y + 12, X + U, Y + 12, TINTA, 3);
    if (z.estilo === 'hotel' || z.estilo === 'acomodo') {
      caja(c, cx - 14, Y + 20, 28, 28, 2, i % 3 === 1 ? '#ffe9a8' : '#5d7fa8', 2.5);
      linea(c, cx, Y + 22, cx, Y + 48, TINTA, 2); toldo(c, cx - 20, Y + 16, 40, 12, e.toldo);
    } else if (z.estilo === 'teatro') {
      arco(c, cx, Y + 49, 26, 31, '#7a4a62', 2.5); linea(c, cx, Y + 20, cx, Y + 49, TINTA, 2);
      rect(c, X + 1, Y + 14, 6, 38, '#d9c9a4'); rect(c, X + 47, Y + 14, 6, 38, '#d9c9a4');
    } else if (z.estilo === 'rosca') {
      caja(c, X + 7, Y + 24, 40, 24, 3, '#8fc3d6', 2.5); circulo(c, cx, Y + 39, 6, null, 4.5, '#b06a34'); toldo(c, X + 2, Y + 15, 50, 13, e.toldo);
    } else if (z.estilo === 'banco') {
      rect(c, X, Y + 14, U, 38, '#5c6680');
      for (var k = 0; k < 3; k++) caja(c, X + 4 + k * 17, Y + 17, 11, 32, 2, '#f4efe2', 2.2);
      rect(c, X, Y + 48, U, 6, '#cfc8b6'); linea(c, X, Y + 48, X + U, Y + 48, TINTA, 2);
    } else {                          // recova del Cabildo y arcos de la Rosada
      arco(c, cx, b - 3, 32, 33, z.estilo === 'rosada' ? '#a34a62' : '#6b5560', 2.5);
      rect(c, X, b - 3, U, 3, 'rgba(28,35,64,.3)');
    }
  }

  function edificio(c, m, A, z) {
    var e = ESTILO[z.estilo], W = m.W, H = m.H, t = m.tile;
    function mio(x, y) { return A.zona[x + ',' + y] === z; }
    function muro(x, y) { return mio(x, y) && t(x, y) === '#'; }
    // Techo con pretil
    c.save(); contorno(c, W, H, muro, 7); relleno(c, e.techo); c.clip();
    contorno(c, W, H, muro, 7); trazo(c, TINTA, 20); trazo(c, e.techo2, 15); c.restore();
    // Frentes: toda pared que mira a la calle por arriba o por abajo
    var n = 0, alas = [];
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      if (!muro(x, y) || !(A.ext(x, y + 1) || A.ext(x, y - 1))) continue;
      frente(c, z, x, y, n++);
      if (z.estilo === 'rosada' && muro(x, y - 1) && muro(x, y - 2)) alas.push([x, y - 1]);
    }
    if (z.estilo === 'rosada') primerPiso(c, m, A, z, alas);
    // Piso interior
    z.celdas.forEach(function (p) { rect(c, p[0] * U - 1, p[1] * U - 1, U + 2, U + 2, ALFOMBRA); });
    interior(c, z);
    contorno(c, W, H, muro, 7); trazo(c, TINTA, 4.5);
    A.puertas.forEach(function (p) { if (mio(Math.floor(p.x), Math.floor(p.y))) vano(c, p); });
    // Cartel en la fila del borde
    var yc = z.arriba ? 0 : H - 1;
    if (!muro(z.x0, yc) || (z.arriba && !enMiniatura)) return;
    var cx = (z.x0 + z.x1 + 1) / 2 * U, cy = (yc + 0.5) * U + (z.arriba ? 1 : -1);
    if (z.estilo === 'cabildo') torre(c, z, cy, e);
    else cartel(c, cx, cy, Math.min((z.x1 - z.x0 + 3) * U - 16, 470), 46, e.nombre, e.fondo, z.estilo === 'rosada' ? '#fff' : '#fff3c9', 31);
  }

  function interior(c, z) {
    var x = z.x0 * U, y = z.y0 * U, w = (z.x1 - z.x0 + 1) * U, h = (z.y1 - z.y0 + 1) * U, i, j;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    if (z.estilo === 'rosca' || z.estilo === 'cabildo') {
      for (i = 0; i * 27 < w; i++) for (j = 0; j * 27 < h; j++) if ((i + j) % 2) rect(c, x + i * 27, y + j * 27, 27, 27, ALFOMBRA2);
    } else {
      rr(c, x + 11, y + 13, w - 22, h - 24, 10); trazo(c, ALFOMBRA2, 6);
      rr(c, x + 20, y + 22, w - 40, h - 42, 6); trazo(c, ALFOMBRA2, 2.5);
      if (z.arriba && !enMiniatura) {
        var tam = Math.min(46, h * 0.34), tw = texto(c, ESTILO[z.estilo].nombre, x + w / 2, y + h / 2 + 3, tam, '#e3ada0', '#7d3843', 6, w - 62);
        if (w - tw > 150) for (i = -1; i < 2; i += 2) voluta(c, x + w / 2 + i * (tw / 2 + 36), y + h / 2 + 3, 26, -i, '#e3ada0');
      } else for (i = 0; i < Math.floor(w / U); i++) for (j = 0; j < Math.floor(h / U); j++) {
        var a = x + (i + 0.5) * U, b = y + (j + 0.5) * U + 1;
        if (z.estilo === 'teatro') { c.beginPath(); for (var k = 0; k < 10; k++) { var g = k * PI / 5 - PI / 2, r = k % 2 ? 4.5 : 10; c.lineTo(a + Math.cos(g) * r, b + Math.sin(g) * r); } relleno(c, ALFOMBRA2); }
        else zarpa(c, a, b, 19, ALFOMBRA2);
      }
    }
    rect(c, x, y, w, 13, 'rgba(28,15,30,.3)'); rect(c, x, y, 9, h, 'rgba(28,15,30,.22)');
    c.restore();
  }

  // Alas de la Rosada: segundo piso de arcos, más el balcón y las banderas (el paño lo mueve animado).
  function primerPiso(c, m, A, z, alas) {
    alas.forEach(function (p) {
      var X = p[0] * U, Y = p[1] * U, cx = X + U / 2;
      rect(c, X, Y + 14, U, 41, '#f6adb4'); rect(c, X, Y + 4, U, 10, '#ffe6e0');
      linea(c, X, Y + 4, X + U, Y + 4, TINTA, 3); linea(c, X, Y + 14, X + U, Y + 14, 'rgba(28,35,64,.5)', 2);
      arco(c, cx, Y + 48, 24, 28, '#8fb4cf', 2.5); linea(c, cx, Y + 21, cx, Y + 48, TINTA, 2);
      rect(c, X, Y + 48, U, 6, '#ffe6e0');
    });
  }

  function balcon(c, m, A, z) {        // en el paño ciego entre las dos puertas
    var y = z.y1 + 1, cx = (z.x0 + z.x1 + 1) / 2, X = cx * U, Y = y * U;
    if (m.tile(Math.floor(cx), y) !== '#') return;
    rect(c, X - U + 3, Y + 14, U * 2 - 6, 37, '#f6adb4');
    arco(c, X, Y + 32, 28, 34, '#ffe9a8', 3); linea(c, X, Y, X, Y + 32, TINTA, 2);
    caja(c, X - 46, Y + 27, 92, 21, 4, '#fff1ea', 3.5);
    for (var i = -3; i < 4; i++) linea(c, X + i * 12, Y + 32, X + i * 12, Y + 46, '#c4566a', 4);
    linea(c, X, Y + 27, X, Y + 15, TINTA, 3); circulo(c, X, Y + 12, 4.5, TINTA);      // el micrófono
  }

  function torre(c, z, cy, e) {        // el Cabildo: la torre del reloj y el cartel al lado
    var cx = (z.X0 + 1) * U + 4, x1 = (z.X1 + 1) * U;
    cartel(c, (cx + 40 + x1 - 4) / 2, cy, x1 - cx - 48, 46, 'CABILDO', e.fondo, '#fff3c9', 32);
    caja(c, cx - 30, cy - 10, 60, 34, 2, BLANCO, 4); caja(c, cx - 36, cy + 16, 72, 9, 2, '#d58365', 3.5);
    c.beginPath(); c.moveTo(cx - 21, cy - 11); c.bezierCurveTo(cx - 17, cy - 27, cx + 17, cy - 27, cx + 21, cy - 11); c.closePath(); relleno(c, '#6fa3c2'); trazo(c, TINTA, 3.5);
    circulo(c, cx, cy + 2, 11, '#fff', 3); linea(c, cx, cy + 2, cx, cy - 5, TINTA, 2.5); linea(c, cx, cy + 2, cx + 5, cy + 5, TINTA, 2.5);
  }

  function vano(c, p) {                // hueco de la puerta; la hoja la dibuja animado
    var x = (p.x - 0.5) * U, y = (p.y - 0.5) * U;
    caja(c, x + 1, y + 1, U - 2, U - 2, 4, '#3a1a26', 4);
    rect(c, x + 3, y + 3, U - 6, 9, 'rgba(0,0,0,.3)');
    // ejes del pivote
    if (p.lateral) { circulo(c, x + 4, y + U / 2, 5, DORADO2, 3); circulo(c, x + U - 4, y + U / 2, 5, DORADO2, 3); }
    else { circulo(c, x + U / 2, y + 4, 5, DORADO2, 3); circulo(c, x + U / 2, y + U - 4, 5, DORADO2, 3); }
  }

  function carcel(c, m, A, z) {
    var W = m.W, H = m.H, x, y;
    function muro(a, b) { return A.zona[a + ',' + b] === z && m.tile(a, b) === '#'; }
    c.save(); contorno(c, W, H, muro, 5); relleno(c, '#8a91a6'); c.clip();
    contorno(c, W, H, muro, 5); trazo(c, TINTA, 20); trazo(c, '#a9afc1', 15); c.restore();
    z.celdas.forEach(function (p) {
      var X = p[0] * U, Y = p[1] * U;
      rect(c, X - 1, Y - 1, U + 2, U + 2, '#c9cedb');
      for (var i = 0; i < 3; i++) rect(c, X, Y + 17 + i * 18, U, 1.5, 'rgba(28,35,64,.09)');
      rect(c, X, Y, U, 9, 'rgba(28,35,64,.2)');
      if (azar(p[0], p[1], 5) > 0.45) for (i = 0; i < 4; i++) linea(c, X + 32 + i * 4, Y + 13, X + 32 + i * 4, Y + 21, 'rgba(28,35,64,.35)', 1.6);
    });
    z.celdas.forEach(function (p) {
      var X = p[0] * U, Y = p[1] * U;
      if (m.tile(p[0] + 1, p[1]) === 'J') { linea(c, X + U, Y, X + U, Y + U, TINTA, 7); linea(c, X + U, Y, X + U, Y + U, '#8a91a6', 3); }
      if (m.tile(p[0], p[1] + 1) === 'J') { linea(c, X, Y + U, X + U, Y + U, TINTA, 7); linea(c, X, Y + U, X + U, Y + U, '#8a91a6', 3); }
    });
    contorno(c, W, H, muro, 5); trazo(c, TINTA, 4.5);
    var yc = z.y0 - 1;
    if (muro(z.x0, yc)) cartel(c, (z.x0 + z.x1 + 1) / 2 * U, (yc + 0.5) * U + 1, Math.min((z.x1 - z.x0 + 3) * U - 8, 330), 46, 'COMODORO PY', NOCHE, '#fff', 35);
  }

  // ---------- Bordes y rejas ----------
  function casillas(z, f) { z.celdas.forEach(function (p) { f(p[0], p[1], p[0] * U, p[1] * U); }); }

  function bordeCiudad(c, m, A, z) {
    var W = m.W, H = m.H;
    function mio(x, y) { return A.zona[x + ',' + y] === z; }
    function techo(x, y) { return mio(x, y) && !A.calle(x, y); }
    function corte(x, y) { return mio(x, y) && A.calle(x, y); }
    c.save(); contorno(c, W, H, techo, 7); relleno(c, '#8f8894'); c.clip();
    contorno(c, W, H, techo, 7); trazo(c, TINTA, 19); trazo(c, '#aca4ae', 14); c.restore();
    casillas(z, function (x, y, X, Y) {
      if (!techo(x, y)) return;
      var r = azar(x, y, 9), a = X + U / 2, b = Y + U / 2;
      if (r < 0.16) { circulo(c, a, b, 15, '#7f8ba3', 3); circulo(c, a - 2, b - 3, 9, '#a3aec2', 2); }                 // tanque de agua
      else if (r < 0.3) { caja(c, a - 13, b - 12, 26, 24, 3, '#d5d9e0', 3); circulo(c, a, b, 8, '#8d97a8', 2); linea(c, a - 6, b - 6, a + 6, b + 6, TINTA, 2); linea(c, a + 6, b - 6, a - 6, b + 6, TINTA, 2); }
      else if (r < 0.4) { caja(c, a - 15, b - 10, 30, 20, 3, '#6f7f95', 3); linea(c, a, b - 10, a, b + 10, '#a9c4d8', 2); }  // claraboya
    });
    contorno(c, W, H, techo, 7); trazo(c, TINTA, 4.5);
    componentes(m, corte).forEach(function (q) { piquete(c, q); });
  }

  // La avenida sigue, pero está cortada.
  function piquete(c, q) {
    var x = q.x0 * U, y = q.y0 * U, w = (q.x1 - q.x0 + 1) * U, h = (q.y1 - q.y0 + 1) * U, vert = h > w, L = vert ? h : w, i;
    rect(c, x, y, w, h, '#5d6479');
    c.save();
    if (vert) { c.translate(x + U / 2, y + h / 2); c.rotate(x < U ? -PI / 2 : PI / 2); } else c.translate(x + w / 2, y + U / 2);
    var ban = Math.min(L * 0.5, 236), n;
    function valla(a, b) {
      rect(c, a + 8, -22, 7, 44, TINTA); rect(c, b - 15, -22, 7, 44, TINTA);
      c.save(); rr(c, a, -11, b - a, 22, 4); c.clip(); rect(c, a, -11, b - a, 22, BLANCO);
      for (var k = a - 20; k < b; k += 30) { poli(c, [k, 11, k + 15, 11, k + 32, -11, k + 17, -11]); relleno(c, ROJO); }
      c.restore(); rr(c, a, -11, b - a, 22, 4); trazo(c, TINTA, 3.5);
    }
    function goma(a, b) { circulo(c, a, b, 13, '#3a4056', 3); circulo(c, a, b, 5, '#7d8498', 2.5); }
    var libre = (L - ban) / 2;
    for (n = -1; n < 2; n += 2) {
      var a = n < 0 ? -L / 2 : ban / 2, tr = libre > 100 ? 2 : 1;
      for (i = 0; i < tr; i++) valla(a + 5 + i * libre / tr, a + (i + 1) * libre / tr - 5);
    }
    caja(c, -ban / 2, -21, ban, 42, 4, BLANCO, 4);
    texto(c, ban > 180 ? 'PIQUETE' : 'CORTE', 0, 0, 33, ROJO, null, 0, ban - 24);
    if (libre > 100) { goma(-ban / 2 - 12, 13); goma(ban / 2 + 12, 13); goma(ban / 2 + 14, -12); }
    c.restore();
    c.strokeStyle = TINTA; c.lineWidth = 4.5; c.strokeRect(x, y, w, h);
  }

  function cerco(c, m, A, z) {         // ligustrina con cantero de piedra
    var W = m.W, H = m.H, piedra = z.tipo === 'reja';
    function mio(x, y) { return A.zona[x + ',' + y] === z; }
    c.save(); contorno(c, W, H, mio, 9); relleno(c, '#5c9550'); c.clip();
    casillas(z, function (x, y, X, Y) {
      for (var i = 0; i < 5; i++) {
        var a = X + 6 + azar(x, y, i) * 42, b = Y + 8 + azar(x, y, i + 9) * 38;
        c.beginPath(); c.arc(a, b, 8, PI * 1.05, PI * 1.95); trazo(c, i % 2 ? '#7cb866' : '#457a3f', 3.5);
      }
    });
    contorno(c, W, H, mio, 9); trazo(c, TINTA, piedra ? 25 : 21); trazo(c, piedra ? '#cfc5b0' : '#b7ad99', piedra ? 20 : 16); c.restore();
    casillas(z, function (x, y, X, Y) {          // flores
      if (azar(x, y, 30) > 0.62) return;
      for (var i = 0; i < 3; i++) {
        var a = X + 17 + azar(x, y, i + 40) * 20, b = Y + 17 + azar(x, y, i + 50) * 20;
        circulo(c, a, b, 4.6, ['#ffffff', CELESTE2, '#ff9db0'][(x + y + i) % 3], 1.8); circulo(c, a, b, 1.5, '#c98b2a');
      }
    });
    contorno(c, W, H, mio, 9); trazo(c, TINTA, 4.5);
    if (piedra) casillas(z, function (x, y, X, Y) {   // la reja de hierro va por el medio
      var a = X + U / 2, b = Y + U / 2, i, hier = '#2b3350';
      var hz = mio(x - 1, y) || mio(x + 1, y), vt = mio(x, y - 1) || mio(x, y + 1);
      if (hz) {
        var x0 = mio(x - 1, y) ? X : vt ? a : X + 6, x1 = mio(x + 1, y) ? X + U : vt ? a : X + U - 6;
        linea(c, x0, b + 9, x1, b + 9, hier, 3.5); linea(c, x0, b - 3, x1, b - 3, hier, 3);
        for (i = 4.5; i < U; i += 9) if (X + i >= x0 && X + i <= x1) { linea(c, X + i, b + 14, X + i, b - 11, hier, 3); poli(c, [X + i - 3.6, b - 10, X + i, b - 18, X + i + 3.6, b - 10]); relleno(c, hier); }
      } else if (vt) {
        for (i = 6; i < U; i += 14) { poli(c, [a - 4, Y + i + 3, a, Y + i - 8, a + 4, Y + i + 3]); relleno(c, hier); linea(c, a, Y + i, a, Y + i + 12, hier, 3.5); }
      }
    });
  }

  // ---------- Solo cucas ----------
  function cano(c, m, A, z) {
    c.save(); contorno(c, m.W, m.H, function (x, y) { return m.tile(x, y) === 'c' && dentro(z, x, y); }, 3); relleno(c, AGUA.medio); c.clip();
    z.celdas.forEach(function (p) {
      var x = p[0], y = p[1], X = x * U, Y = y * U, vert = A.ext(x, y - 1) || A.ext(x, y + 1), i;
      for (i = 6; i < U; i += 12) vert ? linea(c, X, Y + i, X + U, Y + i, AGUA.hondo, 4) : linea(c, X + i, Y, X + i, Y + U, AGUA.hondo, 4);
    });
    c.restore();
    z.celdas.forEach(function (p) {
      var x = p[0], y = p[1], X = x * U, Y = y * U, a = X + U / 2, b = Y + U / 2, vert = A.ext(x, y - 1) || A.ext(x, y + 1);
      circulo(c, a, b, 21, AGUA.hondo); cuquita(c, a, b, 35, AGUA.claro, vert ? 0 : PI / 2);
      // Paredes del caño: verde agua vivo donde no se sale; labio con dientes donde sí
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(function (d) {
        if (m.tile(x + d[0], y + d[1]) === 'c') return;
        var sale = A.ext(x + d[0], y + d[1]);
        c.save(); c.translate(a, b); c.rotate(Math.atan2(d[1], d[0]));
        if (!sale) { c.lineCap = 'butt'; linea(c, 23, -27, 23, 27, TINTA, 11); linea(c, 23, -27, 23, 27, AGUA.vivo, 6); }
        c.restore();
      });
    });
  }
  function dentro(z, x, y) { return x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1; }

  function bocaTormenta(c, p, n, color) {
    var x = p.x * U, y = p.y * U, i;
    // Patitas y antenas pintadas alrededor: la tapa es una cuca
    c.lineCap = 'round'; c.beginPath();
    for (var k = -1; k < 2; k += 2) {
      c.moveTo(x + k * 8, y - 20); c.quadraticCurveTo(x + k * 11, y - 32, x + k * 21, y - 32);
      for (i = -1; i < 2; i++) { c.moveTo(x + k * 20, y + i * 11); c.lineTo(x + k * 31, y + i * 16); }
    }
    trazo(c, AGUA.hondo, 5); c.lineCap = 'butt';
    circulo(c, x, y, 24, AGUA.vivo, 4); circulo(c, x, y, 18, AGUA.hondo, 2.5);
    c.save(); c.beginPath(); c.arc(x, y, 17, 0, PI2); c.clip();
    for (i = -15; i < 18; i += 7.5) linea(c, x + i, y - 18, x + i, y + 18, AGUA.medio, 3.5);
    c.restore();
    circulo(c, x, y, 13.5, color, 3); texto(c, n, x, y, 24, TINTA);
  }

  // ---------- Cosas de la calle ----------
  function parada(c, p) {
    var x = p.x * U, y = p.y * U, w = p.n * U, i;
    caja(c, x + 1, y + 2, w - 2, 51, 5, '#98a2b5', 4.5);                 // andén
    rect(c, x + 6, y + 38, w - 12, 12, '#49536d');                         // vidrio en sombra
    for (i = 0; i < p.n; i++) { rect(c, x + i * U + 12, y + 41, 30, 5, '#b9d7e6'); }
    for (i = 0; i <= p.n; i++) rect(c, Math.min(x + w - 9, x + 4 + i * U), y + 36, 5, 15, TINTA);
    caja(c, x + 1, y + 1, w - 2, 39, 7, '#d3d8e1', 4.5);                 // techo
    rect(c, x + 4, y + 27, w - 8, 10, '#ffd95e'); linea(c, x + 3, y + 27, x + w - 3, y + 27, TINTA, 2.5);
    if (p.n > 2) texto(c, 'METROBÚS', x + w / 2, y + 15, 21, NOCHE, null, 0, w - 20);
  }

  function copa(c, x, y, r, oscuro, medio, claro, flor, n) {
    var b = [[0, 0, r * 0.74], [-0.42, 0.18, r * 0.52], [0.44, 0.14, r * 0.52], [-0.26, -0.4, r * 0.5], [0.3, -0.38, r * 0.5], [0.02, 0.46, r * 0.5]], i;
    for (i = 0; i < b.length; i++) circulo(c, x + b[i][0] * r, y + b[i][1] * r, b[i][2], TINTA, 8);
    for (i = 0; i < b.length; i++) circulo(c, x + b[i][0] * r, y + b[i][1] * r, b[i][2], oscuro);
    for (i = 0; i < b.length; i++) circulo(c, x + b[i][0] * r - 2, y + b[i][1] * r - 4, b[i][2] * 0.84, medio);
    for (i = 1; i < 5; i++) circulo(c, x + b[i][0] * r * 0.8 - 3, y + b[i][1] * r * 0.8 - 7, b[i][2] * 0.5, claro);
    for (i = 0; i < 13; i++) { var a = azar(n, i) * PI2, d = Math.sqrt(azar(i, n, 3)) * r * 0.82; circulo(c, x + Math.cos(a) * d, y + Math.sin(a) * d - 2, 2.7, flor); }
  }
  function arbol(c, x, y, i) {
    var a = (x + 0.5) * U, b = (y + 0.5) * U - 2, k;
    var lila = x < 16;
    for (k = 0; k < 12; k++) { var g = azar(x, y, k) * PI2, d = 32 + azar(x, y, k + 20) * 22; circulo(c, a + Math.cos(g) * d, b + Math.sin(g) * d, 2.6, lila ? 'rgba(140,110,200,.6)' : 'rgba(230,120,160,.6)'); }
    if (lila) copa(c, a, b, 31, '#8469b8', '#a48ad6', '#bfa9e8', '#e6dafa', x * 9 + y);
    else copa(c, a, b, 31, '#c9648d', '#ea8fb2', '#f6b0c9', '#ffe3ec', x * 9 + y);
  }
  function palmera(c, x, y, r, n) {
    c.save(); c.translate(x, y);
    for (var v = 0; v < 2; v++) for (var i = 0; i < 9; i++) {
      c.save(); c.rotate(i * PI2 / 9 + n); c.beginPath(); c.moveTo(0, -3); c.quadraticCurveTo(r * 0.6, -r * 0.34, r, r * 0.06); c.quadraticCurveTo(r * 0.5, r * 0.2, 0, 4); c.closePath();
      if (!v) trazo(c, TINTA, 7); else { relleno(c, i % 2 ? '#4f9a58' : '#69b765'); c.beginPath(); c.moveTo(4, 0); c.quadraticCurveTo(r * 0.55, -r * 0.12, r * 0.86, r * 0.03); trazo(c, '#357545', 2.2); }
      c.restore();
    }
    circulo(c, 0, 0, 6, '#b98a55', 3); c.restore();
  }
  function paloma(c, x, y, lado, k) {     // de costado, picoteando migas
    c.save(); c.translate(x, y); c.scale(lado * k, k);
    c.beginPath(); c.ellipse(0, 10, 12, 3, 0, 0, PI2); relleno(c, 'rgba(28,35,64,.12)');
    linea(c, -1, 5, -1, 10, '#c0705a', 2); linea(c, 3, 5, 3, 10, '#c0705a', 2);
    c.beginPath(); c.moveTo(-18, 1); c.lineTo(-8, -5); c.bezierCurveTo(-2, -9, 4, -8, 6, -14); c.bezierCurveTo(8, -19, 15, -17, 14, -12);
    c.bezierCurveTo(14, -4, 11, 6, 1, 7); c.bezierCurveTo(-5, 7, -9, 4, -18, 4); c.closePath(); relleno(c, '#c3c8d2'); trazo(c, '#8f96a7', 1.8);
    c.beginPath(); c.moveTo(-14, 2); c.quadraticCurveTo(-4, -7, 5, -3); c.quadraticCurveTo(2, 5, -14, 2); relleno(c, '#a2a9ba');
    poli(c, [14, -14, 19, -12, 14, -11]); relleno(c, '#c98a4a'); circulo(c, 10.5, -13, 1.4, TINTA); c.restore();
  }

  function canteroHito(c, x, y, w, h) {   // toda la huella sólida se ve sólida
    caja(c, x + 1, y + 1, w - 2, h - 2, 12, '#d9d0bd', 4.5); caja(c, x + 10, y + 10, w - 20, h - 20, 7, '#5c9550', 3);
    for (var i = 0; i < h / 5; i++) { c.beginPath(); c.arc(x + 20 + azar(i, 3) * (w - 40), y + 22 + azar(i, 4) * (h - 40), 7, PI * 1.05, PI * 1.95); trazo(c, i % 2 ? '#7cb866' : '#457a3f', 3); }
  }
  function obelisco(c, z) {
    var x = z.x0 * U, y = z.y0 * U, w = (z.x1 - z.x0 + 1) * U, h = (z.y1 - z.y0 + 1) * U, cx = x + w / 2, b = y + h - 6, i;
    canteroHito(c, x, y, w, h);
    var bw = Math.min(w * 0.27, h * 0.14), tw = bw * 0.68, yb = b - 27, yt = y + 30, p = [cx - bw, yb, cx - tw, yt, cx, y - 1, cx + tw, yt, cx + bw, yb];
    poli(c, [cx + tw, yt + 6, cx + bw + 17, yb + 8, cx + bw, yb + 8]); relleno(c, 'rgba(20,45,30,.35)');
    caja(c, cx - bw - 15, b - 15, bw * 2 + 30, 14, 3, '#cfd3dc', 4); caja(c, cx - bw - 7, b - 28, bw * 2 + 14, 14, 3, '#ecedf0', 4);
    poli(c, p); relleno(c, BLANCO); c.save(); c.clip();
    poli(c, [cx + tw * 0.3, yt, cx, y - 1, cx + tw, yt, cx + bw, yb, cx + bw * 0.3, yb]); relleno(c, '#c9d2e1');
    for (i = 1; i < 8; i++) linea(c, x, yt + i * (yb - yt) / 8, x + w, yt + i * (yb - yt) / 8, 'rgba(28,35,64,.1)', 2);
    linea(c, cx - tw, yt, cx + tw, yt, TINTA, 3); c.restore();
    poli(c, p); trazo(c, TINTA, 5);
    for (i = -1; i < 2; i++) caja(c, cx - 3 + i * 10, yt + 9, 6, 10, 1, NOCHE);      // las ventanitas de arriba
    caja(c, cx - 7, yb - 21, 14, 21, 2, NOCHE, 2.5);
  }

  function piramide(c, z) {
    var x = z.x0 * U, y = z.y0 * U, w = (z.x1 - z.x0 + 1) * U, h = (z.y1 - z.y0 + 1) * U, cx = x + w / 2, b = y + h - 6;
    canteroHito(c, x, y, w, h);
    caja(c, cx - 39, b - 13, 78, 12, 3, '#cfd3dc', 4); caja(c, cx - 31, b - 43, 62, 31, 2, BLANCO, 4); rect(c, cx + 13, b - 41, 16, 27, '#c9d2e1');
    circulo(c, cx - 7, b - 28, 7, '#ffe9a8', 2.5);                         // solcito del pedestal
    caja(c, cx - 36, b - 50, 72, 9, 2, '#ecedf0', 3.5);
    var yt = y + 36, p = [cx - 23, b - 50, cx - 10, yt, cx + 10, yt, cx + 23, b - 50];
    poli(c, p); relleno(c, BLANCO); poli(c, [cx + 3, yt, cx + 10, yt, cx + 23, b - 50, cx + 7, b - 50]); relleno(c, '#c9d2e1'); poli(c, p); trazo(c, TINTA, 4);
    caja(c, cx - 13, yt - 5, 26, 8, 2, '#ecedf0', 3.5);
    // La Libertad: túnica, lanza, escudo y gorro frigio
    linea(c, cx + 14, y - 4, cx + 14, yt - 5, TINTA, 3.5); poli(c, [cx + 10, y - 3, cx + 14, y - 12, cx + 18, y - 3]); relleno(c, TINTA);
    poli(c, [cx - 6, y + 12, cx + 6, y + 12, cx + 10, yt - 5, cx - 10, yt - 5]); relleno(c, '#eef1f5'); trazo(c, TINTA, 3);
    linea(c, cx + 4, y + 16, cx + 14, y + 13, TINTA, 3.5);
    c.beginPath(); c.ellipse(cx - 9, y + 22, 5, 8, 0, 0, PI2); relleno(c, CELESTE); trazo(c, TINTA, 2.5);
    circulo(c, cx, y + 7, 5.5, '#eef1f5', 2.5);
    c.beginPath(); c.moveTo(cx - 6.5, y + 5); c.quadraticCurveTo(cx - 5, y - 5, cx + 3, y - 4); c.quadraticCurveTo(cx + 8, y - 4, cx + 6.5, y + 5); c.closePath(); relleno(c, ROJO); trazo(c, TINTA, 2.5);
  }

  function fuente(c, m, z) {
    var x = z.x0 * U, y = z.y0 * U, w = (z.x1 - z.x0 + 1) * U, h = (z.y1 - z.y0 + 1) * U;
    function agua(a, b) { return m.tile(a, b) === '~' && dentro(z, a, b); }
    c.save(); contorno(c, m.W, m.H, agua, 24); relleno(c, '#6fc0e4'); c.clip();
    c.save(); c.translate(x + w / 2, y + h / 2); c.scale(1, h / w); circulo(c, 0, 0, w * 0.36, '#87cfee'); circulo(c, 0, 0, w * 0.22, '#a3dcf4'); c.restore();
    contorno(c, m.W, m.H, agua, 24); trazo(c, TINTA, 27); trazo(c, '#d6cebd', 22); trazo(c, '#ece5d6', 9); c.restore();
    contorno(c, m.W, m.H, agua, 24); trazo(c, TINTA, 4.5);
    circulo(c, x + w / 2, y + h / 2 + 2, 13, '#d6cebd', 3.5); circulo(c, x + w / 2, y + h / 2 - 1, 7, '#bfe6f7', 2.5);
  }

  // ---------- Todo junto ----------
  function estatico(ctx, m, T) {
    var A = analizar(m), c = ctx;
    c.save(); c.scale(T / U, T / U); c.lineJoin = 'round'; c.lineCap = 'butt';
    (A.plaza ? pisoPlaza : pisoAvenida)(c, m, A);
    A.puertasP.forEach(function (z) { zonaLiberar(c, z); });
    pinturas(c, m, A);
    if (A.plaza) palomas(c, m, A);
    sombras(c, m, A);
    A.agua.forEach(function (z) { fuente(c, m, z); });
    A.bordes.forEach(function (z) { (A.plaza ? cerco : bordeCiudad)(c, m, A, z); });
    A.rejas.forEach(function (z) { (A.plaza ? cerco : bordeCiudad)(c, m, A, z); });
    A.interiores.forEach(function (z) { edificio(c, m, A, z); if (z.estilo === 'rosada') balcon(c, m, A, z); });
    A.carceles.forEach(function (z) { carcel(c, m, A, z); });
    A.paradas.forEach(function (p) { parada(c, p); });
    A.canos.forEach(function (z) { cano(c, m, A, z); });
    m.tuneles.forEach(function (t, i) { bocaTormenta(c, t.a, t.n, PAREJA[i % 6]); bocaTormenta(c, t.b, t.n, PAREJA[i % 6]); });
    A.arboles.forEach(function (z) { z.celdas.sort(function (a, b) { return a[1] - b[1]; }).forEach(function (p, i) { arbol(c, p[0], p[1], i); }); });
    A.hitos.forEach(function (z) { (A.plaza ? piramide : obelisco)(c, z); });
    if (A.plaza) palmeras(c, m, A);
    c.restore();
  }

  function palmeras(c, m, A) {
    A.rejas.forEach(function (z) {      // en las esquinas del cerco
      z.celdas.forEach(function (p) {
        function r(x, y) { return A.zona[x + ',' + y] === z; }
        if ((r(p[0] - 1, p[1]) || r(p[0] + 1, p[1])) && (r(p[0], p[1] - 1) || r(p[0], p[1] + 1))) palmera(c, (p[0] + 0.5) * U, (p[1] + 0.5) * U, 38, p[0] * 0.7 + p[1]);
      });
    });
  }
  function palomas(c, m, A) {
    var n = 0;
    for (var y = 2; y < m.H - 2; y++) for (var x = 2; x < m.W - 2; x++) {
      if (azar(x, y, 77) < 0.93) continue;
      for (var ok = true, dy = -1; dy < 2; dy++) for (var dx = -1; dx < 2; dx++) if (m.tile(x + dx, y + dy) !== '.') ok = false;
      if (!ok) continue;
      for (var i = 0; i < 2 + n % 2; i++) paloma(c, (x + i * 0.75) * U, (y + 0.3 + azar(y, x, i) * 0.6) * U, azar(x, y, i + 5) > 0.5 ? 1 : -1, 0.95);
      n++;
    }
  }

  // ---------- Lo que se mueve ----------
  var sprites = {};
  function sprite(nombre, w, h, k, dibujar) {
    var id = nombre + '@' + k, s = sprites[id];
    if (s) return s;
    s = document.createElement('canvas'); s.width = Math.ceil(w * k); s.height = Math.ceil(h * k);
    var c = s.getContext('2d'); c.scale(k, k); c.lineJoin = 'round'; dibujar(c);
    return (sprites[id] = s);
  }
  function hoja(c) {
    caja(c, 5, 3, 44, 48, 4, DORADO, 4); rect(c, 7, 43, 40, 6, DORADO2); rect(c, 41, 5, 6, 44, DORADO2);
    rr(c, 10, 8, 30, 34, 4); trazo(c, '#fff0b8', 2.5);
    zarpa(c, 25.5, 25, 28, '#6b2b12');
  }
  function dorso(c) { caja(c, 5, 3, 44, 48, 4, DORADO2, 4); rr(c, 11, 9, 32, 36, 4); trazo(c, DORADO, 2.5); }
  function nube(c) { circulo(c, 20, 24, 12, '#fff'); circulo(c, 30, 19, 11, '#fff'); circulo(c, 27, 30, 10, '#fff'); }
  function onda(c) { c.beginPath(); c.arc(40, 40, 37, 0, PI2); trazo(c, '#fff', 3); }
  function gota(c) { c.beginPath(); c.arc(8, 8, 5, 0, PI2); relleno(c, '#e9f8ff'); trazo(c, '#4b9fc8', 2); }
  function pano(i) {
    return function (c) {                // bandera flameando: 8 cuadros
      var n = 20, k, x, L = 96, F = 60; c.translate(6, 10);
      function y(a) { return Math.sin(a / L * 7 - i * PI2 / 8) * 5 * (a / L); }
      function banda(d0, d1, color) {
        c.beginPath(); c.moveTo(0, d0 + y(0));
        for (k = 1; k <= n; k++) { x = k * L / n; c.lineTo(x, d0 + y(x)); }
        for (k = n; k >= 0; k--) { x = k * L / n; c.lineTo(x, d1 + y(x)); }
        c.closePath(); relleno(c, color);
      }
      banda(0, F, CELESTE); banda(F / 3, F * 2 / 3, '#fff');
      circulo(c, L / 2, F / 2 + y(L / 2), 7, '#f0b93a', 2, '#b8791a');
      c.beginPath(); c.moveTo(0, y(0)); for (k = 1; k <= n; k++) c.lineTo(k * L / n, y(k * L / n));
      for (k = n; k >= 0; k--) c.lineTo(k * L / n, F + y(k * L / n)); c.closePath(); trazo(c, TINTA, 4);
    };
  }

  function moverPuertas(A, sim, dt) {
    var L = sim && sim.leones;
    for (var i = 0; i < A.puertas.length; i++) {
      var p = A.puertas[i], meta = 0;
      if (L) for (var j = 0; j < L.length; j++) {
        var dx = L[j].x - p.x, dy = L[j].y - p.y, largo = p.lateral ? dx : dy, ancho = p.lateral ? dy : dx;
        if (Math.abs(largo) < 0.95 && Math.abs(ancho) < 0.85) meta = 1.42;
      }
      if (!meta && !p.ang && !p.vel) continue;
      p.vel += ((meta - p.ang) * (meta ? 150 : 46) - p.vel * (meta ? 20 : 4.6)) * dt; p.ang += p.vel * dt;
      if (!meta && Math.abs(p.ang) < 0.01 && Math.abs(p.vel) < 0.05) p.ang = p.vel = 0;
    }
  }

  function animado(ctx, m, T, t, sim) {
    var A = analizar(m), c = ctx, k = T / U, i, j, f, s;
    var dt = A.t === undefined ? 0 : Math.max(0, Math.min(0.05, t - A.t)); A.t = t;
    moverPuertas(A, sim, dt);
    c.save(); c.scale(k, k);
    var h1 = sprite('hoja', U, U, k, hoja), h2 = sprite('dorso', U, U, k, dorso);
    for (i = 0; i < A.puertas.length; i++) {
      var p = A.puertas[i], e = Math.cos(p.ang), a = Math.max(0.13, Math.abs(e)) * U;
      s = e < 0 || p.ang < -0.12 ? h2 : h1;
      if (p.lateral) c.drawImage(s, 0, 0, s.width, s.height, (p.x - 0.5) * U, p.y * U - a / 2, U, a);
      else c.drawImage(s, p.x * U - a / 2, (p.y - 0.5) * U, a, U);
    }
    if (A.agua.length) {
      var o = sprite('onda', 80, 80, k, onda), g = sprite('gota', 16, 16, k, gota);
      for (i = 0; i < A.agua.length; i++) {
        var z = A.agua[i], cx = (z.x0 + z.x1 + 1) / 2 * U, cy = (z.y0 + z.y1 + 1) / 2 * U, rx = (z.x1 - z.x0 + 1) * U / 2 - 15, ry = (z.y1 - z.y0 + 1) * U / 2 - 15;
        for (j = 0; j < 3; j++) {
          f = (t * 0.4 + j / 3 + i * 0.21) % 1; c.globalAlpha = 0.65 * (1 - f);
          c.drawImage(o, cx - rx * f, cy - ry * f, rx * 2 * f + 1, ry * 2 * f + 1);
        }
        c.globalAlpha = 1;
        for (j = 0; j < 6; j++) {
          f = (t * 0.9 + j / 6 + i * 0.3) % 1; var q = j * PI2 / 6 + 0.5, d = 6 + f * 24;
          c.drawImage(g, cx + Math.cos(q) * d - 5, cy + Math.sin(q) * d * 0.6 - Math.sin(f * PI) * 26 - 8, 10, 10);
        }
      }
    }
    s = sprite('nube', 50, 50, k, nube);
    for (i = 0; i < m.tuneles.length; i++) for (j = 0; j < 4; j++) {
      var b = j % 2 ? m.tuneles[i].b : m.tuneles[i].a; f = (t * 0.28 + (j >> 1) * 0.5 + i * 0.37 + (j % 2) * 0.23) % 1;
      c.globalAlpha = 0.34 * Math.sin(f * PI) * (1 - f * 0.4); d = 12 + f * 30;
      c.drawImage(s, b.x * U - d / 2 + Math.sin(t + j * 2 + i) * 4 + 4, b.y * U - 12 - f * 38 - d / 2, d, d);
    }
    c.globalAlpha = 1;
    if (A.plaza) for (i = 0; i < A.interiores.length; i++) if (A.interiores[i].estilo === 'rosada') banderas(c, A.interiores[i], k, t);
    // Si hay presos, el lugar para liberar late suave
    if (sim && sim.cucas) {
      for (i = 0, j = 0; i < sim.cucas.length; i++) if (sim.cucas[i].estado === 'presa') j = 1;
      if (j) for (i = 0; i < A.puertasP.length; i++) {
        z = A.puertasP[i]; var w = (z.x1 - z.x0 + 1) * U, h = (z.y1 - z.y0 + 1) * U;
        c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5);
        c.drawImage(sprite('late' + w + 'x' + h, w, h, k, function (x) { rr(x, 6, 8, w - 12, h - 15, 14); trazo(x, '#fff', 9); }), z.x0 * U, z.y0 * U, w, h);
      }
      c.globalAlpha = 1;
    }
    c.restore();
  }

  function banderas(c, z, k, t) {
    var i = Math.floor(t * 9) % 8, s = sprite('pano' + i, 108, 80, k, pano(i)), y = U * 0.86;
    var xs = [(z.X0 + (z.x0 - z.X0) / 2) * U, (z.x1 + 1 + (z.X1 - z.x1) / 2) * U];
    if (z.x0 - z.X0 < 3) return;
    for (var j = 0; j < 2; j++) {
      c.fillStyle = TINTA; c.fillRect(xs[j] - 46, y, 8, 66); c.fillStyle = '#e8e9ec'; c.fillRect(xs[j] - 44, y + 2, 4, 62);
      c.drawImage(s, xs[j] - 46, y - 5, 92, 68);
    }
  }

  /** Barrotes sobre los presos y rejilla sobre las cañerías: finos, no esconden a nadie. */
  function encima(ctx, m, T) {
    var A = analizar(m), c = ctx, k = T / U, i;
    c.save(); c.scale(k, k);
    A.carceles.concat(A.canos).forEach(function (z) {
      var w = (z.x1 - z.x0 + 1) * U, h = (z.y1 - z.y0 + 1) * U, J = z.tipo === 'carcel';
      var s = sprite('tapa' + A.n + '/' + z.x0 + ',' + z.y0, w, h + 12, k, function (g) {
        if (J) {
          for (i = 0; i < z.celdas.length; i++) barrotes(g, (z.celdas[i][0] - z.x0) * U, (z.celdas[i][1] - z.y0) * U, z.celdas[i][1] === z.y1);
        } else z.celdas.forEach(function (p) {
          var X = (p[0] - z.x0) * U, Y = (p[1] - z.y0) * U, vert = A.ext(p[0], p[1] - 1) || A.ext(p[0], p[1] + 1);
          for (i = 7; i < U; i += 40) {        // solo en las bocas: el medio queda libre para leer la sigla
            if (vert) { linea(g, X + 6, Y + i, X + U - 6, Y + i, 'rgba(12,66,72,.6)', 6); linea(g, X + 6, Y + i, X + U - 6, Y + i, 'rgba(53,205,189,.75)', 2.5); }
            else { linea(g, X + i, Y + 6, X + i, Y + U - 6, 'rgba(12,66,72,.6)', 6); linea(g, X + i, Y + 6, X + i, Y + U - 6, 'rgba(53,205,189,.75)', 2.5); }
          }
        });
      });
      c.drawImage(s, z.x0 * U, z.y0 * U, w, h + 12);
    });
    c.restore();
  }
  function barrotes(g, X, Y, ultimo) {
    for (var i = 0; i < 2; i++) {
      var x = X + 13.5 + i * 27;
      // El medio va casi transparente: ahí está la sigla
      for (var j = 0; j < 3; j++) {
        var y0 = Y + [0, 13, 41][j], y1 = Y + [13, 41, U][j]; g.globalAlpha = j === 1 ? 0.32 : 0.9;
        linea(g, x, y0, x, y1, TINTA, 5); linea(g, x, y0, x, y1, '#c3cbdb', 2);
      }
      g.globalAlpha = 1;
    }
    var y = Y + (ultimo ? U - 4 : U);
    linea(g, X, y, X + U, y, TINTA, ultimo ? 11 : 7); linea(g, X, y, X + U, y, '#aeb7ca', ultimo ? 5 : 2.5);
  }

  function miniatura(m, w, h) {
    var T = Math.min(w / m.W, h / m.H), k = Math.max(1, Math.ceil(27 / T)), g = document.createElement('canvas'), s = document.createElement('canvas');
    g.width = Math.ceil(m.W * T * k); g.height = Math.ceil(m.H * T * k);
    var c = g.getContext('2d'), A = analizar(m), t0 = A.t;
    enMiniatura = true;
    try { estatico(c, m, T * k); animado(c, m, T * k, 0, null); } finally { enMiniatura = false; A.t = t0; }
    s.width = Math.round(w); s.height = Math.round(h); c = s.getContext('2d'); c.imageSmoothingQuality = 'high';
    c.drawImage(g, (w - m.W * T) / 2, (h - m.H * T) / 2, m.W * T, m.H * T);
    return s;
  }

  CL.ArteMapa = { estatico: estatico, animado: animado, encima: encima, miniatura: miniatura,
                  zarpa: zarpa, cuquita: cuquita, llave: llave };
})(window);
