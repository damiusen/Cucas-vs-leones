/* Pantallas de la tele que van en DOM sobre el canvas: arranque y problemas,
   sala, presentación de los leones y premios. Solo lee `juego`. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  var doc = root.document, PI = Math.PI;
  var LETRA = '"Lilita One", "Arial Black", sans-serif';
  var TINTA = '#1c2340', BLANCO = '#fffaf0', DORADO = '#f6b40e', DORADO2 = '#c47f00',
      ROJO = '#d7263d', CELESTE = '#74c7ec', CLARO = '#bfe6f7', NOCHE = '#22356b';

  // ================= Fileteado =================
  function lienzo(w, h, k) {
    var c = doc.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    var x = c.getContext('2d'); x.scale(k, k); x.lineJoin = 'round'; x.lineCap = 'round';
    return c;
  }

  // Voluta: una curva cuya curvatura crece hasta enroscarse, afinándose, con bolita al final.
  function voluta(ctx, x, y, ang, largo, op) {
    var n = 46, ds = largo / n, i, k, s, p = [], g0 = op.g0 || 3, g = op.g || g0;
    var giro = op.giro || 5.6, sent = op.sent || 1, exp = op.exp || 1.6;
    for (i = 0; i <= n; i++) {
      s = i / n; k = giro * (exp + 1) * Math.pow(s, exp) / n * sent;
      p.push([x, y, ang, g0 + (g - g0) * Math.sin(PI * Math.min(1, s * 1.15)) * (1 - s * 0.35)]);
      x += Math.cos(ang) * ds; y += Math.sin(ang) * ds; ang += k;
    }
    function forma(extra) {
      ctx.beginPath();
      for (i = 0; i <= n; i++) ctx.lineTo(p[i][0] - Math.sin(p[i][2]) * (p[i][3] + extra), p[i][1] + Math.cos(p[i][2]) * (p[i][3] + extra));
      for (i = n; i >= 0; i--) ctx.lineTo(p[i][0] + Math.sin(p[i][2]) * (p[i][3] + extra), p[i][1] - Math.cos(p[i][2]) * (p[i][3] + extra));
      ctx.closePath();
      ctx.moveTo(p[n][0] + g0 * 1.9 + extra, p[n][1]); ctx.arc(p[n][0], p[n][1], g0 * 1.9 + extra, 0, 7);
    }
    var b = op.borde === undefined ? 4 : op.borde;
    if (b && op.pasada !== 2) { ctx.fillStyle = TINTA; forma(b); ctx.fill(); }
    if (op.pasada === 1) return;
    ctx.fillStyle = op.color || DORADO; forma(0); ctx.fill();
    if (op.luz !== false) {
      ctx.strokeStyle = op.luz || BLANCO; ctx.lineWidth = Math.max(1.2, g0 * 0.55); ctx.beginPath();
      for (i = 3; i < n - 4; i++) {
        s = -p[i][3] * 0.35 * sent;
        ctx.lineTo(p[i][0] + Math.sin(p[i][2]) * s, p[i][1] - Math.cos(p[i][2]) * s);
      }
      ctx.stroke();
    }
  }

  // Hoja de acanto: gajos que se achican hacia la punta, con nervadura.
  function hoja(ctx, x, y, ang, largo, color, luz, lado) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(largo / 100, largo / 100 * (lado || 1));
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(2, -26, 22, -38, 36, -30); ctx.quadraticCurveTo(33, -24, 35, -19);
    ctx.bezierCurveTo(44, -32, 60, -34, 70, -24); ctx.quadraticCurveTo(66, -19, 67, -13);
    ctx.bezierCurveTo(78, -20, 92, -14, 104, 6);
    ctx.bezierCurveTo(84, 0, 74, 8, 60, 10); ctx.bezierCurveTo(40, 16, 14, 14, 0, 0);
    ctx.closePath();
    ctx.lineWidth = 11; ctx.strokeStyle = TINTA; ctx.stroke();
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = luz; ctx.lineWidth = 4.5; ctx.beginPath();
    ctx.moveTo(8, -1); ctx.bezierCurveTo(30, 2, 60, -4, 86, -3);
    ctx.moveTo(18, -4); ctx.quadraticCurveTo(20, -18, 29, -23);
    ctx.moveTo(48, -5); ctx.quadraticCurveTo(52, -17, 61, -20);
    ctx.stroke(); ctx.restore();
  }

  function flor(ctx, x, y, r, color, centro) {
    var i, a;
    ctx.save(); ctx.translate(x, y); ctx.scale(r / 30, r / 30);
    function petalos(e) { ctx.beginPath(); for (i = 0; i < 5; i++) { a = i * PI * 0.4 - PI / 2; ctx.moveTo(0, 0); ctx.arc(Math.cos(a) * 17, Math.sin(a) * 17, 12.5 + e, 0, 7); } ctx.fill(); }
    ctx.fillStyle = TINTA; petalos(4.5);
    ctx.fillStyle = color; petalos(0);
    ctx.strokeStyle = BLANCO; ctx.lineWidth = 2.6;
    for (i = 0; i < 5; i++) { a = i * PI * 0.4 - PI / 2; ctx.beginPath(); ctx.arc(Math.cos(a) * 17, Math.sin(a) * 17, 7.5, a - 1.2, a + 0.7); ctx.stroke(); }
    ctx.fillStyle = TINTA; ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, 7); ctx.fill();
    ctx.fillStyle = centro || DORADO; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill();
    ctx.restore();
  }

  // Ramo de esquina o remate: volutas + hojas + flor. dir = 1 hacia la derecha, -1 espejo.
  function ramo(ctx, x, y, e, dir, col) {
    col = col || {};
    var o1 = col.oro || DORADO, h1 = col.hoja || '#3f9b57', h2 = col.hoja2 || '#a7dc8b', f = col.flor || ROJO;
    ctx.save(); ctx.translate(x, y); ctx.scale(e * dir, e);
    var v = [[4, -4, -0.42, 330, { giro: 9, sent: 1, g0: 3.4, g: 9, exp: 1.7, color: o1 }],
             [4, 6, 0.55, 230, { giro: 8.6, sent: -1, g0: 3, g: 8, exp: 1.5, color: o1 }]];
    hoja(ctx, 56, -30, -0.95, 62, h1, h2, 1);
    hoja(ctx, 60, 22, 0.8, 54, h1, h2, -1);
    v.forEach(function (a) { a[4].pasada = 1; voluta(ctx, a[0], a[1], a[2], a[3], a[4]); });
    v.forEach(function (a) { a[4].pasada = 2; voluta(ctx, a[0], a[1], a[2], a[3], a[4]); });
    hoja(ctx, 6, 0, 0.05, 76, col.hoja3 || CELESTE, BLANCO, 1);
    flor(ctx, 0, 0, 25, f);
    ctx.restore();
  }

  var ORO = { alto: '#ffe48a', medio: '#f6b40e', bajo: '#d98a00', filete: '#fff6cf', canto: '#96142a', halo: BLANCO },
      CIELO = { alto: '#ffffff', medio: '#bfe6f7', bajo: '#4fa9d8', filete: '#22356b', canto: '#2a69a8', halo: BLANCO },
      PAPEL = { alto: '#ffffff', medio: '#fffaf0', bajo: '#f0dcb0', filete: null, canto: '#96142a', halo: DORADO };

  /** Lettering fileteado. tramos: [{t, estilo, e(scala)}]. op {tam, curva(u)->{y,s}, canto, k, margen}.
      Devuelve un canvas con .an y .al (medidas lógicas). */
  function letrero(tramos, op) {
    var tam = op.tam, canto = op.canto === undefined ? tam * 0.085 : op.canto, k = op.k || 1;
    var bO = tam * 0.07, bH = tam * 0.045, bI = tam * 0.035, m = op.margen || 0;   // borde, halo, línea interna
    var pad = (bO + bH + bI) + canto + 4, med = lienzo(4, 4, 1).getContext('2d'), L = [], x = 0, i;
    var curva = op.curva || function () { return { y: 0, s: 1 }; };
    tramos.forEach(function (tr) {
      var e = tr.e || 1, tt = tam * e; med.font = tt + 'px ' + LETRA;
      if (tr.antes) x += tr.antes * tam;
      for (i = 0; i < tr.t.length; i++) {
        var ch = tr.t.charAt(i), an = med.measureText(ch).width;
        L.push({ ch: ch, x: x, an: an, tt: tt, es: tr.estilo, dy: (tr.dy || 0) * tam });
        x += an + tt * (op.aire === undefined ? 0.045 : op.aire);
      }
      if (tr.despues) x += tr.despues * tam;
    });
    var total = x, arr = tam * (op.arriba || 0.98), abj = tam * (op.abajo || 0.12);
    var w = total + pad * 2 + m * 2, h = arr + abj + pad * 2 + m * 2, bx = pad + m, by = pad + m + arr;
    var c = lienzo(w, h, k), g = c.getContext('2d');
    L.forEach(function (l) { var q = curva((l.x + l.an / 2) / total); l.cy = q.y * tam; l.s = q.s || 1; l.r = q.r || 0; });
    function pasada(ctx, f, dx, dy) {
      L.forEach(function (l) {
        ctx.save(); ctx.font = l.tt + 'px ' + LETRA; ctx.textAlign = 'center';
        ctx.translate(bx + l.x + l.an / 2 + (dx || 0), by + l.cy + l.dy + (dy || 0)); ctx.rotate(l.r); ctx.scale(1, l.s);
        f(ctx, l); ctx.restore();
      });
    }
    function trazo(gr, col) { return function (ctx, l) { ctx.lineWidth = gr * 2; ctx.strokeStyle = typeof col === 'string' ? col : l.es[col.de]; ctx.strokeText(l.ch, 0, 0); }; }
    if (op.antes) { g.save(); g.translate(m, m); op.antes(g, w - 2 * m, h - 2 * m); g.restore(); }
    // Canto (volumen) hacia abajo a la derecha: tinta, después el color.
    var pasos = Math.max(2, Math.ceil(canto / 3)), a;
    for (a = pasos; a >= 0; a--) pasada(g, trazo(bO + bH + bI, TINTA), canto * 0.75 * a / pasos, canto * a / pasos);
    for (a = pasos; a >= 1; a--) pasada(g, trazo(bO + bH - 1, { de: 'canto' }), canto * 0.75 * a / pasos, canto * a / pasos);
    pasada(g, trazo(bO + bH + 1.5, TINTA));
    pasada(g, trazo(bO + bH - 1.5, { de: 'halo' }));
    pasada(g, trazo(bO, TINTA));
    // Cara de la letra, en capa aparte para pintar solo adentro.
    var c2 = lienzo(w, h, k), f = c2.getContext('2d');
    pasada(f, function (ctx, l) {
      var gr = ctx.createLinearGradient(0, -l.tt * 0.7, 0, 0);
      gr.addColorStop(0, l.es.alto); gr.addColorStop(0.45, l.es.medio); gr.addColorStop(0.56, l.es.medio); gr.addColorStop(0.58, l.es.bajo); gr.addColorStop(1, l.es.bajo);
      ctx.fillStyle = gr; ctx.fillText(l.ch, 0, 0);
    });
    f.globalCompositeOperation = 'source-atop';
    pasada(f, function (ctx, l) {      // línea interna de filete
      if (!l.es.filete) return;
      ctx.lineWidth = tam * 0.062; ctx.strokeStyle = l.es.filete; ctx.strokeText(l.ch, 0, 0);
      var gr = ctx.createLinearGradient(0, -l.tt * 0.7, 0, 0);
      gr.addColorStop(0, l.es.alto); gr.addColorStop(0.5, l.es.medio); gr.addColorStop(0.58, l.es.bajo);
      ctx.lineWidth = tam * 0.036; ctx.strokeStyle = gr; ctx.strokeText(l.ch, 0, 0);
    });
    // Rulitos pintados en la mitad de abajo de cada letra.
    if (op.rulos !== false) L.forEach(function (l, n) {
      if (l.ch === ' ' || l.tt < 60 || !l.es.filete) return;
      var X = bx + l.x + l.an / 2, Y = by + l.cy + l.dy, z = l.tt / 100;
      f.globalAlpha = 0.5;
      voluta(f, X - l.an * 0.46, Y - 3 * z, -0.25, 62 * z, { giro: 6, sent: -1, g0: 1.3 * z, g: 3.4 * z, borde: 0, color: l.es.filete, luz: false });
      voluta(f, X + l.an * 0.46, Y - 20 * z, PI + 0.5, 46 * z, { giro: 6, sent: 1, g0: 1.2 * z, g: 3 * z, borde: 0, color: l.es.filete, luz: false });
      f.globalAlpha = 1;
    });
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c2, 0, 0); g.setTransform(k, 0, 0, k, 0, 0);
    if (op.despues) { g.save(); g.translate(m, m); op.despues(g, w - 2 * m, h - 2 * m, function (u) { return bx - m + u * total; }, by - m); g.restore(); }
    c.an = w; c.al = h;
    return c;
  }

  // Lo mismo, achicado para que no pase de `max` de ancho.
  function letreroEn(max, tramos, op) {
    var w = 0;
    tramos.forEach(function (t) { w += ancho(t.t, 100) * (t.e || 1) + t.t.length * 4.5 * (t.e || 1) + ((t.antes || 0) + (t.despues || 0)) * 100; });
    op.tam = Math.min(op.tam, max / (w / 100 + 0.48));
    return letrero(tramos, op);
  }

  function rect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  var TEMAS = {
    papel: { fondo: '#fffaf0', filete: '#d7263d', rulo: '#e9d3a0', flor: ROJO },
    noche: { fondo: '#22356b', filete: '#74c7ec', rulo: '#33508f', flor: ROJO },
    cielo: { fondo: '#bfe6f7', filete: '#22356b', rulo: '#93d0ec', flor: ROJO },
    fuego: { fondo: '#d7263d', filete: '#ffd66b', rulo: '#b51a31', flor: '#fffaf0' }
  };
  /** Panel con marco dorado fileteado. El canvas sobra M por lado para los remates. */
  var M = 26;
  function panel(w, h, tema, k, op) {
    var t = TEMAS[tema], c = lienzo(w + 2 * M, h + 2 * M, k), g = c.getContext('2d'), r = 24, i;
    op = op || {};
    g.translate(M, M);
    g.fillStyle = 'rgba(28,35,64,.38)'; rect(g, 0, 10, w, h, r); g.fill();
    g.fillStyle = TINTA; rect(g, 0, 0, w, h, r); g.fill();
    var oro = g.createLinearGradient(0, 0, 0, h);
    oro.addColorStop(0, '#ffd75a'); oro.addColorStop(0.5, DORADO); oro.addColorStop(1, DORADO2);
    g.fillStyle = oro; rect(g, 5, 5, w - 10, h - 10, r - 4); g.fill();
    g.strokeStyle = '#fff3c4'; g.lineWidth = 2; rect(g, 8.5, 8.5, w - 17, h - 17, r - 7); g.stroke();
    g.fillStyle = TINTA; rect(g, 14, 14, w - 28, h - 28, r - 9); g.fill();
    g.fillStyle = t.fondo; rect(g, 18, 18, w - 36, h - 36, r - 12); g.fill();
    // Rulos tono sobre tono en las esquinas de adentro.
    g.save(); rect(g, 18, 18, w - 36, h - 36, r - 12); g.clip();
    if (h > 230) for (i = 0; i < 4; i++) {
      g.save(); g.translate(i % 2 ? w : 0, i > 1 ? h : 0); g.scale(i % 2 ? -1 : 1, i > 1 ? -1 : 1);
      voluta(g, 22, 104, -1.45, 150, { giro: 6.6, sent: 1, g0: 3, g: 9, borde: 0, color: t.rulo, luz: false });
      voluta(g, 40, 28, 0.12, 150, { giro: 6.6, sent: 1, g0: 3, g: 9, borde: 0, color: t.rulo, luz: false });
      g.restore();
    }
    g.restore();
    g.strokeStyle = t.filete; g.lineWidth = 2.5; rect(g, 24, 24, w - 48, h - 48, r - 14); g.stroke();
    if (op.esquinas !== false) for (i = 0; i < 4; i++) {
      g.save(); g.translate(i % 2 ? w - 11 : 11, i > 1 ? h - 11 : 11); g.scale(i % 2 ? -1 : 1, i > 1 ? -1 : 1);
      hoja(g, 4, 0, -0.06, 58, CELESTE, BLANCO, 1);
      hoja(g, 0, 4, PI / 2 + 0.06, 58, CELESTE, BLANCO, -1);
      flor(g, 0, 0, 17, t.flor === BLANCO ? ROJO : t.flor);
      g.restore();
    }
    return c;
  }

  // Cinta con las puntas dobladas. Devuelve canvas; el cuerpo mide w y sobran 46 px por lado.
  function cinta(texto, w, h, k, op) {
    op = op || {};
    var P = 46, c = lienzo(w + 2 * P, h + 26, k), g = c.getContext('2d'), col = op.color || ROJO, osc = op.oscuro || '#96142a', d;
    g.translate(P, 5); g.lineWidth = 5; g.strokeStyle = TINTA;
    for (d = 0; d < 2; d++) {
      g.save(); if (d) { g.translate(w, 0); g.scale(-1, 1); }
      g.fillStyle = osc; g.beginPath(); g.moveTo(28, 15); g.lineTo(-42, 15); g.lineTo(-22, 15 + h / 2); g.lineTo(-42, 15 + h); g.lineTo(28, 15 + h); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = TINTA; g.beginPath(); g.moveTo(0, h); g.lineTo(28, h + 15); g.lineTo(28, h); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    g.fillStyle = col; rect(g, 0, 0, w, h, 7); g.fill(); g.stroke();
    g.strokeStyle = op.filete || '#ffd66b'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(9, 8); g.lineTo(w - 9, 8); g.moveTo(9, h - 8); g.lineTo(w - 9, h - 8); g.stroke();
    var tam = ajuste(texto, w - 36, op.tam || h * 0.6);
    g.font = tam + 'px ' + LETRA; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.lineWidth = tam * 0.2; g.strokeStyle = op.contorno || osc; g.strokeText(texto, w / 2, h / 2 + tam * 0.35);
    g.fillStyle = op.texto || BLANCO; g.fillText(texto, w / 2, h / 2 + tam * 0.35);
    return c;
  }

  // Rayos que salen de un punto, para los fondos llenos.
  function rayos(g, x, y, R, n, a, b) {
    g.fillStyle = a; g.fillRect(-R, -R, 3 * R, 3 * R); g.fillStyle = b; g.beginPath();
    for (var i = 0; i < n; i++) { var u = (i + 0.27) * 2 * PI / n, v = u + PI / n; g.moveTo(x, y); g.lineTo(x + Math.cos(u) * R, y + Math.sin(u) * R); g.lineTo(x + Math.cos(v) * R, y + Math.sin(v) * R); }
    g.fill();
  }

  var regla = null;
  function ancho(texto, tam) {
    if (!regla) regla = lienzo(4, 4, 1).getContext('2d');
    regla.font = tam + 'px ' + LETRA; return regla.measureText(texto).width;
  }
  function ajuste(texto, w, tam) { var a = ancho(texto, tam); return a > w ? Math.max(8, Math.floor(tam * w / a)) : tam; }

  function parlante(g, x, y, t) {
    g.save(); g.translate(x, y); g.scale(t / 48, t / 48); g.lineWidth = 5; g.strokeStyle = TINTA; g.fillStyle = BLANCO;
    g.beginPath(); g.moveTo(-20, -8); g.lineTo(-10, -8); g.lineTo(4, -20); g.lineTo(4, 20); g.lineTo(-10, 8); g.lineTo(-20, 8); g.closePath(); g.stroke(); g.fill();
    g.strokeStyle = ROJO; g.lineWidth = 6; g.beginPath(); g.moveTo(11, -8); g.lineTo(23, 8); g.moveTo(23, -8); g.lineTo(11, 8); g.stroke(); g.restore();
  }

  // ================= DOM =================
  function el(tag, clase, padre, texto) {
    var e = doc.createElement(tag); if (clase) e.className = clase;
    if (texto !== undefined) e.textContent = texto;
    if (padre) padre.appendChild(e); return e;
  }
  function vaciar(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function texto(e, t) { if (e.textContent !== t) e.textContent = t; }
  // Pone un canvas dibujado en unidades lógicas (px del escenario de 1920x1080).
  function poner(padre, c, w, h, x, y, clase, alt) {
    c.style.width = w + 'px'; c.style.height = h + 'px';
    if (x !== null && x !== undefined) { c.style.position = 'absolute'; c.style.left = x + 'px'; c.style.top = y + 'px'; }
    if (clase) c.className = clase;
    if (alt) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', alt); }
    padre.appendChild(c); return c;
  }
  function plural(n, uno, muchos) { return n === 1 ? uno : muchos; }
  function listar(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]; }
  function delegado(j) { for (var i = 0; i < j.jugadores.length; i++) if (j.jugadores[i].delegado) return j.jugadores[i]; return null; }
  function reloj(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function direccion(j) {
    return j.urlCorta || (root.location.host + root.location.pathname.replace(/index\.html$/, '')).replace(/\/$/, '');
  }

  function Pantallas(raiz) {
    var self = this;
    this.raiz = raiz; this.visto = {}; this.fase = ''; this.k = 0; this.lista = false; this.ultimo = null;
    vaciar(raiz);
    this.fondo = el('div', 'fondo', raiz);
    this.esc = el('div', 'escenario', raiz);
    this.capa = el('div', 'capa', this.esc);      // la pantalla de la fase
    this.avisos = el('div', 'avisos', this.esc);
    this.medir();
    root.addEventListener('resize', function () { self.medir(); });
    function lista() {
      if (self.lista) return;
      self.lista = true; if (self.ultimo) self.actualizar(self.ultimo);
    }
    var probar = 'CUCAS EL LEÓN ñáéíóú¡!¿?0123';
    if (doc.fonts && doc.fonts.load) doc.fonts.load('40px "Lilita One"', probar).then(lista, lista);
    root.setTimeout(lista, 3000);
  }

  Pantallas.prototype.medir = function () {
    var w = this.raiz.clientWidth || root.innerWidth, h = this.raiz.clientHeight || root.innerHeight;
    var e = Math.min(w / 1920, h / 1080);
    this.esc.style.transform = 'translate(-50%,-50%) scale(' + e.toFixed(4) + ')';
    this.anchoLog = Math.ceil(w / e); this.altoLog = Math.ceil(h / e);
    var k = Math.max(0.45, Math.min(1.5, e * (root.devicePixelRatio || 1)));
    if (Math.abs(k - this.k) > 0.04 || this.medida !== w + 'x' + h) { this.k = k; this.medida = w + 'x' + h; this.visto = {}; this.fase = ''; if (this.ultimo) this.actualizar(this.ultimo); }
  };

  // true si cambió lo que se muestra bajo esa clave.
  Pantallas.prototype.cambio = function (clave, valor) {
    var s = JSON.stringify(valor); if (this.visto[clave] === s) return false;
    this.visto[clave] = s; return true;
  };

  /** La tele puede saltearse el dibujo del mapa: esta pantalla lo tapa entero. */
  Pantallas.prototype.tapa = function (j) { return j.fase === 'arranque' || j.fase === 'roles' || j.fase === 'fin'; };

  Pantallas.prototype.actualizar = function (j) {
    this.ultimo = j; if (!this.lista) return;
    if (this.fase !== j.fase || (j.faseT < this.faseT && j.fase !== 'arranque')) {
      this.fase = j.fase; this.visto = {}; this.vivos = []; this.lerda = false; this.gasto = this.cuadros = 0; vaciar(this.capa); vaciar(this.fondo);
      this.capa.className = 'capa p-' + j.fase; this.fondo.className = 'fondo';
      if (j.fase === 'arranque') this.armarArranque(j);
      else if (j.fase === 'sala') this.armarSala(j);
      else if (j.fase === 'roles') this.armarRoles(j);
      else if (j.fase === 'fin') this.armarFin(j);
    }
    this.faseT = j.faseT;
    if (j.fase === 'arranque') this.verArranque(j);
    else if (j.fase === 'sala') this.verSala(j);
    else if (j.fase === 'fin') this.verFin(j);
    this.verAvisos(j); this.animar();
  };

  // ---------- Dibujitos vivos: ~15 por segundo; si la tele no puede, quedan quietos ----------
  Pantallas.prototype.vivo = function (c, dibujar, quieto) {
    var v = { c: c, g: c.getContext('2d'), f: dibujar }, k = this.k;
    v.cuadro = function (t) { v.g.setTransform(1, 0, 0, 1, 0, 0); v.g.clearRect(0, 0, c.width, c.height); v.g.setTransform(k, 0, 0, k, 0, 0); dibujar(v.g, t); };
    v.cuadro(quieto || 0); this.vivos.push(v); return v;
  };
  Pantallas.prototype.animar = function () {
    var self = this;
    if (this.tic || !this.vivos.length || this.lerda) return;
    this.gasto = 0; this.cuadros = 0; this.t0 = this.t0 || Date.now();
    this.tic = root.setInterval(function () {
      if (!self.vivos.length) { root.clearInterval(self.tic); self.tic = 0; return; }
      var a = root.performance.now(), t = (Date.now() - self.t0) / 1000;
      self.vivos.forEach(function (v) { v.cuadro(t); });
      self.gasto += root.performance.now() - a;
      if (++self.cuadros === 15) {
        if (self.gasto / 15 > 14) { self.lerda = true; root.clearInterval(self.tic); self.tic = 0; }
        self.gasto = 0; self.cuadros = 0;
      }
    }, 66);
  };

  function cuca(g, p, x, y, T, op) {
    if (!CL.Arte) return;
    op = op || {};
    CL.Arte.cuca(g, x, y, T, { ang: op.ang === undefined ? -PI / 2 : op.ang, paso: op.paso || 0, quieta: op.quieta !== false, color: p.color, sigla: p.sigla,
      estado: op.estado || 'libre', mareo: 0, inmune: 0, t: op.t || 0, escala: 1, contenta: !!op.contenta });
  }
  function leon(g, p, x, y, T, op) {
    if (!CL.Arte) return;
    op = op || {};
    CL.Arte.leon(g, x, y, T, { ang: op.ang === undefined ? PI / 2 : op.ang, paso: op.paso || 0, quieta: op.quieta !== false, fase: op.fase || 'nada', brazo: op.brazo || 0,
      brazoAng: op.brazoAng || 0, t: op.t || 0, escala: 1, contento: !!op.contento, color: p.color });
  }
  // Retrato de frente que entra justo en w x h (la cabeza y las patas sobresalen del centro).
  function retrato(g, p, w, h, T, op) {
    op = op || {}; op.contenta = op.contento = true;
    if (p.rol === 'leon') { T = Math.min(T, h / 2.32, w / 1.8); leon(g, p, w / 2, h / 2 + T * 0.24, T, op); }
    else { T = Math.min(T, h / 2.4, w / 1.72); cuca(g, p, w / 2, h / 2 + T * 0.24, T, op); }
  }
  function icono(g, n, x, y, t) { if (CL.Arte && CL.Arte.icono) CL.Arte.icono(g, n, x, y, t); }

  // ================= Arranque y problemas =================
  Pantallas.prototype.titulo = function (max) {
    var k = this.k;
    return letreroEn(max, [{ t: 'CUCAS', estilo: CIELO }, { t: 'vs.', estilo: PAPEL, e: 0.56, antes: 0.1, despues: 0.13, dy: -0.12 }, { t: 'EL LEÓN', estilo: ORO }],
      { tam: 220, k: k, curva: function (u) { return { y: 0, s: 1 + 0.26 * Math.pow(Math.abs(u - 0.5) * 2, 2) }; }, arriba: 1.12 });
  };

  Pantallas.prototype.fondoRayos = function (dibujar) {
    var c = lienzo(this.anchoLog, this.altoLog, Math.min(1, this.k)), g = c.getContext('2d');
    g.translate((this.anchoLog - 1920) / 2, (this.altoLog - 1080) / 2);
    dibujar(g); this.fondo.appendChild(c); this.fondo.className = 'fondo lleno';
  };

  Pantallas.prototype.armarArranque = function () {
    this.fondoRayos(function (g) { rayos(g, 960, 420, 2200, 22, '#22356b', '#294180'); });
    var t = this.titulo(1640), k = this.k;
    poner(this.capa, t, t.an, t.al, (1920 - t.an) / 2, 70, '', 'Cucas vs. El León');
    var r = lienzo(1500, 220, k), g = r.getContext('2d'); ramo(g, 790, 110, 1.05, 1); ramo(g, 710, 110, 1.05, -1);
    poner(this.capa, r, 1500, 220, 210, 385, 'remate');
    this.cuerpo = el('div', 'cuerpo', this.capa);
  };

  Pantallas.prototype.verArranque = function (j) {
    var lento = j.faseT > 9 && !j.problema, b = this.cuerpo, k = this.k, self = this;
    if (!this.cambio('arranque', [j.problema, lento])) return;
    vaciar(b); this.vivos = [];
    this.capa.className = 'capa p-arranque' + (j.problema ? ' con-problema' : '');
    if (!j.problema) {
      var an = this.anchoLog, pista = poner(b, lienzo(an, 210, k), an, 210, (1920 - an) / 2, 610);
      this.vivo(pista, function (g, t) {
        var largo = an + 1100, x = (t * 260 + 1500) % largo - 200;
        for (var i = 0; i < 3; i++) cuca(g, { color: CL.COLORES[i], sigla: CL.SIGLAS[i] }, x - i * 185, 112 + Math.sin(t * 3 + i * 2) * 9, 82, { ang: 0, paso: t * 5 + i * 0.3, quieta: false, t: t });
        leon(g, { color: ROJO }, x - 740, 118, 82, { ang: 0, paso: t * 4, quieta: false, t: t });
      }, 0);
      var c = cinta('Abriendo la sala…', 620, 84, k); poner(b, c, 712, 110, 604, 850);
      if (lento) el('p', 'demora', b, 'Está tardando más de lo normal. Fijate que la tele tenga internet.');
      return;
    }
    var web = j.problema === 'webrtc';
    var m = panel(1500, 540, 'papel', k); poner(b, m, 1500 + 2 * M, 540 + 2 * M, 210 - M, 480 - M);
    var tit = cinta(web ? 'Esta tele no se banca el juego' : 'No hay señal, no hay fiesta', 1010, 92, k); poner(b, tit, 1102, 118, 409, 432);
    el('p', 'bajada', b, web ? 'Tranqui: un celular hace de tele. Son tres pasos.' : 'No pudimos abrir la sala. Fijate estas tres cosas.');
    var pasos = web ? [
      ['Abrí esta página\nen un celular o tablet', direccion(j), 'celu'],
      ['Tocá “Usar este dispositivo\ncomo pantalla”', 'y ponelo apaisado', 'pantalla'],
      ['Duplicá la pantalla\nen la tele', 'Smart View, Chromecast o AirPlay', 'tele']
    ] : [
      ['Mirá el wifi\nde la tele', 'en Ajustes, Red', 'wifi'],
      ['¿No hay wifi?\nCompartí datos', 'desde un celu, y conectá la tele ahí', 'celu'],
      ['Quedate acá,\nno toques nada', 'Reintentamos solos cada 3 segundos', 'reloj']
    ];
    var ol = el('ol', 'pasos-problema', b);
    pasos.forEach(function (p, i) {
      var li = el('li', '', ol), c = lienzo(200, 170, k); dibujoPaso(c.getContext('2d'), p[2], i + 1); poner(li, c, 200, 170);
      var h = el('h3', '', li, p[0]), q = el('p', '', li, p[1]);
      q.style.fontSize = ajuste(p[1], 430, 32) + 'px'; h.style.fontSize = '35px';
    });
    if (!web) { var giro = el('div', 'reintento', b); el('i', '', giro); el('i', '', giro); el('i', '', giro); }
  };

  // Ilustraciones de los pasos de ayuda: celular, tele y cía.
  function celular(g, x, y, w, h, pant) {
    g.lineWidth = 6; g.strokeStyle = TINTA; g.fillStyle = NOCHE; rect(g, x, y, w, h, 12); g.fill(); g.stroke();
    g.fillStyle = pant || CLARO; var a = w > h; rect(g, x + (a ? 14 : 7), y + (a ? 7 : 14), w - (a ? 28 : 14), h - (a ? 14 : 28), 4); g.fill();
  }
  function dibujoPaso(g, q, n) {
    if (q === 'wifi') icono(g, 'wifi', 104, 84, 130);
    else if (q === 'reloj') icono(g, 'reloj', 104, 84, 130);
    else if (q === 'celu') { celular(g, 66, 10, 78, 146); g.fillStyle = ROJO; g.fillRect(80, 52, 50, 12); g.fillStyle = NOCHE; g.fillRect(80, 74, 50, 8); g.fillRect(80, 90, 34, 8); }
    else if (q === 'pantalla') { celular(g, 22, 34, 164, 100, CLARO); g.lineWidth = 5; g.fillStyle = ROJO; rect(g, 50, 62, 108, 44, 10); g.fill(); g.stroke(); g.fillStyle = BLANCO; g.font = '24px ' + LETRA; g.textAlign = 'center'; g.fillText('pantalla', 104, 92); }
    else {
      g.lineWidth = 6; g.strokeStyle = TINTA; g.fillStyle = NOCHE; rect(g, 14, 12, 172, 112, 10); g.fill(); g.stroke(); g.fillStyle = CLARO; rect(g, 24, 22, 152, 92, 4); g.fill();
      g.beginPath(); g.moveTo(64, 146); g.lineTo(136, 146); g.stroke();
      if (CL.Arte) { cuca(g, { color: ROJO, sigla: 'PJ' }, 66, 70, 36, { ang: 0 }); leon(g, { color: ROJO }, 130, 68, 34, { ang: PI }); }
      celular(g, 132, 92, 62, 38, DORADO);
    }
    g.lineWidth = 5; g.strokeStyle = TINTA; g.fillStyle = DORADO; g.beginPath(); g.arc(30, 30, 24, 0, 7); g.fill(); g.stroke();
    g.fillStyle = TINTA; g.font = '32px ' + LETRA; g.textAlign = 'center'; g.fillText(String(n), 30, 41);
  }

  // ================= Sala =================
  Pantallas.prototype.armarSala = function () {
    var k = this.k, c = this.capa, t = this.titulo(1096), g;
    var r = lienzo(1120, 130, k); g = r.getContext('2d'); ramo(g, 884, 66, 0.8, 1); ramo(g, 236, 66, 0.8, -1);
    poner(c, r, 1120, 130, 24, 194);
    poner(c, t, t.an, t.al, 584 - t.an / 2, 14, 'titulo', 'Cucas vs. El León');
    var ci = cinta('Party game para 3 a 12 · tu celu es el joystick', 590, 54, k, { tam: 27 }); poner(c, ci, 682, 80, 584 - 341, 230);

    // Cómo se juega
    this.escena(c, 40, 324, 'cielo', 'LAS CUCAS', 'junten planes y cajas', escenaCucas);
    this.escena(c, 594, 324, 'fuego', 'EL LEÓN', 'atrapalas a todas', escenaLeon);

    // Jugadores
    poner(c, panel(1088, 296, 'noche', k), 1088 + 2 * M, 296 + 2 * M, 40 - M, 564 - M);
    this.cuantos = el('p', 'cuantos', c); this.manda = el('p', 'manda', c);
    this.ronda = el('ul', 'ronda', c);

    // Cómo entrar
    poner(c, panel(716, 584, 'papel', k), 716 + 2 * M, 584 + 2 * M, 1164 - M, 56 - M);
    var e = cinta('Entrá con tu celu', 480, 74, k, { tam: 48 }); poner(c, e, 572, 100, 1164 + 358 - 286, 20);
    this.qr = el('div', 'qr', c);
    var ol = el('ol', 'pasos', c);
    [['Escaneá', 'con la cámara'], ['Poné tu nombre', 'y elegí gremio'], ['¡A jugar!', 'el celu es tu joystick']].forEach(function (p, i) {
      var li = el('li', '', ol); el('b', '', li, String(i + 1)); var d = el('div', '', li); el('h3', '', d, p[0]); el('p', '', d, p[1]);
    });
    var man = el('div', 'a-mano', c); el('span', '', man, 'O entrá a'); this.dir = el('strong', '', man);
    this.cod = el('div', 'codigo', c);

    // Mapa y reglas de la partida
    poner(c, panel(716, 172, 'papel', k, { esquinas: false }), 716 + 2 * M, 172 + 2 * M, 1164 - M, 652 - M);
    this.mini = el('div', 'mini', c); this.datos = el('div', 'datos', c);
    el('p', 'nota-wifi', c, '¿No conecta? Que todos estén en el mismo wifi; si no, compartan datos desde un celular.');
  };

  Pantallas.prototype.escena = function (c, x, y, tema, quien, que, dibujar) {
    var k = this.k, d = el('div', 'escena ' + tema, c); d.style.left = x + 'px'; d.style.top = y + 'px';
    poner(d, panel(534, 224, tema, k, { esquinas: false }), 534 + 2 * M, 224 + 2 * M, -M, -M);
    this.vivo(poner(d, lienzo(486, 122, k), 486, 122, 24, 24, 'vineta'), dibujar, 1.75);
    var p = el('p', '', d); el('b', '', p, quien); el('span', '', p, que);
  };

  function calle(g, w, h) {
    g.fillStyle = '#6d7488'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9d2c3'; g.fillRect(0, 0, w, 11); g.fillRect(0, h - 11, w, 11);
    g.fillStyle = TINTA; g.fillRect(0, 11, w, 3); g.fillRect(0, h - 14, w, 3);
    g.fillStyle = 'rgba(255,250,240,.55)'; for (var x = 8; x < w; x += 62) g.fillRect(x, h / 2 - 3, 34, 6);
  }
  function sube(g, txt, x, y, u, tam, color) {      // cartelito que salta y se va
    if (u < 0 || u > 1) return;
    g.save(); g.globalAlpha = u > 0.75 ? (1 - u) * 4 : 1; g.translate(x, y - Math.sin(Math.min(1, u * 2) * PI / 2) * 22);
    var e = u < 0.12 ? 0.5 + u * 5 : 1.1; g.scale(e, e); g.font = tam + 'px ' + LETRA; g.textAlign = 'center';
    g.lineWidth = tam * 0.28; g.strokeStyle = TINTA; g.strokeText(txt, 0, 0); g.fillStyle = color || BLANCO; g.fillText(txt, 0, 0); g.restore();
  }
  function escenaCucas(g, t) {
    var u = (t % 4) / 4, x = -60 + u * 640, y = 61;
    calle(g, 486, 122);
    if (CL.Arte) { if (x < 172) CL.Arte.objeto(g, 'plan', 190, y, 50, t); if (x < 352) CL.Arte.objeto(g, 'caja', 370, y, 50, t); }
    cuca(g, { color: '#2f7df6', sigla: 'CGT' }, x, y + Math.sin(t * 7) * 2, 56, { ang: 0, paso: u * 14, quieta: false, t: t, contenta: true });
    sube(g, '+1', 110, 74, (x - 180) / 150, 44); sube(g, '+2', 290, 74, (x - 360) / 150, 50, '#ffe48a');
  }
  function escenaLeon(g, t) {
    // 0-0,45 la corre; 0,45-0,6 estira el brazo; la trae; festeja.
    var u = (t % 4) / 4, T = 50, y = 61, xl = Math.min(150, -60 + u * 480), xc = 60 + Math.min(u, 0.52) * 480;
    calle(g, 486, 122);
    var largo = 0, tot = (60 + 0.52 * 480 - 150) / T, presa = u > 0.52;
    if (u > 0.44 && u <= 0.52) largo = tot * (u - 0.44) / 0.08; else if (presa && u < 0.66) largo = tot * (1 - (u - 0.52) / 0.14 * 0.45); else if (presa) largo = tot * 0.55;
    if (presa) xc = 150 + largo * T;
    if (u > 0.93) { g.globalAlpha = (1 - u) / 0.07; }
    if (!presa) cuca(g, { color: '#e6394a', sigla: 'UOM' }, xc, y, T, { ang: 0, paso: u * 13, quieta: false, t: t });
    leon(g, { color: ROJO }, xl, y, T, { ang: 0, paso: u * 9, quieta: u > 0.44, fase: largo ? 'estira' : (u > 0.38 ? 'aviso' : 'nada'), brazo: largo, brazoAng: 0, t: t, contento: u > 0.66 });
    if (presa) cuca(g, { color: '#e6394a', sigla: 'UOM' }, xc, y, T, { ang: Math.sin(t * 9) * 0.16, paso: t * 9, quieta: false, t: t });
    g.globalAlpha = 1;
    sube(g, '¡AFUERA!', 402, 82, (u - 0.56) / 0.38, 36, '#ffe48a');
  }

  Pantallas.prototype.verSala = function (j) {
    var k = this.k, i, c, g, js = j.jugadores;
    if (this.cambio('qr', j.url)) this.dibujarQR(j.url);
    if (this.cambio('codigo', j.codigo)) {
      vaciar(this.cod); this.cod.setAttribute('aria-label', 'Código ' + j.codigo);
      el('span', '', this.cod, 'con el código');
      for (i = 0; i < j.codigo.length; i++) el('b', '', this.cod, j.codigo.charAt(i));
    }
    var dir = direccion(j);
    if (this.cambio('dir', dir)) { texto(this.dir, dir); this.dir.style.fontSize = ajuste(dir, 510, 40) + 'px'; }

    // Quién está
    var jefe = delegado(j);
    var linea = !js.length ? 'Todavía no hay nadie' : js.length + ' adentro', orden;
    if (!jefe) orden = 'El primero que entra manda';
    else if (j.faltan > 0) orden = plural(j.faltan, 'Falta 1', 'Faltan ' + j.faltan) + ' (o ' + jefe.nombre + ' suma bots desde su celu)';
    else orden = '¡' + jefe.nombre + ' arranca la partida desde su celu!';
    if (this.cambio('orden', [linea, orden])) {
      texto(this.cuantos, linea); texto(this.manda, orden); this.manda.style.fontSize = ajuste(orden, 680, 36) + 'px';
      this.manda.className = 'manda' + (jefe && !j.faltan ? ' ya' : '');
    }
    var firma = js.map(function (p) { return [p.id, p.nombre, p.sigla, p.color, p.bot, p.con, p.delegado]; });
    if (this.cambio('jugadores', firma)) this.dibujarRonda(js);

    // Partida
    var mapa = null; CL.MAPAS.forEach(function (m) { if (m.id === j.config.mapa) mapa = m; }); mapa = mapa || CL.MAPAS[0];
    if (this.cambio('mapa', mapa.id)) {
      vaciar(this.mini);
      if (CL.ArteMapa && CL.ArteMapa.miniatura) {
        c = CL.ArteMapa.miniatura(CL.cargarMapa(mapa.id), Math.round(220 * k), Math.round(124 * k)); poner(this.mini, c, 220, 124);
      }
    }
    if (this.cambio('datos', [mapa.id, j.config.meta, j.leonesProx])) {
      vaciar(this.datos);
      var h = el('h3', '', this.datos, mapa.nombre); h.style.fontSize = ajuste(mapa.nombre, 396, 38) + 'px';
      var u = el('ul', '', this.datos);
      [['corona', j.config.meta, 'puntos', 'para ganar'], ['leon', j.leonesProx, plural(j.leonesProx, 'león', 'leones'), 'al azar']].forEach(function (d) {
        var li = el('li', '', u); c = lienzo(60, 60, k); g = c.getContext('2d'); icono(g, d[0], 30, 30, 52); poner(li, c, 60, 60);
        el('b', '', li, String(d[1])); var s = el('span', '', li); el('i', '', s, d[2]); el('i', '', s, d[3]);
      });
    }
  };

  Pantallas.prototype.dibujarQR = function (url) {
    vaciar(this.qr); if (!url || !root.qrcode) return;
    var q = root.qrcode(0, 'M'), i, x, y; q.addData(url); q.make();
    // Módulos de píxeles enteros en pantalla: se escanea mejor.
    var n = q.getModuleCount(), lado = 370, px = Math.max(2, Math.floor(lado * this.k / (n + 8))), t = px * (n + 8);
    var c = doc.createElement('canvas'); c.width = c.height = t; var g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, t, t); g.fillStyle = '#000';
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * px, (y + 4) * px, px, px);
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Código QR para entrar');
    i = t / this.k; poner(this.qr, c, i, i);
  };

  Pantallas.prototype.dibujarRonda = function (js) {
    var u = this.ronda, k = this.k, antes = this.estaban || {}, ahora = {}, i, filas = js.length > 8 ? 3 : (js.length > 5 ? 2 : 1);
    var lugares = [0, 5, 8, 12][filas], an = filas > 1 ? 255 : 202, al = [0, 192, 94, 62][filas], ch = [0, 136, 86, 54][filas], cw = [0, 150, 76, 54][filas];
    vaciar(u); u.className = 'ronda ' + (filas > 1 ? 'varias f' : 'f') + filas;
    for (i = 0; i < Math.max(lugares, js.length); i++) {
      var p = js[i], li = el('li', p ? '' : 'libre', u); li.style.width = an + 'px'; li.style.height = al + 'px';
      if (!p) { el('span', '', li, filas === 1 && i === js.length ? 'Tu lugar' : ''); continue; }
      ahora[p.id] = 1; if (!antes[p.id]) li.className = 'entra';
      if (!p.bot && !p.con) li.className += ' caida';
      li.style.borderColor = p.color;
      var c = lienzo(cw, ch, k);
      retrato(c.getContext('2d'), p, cw, ch, 99); poner(li, c, cw, ch);
      var no = el('span', 'nombre', li, p.nombre); no.style.fontSize = ajuste(p.nombre, filas > 1 ? an - cw - 34 - (p.bot ? 48 : (p.con ? 0 : 96)) : 178, filas === 3 ? 34 : 38) + 'px';
      if (p.delegado) { var s = lienzo(44, 44, k); icono(s.getContext('2d'), 'corona', 22, 22, 42); poner(li, s, 44, 44, null, null, 'corona', 'Delegado'); }
      if (p.bot) el('em', '', li, 'bot'); else if (!p.con) el('em', '', li, 'sin señal');
    }
    this.estaban = ahora;
  };

  // ================= Roles =================
  Pantallas.prototype.armarRoles = function (j) {
    var k = this.k, c = this.capa, self = this, V = Math.max(this.anchoLog, 1920);
    var ls = j.jugadores.filter(function (p) { return p.rol === 'leon'; }), cs = j.jugadores.filter(function (p) { return p.rol === 'cuca'; });
    var corte = 660;     // la diagonal: cucas a la izquierda, leones a la derecha
    this.fondoRayos(function (g) {
      rayos(g, 1290, 560, 2600, 26, '#d7263d', '#b91c33');
      g.save(); g.beginPath(); g.moveTo(-V, -600); g.lineTo(corte + 190, -600); g.lineTo(corte - 210, 1700); g.lineTo(-V, 1700); g.closePath();
      g.lineWidth = 44; g.strokeStyle = TINTA; g.stroke(); g.lineWidth = 32; g.strokeStyle = DORADO; g.stroke(); g.lineWidth = 6; g.strokeStyle = '#fff3c4'; g.stroke(); g.lineWidth = 18;
      g.clip(); rayos(g, 280, 560, 2400, 26, '#74c7ec', '#8fd3f0'); g.restore();
    });
    var uno = ls.length === 1;
    var t = letreroEn(1160, [{ t: uno ? '¡ESTE ES EL LEÓN!' : '¡ESTOS SON LOS LEONES!', estilo: ORO }], { tam: 140, k: k, curva: function (u) { return { y: 0.5 * Math.pow(u - 0.5, 2), r: (u - 0.5) * 0.12 }; }, abajo: 0.3 });
    poner(c, t, t.an, t.al, 1306 - t.an / 2, 26, 'cae', 'Leones: ' + listar(ls.map(function (p) { return p.nombre; })));

    var n = ls.length, paso = n === 1 ? 1000 : (n === 2 ? 580 : 400), al1 = 480, x0 = 1310 - paso * (n - 1) / 2;
    ls.forEach(function (p, i) {
      var d = el('div', 'fiera', c), w = paso, x = x0 + paso * i; d.style.left = (x - w / 2) + 'px'; d.style.width = w + 'px'; d.style.animationDelay = (0.35 + i * 0.25) + 's';
      var lw = Math.min(w, 480), cc = poner(d, lienzo(lw, al1, k), lw, al1, (w - lw) / 2, 0);
      self.vivo(cc, function (g, t) { retrato(g, p, lw, al1, 220, { ang: PI / 2 + Math.sin(t * 2.4 + i) * 0.13, paso: t * 1.6, quieta: false, t: t }); }, 0.4);
      var nom = letreroEn(n === 1 ? 1000 : w - 14, [{ t: p.nombre, estilo: PAPEL }], { tam: n === 1 ? 160 : 124, k: k, rulos: false, arriba: 0.9, abajo: 0.24 });
      poner(d, nom, nom.an, nom.al, (w - nom.an) / 2, 555 - nom.al / 2, '', p.nombre);
    });

    // Las cucas, del otro lado
    var ct = letrero([{ t: plural(cs.length, 'LA CUCA', 'LAS CUCAS'), estilo: CIELO }], { tam: 84, k: k, rulos: false, abajo: 0.2 }); poner(c, ct, ct.an, ct.al, 330 - ct.an / 2, 50, 'cae');
    var u = el('ul', 'bichos', c), cols = cs.length > 6 ? 3 : (cs.length > 1 ? 2 : 1), filas = Math.ceil(cs.length / cols), al = Math.min(330, 640 / filas), cw = [0, 520, 255, 178][cols];
    cs.forEach(function (p) {
      var li = el('li', '', u); li.style.width = cw + 'px'; li.style.height = al + 'px';
      var h = al - 48, q = lienzo(cw, h, k); retrato(q.getContext('2d'), p, cw, h, 150); poner(li, q, cw, h);
      var s = el('span', '', li, p.nombre); s.style.fontSize = ajuste(p.nombre, cw - 16, 40) + 'px';
    });

    var vs = lienzo(220, 220, k), g = vs.getContext('2d');
    g.translate(110, 110); flor(g, 0, 0, 88, DORADO, ROJO); g.fillStyle = TINTA; g.beginPath(); g.arc(0, 0, 58, 0, 7); g.fill(); g.fillStyle = ROJO; g.beginPath(); g.arc(0, 0, 51, 0, 7); g.fill();
    g.font = '58px ' + LETRA; g.textAlign = 'center'; g.fillStyle = BLANCO; g.fillText('VS', 0, 20);
    poner(c, vs, 220, 220, 546, 440, 'versus');

    this.regla(c, 48, 800, 'noche', 'caja', 'Junten ' + j.config.meta + ' puntos. Las rejas verdes son solo suyas');
    this.regla(c, 872, 1000, 'papel', 'preso', plural(n, 'Atrapalas', 'Atrápenlas') + ' a todas. Puertas doradas: solo león. Botón: ¡zarpazo!');
    el('i', 'mecha', c);
  };

  Pantallas.prototype.regla = function (c, x, w, tema, ic, txt) {
    var k = this.k, d = el('div', 'regla ' + tema, c); d.style.left = x + 'px'; d.style.width = w + 'px';
    poner(d, panel(w, 118, tema, k, { esquinas: false }), w + 2 * M, 118 + 2 * M, -M, -M);
    var i = lienzo(84, 84, k); icono(i.getContext('2d'), ic, 42, 42, 76); poner(d, i, 84, 84, 32, 17);
    var p = el('p', '', d, txt); p.style.fontSize = ajuste(txt, w - 172, 46) + 'px';
  };

  // ================= Fin =================
  Pantallas.TIEMPOS = { primerPremio: 3, entrePremios: 0.9 };

  Pantallas.prototype.armarFin = function (j) {
    var k = this.k, c = this.capa, f = j.fin; if (!f) { this.fase = ''; return; }
    var cucas = f.gana === 'cucas', self = this;
    var gente = j.jugadores.filter(function (p) { return p.rol === (cucas ? 'cuca' : 'leon'); });
    this.fondoRayos(function (g) { if (cucas) rayos(g, 960, 200, 2400, 28, '#3f9fd0', '#53b0de'); else rayos(g, 960, 200, 2400, 28, '#96142a', '#aa1b33'); });
    var tit = cucas ? '¡LA CASTA RESISTE!' : (f.motivo === 'tiempo' ? 'NO HAY PLATA' : '¡TODAS A COMODORO PY!');
    var t = letreroEn(1560, [{ t: tit, estilo: cucas ? CIELO : ORO }], { tam: 190, k: k, curva: function (u) { return { y: 0.6 * Math.pow(u - 0.5, 2), r: (u - 0.5) * 0.1 }; }, abajo: 0.32 });
    poner(c, t, t.an, t.al, 960 - t.an / 2, 144 - t.al / 2, 'cae', tit);

    var ganan = cucas ? plural(gente.length, 'Gana la cuca', 'Ganan las cucas') : plural(gente.length, 'Gana el león', 'Ganan los leones');
    var res = cucas ? 'llegaron a ' + f.puntos + ' de ' + f.meta + ' en ' + reloj(f.t)
      : (f.motivo === 'tiempo' ? 'se acabó el tiempo con ' + f.puntos + ' de ' + f.meta : 'cayeron todas en ' + reloj(f.t));
    if (cucas && gente.length === 1) res = res.replace('llegaron', 'llegó');
    var ci = cinta(ganan + ': ' + res, 1000, 78, k, { tam: 46, color: cucas ? ROJO : NOCHE, oscuro: cucas ? '#96142a' : '#141d3c' }); poner(c, ci, 1092, 104, 414, 272);

    // Los que ganaron, festejando a los costados de la cinta
    var lado = Math.ceil(gente.length / 2), T = gente.length > 4 ? 50 : 66;
    if (gente.length === 1) {
      var tr = lienzo(150, 130, k); icono(tr.getContext('2d'), cucas ? 'caja' : (f.motivo === 'tiempo' ? 'reloj' : 'preso'), 75, 65, 108); poner(c, tr, 150, 130, 1690, 262, 'lado');
    }
    [0, 1].forEach(function (d) {
      var los = d ? gente.slice(lado) : gente.slice(0, lado); if (!los.length) return;
      var cv = poner(c, lienzo(370, 150, k), 370, 150, (d ? 1510 : 40) + (los.length === 1 ? (d ? 70 : -70) : 0), 250, 'lado'), sep = Math.min(cucas ? 100 : 120, 330 / los.length);
      self.vivo(cv, function (g, t) {
        los.forEach(function (p, i) {
          var x = 185 + (i - (los.length - 1) / 2) * sep, y = 88 + Math.sin(t * 5 + i * 1.7 + d) * 5;
          if (cucas) cuca(g, p, x, y, Math.min(T, sep * 0.62), { ang: -PI / 2 + Math.sin(t * 4 + i) * 0.2, paso: t * 3, quieta: false, t: t, contenta: true });
          else leon(g, p, x, y, Math.min(51, sep * 0.58), { ang: PI / 2 + Math.sin(t * 3 + i) * 0.2, paso: t * 2, quieta: false, t: t, contento: true });
        });
      }, 0.3);
    });

    // Festejo a lo grande hasta que llegan los premios.
    if (!f.premios.length || j.faseT < Pantallas.TIEMPOS.primerPremio - 0.8) {
      var kf = Math.min(0.7, k), an = this.anchoLog, n = gente.length, sp = Math.min(cucas ? 300 : 420, 1760 / n), alto = Math.min(500, sp * 1.36), papel = [ROJO, CELESTE, BLANCO, DORADO, '#7cb85c'];
      this.fiesta = poner(c, lienzo(an, 560, kf), an, 560, (1920 - an) / 2, 384, 'fiesta');
      var rnd = CL.azar ? CL.azar(7) : Math.random, suerte = []; for (var z = 0; z < 46; z++) suerte.push([rnd(), rnd(), rnd()]);
      var v = this.vivo(this.fiesta, function (g, t) {
        g.setTransform(kf, 0, 0, kf, 0, 0);
        gente.forEach(function (p, i) {
          g.save(); g.translate(an / 2 + (i - (n - 1) / 2) * sp - sp / 2, 285 - alto / 2 - Math.abs(Math.sin(t * 5 + i * 0.9)) * 26);
          retrato(g, p, sp, alto, 210, { ang: (cucas ? -PI / 2 : PI / 2) + Math.sin(t * 4 + i) * 0.14, paso: t * 3, quieta: false, t: t }); g.restore();
        });
        for (var i = 0; i < 46; i++) {
          var q = suerte[i], y = (q[1] * 620 + t * (150 + q[2] * 160)) % 620 - 30;
          g.save(); g.globalAlpha = Math.min(1, (560 - y) / 90, (y + 30) / 60); g.translate(q[0] * an + Math.sin(t * 2 + i) * 22, y); g.rotate(t * 2 + i); g.scale(1, Math.cos(t * 5 + i)); g.fillStyle = papel[i % 5]; g.fillRect(-10, -7, 20, 14); g.restore();
        }
      }, 0.4);
      v.fiesta = true;
    } else this.fiesta = null;

    this.premios = el('ul', 'premios', c); this.dados = 0;
    var jefe = delegado(j), m = jefe ? jefe.nombre + ' elige revancha desde su celu' : 'La revancha se elige desde el celu';
    var pie = cinta(m, 860, 72, k, { tam: 44, color: DORADO, oscuro: DORADO2, texto: TINTA, contorno: '#ffe48a', filete: '#fff3c4' }); poner(c, pie, 952, 98, 484, 958, 'pie');
  };

  Pantallas.prototype.verFin = function (j) {
    var f = j.fin; if (!f || !this.premios) return;
    var P = Pantallas.TIEMPOS, n = Math.min(f.premios.length, Math.floor((j.faseT - P.primerPremio) / P.entrePremios) + 1);
    if (this.fiesta && f.premios.length && j.faseT > P.primerPremio - 0.45) {
      this.fiesta.className = 'fiesta chau';
      if (j.faseT > P.primerPremio + 0.2) { this.capa.removeChild(this.fiesta); this.fiesta = null; this.vivos = this.vivos.filter(function (v) { return !v.fiesta; }); }
    }
    while (this.dados < n) { this.premio(j, f.premios[this.dados], this.dados); this.dados++; if (this.alPremio) this.alPremio(this.dados - 1); }
  };

  Pantallas.prototype.premio = function (j, a, i) {
    var k = this.k, n = j.fin.premios.length, w = 420, sep = 446, x = 960 - w / 2 + (i - (n - 1) / 2) * sep;
    var li = el('li', '', this.premios); li.style.left = x + 'px';
    poner(li, panel(w, 520, 'papel', k), w + 2 * M, 520 + 2 * M, -M, -M);
    var p = j.porId(a.id) || { nombre: '—', color: '#6d7488', sigla: '' }, c = lienzo(360, 276, k), g = c.getContext('2d');
    g.fillStyle = '#f7e7c1'; g.beginPath(); g.arc(180, 146, 118, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = DORADO; g.stroke();
    g.save(); g.translate(50, 14); retrato(g, p, 260, 260, 130, { t: 0.3 }); g.restore();
    g.fillStyle = TINTA; g.beginPath(); g.arc(298, 218, 50, 0, 7); g.fill(); g.fillStyle = BLANCO; g.beginPath(); g.arc(298, 218, 44, 0, 7); g.fill();
    icono(g, a.premio, 298, 218, 76);
    poner(li, c, 360, 276, 30, 88);
    var ci = cinta(a.titulo, 340, 62, k, { tam: 38 }); poner(li, ci, 432, 88, -6, 26);
    var s = el('strong', '', li, p.nombre); s.style.fontSize = ajuste(p.nombre, 350, 60) + 'px';
    var d = el('p', '', li, a.detalle); d.style.fontSize = ajuste(a.detalle, 350, 38) + 'px';
  };

  // ================= Avisos =================
  Pantallas.prototype.verAvisos = function (j) {
    var red = !j.saludador && j.codigo && j.fase !== 'arranque', son = !j.sonido && (j.fase === 'sala' || j.fase === 'fin');
    var chico = j.fase === 'juego' || j.fase === 'cuenta' || j.fase === 'roles';
    if (!this.cambio('avisos', [red, son, chico, j.fase])) return;
    var a = this.avisos, k = this.k, d, c; vaciar(a);
    if (son) {
      d = el('div', 'aviso sonido', a); c = lienzo(40, 40, k); parlante(c.getContext('2d'), 20, 20, 36); poner(d, c, 40, 40);
      el('p', '', d, j.fase === 'fin' ? 'Apretá OK para el sonido' : 'Apretá OK en el control remoto para el sonido');
    }
    if (red) {
      d = el('div', 'aviso red' + (chico ? ' chico' : ''), a); c = lienzo(40, 40, k); icono(c.getContext('2d'), 'wifi', 20, 20, 38); poner(d, c, 40, 40);
      el('p', '', d, chico ? 'sin red' : 'Se cortó internet: los que están siguen, nadie nuevo entra. Reintentando…');
    }
  };

  CL.Pantallas = Pantallas;
  Pantallas.filete = { letrero: letrero, ramo: ramo, voluta: voluta, hoja: hoja, flor: flor, lienzo: lienzo, panel: panel, cinta: cinta, ORO: ORO, CIELO: CIELO, PAPEL: PAPEL };
})(window);
