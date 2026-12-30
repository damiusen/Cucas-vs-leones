/* Personajes, objetos, iconos y fileteado. Lo usan la tele y el celular.

   Medidas internas: 100 unidades = 1 casilla. Todo se dibuja con vectores; a
   tamaño de juego se guarda en sellos (canvas) y a tamaño grande va directo.

   CL.Arte
     cuca(ctx, x, y, T, op)   op {ang, paso, quieta, color, sigla, estado, mareo, inmune, t, escala, contenta, miedo}
     leon(ctx, x, y, T, op)   op {ang, paso, quieta, fase, brazo, brazoAng, t, escala, contento, color, sinAro}
     objeto(ctx, tipo, x, y, T, t)          x,y = centro
     icono(ctx, nombre, x, y, tam)          x,y = centro
     cinta(ctx, texto, x, y, ancho, alto, op{fondo, texto, ang})   x,y = CENTRO; ancho 0 = según el texto. Devuelve el ancho.
     marco(ctx, x, y, w, h, op{fondo, color, hojas, flor, grosor, tam, centro})  x,y = esquina superior izquierda
     adorno(ctx, 'esquina'|'centro'|'punta', x, y, tam, op{color, hojas, flor, ang, espejo})
     precalentar(T, jugadores)   arma los sellos antes de jugar
     densidad                    píxeles reales por píxel lógico (por defecto devicePixelRatio) */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  var A = CL.Arte = {};
  var PI = Math.PI, DPI = PI * 2;
  var TINTA = '#1c2340', BLANCO = '#fffaf0', ORO = '#f6b40e', ORO2 = '#c47f00', CELESTE = '#74c7ec', ROJO = '#d7263d';
  var FUENTE = '"Lilita One", "Arial Black", sans-serif';
  A.densidad = Math.max(1, Math.min(3, root.devicePixelRatio || 1));

  // ---------- Color ----------
  function hex(c) { return [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)]; }
  function mez(a, b, k) {
    var p = hex(a), q = hex(b), s = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(p[i] + (q[i] - p[i]) * k); s += (v < 16 ? '0' : '') + v.toString(16); }
    return s;
  }
  var tonos = {};
  function tono(c) {
    if (tonos[c]) return tonos[c];
    if (!/^#[0-9a-f]{6}$/i.test(c)) return tono('#8a5a34');
    var i = (CL.CFG && CL.COLORES || []).indexOf(c);
    return (tonos[c] = { base: c, claro: mez(c, '#ffffff', 0.32), luz: mez(c, '#ffffff', 0.62), osc: mez(c, TINTA, 0.32), osc2: mez(c, TINTA, 0.58), dibujo: (i < 0 ? 0 : i) % 3 });
  }

  // ---------- Sellos ----------
  var raiz = {}, gastado = 0, LIMITE = 14e6;   // píxeles guardados en total
  function limpiar() { raiz = {}; gastado = 0; }
  function lienzo(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

  // Resolución de los sellos según el tamaño en pantalla; null = dibujar directo.
  function nivel(px) {
    px *= A.densidad;
    var n = px <= 28 ? 40 : px <= 58 ? 80 : px <= 116 ? 160 : 0;
    if (!n) return null;
    if (gastado > LIMITE) limpiar();
    return raiz[n] || (raiz[n] = { res: n / 100, comun: {} });
  }
  function rama(N, clave) { return N ? (N[clave] || (N[clave] = {})) : null; }

  // Estampa (o arma y estampa) un dibujo de caja [-ox,-oy,w,h].
  function poner(ctx, N, donde, clave, ox, oy, w, h, fn, a, b, c, d) {
    if (!N) { fn(ctx, a, b, c, d); return; }
    var s = donde[clave];
    if (!s) {
      s = donde[clave] = lienzo(w * N.res, h * N.res);
      gastado += s.width * s.height;
      var g = s.getContext('2d');
      g.scale(N.res, N.res); g.translate(ox, oy); g.lineCap = g.lineJoin = 'round';
      fn(g, a, b, c, d);
    }
    ctx.drawImage(s, -ox, -oy, s.width / N.res, s.height / N.res);
  }

  // La fuente llega tarde: los sellos con letras se rehacen.
  if (root.document && document.fonts) {
    var pedir = function () { document.fonts.load('40px "Lilita One"', 'Ñandú').then(function (f) { if (f && f.length) A.limpiar(); }, function () {}); };
    pedir();
    root.addEventListener('load', pedir);
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { A.limpiar(); });
  }

  // ---------- Trazos básicos ----------
  function elipse(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, DPI); }
  function redondo(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function rell(c, col) { c.fillStyle = col; c.fill(); }
  function borde(c, w, col) { c.lineWidth = w; c.strokeStyle = col || TINTA; c.stroke(); }
  function poli(c, p, cerrar) { c.beginPath(); c.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); if (cerrar) c.closePath(); }
  function estrella(c, x, y, r, r2, n, rot) {
    c.beginPath();
    for (var i = 0; i < n * 2; i++) { var a = rot + i * PI / n, k = i % 2 ? r2 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
    c.closePath();
  }
  function espiral(c, x, y, r, vueltas, rot) {
    c.beginPath();
    for (var i = 0; i <= 22; i++) { var k = i / 22, a = rot + k * vueltas * DPI; c.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k); }
  }
  function estrellita(c) { estrella(c, 0, 0, 11, 5, 5, -PI / 2); borde(c, 6); rell(c, '#ffd84a'); }

  // Tres estrellitas girando alrededor de la cabeza; mitad = 0 las de atrás, 1 las de adelante.
  function orbita(ctx, N, x, y, rx, ry, t, mitad) {
    for (var i = 0; i < 3; i++) {
      var a = t * 4 + i * DPI / 3, s = Math.sin(a);
      if ((s > 0) !== !!mitad) continue;
      var e = 0.85 + s * 0.25;
      ctx.save(); ctx.translate(x + Math.cos(a) * rx, y + s * ry); ctx.scale(e, e); ctx.rotate(Math.cos(a) * 0.4);
      poner(ctx, N, N && N.comun, 'estrella', 16, 16, 32, 32, estrellita);
      ctx.restore();
    }
  }

  // ==================== CUCA ====================
  // Mira a la derecha. fase 0..7 corre, 8 quieta.
  function dibCuerpo(c, p, fase, presa) {
    var i, s, fx, fy, hx, a, k;
    // Patas: trípode alternado, con zapatillas para que se lea el paso.
    for (k = 0; k < 2; k++) for (i = 0; i < 3; i++) for (s = -1; s <= 1; s += 2) {
      a = fase / 8 * DPI + (((i + (s > 0 ? 1 : 0)) % 2) ? PI : 0);
      hx = 14 - i * 25;
      fx = hx + [20, -1, -23][i] + (fase === 8 ? 0 : Math.cos(a) * 14);
      fy = s * ([60, 69, 61][i] - (fase === 8 ? 0 : Math.max(0, Math.sin(a)) * 8));
      if (!k) { c.beginPath(); c.moveTo(hx, s * 30); c.quadraticCurveTo((hx + fx) / 2 - 3, s * 58, fx, fy); borde(c, 11); borde(c, 4.5, p.claro); }
      else { elipse(c, fx + 3, fy, 9, 6.5, s * [0.5, 0, -0.5][i]); borde(c, 7); rell(c, p.claro); }
    }
    // Abdomen y élitros.
    c.beginPath(); c.moveTo(30, 0); c.bezierCurveTo(28, -44, -8, -53, -36, -47); c.bezierCurveTo(-64, -41, -80, -20, -80, 0);
    c.bezierCurveTo(-80, 20, -64, 41, -36, 47); c.bezierCurveTo(-8, 53, 28, 44, 30, 0); c.closePath();
    borde(c, 12); rell(c, presa ? BLANCO : p.base);
    c.save(); c.clip();
    if (presa) {
      c.fillStyle = '#3a4468';
      for (i = 0; i < 5; i++) c.fillRect(-82 + i * 24, -60, 12, 120);
      c.fillStyle = 'rgba(28,35,64,.16)'; c.fillRect(-90, 22, 130, 40);
    } else {
      c.strokeStyle = p.osc; c.lineWidth = 15; // sombra del borde
      elipse(c, -25, 0, 61, 54); c.stroke();
      c.fillStyle = p.luz;
      if (p.dibujo === 1) for (i = 0; i < 4; i++) for (s = -1; s <= 1; s += 2) { elipse(c, 6 - i * 21, s * (i === 3 ? 27 : 35), 6, 6); c.fill(); }
      if (p.dibujo === 2) for (s = -1; s <= 1; s += 2) { c.beginPath(); c.moveTo(24, s * 24); c.quadraticCurveTo(-24, s * 48, -72, s * 18); borde(c, 8, p.luz); }
      // brillo plano
      c.beginPath(); c.moveTo(14, -30); c.quadraticCurveTo(-16, -43, -46, -33); borde(c, 7, 'rgba(255,255,255,.75)');
      elipse(c, -60, -24, 4, 4); rell(c, 'rgba(255,255,255,.75)');
    }
    c.restore();
    c.beginPath(); c.moveTo(20, 0); c.lineTo(-76, 0); borde(c, 5, presa ? 'rgba(28,35,64,.5)' : p.osc2);
    // Escudo del cuello
    c.beginPath(); c.moveTo(18, -37); c.quadraticCurveTo(48, -34, 50, 0); c.quadraticCurveTo(48, 34, 18, 37); c.quadraticCurveTo(30, 0, 18, -37); c.closePath();
    borde(c, 10); rell(c, p.osc);
  }

  // Cabeza siempre derecha; lx,ly = hacia dónde mira. gesto: normal, pestaneo, triste, mareo, contenta, miedo
  function dibCabeza(c, p, gesto, lx, ly) {
    var s, ex, ey, r = 15, ox = lx * 5, oy = ly * 4;
    elipse(c, 0, 0, 31, 28); borde(c, 12); rell(c, p.base);
    c.save(); c.clip(); elipse(c, 0, -9, 40, 31); c.lineWidth = 9; c.strokeStyle = p.osc; c.stroke(); elipse(c, -17, -20, 7, 5, -0.6); rell(c, p.luz); c.restore();
    // cachetes
    c.fillStyle = 'rgba(255,90,110,.45)';
    elipse(c, ox - 20, oy + 11, 6, 4); c.fill(); elipse(c, ox + 20, oy + 11, 6, 4); c.fill();
    for (s = -1; s <= 1; s += 2) {
      ex = s * 14 + ox; ey = -8 + oy;
      if (gesto === 'pestaneo') { elipse(c, ex, ey, r, r); borde(c, 7); rell(c, p.base); c.beginPath(); c.moveTo(ex - 10, ey + 2); c.quadraticCurveTo(ex, ey + 8, ex + 10, ey + 2); borde(c, 4.5); continue; }
      if (gesto === 'contenta') { elipse(c, ex, ey, r, r); borde(c, 7); rell(c, BLANCO); c.beginPath(); c.moveTo(ex - 8, ey + 5); c.quadraticCurveTo(ex, ey - 12, ex + 8, ey + 5); borde(c, 6); continue; }
      var R = gesto === 'miedo' ? 17 : r;
      elipse(c, ex, ey, R, R); borde(c, 7); rell(c, '#ffffff');
      if (gesto === 'mareo') { espiral(c, ex, ey, 12, 2.1, Math.atan2(ly, lx) * s); borde(c, 3.6); continue; }
      var pr = gesto === 'miedo' ? 5 : 8.5, k = R - pr - 1.5;
      if (gesto === 'triste') { ey += 2; }
      elipse(c, ex + lx * k, ey + ly * k, pr, pr); rell(c, TINTA);
      elipse(c, ex + lx * k + 2.5, ey + ly * k - 3, pr * 0.36, pr * 0.36); rell(c, '#ffffff');
      if (gesto === 'triste') {   // párpado caído hacia afuera
        c.save(); elipse(c, ex, ey - 2, R, R); c.clip();
        c.beginPath(); c.moveTo(ex - s * 20, ey - 24); c.lineTo(ex - s * 20, ey - 13); c.lineTo(ex + s * 20, ey + 3); c.lineTo(ex + s * 20, ey - 24); c.closePath(); rell(c, p.base); borde(c, 4.5);
        c.restore();
      }
    }
    if (gesto === 'triste') {   // gorro a rayas
      c.save(); c.translate(-3, -26); c.rotate(-0.14); redondo(c, -23, -11, 46, 20, 8); borde(c, 9); rell(c, BLANCO); c.save(); c.clip(); c.fillStyle = '#3a4468'; for (s = -2; s <= 2; s++) c.fillRect(s * 15 - 3.5, -14, 7, 26); c.restore(); c.restore();
    }
    var bx = ox * 1.2, by = 14 + oy;
    c.beginPath();
    if (gesto === 'contenta') { c.moveTo(bx - 11, by - 3); c.quadraticCurveTo(bx, by + 1, bx + 11, by - 3); c.quadraticCurveTo(bx + 8, by + 12, bx, by + 12); c.quadraticCurveTo(bx - 8, by + 12, bx - 11, by - 3); c.closePath(); borde(c, 5); rell(c, '#a5213a'); }
    else if (gesto === 'triste') { c.moveTo(bx - 8, by + 7); c.quadraticCurveTo(bx, by - 3, bx + 8, by + 7); borde(c, 4.5); }
    else if (gesto === 'miedo') { elipse(c, bx, by + 4, 6, 5); borde(c, 4.5); rell(c, '#7a1730'); }
    else if (gesto === 'mareo') { c.moveTo(bx - 10, by + 3); c.quadraticCurveTo(bx - 5, by - 3, bx, by + 3); c.quadraticCurveTo(bx + 5, by + 9, bx + 10, by + 3); borde(c, 4.5); }
    else { c.moveTo(bx - 9, by); c.quadraticCurveTo(bx, by + 10, bx + 9, by); borde(c, 4.5); }
  }

  // Parte la sigla en uno o dos renglones.
  function renglones(s) {
    s = String(s === undefined || s === null ? '' : s).slice(0, 14);
    var i = s.indexOf(' ');
    return s.length > 6 && i > 0 ? [s.slice(0, i), s.slice(i + 1)] : [s];
  }
  var ALTO_MAY = 0.70;  // alto de mayúscula de Lilita One
  // Medidas de la placa de cada sigla (letra lo más grande posible, sin quedar bajo la cabeza).
  var placas = {};
  function placa(sigla) {
    var m = placas[sigla]; if (m) return m;
    var l = renglones(sigla), dos = l.length > 1, w = 1, i, f, est, W;
    for (i = 0; i < l.length; i++) w = Math.max(w, medir(l[i], 100) * (dos && !i ? 0.85 : 1));
    f = Math.min(dos ? 34 : 60, (dos ? 98 : 94) / w * 100); w = w * f / 100;
    est = Math.max(1, Math.min(1.4, (dos ? 27 : 38) / (f * ALTO_MAY)));   // las largas se estiran a lo alto
    W = Math.max(62, w + 16);
    return (placas[sigla] = { l: l, dos: dos, f: f, est: est, h: f * ALTO_MAY * est, W: W, atras: Math.max(18, Math.min(35, w / 2 - 13)) });
  }
  function dibPlaca(c, p, sigla) {
    var m = placa(sigla), h = m.h, h1 = h * 0.82, H = m.dos ? h + h1 + 22 : h + 21;
    redondo(c, -m.W / 2, -H / 2, m.W, H, 13); borde(c, 17); borde(c, 9, p.base); rell(c, BLANCO);
    c.fillStyle = TINTA; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.save(); c.scale(1, m.est);
    if (m.dos) { c.font = m.f * 0.85 + 'px ' + FUENTE; c.fillText(m.l[0], 0, (-H / 2 + 8 + h1) / m.est); }
    c.font = m.f + 'px ' + FUENTE; c.fillText(m.l[m.dos ? 1 : 0], 0, (m.dos ? H / 2 - 8 : h / 2) / m.est);
    c.restore();
  }
  function dibAro(c) {
    var i; elipse(c, 0, 0, 92, 92); c.fillStyle = 'rgba(191,230,247,.22)'; c.fill();
    for (i = 0; i < 4; i++) { c.lineWidth = 20 - i * 5; c.strokeStyle = i === 3 ? '#e9f8ff' : 'rgba(116,199,236,' + (0.22 + i * 0.2) + ')'; c.stroke(); }
  }
  function dibBola(c) {
    c.beginPath(); c.moveTo(4, -18); c.quadraticCurveTo(22, -30, 34, -18); borde(c, 9); borde(c, 3.5, '#c9d0de');
    elipse(c, 0, 0, 18, 18); borde(c, 9); rell(c, '#4b5578'); elipse(c, -6, -7, 5, 4); rell(c, '#aab4d2');
  }
  function dibGota(c) { c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(9, 3, 0, 7); c.quadraticCurveTo(-9, 3, 0, -9); borde(c, 4); rell(c, CELESTE); }

  function antenas(ctx, p, t, corre, presa) {
    var s, m = Math.sin(t * (corre ? 13 : 2.6)) * (corre ? 7 : 5), caen = presa ? 16 : 0, k;
    ctx.beginPath();
    for (s = -1; s <= 1; s += 2) { k = s * m; ctx.moveTo(64, s * 12); ctx.quadraticCurveTo(88 - caen, s * 10 + k * 0.3, 98 - caen, s * (34 + caen * 0.6) + k); }
    ctx.lineWidth = 6.5; ctx.strokeStyle = TINTA; ctx.stroke();
    ctx.beginPath();
    for (s = -1; s <= 1; s += 2) { k = s * m; ctx.moveTo(105 - caen, s * (34 + caen * 0.6) + k); ctx.arc(98 - caen, s * (34 + caen * 0.6) + k, 7, 0, DPI); }
    ctx.lineWidth = 6; ctx.stroke(); ctx.fillStyle = p.claro; ctx.fill();
  }

  A.cuca = function (ctx, x, y, T, op) {
    op = op || {};
    var esc = op.escala === undefined ? 1 : op.escala; if (!(esc > 0)) return;
    var N = nivel(T * esc), p = tono(op.color || '#8a5a34'), R = rama(N, p.base);
    var t = op.t || 0, ang = op.ang || 0, paso = op.paso || 0;
    var sigla = op.sigla === undefined || op.sigla === null ? '' : op.sigla;
    var presa = op.estado === 'presa', mareo = op.mareo > 0, fest = op.contenta && !presa && !mareo;
    var corre = !op.quieta && !presa && !mareo && !fest, alto = 0, giro = 0, ap = 1;
    var desfase = p.base.charCodeAt(2) * 0.7 + p.base.charCodeAt(5) * 0.31;   // que no respiren todas a la vez
    var fase = corre ? Math.floor((((paso / 0.72) % 1) + 1) % 1 * 8) : 8;
    if (fest) { alto = Math.abs(Math.sin(t * 6 + desfase)); giro = Math.sin(t * 6 + desfase) * 0.16; ap = 1 + alto * 0.06; fase = Math.floor(t * 12) % 8; }
    else if (corre) giro = Math.sin(paso / 0.72 * DPI) * 0.05;
    else if (mareo) giro = Math.sin(t * 5) * 0.2;
    else ap = 1 + Math.sin(t * 2.4 + desfase) * 0.012;
    var a = ang + giro, ux = Math.cos(a), uy = Math.sin(a);
    ctx.save();
    ctx.translate(x, y); ctx.scale(esc * T / 100, esc * T / 100);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.ellipse(-12 * ux, -12 * uy + 14, 72 - alto * 12, 54 - alto * 12, a, 0, DPI); ctx.fillStyle = 'rgba(28,35,64,.26)'; ctx.fill();
    ctx.translate(0, -alto * 20); ctx.scale(ap, ap);
    if (op.inmune > 0 || op.inmune === true) {
      var b = 1 + Math.sin(t * 3.4) * 0.045;
      ctx.save(); ctx.scale(b, b); poner(ctx, N, N && N.comun, 'aro', 106, 106, 212, 212, dibAro); ctx.restore();
    }
    ctx.save(); ctx.rotate(a);
    antenas(ctx, p, t + desfase, corre, presa);
    poner(ctx, N, R, (presa ? 20 : 0) + fase, 92, 84, 162, 168, dibCuerpo, p, fase, presa);
    ctx.restore();
    // La placa se corre para atrás así no tapa la cara.
    ctx.save(); ctx.translate(-placa(sigla).atras * ux, -21 * uy - 1); if (corre || fest) ctx.rotate(giro * 0.6);
    poner(ctx, N, rama(R, 'placa'), sigla, 70, 52, 140, 104, dibPlaca, p, sigla);
    ctx.restore();
    if (presa) { ctx.save(); ctx.translate(-50, 46); poner(ctx, N, N && N.comun, 'bola', 26, 36, 70, 64, dibBola); ctx.restore(); }
    // Cabeza
    var hx = 54 * ux, hy = 47 * uy + (presa ? 3 : 0), g, d = Math.round(ang / DPI * 16) & 15;
    if (mareo) { g = 'mareo'; d = Math.floor(t * 12) & 15; }
    else if (presa) g = 'triste';
    else if (fest) g = 'contenta';
    else if ((t + desfase) % 3.7 < 0.13) g = 'pestaneo';
    else g = op.miedo ? 'miedo' : 'normal';
    if (mareo) orbita(ctx, N, hx, hy - 14, 44, 15, t, 0);
    ctx.save(); ctx.translate(hx, hy); if (presa) ctx.rotate(Math.sin(t * 1.6 + desfase) * 0.07); else ctx.rotate(-giro * 0.8);
    poner(ctx, N, rama(R, g), d, 42, 50, 84, 88, dibCabeza, p, g, Math.cos(d * PI / 8), Math.sin(d * PI / 8));
    ctx.restore();
    if (mareo) orbita(ctx, N, hx, hy - 14, 44, 15, t, 1);
    if (presa || (op.miedo && !mareo)) {
      var k = (t * 0.55 + desfase) % 1;
      if (k < 0.7) { ctx.save(); ctx.globalAlpha *= Math.min(1, (0.7 - k) * 5); ctx.translate(hx + (presa ? -17 : 30), hy + (presa ? 8 : -26) + k * 34); poner(ctx, N, N && N.comun, 'gota', 10, 14, 20, 26, dibGota); ctx.restore(); }
    }
    ctx.restore();
  };

  // ==================== LEÓN ====================
  var TRAJE = '#2f3a66', TRAJE2 = '#435083', PIEL = '#f4b84e', PIEL2 = '#e09a2c', HOCICO = '#ffedcb', CAST = '#a55d18', CAST2 = '#7c4211', PELO = '#e79a1c', PELO2 = '#ffc944';

  // Mechones alrededor de una elipse. Los de arriba son más largos; todos se peinan para los costados.
  function melena(c, n, rx, ry, largo, semilla, despeine) {
    var r = CL.azarArte(semilla), i, a, da = DPI / n, k, arriba, v = [];
    for (i = 0; i < n; i++) {
      a = -PI / 2 + (i + 0.5) * da + (r() - 0.5) * da * 0.5;
      arriba = (1 - Math.sin(a)) / 2;
      v.push([a, 1 + (largo * (0.22 + arriba * 0.95) + (r() - 0.5) * despeine), (Math.cos(a) > 0 ? 1 : -1) * (0.10 + r() * 0.22)]);
    }
    c.beginPath();
    for (i = 0; i < n; i++) {
      var m = v[i], a0 = -PI / 2 + i * da, a1 = a0 + da, at = m[0] + m[2];
      if (!i) c.moveTo(Math.cos(a0) * rx, Math.sin(a0) * ry);
      k = 1 + (m[1] - 1) * 0.55;
      c.quadraticCurveTo(Math.cos(a0 + m[2] * 0.2) * rx * k, Math.sin(a0 + m[2] * 0.2) * ry * k, Math.cos(at) * rx * m[1], Math.sin(at) * ry * m[1]);
      c.quadraticCurveTo(Math.cos(a1 + m[2] * 0.7) * rx * k, Math.sin(a1 + m[2] * 0.7) * ry * k, Math.cos(a1) * rx, Math.sin(a1) * ry);
    }
    c.closePath();
  }
  CL.azarArte = function (a) { return function () { a = (a * 16807 + 11) % 2147483647; return a / 2147483647; }; };

  function dibMelenaAtras(c) {
    c.save(); c.translate(0, -7);
    melena(c, 17, 55, 46, 0.42, 77, 0.24); borde(c, 12); rell(c, PELO);
    melena(c, 19, 49, 41, 0.34, 5, 0.22); rell(c, '#c5751a');
    melena(c, 15, 45, 38, 0.2, 23, 0.16); rell(c, CAST2);
    c.restore();
    // orejas
    for (var s = -1; s <= 1; s += 2) { elipse(c, s * 43, -36, 14, 15, s * 0.5); borde(c, 9); rell(c, PIEL); elipse(c, s * 43, -34, 7, 8, s * 0.5); rell(c, '#c9743a'); }
  }
  function mecha(c, x0, y0, x1, y1, cx, cy, ancho, col, luz) {   // mechón en forma de coma
    var dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / l * ancho, ny = dx / l * ancho;
    c.beginPath(); c.moveTo(x0 - nx, y0 - ny); c.quadraticCurveTo(cx - nx * 1.2, cy - ny * 1.2, x1, y1); c.quadraticCurveTo(cx + nx * 1.2, cy + ny * 1.2, x0 + nx, y0 + ny); c.closePath();
    borde(c, 8); rell(c, col);
    if (luz) { c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x0 + (x1 - x0) * 0.75 + (cx - x0) * 0.1, y0 + (y1 - y0) * 0.75 + (cy - y0) * 0.1); borde(c, ancho * 0.42, luz); }
  }
  function dibCara(c) {
    // contorno de cara ancho de mandíbula
    c.beginPath(); c.moveTo(-36, -18); c.quadraticCurveTo(-34, -42, 0, -42); c.quadraticCurveTo(34, -42, 36, -18); c.quadraticCurveTo(42, 14, 24, 29); c.quadraticCurveTo(0, 42, -24, 29); c.quadraticCurveTo(-42, 14, -36, -18); c.closePath();
    borde(c, 9); rell(c, PIEL);
    c.save(); c.clip(); c.beginPath(); c.moveTo(-50, 24); c.quadraticCurveTo(0, 46, 50, 24); c.lineTo(50, 60); c.lineTo(-50, 60); rell(c, PIEL2); c.restore();
    // patillas gruesas
    for (var s = -1; s <= 1; s += 2) {
      c.beginPath(); c.moveTo(s * 40, -26); c.lineTo(s * 27, -22); c.quadraticCurveTo(s * 25, -4, s * 27, 4); c.lineTo(s * 19, 9); c.lineTo(s * 25, 14); c.lineTo(s * 17, 22); c.lineTo(s * 27, 25); c.lineTo(s * 25, 34);
      c.quadraticCurveTo(s * 46, 22, s * 44, -6); c.closePath(); borde(c, 6); rell(c, CAST);
      c.beginPath(); c.moveTo(s * 34, -14); c.quadraticCurveTo(s * 32, 6, s * 31, 20); borde(c, 4, PELO);
    }
  }
  // gesto: normal, pestaneo, aviso, grito, mareo, risa
  function dibRasgos(c, gesto, lx, ly) {
    var s, ex, ey = -9, r = 12;
    for (s = -1; s <= 1; s += 2) {
      ex = s * 14.5;
      if (gesto === 'pestaneo' || gesto === 'risa') { c.beginPath(); c.moveTo(ex - 9, ey + 3); c.quadraticCurveTo(ex, ey + (gesto === 'risa' ? -12 : 9), ex + 9, ey + 3); borde(c, 6); }
      else {
        elipse(c, ex, ey, r, r + 1); borde(c, 7); rell(c, '#ffffff');
        if (gesto === 'mareo') { espiral(c, ex, ey, 10, 2, Math.atan2(ly, lx) * s); borde(c, 3.4, '#1f7fc0'); }
        else {
          var k = gesto === 'grito' ? 6 : 4.5, px = ex + lx * k, py = ey + ly * k;
          c.save(); elipse(c, ex, ey, r, r + 1); c.clip();
          elipse(c, px, py, 8, 8); rell(c, '#38b6f2'); elipse(c, px, py, 4, 4); rell(c, TINTA); elipse(c, px + 2.5, py - 3, 2.4, 2.4); rell(c, '#ffffff');
          if (gesto === 'aviso') { c.fillStyle = PIEL; c.fillRect(ex - 14, ey + 5, 28, 12); }
          c.restore();
        }
      }
      // cejas intensas
      var alto = gesto === 'grito' ? -5 : gesto === 'risa' ? -8 : gesto === 'aviso' ? 3 : 0, inc = gesto === 'mareo' || gesto === 'risa' ? -6 : gesto === 'aviso' ? 9 : 7;
      if (s > 0 && (gesto === 'normal' || gesto === 'pestaneo')) { alto = -7; inc = -1; }   // una ceja levantada: gracioso, no malo
      c.beginPath(); c.moveTo(s * 4, -20 + alto + inc * 0.5); c.quadraticCurveTo(s * 14, -26 + alto, s * 28, -25 + alto - inc * 0.6); borde(c, 12); borde(c, 7, CAST2);
    }
    // hocico
    elipse(c, -8, 12, 12, 9); borde(c, 6); elipse(c, 8, 12, 12, 9); borde(c, 6);
    var boca = gesto === 'grito' || gesto === 'risa';
    if (boca) {
      c.beginPath(); c.moveTo(-15, 14); c.lineTo(15, 14); c.quadraticCurveTo(18, gesto === 'risa' ? 34 : 38, 0, gesto === 'risa' ? 34 : 38); c.quadraticCurveTo(-18, gesto === 'risa' ? 34 : 38, -15, 14); c.closePath(); borde(c, 7); rell(c, '#8c1930');
      c.save(); c.clip(); elipse(c, 0, 35, 10, 8); rell(c, '#ff7d8c'); c.restore();
      c.beginPath(); c.moveTo(-11, 17); c.lineTo(-8, 25); c.lineTo(-4, 17); c.moveTo(11, 17); c.lineTo(8, 25); c.lineTo(4, 17); rell(c, '#ffffff');
    }
    elipse(c, -8, 12, 12, 9); rell(c, HOCICO); elipse(c, 8, 12, 12, 9); rell(c, HOCICO);
    c.fillStyle = PIEL2; for (s = -1; s <= 1; s += 2) { elipse(c, s * 11, 11, 1.6, 1.6); c.fill(); elipse(c, s * 7, 14, 1.6, 1.6); c.fill(); }
    if (!boca) {
      if (gesto === 'aviso') { redondo(c, -12, 17, 24, 11, 4); borde(c, 5.5); rell(c, '#ffffff'); c.beginPath(); c.moveTo(-5, 18); c.lineTo(-5, 27); c.moveTo(1, 18); c.lineTo(1, 27); c.moveTo(7, 18); c.lineTo(7, 27); c.moveTo(-11, 22.5); c.lineTo(11, 22.5); borde(c, 2.4); }
      else if (gesto === 'mareo') { c.beginPath(); c.moveTo(-10, 23); c.quadraticCurveTo(-4, 18, 1, 23); c.quadraticCurveTo(6, 27, 11, 22); borde(c, 5); c.beginPath(); c.moveTo(0, 23); c.lineTo(0, 32); c.quadraticCurveTo(5, 38, 9, 32); c.lineTo(9, 24); c.closePath(); borde(c, 5); rell(c, '#ff7d8c'); }
      else { // trompita apretada: decidido, jeta fruncida
        c.beginPath(); c.moveTo(-10, 25); c.quadraticCurveTo(-5, 17, 0, 20); c.quadraticCurveTo(5, 17, 10, 25); c.quadraticCurveTo(0, 35, -10, 25); c.closePath(); borde(c, 5.5); rell(c, '#e2705f');
        c.beginPath(); c.moveTo(-8, 25); c.quadraticCurveTo(0, 23, 8, 25); borde(c, 2.8);
      }
    }
    c.beginPath(); c.moveTo(-8, 1); c.quadraticCurveTo(0, -3, 8, 1); c.quadraticCurveTo(7, 9, 0, 11); c.quadraticCurveTo(-7, 9, -8, 1); c.closePath(); borde(c, 5); rell(c, '#6b2f2a');
    elipse(c, -2.5, 2, 2.6, 1.6); rell(c, '#d99a8c');
  }
  function dibFlequillo(c) {
    // el jopo revuelto: nace arriba a la izquierda y cruza la frente
    mecha(c, -16, -50, -50, -64, -30, -76, 11, CAST, PELO);
    mecha(c, 16, -50, 54, -60, 36, -78, 11, CAST, PELO);
    mecha(c, -8, -52, -33, -84, -28, -66, 11, PELO, PELO2);
    mecha(c, 10, -52, 40, -80, 14, -82, 12, PELO, PELO2);
    mecha(c, 0, -50, 3, -92, -14, -72, 12, PELO, PELO2);
    mecha(c, -8, -48, -47, -14, -46, -46, 12, CAST, PELO);
    mecha(c, 14, -50, 48, -16, 48, -48, 11, CAST, PELO);
    mecha(c, -14, -52, -26, -24, -36, -40, 11, PELO, PELO2);
    mecha(c, 8, -54, 38, -31, 36, -50, 12, PELO, PELO2);
    mecha(c, -16, -54, 18, -33, 12, -52, 12, CAST, PELO);
    mecha(c, -20, -54, 0, -27, -4, -44, 12, PELO, PELO2);
  }
  function dibTorso(c, p) {
    c.beginPath(); c.moveTo(-25, 4); c.quadraticCurveTo(-39, 8, -37, 26); c.lineTo(-32, 54); c.quadraticCurveTo(0, 62, 32, 54); c.lineTo(37, 26); c.quadraticCurveTo(39, 8, 25, 4); c.closePath();
    borde(c, 11); rell(c, TRAJE);
    c.beginPath(); c.moveTo(-20, 0); c.lineTo(0, 48); c.lineTo(20, 0); c.closePath(); rell(c, '#ffffff');
    c.beginPath(); c.moveTo(-6, 9); c.lineTo(6, 9); c.lineTo(3, 16); c.lineTo(6, 35); c.lineTo(0, 44); c.lineTo(-6, 35); c.lineTo(-3, 16); c.closePath(); borde(c, 4.5); rell(c, p.base);
    for (var s = -1; s <= 1; s += 2) { c.beginPath(); c.moveTo(s * 20, 1); c.lineTo(s * 32, 15); c.lineTo(s * 24, 21); c.lineTo(s * 3, 51); c.lineTo(s * 17, 18); c.closePath(); borde(c, 4); rell(c, TRAJE2); }
    c.beginPath(); c.moveTo(20, 35); c.lineTo(22, 28); c.lineTo(26, 32); c.lineTo(30, 28); c.lineTo(31, 35); c.closePath(); borde(c, 3); rell(c, p.claro);
    c.beginPath(); c.moveTo(0, 50); c.lineTo(0, 57); borde(c, 3.5);
  }
  // Zarpa enorme, dedos hacia la derecha; (0,0) es la punta del brazo.
  function dibZarpa(c) {
    var i, d = [[17, -28, -0.6], [32, -11, -0.2], [32, 11, 0.2], [17, 28, 0.6]];
    for (i = 0; i < 4; i++) {
      var q = d[i], ca = Math.cos(q[2]), sa = Math.sin(q[2]), x = q[0] + ca * 9, y = q[1] + sa * 9;
      c.beginPath(); c.moveTo(x - sa * 9, y + ca * 9); c.quadraticCurveTo(x + ca * 12 - sa * 6, y + sa * 12 + ca * 6, x + ca * 19, y + sa * 19); c.quadraticCurveTo(x + ca * 12 + sa * 6, y + sa * 12 - ca * 6, x + sa * 9, y - ca * 9); c.closePath(); borde(c, 7); rell(c, '#ffffff');
    }
    elipse(c, -4, 0, 31, 33); borde(c, 11);
    for (i = 0; i < 4; i++) { elipse(c, d[i][0], d[i][1], 15, 12, d[i][2]); borde(c, 11); }
    elipse(c, -4, 0, 31, 33); rell(c, PIEL);
    for (i = 0; i < 4; i++) { elipse(c, d[i][0], d[i][1], 15, 12, d[i][2]); rell(c, PIEL); elipse(c, d[i][0] + 3, d[i][1], 8.5, 6.5, d[i][2]); rell(c, '#b5563f'); }
    c.beginPath(); c.moveTo(12, 0); c.quadraticCurveTo(10, -17, -4, -16); c.quadraticCurveTo(-24, -14, -18, 0); c.quadraticCurveTo(-24, 14, -4, 16); c.quadraticCurveTo(10, 17, 12, 0); c.closePath(); rell(c, '#b5563f');
    elipse(c, -4, -7, 6, 3.5, 0.2); rell(c, '#dd8a70');
  }
  function dibManito(c) { elipse(c, 0, 0, 13, 12); borde(c, 9); rell(c, PIEL); c.beginPath(); c.moveTo(-4, 5); c.lineTo(-4, 10); c.moveTo(4, 5); c.lineTo(4, 10); borde(c, 3); }
  function dibZapato(c) { c.beginPath(); c.moveTo(-10, -12); c.lineTo(8, -12); c.lineTo(9, -4); c.quadraticCurveTo(17, 0, 13, 6); c.lineTo(-13, 6); c.quadraticCurveTo(-15, -4, -10, -12); c.closePath(); borde(c, 8); rell(c, '#59627f'); c.beginPath(); c.moveTo(-6, -1); c.lineTo(2, -2); borde(c, 3, '#aeb7d0'); }

  // Brazo de goma: polígono que se afina al estirarse. Devuelve el ángulo de la punta.
  var bx = new Float32Array(26), by = new Float32Array(26);
  function brazo(ctx, x0, y0, x1, y1, curva, ancho) {
    var dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / l, ny = dx / l;
    var cx = (x0 + x1) / 2 + nx * curva, cy = (y0 + y1) / 2 + ny * curva, n = 12, i, k, tx, ty, tl, w, px, py, a0 = Math.atan2(cy - y0, cx - x0);
    var fino = Math.min(0.42, l / 600);
    for (i = 0; i <= n; i++) {
      k = i / n;
      px = (1 - k) * (1 - k) * x0 + 2 * k * (1 - k) * cx + k * k * x1; py = (1 - k) * (1 - k) * y0 + 2 * k * (1 - k) * cy + k * k * y1;
      tx = (1 - k) * (cx - x0) + k * (x1 - cx); ty = (1 - k) * (cy - y0) + k * (y1 - cy); tl = Math.sqrt(tx * tx + ty * ty) || 1;
      w = ancho * (1 - fino * Math.sin(k * PI)); tx /= tl; ty /= tl;
      bx[i] = px - ty * w; by[i] = py + tx * w; bx[25 - i] = px + ty * w; by[25 - i] = py - tx * w;
    }
    ctx.lineWidth = 10; ctx.strokeStyle = TINTA; ctx.fillStyle = TRAJE;
    ctx.beginPath(); ctx.arc(x0, y0, ancho, a0 + PI / 2, a0 - PI / 2); ctx.stroke();   // hombro redondo
    ctx.beginPath(); ctx.moveTo(bx[0], by[0]); for (i = 1; i < 26; i++) ctx.lineTo(bx[i], by[i]); ctx.closePath();
    ctx.stroke(); ctx.fill();
    ctx.beginPath(); ctx.arc(x0, y0, ancho, 0, DPI); ctx.fill();
    if (l > 90) {  // arrugas de la manga estirada
      ctx.beginPath(); for (i = 2; i < 10; i += 2) { ctx.moveTo(bx[i], by[i]); ctx.lineTo((bx[i] * 2 + bx[25 - i]) / 3, (by[i] * 2 + by[25 - i]) / 3); }
      ctx.lineWidth = 4; ctx.strokeStyle = TRAJE2; ctx.stroke();
    }
    return Math.atan2(ty, tx);
  }
  function dibPuno(c) { redondo(c, -9, -19, 18, 38, 6); borde(c, 10); rell(c, '#ffffff'); elipse(c, 0, 9, 3.5, 3.5); rell(c, ORO); }

  function brazoLargo(ctx, N, sx, sy, ex, ey, curva, tam) {
    var dx = ex - sx, dy = ey - sy, l = Math.sqrt(dx * dx + dy * dy) || 1, a;
    // la manga termina antes: después van puño y zarpa
    var a0 = Math.atan2(dy, dx), atras = Math.min(30, l * 0.5) * tam;
    a = brazo(ctx, sx, sy, ex - Math.cos(a0) * atras, ey - Math.sin(a0) * atras, curva, 14);
    a = a0 + (a - a0) * 0.6;
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.scale(tam, tam);
    ctx.save(); ctx.translate(-36, 0); poner(ctx, N, N && N.comun, 'puno', 18, 28, 36, 56, dibPuno); ctx.restore();
    poner(ctx, N, N && N.comun, 'zarpa', 44, 50, 114, 100, dibZarpa);
    ctx.restore();
  }

  A.leon = function (ctx, x, y, T, op) {
    op = op || {};
    var esc = op.escala === undefined ? 1 : op.escala; if (!(esc > 0)) return;
    var N = nivel(T * esc), C = N && N.comun, p = tono(op.color || ROJO), R = rama(N, p.base);
    var t = op.t || 0, ang = op.ang || 0, paso = op.paso || 0, fase = op.fase || 'nada', largo = (op.brazo || 0) * 100, ba = op.brazoAng || 0;
    var clav = fase === 'clavado', aviso = fase === 'aviso', tira = (fase === 'estira' || fase === 'vuelve');
    var fest = op.contento && fase === 'nada', corre = !op.quieta && !clav && !tira && !fest;
    var ux = Math.cos(ang), uy = Math.sin(ang), z = paso * PI / 0.62, sz = Math.sin(z), alto = 0, incl = 0, sxx = 1, syy = 1;
    if (corre) { alto = Math.abs(sz) * 5; incl = ux * 0.09 + sz * 0.045; }
    else if (fest) { alto = Math.abs(Math.sin(t * 5.6)) * 14; incl = Math.sin(t * 5.6) * 0.07; }
    else if (clav) incl = Math.sin(t * 4) * 0.09;
    else if (tira) incl = Math.cos(ba) * 0.16;
    else syy = 1 + Math.sin(t * 2.2) * 0.012;
    if (aviso) { sxx = 1.12; syy = 0.84; incl = -Math.cos(ba) * 0.14; }
    var e = esc * T / 100;
    ctx.save(); ctx.translate(x, y); ctx.scale(e, e); ctx.lineCap = ctx.lineJoin = 'round';
    // Sombra y aro del jugador en el piso
    ctx.beginPath(); ctx.ellipse(0, 62, 50, 19, 0, 0, DPI); ctx.fillStyle = 'rgba(28,35,64,.3)'; ctx.fill();
    if (!op.sinAro) { ctx.lineWidth = 12; ctx.strokeStyle = TINTA; ctx.stroke(); ctx.lineWidth = 7; ctx.strokeStyle = p.base; ctx.stroke(); }
    // Zapatos
    var i, s, zx, zy;
    for (i = 0; i < 2; i++) {
      s = i ? 1 : -1; zx = s * 15 + (corre ? s * sz * 7 * ux : 0); zy = 62 - (corre ? Math.max(0, s * sz) * 11 : 0) - (fest ? alto * 0.8 : 0);
      ctx.save(); ctx.translate(zx, zy); if (ux < -0.2) ctx.scale(-1, 1);
      poner(ctx, N, C, 'zapato', 22, 20, 44, 34, dibZapato); ctx.restore();
    }
    var lado = tira || aviso ? (Math.cos(ba) >= 0 ? 1 : -1) : 1, detras = tira && Math.sin(ba) < -0.45, tam = tira ? 0.72 + 0.28 * Math.min(1, largo / 90) : 0.8;
    var abajo = Math.sin(ba) < -0.6, vis = Math.max(largo, 48), ex = Math.cos(ba) * vis, ey = Math.sin(ba) * vis;   // recién salida, la zarpa no tapa la cara
    if (detras) brazoLargo(ctx, N, lado * 28, 16, ex, ey, lado * -14 * Math.min(1, largo / 120), tam);
    // Cuerpo: se inclina desde los pies
    ctx.translate(0, 60); ctx.rotate(incl); ctx.scale(sxx, syy); ctx.translate(0, -60 - alto);
    if (clav) { ctx.save(); }
    for (i = 0; i < 2; i++) {     // brazos cortos (menos el que está pegando)
      s = i ? 1 : -1;
      if (tira && s === lado || aviso && s === -lado || clav && s === 1) continue;
      var mx = s * 45, my = 40, bz = corre ? sz * s * 10 : 0;
      if (fest) { mx = s * 52; my = -8 - Math.sin(t * 11) * 6; } else if (tira || aviso) { mx = s * 50; my = 24; } else { mx += ux * bz * 0.6; my -= Math.abs(bz) * 0.5; }
      brazo(ctx, s * 27, 16, mx, my, s * (fest ? 10 : -7), 9.5);
      ctx.save(); ctx.translate(mx, my + (fest ? -4 : 4)); poner(ctx, N, C, 'manito', 20, 20, 40, 38, dibManito); ctx.restore();
    }
    if (aviso && !abajo) brazoLargo(ctx, N, lado * -24, 18, -Math.cos(ba) * 78 + Math.sin(t * 70) * 1.5, 8 - Math.sin(ba) * 50, lado * -12, 0.85);
    poner(ctx, N, R, 'torso', 48, 8, 96, 80, dibTorso, p);
    if (clav) ctx.restore();
    // Cabeza: capas que se corren distinto según a dónde mira
    var g = clav ? 'mareo' : aviso ? 'aviso' : tira ? 'grito' : fest ? 'risa' : (t + p.base.charCodeAt(3) * 0.37) % 4.1 < 0.13 ? 'pestaneo' : 'normal';
    var ma = tira || aviso ? ba : ang, d = Math.round(ma / DPI * 16) & 15, vx = Math.cos(ma), vy = Math.sin(ma);
    if (clav) d = Math.floor(t * 12) & 15;
    var bam = corre ? Math.sin(z * 2 - 0.9) : Math.sin(t * 2.6), pelo = corre ? 0.045 : fest ? 0.06 : 0.018, vi = tira ? 1.1 : 1 + bam * pelo * 0.8;
    ctx.save(); ctx.translate(vx * 3, -33 + (clav ? 5 : 0)); if (clav) ctx.rotate(0.16 + Math.sin(t * 4 + 1) * 0.1);
    if (clav) orbita(ctx, N, 0, -46, 58, 16, t, 0);
    ctx.save(); ctx.translate(-vx * 3 - (corre ? ux * 3 : 0), -vy * 2); ctx.rotate(-incl * 0.7 + bam * pelo); ctx.scale(vi, 2 - vi + (tira ? 0.12 : 0));
    poner(ctx, N, C, 'melena', 92, 88, 184, 164, dibMelenaAtras); ctx.restore();
    poner(ctx, N, C, 'cara', 52, 50, 104, 100, dibCara);
    ctx.save(); ctx.translate(vx * 4, vy * 3 + 1); poner(ctx, N, rama(C, g), d, 38, 48, 76, 94, dibRasgos, g, Math.cos(d * PI / 8), Math.sin(d * PI / 8)); ctx.restore();
    ctx.save(); ctx.translate(vx * 1.5, vy * 1.5); ctx.translate(0, -48); ctx.rotate(bam * pelo * 1.6); ctx.scale(1, 1 + bam * pelo * 1.4); ctx.translate(0, 48);
    poner(ctx, N, C, 'flequillo', 62, 100, 124, 100, dibFlequillo); ctx.restore();
    if (clav) orbita(ctx, N, 0, -46, 58, 16, t, 1);
    ctx.restore();
    if (aviso && abajo) {   // brazo cargado para atrás; si pega para arriba, asoma por delante
      brazoLargo(ctx, N, lado * -26, 18, -Math.cos(ba) * 78 + Math.sin(t * 70) * 1.5, 8 - Math.sin(ba) * 50, lado * -12, 0.85);
    } else if (clav) brazoLargo(ctx, N, 30, 20, 58 + Math.sin(t * 4) * 5, 62, -26, 0.8);
    ctx.restore();
    if (tira && !detras) {
      ctx.save(); ctx.translate(x, y); ctx.scale(e, e); ctx.lineCap = ctx.lineJoin = 'round';
      brazoLargo(ctx, N, lado * 28, 20, ex, ey, lado * -14 * Math.min(1, largo / 120), tam); ctx.restore();
    }
  };

  // ==================== OBJETOS ====================
  function texto(c, s, x, y, tam, col, bor, colB) {
    c.font = tam + 'px ' + FUENTE; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    if (bor) { c.lineWidth = bor; c.strokeStyle = colB || TINTA; c.lineJoin = 'round'; c.strokeText(s, x, y); }
    c.fillStyle = col; c.fillText(s, x, y);
  }
  function dibPlan(c) {
    // carpeta celeste con planilla y sello
    c.beginPath(); c.moveTo(-40, -34); c.lineTo(-36, -44); c.lineTo(-10, -44); c.lineTo(-5, -36); c.lineTo(40, -36); c.lineTo(40, 42); c.lineTo(-40, 42); c.closePath(); borde(c, 11); rell(c, '#3f9fd0');
    c.save(); c.rotate(-0.05);
    c.beginPath(); c.rect(-33, -39, 64, 74); borde(c, 7); rell(c, BLANCO);
    texto(c, 'PLAN', -1, -14, 27, TINTA);
    c.beginPath(); c.moveTo(-25, -4); c.lineTo(23, -4); c.moveTo(-25, 6); c.lineTo(23, 6); c.moveTo(-25, 16); c.lineTo(4, 16); c.moveTo(-25, 26); c.lineTo(-4, 26); borde(c, 4, '#9fb0c8');
    c.restore();
    c.save(); c.translate(17, 20); c.rotate(-0.25); elipse(c, 0, 0, 18, 18); borde(c, 8, BLANCO); borde(c, 4.5, ROJO); rell(c, '#ffe3df'); c.beginPath(); c.moveTo(-9, 1); c.lineTo(-2, 8); c.lineTo(10, -8); borde(c, 6, ROJO); c.restore();
    // solapa de adelante
    c.beginPath(); c.moveTo(-40, 34); c.lineTo(40, 34); c.lineTo(40, 42); c.lineTo(-40, 42); c.closePath(); rell(c, '#2b7fae'); c.beginPath(); c.moveTo(-40, 34); c.lineTo(40, 34); borde(c, 4);
  }
  function billete(c, x, y, a, k) {
    c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k);
    redondo(c, -20, -12, 40, 24, 3); borde(c, 7); rell(c, '#5fc27a'); c.lineWidth = 2.5; c.strokeStyle = '#dff5dc'; c.strokeRect(-15, -7.5, 30, 15);
    elipse(c, 0, 0, 6.5, 6.5); rell(c, '#dff5dc'); texto(c, '$', 0, 4.6, 13, '#23703c'); c.restore();
  }
  function dibCaja(c) {
    billete(c, -34, -34, -0.9, 1); billete(c, 36, -32, 0.8, 1); billete(c, -13, -47, -1.35, 1.05); billete(c, 15, -46, 1.2, 1.05); billete(c, -24, -30, -0.35, 1); billete(c, 24, -29, 0.3, 1); billete(c, 0, -34, 0.05, 1.1);
    // caja fuerte dorada
    redondo(c, -32, 40, 16, 12, 3); borde(c, 9); rell(c, ORO2); redondo(c, 16, 40, 16, 12, 3); borde(c, 9); rell(c, ORO2);
    redondo(c, -46, -22, 92, 66, 9); borde(c, 12); rell(c, ORO);
    c.save(); c.clip(); c.fillStyle = ORO2; c.fillRect(-50, 32, 100, 14); c.fillRect(36, -30, 14, 80); c.fillStyle = '#ffe27a'; c.fillRect(-50, -26, 100, 9); c.restore();
    redondo(c, -34, -10, 66, 40, 6); borde(c, 5, ORO2); rell(c, '#ffc935');
    elipse(c, -4, 10, 15, 15); borde(c, 8); rell(c, BLANCO);
    c.save(); c.translate(-4, 10); for (var i = 0; i < 3; i++) { c.rotate(PI / 3); c.beginPath(); c.moveTo(-19, 0); c.lineTo(19, 0); borde(c, 5); } c.restore();
    elipse(c, -4, 10, 8, 8); rell(c, ROJO); borde(c, 4);
    c.beginPath(); c.moveTo(24, -2); c.lineTo(24, 20); borde(c, 9); borde(c, 4, BLANCO);
    billete(c, -42, -12, 1.2, 0.85); billete(c, 40, -14, -1.1, 0.8);
  }
  function dibRayos(c) {
    estrella(c, 0, 0, 96, 46, 12, 0); rell(c, 'rgba(255,224,120,.5)'); estrella(c, 0, 0, 80, 50, 12, PI / 12); rell(c, 'rgba(255,240,180,.75)');
  }
  function dibDestello(c) { estrella(c, 0, 0, 15, 4, 4, 0); borde(c, 4, ORO2); rell(c, '#ffffff'); }

  A.objeto = function (ctx, tipo, x, y, T, t) {
    t = t || 0;
    var N = nivel(T), C = N && N.comun, caja = tipo === 'caja', f = Math.sin(t * (caja ? 3 : 2.3) + x * 0.05), e = T / 100;
    ctx.save(); ctx.translate(x, y); ctx.scale(e, e); ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.ellipse(0, 50, (caja ? 46 : 34) - f * 5, 12 - f * 1.5, 0, 0, DPI); ctx.fillStyle = 'rgba(28,35,64,.3)'; ctx.fill();
    if (caja) { ctx.save(); ctx.rotate(t * 0.5); poner(ctx, N, C, 'rayos', 98, 98, 196, 196, dibRayos); ctx.restore(); }
    ctx.translate(0, -5 - f * 5); ctx.rotate(Math.sin(t * 1.7 + y * 0.05) * 0.05);
    if (caja) {
      ctx.scale(1.06, 1.06); poner(ctx, N, C, 'caja', 74, 84, 148, 146, dibCaja);
      var k = (t * 0.45) % 1, q = Math.sin(Math.min(1, k * 2.2) * PI);
      if (q > 0.02) { ctx.translate(-34 + Math.floor(t * 0.45) % 3 * 32, -14); ctx.scale(q, q); poner(ctx, N, C, 'destello', 20, 20, 40, 40, dibDestello); }
    } else poner(ctx, N, C, 'plan', 50, 54, 100, 106, dibPlan);
    ctx.restore();
  };

  // ==================== FILETEADO ====================
  // Pincelada: trazo que nace fino, engorda y remata enrulado. giro = radianes totales, p = cuánto se cierra al final.
  function pinc(x, y, ang, largo, ancho, giro, color, p, bola) {
    var n = Math.abs(giro) > 3 ? 72 : 24, i, k, a, w, P = [], cx = x, cy = y, ds = largo / n;
    p = p || 1.8;
    for (i = 0; i <= n; i++) {
      k = i / n; a = ang + giro * Math.pow(k, p);
      w = ancho * Math.pow(Math.sin(PI * Math.pow(k, 0.62)), 0.8) * 0.5;
      if (bola && k > 0.5) w = Math.max(w, ancho * 0.13);
      P.push([cx, cy, -Math.sin(a), Math.cos(a), Math.max(w, 0.01)]);
      cx += Math.cos(a) * ds; cy += Math.sin(a) * ds;
    }
    return { P: P, color: color, bola: bola ? ancho * 0.3 : 0, s: giro < 0 ? 1 : -1 };
  }
  function espejar(l, eje) {  // 'x' = izquierda/derecha, 'd' = diagonal
    return l.map(function (q) {
      if (q.flor) return q;
      return { color: q.color, bola: q.bola, s: -q.s, P: q.P.map(function (v) { return eje === 'd' ? [v[1], v[0], -v[3], -v[2], v[4]] : [-v[0], v[1], v[2], -v[3], v[4]]; }) };
    });
  }
  function camino(c, q, a, b) {   // banda entre a y b (fracciones del ancho, -1..1)
    var P = q.P, i, v;
    c.beginPath();
    for (i = 0; i < P.length; i++) { v = P[i]; c.lineTo(v[0] + v[2] * v[4] * a, v[1] + v[3] * v[4] * a); }
    for (i = P.length - 1; i >= 0; i--) { v = P[i]; c.lineTo(v[0] + v[2] * v[4] * b, v[1] + v[3] * v[4] * b); }
    c.closePath();
  }
  function sombraDe(c) { return c === ORO ? '#cf7d06' : mez(c, TINTA, 0.36); }
  function filetear(c, lista, g) {   // g = grosor de tinta
    var i, q, f;
    for (var pasada = 0; pasada < 2; pasada++) for (i = 0; i < lista.length; i++) {
      q = lista[i];
      if (q.flor) continue;
      f = q.P[q.P.length - 1];
      c.save(); if (!pasada) c.translate(g * 0.55, g * 0.9);
      camino(c, q, -1, 1); c.lineWidth = g * 2; c.strokeStyle = pasada ? TINTA : 'rgba(28,35,64,.35)'; c.stroke();
      if (q.bola) { elipse(c, f[0], f[1], q.bola, q.bola); c.stroke(); }
      c.restore();
    }
    for (i = 0; i < lista.length; i++) {
      q = lista[i];
      if (q.flor) { flor(c, q.x, q.y, q.r, q.color, g); continue; }
      f = q.P[q.P.length - 1];
      camino(c, q, -1, 1); rell(c, q.color); borde(c, 0.6, q.color);
      if (q.bola) { elipse(c, f[0], f[1], q.bola, q.bola); rell(c, q.color); }
      camino(c, q, q.s * 0.3, q.s); rell(c, sombraDe(q.color));       // lado de sombra
      camino(c, q, -q.s * 0.3, -q.s * 0.62); rell(c, '#fffdf6');              // filete blanco
      if (q.bola) { elipse(c, f[0] - q.bola * 0.28, f[1] - q.bola * 0.3, q.bola * 0.34, q.bola * 0.34); rell(c, '#fffdf6'); }
    }
  }
  function flor(c, x, y, r, col, g) {
    var i, k, a, osc = mez(col, TINTA, 0.35), cla = mez(col, '#ffffff', 0.45);
    for (k = 0; k < 2; k++) for (i = 0; i < 6; i++) {
      a = -PI / 2 + i * PI / 3; elipse(c, x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56, r * 0.44, r * 0.34, a);
      if (!k) borde(c, g * 2); else {
        rell(c, col); c.save(); c.clip();
        elipse(c, x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2, r * 0.42, r * 0.34, a); rell(c, osc);
        c.restore(); elipse(c, x + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.76, r * 0.07, r * 0.2, a); rell(c, cla);
      }
    }
    elipse(c, x, y, r * 0.27, r * 0.27); borde(c, g * 1.6); rell(c, ORO); elipse(c, x - r * 0.08, y - r * 0.09, r * 0.09, r * 0.09); rell(c, '#fffdf6');
  }
  // Adornos en una caja de 100 unidades de lado mayor.
  var DIB = {
    // Nace en la esquina (0,0) y crece hacia +x y +y, simétrica en la diagonal.
    esquina: function (o) {
      var m = [
        pinc(58, 16, -0.35, 40, 9, 1.3, o.hojas, 1.3),
        pinc(50, 14, 0.55, 40, 9, -1.1, o.hojas, 1.3),
        pinc(22, 14, 0.02, 128, 14, 8.6, o.color, 2.6, true),
        pinc(24, 22, 0.42, 36, 10, 0.9, o.hojas, 1.2)
      ];
      return m.concat(espejar(m, 'd'), [{ flor: 1, x: 17, y: 17, r: 17, color: o.flor }]);
    },
    // Centrado en (0,0), ancho 200, simétrico izquierda/derecha.
    centro: function (o) {
      var m = [
        pinc(72, -22, 0.0, 42, 11, 0.9, o.hojas, 1.3),
        pinc(66, 8, 0.45, 40, 10, -1.1, o.hojas, 1.3),
        pinc(10, -4, -0.72, 158, 16, 9.0, o.color, 2.2, true),
        pinc(12, 8, 0.6, 58, 11, -3.6, o.color, 1.7, true),
        pinc(8, -10, -1.12, 36, 11, 0.9, o.hojas, 1.2)
      ];
      return m.concat(espejar(m, 'x'), [pinc(0, 4, -PI / 2, 48, 13, 0.001, o.hojas, 1), { flor: 1, x: 0, y: 2, r: 19, color: o.flor }]);
    },
    // Remate para los costados de un texto: apunta a la derecha.
    punta: function (o) {
      return [
        pinc(62, -14, -0.05, 42, 13, 0.8, o.hojas, 1.3),
        pinc(58, 14, 0.4, 42, 12, -1.0, o.hojas, 1.3),
        pinc(0, 14, -0.85, 150, 17, 8.8, o.color, 2.0, true)
      ];
    }
  };
  var CAJA = { esquina: [10, 10, 130, 130], centro: [116, 60, 232, 120], punta: [14, 50, 122, 100] };
  function dibAdorno(c, nombre, o) { filetear(c, DIB[nombre](o), 2.6); }
  function opAdorno(op) { op = op || {}; return { color: op.color || ORO, hojas: op.hojas || CELESTE, flor: op.flor || ROJO }; }

  var sueltos = {}, nSueltos = 0;
  // Guarda dibujos sueltos (cintas, iconos, adornos) a su tamaño exacto.
  function suelto(clave, w, h, fn) {
    var s = sueltos[clave];
    if (!s) {
      if (nSueltos > 8e6) { sueltos = {}; nSueltos = 0; }   // en píxeles
      var d = A.densidad; s = sueltos[clave] = lienzo(w * d, h * d); nSueltos += s.width * s.height;
      var g = s.getContext('2d'); g.scale(d, d); g.lineCap = g.lineJoin = 'round'; fn(g);
    }
    return s;
  }
  A.limpiar = function () { limpiar(); placas = {}; medidas = {}; sueltos = {}; nSueltos = 0; };

  /** tam = largo del lado mayor (esquina: lado; centro: ancho; punta: largo). espejo: 'x', 'y' o 'xy'. */
  A.adorno = function (ctx, nombre, x, y, tam, op) {
    var o = opAdorno(op), b = CAJA[nombre], k = tam / (nombre === 'centro' ? 200 : 100), e = op && op.espejo || '';
    var s = suelto(nombre + '|' + tam + '|' + o.color + o.hojas + o.flor, b[2] * k, b[3] * k, function (g) { g.scale(k, k); g.translate(b[0], b[1]); dibAdorno(g, nombre, o); });
    ctx.save(); ctx.translate(x, y); if (op && op.ang) ctx.rotate(op.ang);
    ctx.scale(e.indexOf('x') >= 0 ? -1 : 1, e.indexOf('y') >= 0 ? -1 : 1);
    ctx.drawImage(s, -b[0] * k, -b[1] * k, b[2] * k, b[3] * k); ctx.restore();
  };

  A.marco = function (ctx, x, y, w, h, op) {
    op = op || {};
    var o = opAdorno(op), g = op.grosor || Math.max(5, Math.min(w, h) * 0.022), tam = op.tam || Math.max(36, Math.min(150, Math.min(w, h) * 0.34));
    var r = g * 1.6, osc = mez(o.color, TINTA, 0.35);
    ctx.save(); ctx.lineJoin = 'round';
    redondo(ctx, x, y, w, h, r);
    if (op.fondo) { ctx.fillStyle = op.fondo; ctx.fill(); }
    ctx.lineWidth = g * 2.1; ctx.strokeStyle = TINTA; ctx.stroke();
    ctx.lineWidth = g * 1.25; ctx.strokeStyle = osc; ctx.stroke();
    ctx.lineWidth = g * 0.85; ctx.strokeStyle = o.color; ctx.stroke();
    redondo(ctx, x - g * 0.16, y - g * 0.16, w, h, r); ctx.lineWidth = Math.max(1, g * 0.22); ctx.strokeStyle = '#fffdf6'; ctx.stroke();
    var m = g * 1.9; redondo(ctx, x + m, y + m, w - m * 2, h - m * 2, r * 0.6); ctx.lineWidth = Math.max(1.2, g * 0.3); ctx.strokeStyle = o.color; ctx.stroke();
    var z = -g * 0.4;
    A.adorno(ctx, 'esquina', x + z, y + z, tam, opEsp(o, ''));
    A.adorno(ctx, 'esquina', x + w - z, y + z, tam, opEsp(o, 'x'));
    A.adorno(ctx, 'esquina', x + z, y + h - z, tam, opEsp(o, 'y'));
    A.adorno(ctx, 'esquina', x + w - z, y + h - z, tam, opEsp(o, 'xy'));
    if (op.centro !== false && w > tam * 4.4) { A.adorno(ctx, 'centro', x + w / 2, y, tam * 1.5, opEsp(o, '')); A.adorno(ctx, 'centro', x + w / 2, y + h, tam * 1.5, opEsp(o, 'y')); }
    ctx.restore();
  };
  function opEsp(o, e) { return { color: o.color, hojas: o.hojas, flor: o.flor, espejo: e }; }

  // ---------- Cinta ----------
  var medidor = null, medidas = {};
  function medir(s, tam) { var k = s + '|' + tam; return medidas[k] || (medidas[k] = medir2(s, tam)); }
  function medir2(s, tam) { medidor = medidor || lienzo(1, 1).getContext('2d'); medidor.font = tam + 'px ' + FUENTE; return medidor.measureText(s).width; }
  function dibCinta(c, s, w, h, fondo, col) {
    var osc = fondo === ORO ? '#d18a06' : mez(fondo, TINTA, 0.32), osc2 = mez(fondo, TINTA, 0.55), cla = mez(fondo, '#ffffff', 0.28), g = Math.max(2.5, h * 0.05);
    var cola = Math.min(h * 0.95, w * 0.16), pw = w - cola * 1.1, x1 = pw / 2, ar = h * 0.09, i, e;
    // colas
    for (e = -1; e <= 1; e += 2) {
      c.beginPath(); c.moveTo(e * (x1 - cola * 0.42), -h * 0.26); c.quadraticCurveTo(e * (x1 + cola * 0.2), -h * 0.18, e * w / 2, -h * 0.27); c.lineTo(e * (w / 2 - cola * 0.32), h * 0.14); c.lineTo(e * w / 2, h * 0.53);
      c.quadraticCurveTo(e * (x1 + cola * 0.2), h * 0.62, e * (x1 - cola * 0.42), h * 0.53); c.closePath(); borde(c, g * 2); rell(c, osc);
      c.beginPath(); c.moveTo(e * (x1 + g), -h * 0.13); c.quadraticCurveTo(e * (x1 + cola * 0.3), -h * 0.1, e * (w / 2 - cola * 0.16), -h * 0.17); c.moveTo(e * (x1 + g), h * 0.47); c.quadraticCurveTo(e * (x1 + cola * 0.3), h * 0.49, e * (w / 2 - cola * 0.16), h * 0.42); borde(c, g * 0.45, '#fffdf6');
      c.beginPath(); c.moveTo(e * x1, h * 0.36); c.lineTo(e * (x1 - cola * 0.42), h * 0.36); c.lineTo(e * (x1 - cola * 0.42), h * 0.53); c.closePath(); borde(c, g * 1.4); rell(c, osc2);
    }
    // tela central, apenas combado
    var tela = function (m) { c.beginPath(); c.moveTo(-x1 + m, -h * 0.42 + m); c.quadraticCurveTo(0, -h * 0.42 - ar * 1.6 + m, x1 - m, -h * 0.42 + m); c.lineTo(x1 - m, h * 0.42 - m); c.quadraticCurveTo(0, h * 0.42 - ar * 1.6 - m, -x1 + m, h * 0.42 - m); c.closePath(); };
    tela(0); borde(c, g * 2); rell(c, fondo);
    c.save(); c.clip();
    c.beginPath(); c.moveTo(-x1, h * 0.26); c.quadraticCurveTo(0, h * 0.26 - ar * 1.6, x1, h * 0.26); c.lineTo(x1, h); c.lineTo(-x1, h); rell(c, osc);
    c.beginPath(); c.moveTo(-x1, -h * 0.29); c.quadraticCurveTo(0, -h * 0.29 - ar * 1.6, x1, -h * 0.29); c.lineTo(x1, -h); c.lineTo(-x1, -h); rell(c, cla);
    c.restore();
    tela(g * 1.6); borde(c, g * 0.5, '#fffdf6');
    // adornos y texto
    var orn = Math.min(h * 0.62, pw * 0.14), claro = fondo.toLowerCase() === ORO, util = pw - orn * 2.3 - g * 4, f = h * 0.66, an = medir(s, 100) / 100;
    if (an * f > util) { var sin = pw - g * 10; if (an * f > sin || an * f > util * 1.15) { orn = orn * 0.8; util = pw - orn * 2.3 - g * 4; } f = Math.min(f, util / an); }
    var dib = DIB.punta({ color: claro ? ROJO : ORO, hojas: claro ? BLANCO : CELESTE, flor: ROJO });
    var x0 = an * f / 2 + g * 2.2, k = Math.min(orn / 92, (x1 - x0 - g * 3) / 106), y0 = -ar * 0.55;
    if (k * 74 > h * 0.18) for (e = -1; e <= 1; e += 2) { c.save(); c.translate(e * x0, y0); c.scale(e * k, k); filetear(c, dib, 2.6); c.restore(); }
    c.font = f + 'px ' + FUENTE; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    var by = y0 + f * 0.36, b = Math.max(2, f * 0.15);
    c.lineWidth = b; c.strokeStyle = TINTA; c.fillStyle = TINTA; c.strokeText(s, f * 0.035, by + f * 0.075); c.strokeText(s, 0, by); c.fillStyle = col; c.fillText(s, 0, by);
  }
  A.cinta = function (ctx, s, x, y, ancho, alto, op) {
    op = op || {}; s = String(s);
    var fondo = op.fondo || ROJO, col = op.texto || BLANCO;
    if (!ancho) ancho = Math.ceil(medir(s, alto * 0.66) + alto * 3.6);
    var pad = alto * 0.12, w = ancho + pad * 2, h = alto * 1.4;
    var c = suelto('cinta|' + s + '|' + ancho + '|' + alto + '|' + fondo + col, w, h, function (g) { g.translate(w / 2, h / 2 - alto * 0.02); dibCinta(g, s, ancho, alto, fondo, col); });
    ctx.save(); ctx.translate(x, y); if (op.ang) ctx.rotate(op.ang); ctx.drawImage(c, -w / 2, -h / 2 + alto * 0.02, w, h); ctx.restore();
    return ancho;
  };

  // ==================== ICONOS (caja de 100, centro 0,0) ====================
  function dibCorona(c) {
    c.beginPath(); c.moveTo(-34, 26); c.lineTo(-42, -16); c.quadraticCurveTo(-26, 4, -18, 0); c.quadraticCurveTo(-8, -10, 0, -34); c.quadraticCurveTo(8, -10, 18, 0); c.quadraticCurveTo(26, 4, 42, -16); c.lineTo(34, 26); c.closePath(); borde(c, 12); rell(c, ORO);
    c.beginPath(); c.moveTo(-32, 14); c.quadraticCurveTo(0, 20, 32, 14); c.lineTo(34, 26); c.lineTo(-34, 26); c.closePath(); rell(c, ORO2);
    c.beginPath(); c.moveTo(-34, -2); c.lineTo(-30, 14); borde(c, 5, '#fff3c0');
    [[-42, -20, CELESTE], [0, -38, ROJO], [42, -20, CELESTE]].forEach(function (b) { elipse(c, b[0], b[1], 8, 8); borde(c, 9); rell(c, b[2]); elipse(c, b[0] - 2, b[1] - 3, 2.6, 2.6); rell(c, '#ffffff'); });
    elipse(c, 0, 8, 7, 7); borde(c, 5); rell(c, ROJO);
  }
  var ICONOS = {
    plan: function (c) { c.scale(0.98, 0.98); dibPlan(c); },
    caja: function (c) { c.translate(0, 5); c.scale(0.8, 0.8); dibCaja(c); },
    corona: function (c) { c.translate(0, 6); dibCorona(c); },
    rey: function (c) { c.save(); c.translate(0, 19); c.scale(0.66, 0.66); dibCaja(c); c.restore(); c.save(); c.translate(0, -22); c.scale(0.6, 0.6); dibCorona(c); c.restore(); },
    reloj: function (c) {
      c.beginPath(); c.moveTo(0, -38); c.lineTo(0, -44); borde(c, 18); borde(c, 9, ORO); c.beginPath(); c.moveTo(28, -26); c.lineTo(33, -31); borde(c, 15); borde(c, 7, ORO);
      elipse(c, 0, 5, 38, 38); borde(c, 10); rell(c, ORO); elipse(c, 0, 5, 29, 29); borde(c, 5); rell(c, BLANCO);
      for (var i = 0; i < 12; i++) { var a = i * PI / 6; c.beginPath(); c.moveTo(Math.cos(a) * 24, 5 + Math.sin(a) * 24); c.lineTo(Math.cos(a) * (i % 3 ? 22 : 19), 5 + Math.sin(a) * (i % 3 ? 22 : 19)); borde(c, i % 3 ? 3 : 5); }
      c.beginPath(); c.moveTo(0, 5); c.lineTo(0, -11); borde(c, 7); c.beginPath(); c.moveTo(0, 5); c.lineTo(12, 12); borde(c, 7, ROJO); elipse(c, 0, 5, 4.5, 4.5); rell(c, TINTA);
    },
    cuca: function (c) { c.translate(0, 10); c.scale(1.05, 1.05); c.fillStyle = TINTA; c.beginPath(); c.moveTo(-12, -22); c.quadraticCurveTo(-14, -42, -32, -44); c.moveTo(12, -22); c.quadraticCurveTo(14, -42, 32, -44); borde(c, 6.5); elipse(c, -32, -44, 5, 5); rell(c, TINTA); elipse(c, 32, -44, 5, 5); rell(c, TINTA); dibCabeza(c, tono('#b5713c'), 'normal', 0.5, 0.2); },
    preso: function (c) {
      c.save(); c.translate(0, 2); c.scale(0.98, 0.98); redondo(c, -42, -42, 84, 84, 10); borde(c, 9); rell(c, '#8f9cc0'); c.save(); c.translate(0, 9); c.scale(1.08, 1.08); dibCabeza(c, tono('#b5713c'), 'triste', 0, 0.6); c.restore();
      c.beginPath(); for (var i = -1; i <= 1; i++) { c.moveTo(i * 32, -40); c.lineTo(i * 32, 40); } borde(c, 8.5); borde(c, 4, '#eef1f8'); redondo(c, -42, -42, 84, 84, 10); borde(c, 11); borde(c, 4.5, '#d5dbe8'); c.restore();
    },
    leon: function (c) { c.translate(0, 10); c.scale(0.62, 0.62); dibMelenaAtras(c); dibCara(c); dibRasgos(c, 'normal', 0.3, 0); dibFlequillo(c); },
    motosierra: function (c) {
      c.rotate(-0.42); c.translate(-4, 6);
      var i; c.beginPath(); for (i = 0; i < 6; i++) { c.moveTo(6 + i * 7, -10); c.lineTo(10 + i * 7, -17); c.lineTo(13 + i * 7, -10); c.moveTo(6 + i * 7, 12); c.lineTo(10 + i * 7, 19); c.lineTo(13 + i * 7, 12); } borde(c, 6); rell(c, '#aeb8cc');
      c.beginPath(); c.moveTo(-4, -10); c.lineTo(44, -10); c.arc(44, 1, 11, -PI / 2, PI / 2); c.lineTo(-4, 12); c.closePath(); borde(c, 9); rell(c, '#dfe5ef'); c.beginPath(); c.moveTo(4, 1); c.lineTo(44, 1); borde(c, 4, '#8f9bb5');
      c.beginPath(); c.moveTo(-34, -14); c.quadraticCurveTo(-30, -36, -10, -34); c.lineTo(2, -30); c.lineTo(2, -16); borde(c, 15); borde(c, 7, '#59627f');
      redondo(c, -48, -20, 50, 40, 9); borde(c, 10); rell(c, ORO); c.save(); c.clip(); c.fillStyle = ORO2; c.fillRect(-50, 8, 60, 20); c.fillStyle = '#ffe27a'; c.fillRect(-50, -22, 60, 8); c.restore();
      elipse(c, -23, 0, 10, 10); borde(c, 6); rell(c, ROJO); c.beginPath(); c.moveTo(-28, 0); c.lineTo(-18, 0); borde(c, 4, BLANCO);
    },
    abogado: function (c) {
      c.beginPath(); c.moveTo(-14, -20); c.lineTo(-14, -30); c.quadraticCurveTo(-14, -36, -8, -36); c.lineTo(8, -36); c.quadraticCurveTo(14, -36, 14, -30); c.lineTo(14, -20); borde(c, 14); borde(c, 6, '#c98a4b');
      redondo(c, -44, -20, 88, 58, 9); borde(c, 10); rell(c, '#96582a'); c.save(); c.clip(); c.fillStyle = '#6f3d1b'; c.fillRect(-50, 24, 100, 20); c.fillStyle = '#b87540'; c.fillRect(-50, -22, 100, 8); c.restore();
      c.beginPath(); c.moveTo(-44, 2); c.lineTo(44, 2); borde(c, 4);
      estrella(c, 0, 8, 27, 12.5, 5, -PI / 2); borde(c, 10); rell(c, ORO); c.beginPath(); c.moveTo(-3, -5); c.lineTo(-7, 3); c.lineTo(-14, 4); borde(c, 4, '#fff3c0');
    },
    noqui: function (c) {
      billete(c, -30, 22, -0.5, 0.9);
      elipse(c, 2, 16, 44, 26); borde(c, 10); rell(c, BLANCO); elipse(c, 2, 13, 32, 17); borde(c, 3.5, '#c3cfe0'); elipse(c, 2, 12, 28, 14); rell(c, ROJO);
      [[-14, 8, -0.3], [16, 9, 0.35], [1, 15, 0], [1, -5, 0.1]].forEach(function (n) {
        c.save(); c.translate(n[0], n[1]); c.rotate(n[2]); elipse(c, 0, 0, 16, 11); borde(c, 7); rell(c, '#ffe2a0'); c.beginPath(); for (var i = -1; i <= 1; i++) { c.moveTo(i * 7 - 1, -6); c.quadraticCurveTo(i * 7 + 2, 0, i * 7 - 1, 6); } borde(c, 3, '#d9a24a'); c.restore();
      });
      c.beginPath(); c.moveTo(-8, -28); c.quadraticCurveTo(-13, -34, -8, -40); c.moveTo(9, -26); c.quadraticCurveTo(4, -33, 9, -40); borde(c, 6, '#9fb0c8');
    },
    wifi: function (c) {
      c.translate(0, 26); for (var k = 0; k < 2; k++) for (var i = 1; i < 4; i++) { c.beginPath(); c.arc(0, 0, i * 19, -PI * 0.76, -PI * 0.24); borde(c, k ? 9 : 18, k ? '#74c7ec' : TINTA); }
      elipse(c, 0, 0, 7, 7); borde(c, 9); rell(c, '#74c7ec');
    }
  };
  A.icono = function (ctx, nombre, x, y, tam) {
    var f = ICONOS[nombre]; if (!f) return;
    var w; tam = Math.max(4, Math.round(tam)); w = tam * 1.2; var s = suelto('icono|' + nombre + '|' + tam, w, w, function (g) { g.scale(tam / 100, tam / 100); g.translate(60, 60); f(g); });
    ctx.drawImage(s, x - w / 2, y - w / 2, w, w);
  };

  /** Arma por adelantado los sellos de una partida: evita tironcitos al empezar. */
  A.precalentar = function (T, jugadores) {
    var c = lienzo(4, 4).getContext('2d'), i, d;
    (jugadores || []).forEach(function (j) {
      for (d = 0; d < 16; d++) {
        if (j.rol === 'leon') A.leon(c, 0, 0, T, { color: j.color, ang: d * PI / 8, brazoAng: d * PI / 8, brazo: 1, t: 1, fase: d % 2 ? 'estira' : 'nada' });
        else A.cuca(c, 0, 0, T, { color: j.color, sigla: j.sigla, ang: d * PI / 8, paso: d * 0.09 + 0.01, t: 1 });
      }
    });
    for (i = 0; i < 2; i++) A.objeto(c, i ? 'caja' : 'plan', 0, 0, T, 0.6);
  };
})(window);
