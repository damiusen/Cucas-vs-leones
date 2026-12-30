/* CL.Render: compone todo el cuadro de la tele (mapa, gente, partículas, carteles y HUD).
   Lee `juego` y nunca lo modifica. Lo que se repite se pre-dibuja en canvas ("sellos"). */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.VISTA = CL.VISTA || { W: 1920, H: 1080, T: 54, X: 96, Y: 92 };
  var V = CL.VISTA, W = V.W, H = V.H, T = V.T, K = CL.CFG;

  var TINTA = '#1c2340', CELESTE = '#74c7ec', CLARO = '#bfe6f7', NOCHE = '#22356b', BLANCO = '#fffaf0',
      DORADO = '#f6b40e', DORADO2 = '#c47f00', ROJO = '#d7263d', VERDE = '#7cb85c', AZUL = '#2b6fb3';
  var FUENTE = '"Lilita One", "Arial Black", sans-serif';
  var PI2 = Math.PI * 2;
  var MAX_PART = 420, MAX_SELLOS = 160;
  var CARTEL_FIN = 2.4;          // el host pasa a 'fin' a los 2,2 s: el cartel llega vivo hasta ahí
  var MARGEN = 30;               // overscan
  var PISO_Y = 999;              // por dónde caminan las cucas en la sala

  // Tipos de partícula
  var POLVO = 1, HUMO = 2, PAPEL = 3, BILLETE = 4, RAYA = 5, ESTRELLA = 6, ARO = 7;
  var COL_PAPEL = [CELESTE, BLANCO, ROJO, VERDE, CLARO, '#ff7a1a'];

  function lim(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mezcla(a, b, k) { return a + (b - a) * k; }
  function suave(k) { k = lim(k, 0, 1); return k * k * (3 - 2 * k); }
  function rebote(k) { k = lim(k, 0, 1) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; }   // entra pasándose
  function az(a, b) { return a + Math.random() * (b - a); }
  function caja(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // Rectángulo con esquinas mordidas, la placa clásica del fileteado.
  function placaForma(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y);
    g.arc(x + w, y, r, Math.PI, Math.PI / 2, true); g.lineTo(x + w, y + h - r);
    g.arc(x + w, y + h, r, -Math.PI / 2, Math.PI, true); g.lineTo(x + r, y + h);
    g.arc(x, y + h, r, 0, -Math.PI / 2, true); g.lineTo(x, y + r);
    g.arc(x, y, r, Math.PI / 2, 0, true); g.closePath();
  }
  function placa(g, x, y, w, h, fondo) {
    placaForma(g, x, y, w, h, 16); g.lineJoin = 'round';
    g.lineWidth = 14; g.strokeStyle = TINTA; g.stroke();
    g.lineWidth = 7; g.strokeStyle = DORADO; g.stroke();
    g.fillStyle = fondo; g.fill();
    g.lineWidth = 2; g.strokeStyle = BLANCO; g.stroke();
  }

  // ---------- Pincel de filete (solo para fondos pre-dibujados) ----------
  // Trazo que engorda en el medio y termina en punta.
  function pincel(g, pts, ancho, color, gordo) {
    var n = pts.length, a = [], b = [], i;
    for (i = 0; i < n; i++) {
      var p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)], dx = q[0] - p[0], dy = q[1] - p[1];
      var l = Math.sqrt(dx * dx + dy * dy) || 1, k = i / (n - 1);
      var w = ancho * (gordo === 1 ? (1 - k * 0.85) : Math.sin(Math.PI * (0.08 + 0.88 * k))) / 2;
      a.push([pts[i][0] - dy / l * w, pts[i][1] + dx / l * w]);
      b.push([pts[i][0] + dy / l * w, pts[i][1] - dx / l * w]);
    }
    g.beginPath(); g.moveTo(a[0][0], a[0][1]);
    for (i = 1; i < n; i++) g.lineTo(a[i][0], a[i][1]);
    for (i = n - 1; i >= 0; i--) g.lineTo(b[i][0], b[i][1]);
    g.closePath(); g.fillStyle = color; g.fill();
  }
  function espiral(x, y, r, desde, vueltas, sentido) {
    var pts = [], n = 46;
    for (var i = 0; i <= n; i++) {
      var k = i / n, a = desde + sentido * k * vueltas * PI2, q = r * Math.pow(1 - k, 0.8) + 2;
      pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q]);
    }
    return pts;
  }
  function voluta(g, x, y, r, desde, vueltas, sentido, ancho, color) {
    var p = espiral(x, y, r, desde, vueltas, sentido);
    pincel(g, p, ancho + 8, TINTA, 1); pincel(g, p, ancho, color, 1);
    var luz = espiral(x - 1, y - 2, r, desde, vueltas * 0.7, sentido);
    pincel(g, luz, ancho * 0.28, BLANCO, 0);
    g.beginPath(); g.arc(p[p.length - 1][0], p[p.length - 1][1], ancho * 0.42, 0, PI2);
    g.fillStyle = color; g.fill(); g.lineWidth = 3; g.strokeStyle = TINTA; g.stroke();
  }
  function hoja(g, x, y, largo, ang, color, color2) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(largo * 0.2, -largo * 0.42, largo * 0.7, -largo * 0.34, largo, 0);
    g.bezierCurveTo(largo * 0.66, largo * 0.12, largo * 0.3, largo * 0.2, 0, 0); g.closePath();
    g.lineWidth = 6; g.strokeStyle = TINTA; g.lineJoin = 'round'; g.stroke(); g.fillStyle = color; g.fill();
    pincel(g, [[largo * 0.08, -1], [largo * 0.3, -largo * 0.1], [largo * 0.6, -largo * 0.11], [largo * 0.92, -1]], largo * 0.1, color2, 0);
    g.restore();
  }
  function flor(g, x, y, r, color) {
    var i, a;
    for (i = 0; i < 6; i++) {
      a = i / 6 * PI2; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.42, 0, PI2);
      g.lineWidth = 7; g.strokeStyle = TINTA; g.stroke();
    }
    for (i = 0; i < 6; i++) {
      a = i / 6 * PI2; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.42, 0, PI2);
      g.fillStyle = color; g.fill();
      g.beginPath(); g.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.26, a - 1, a + 1);
      g.lineWidth = 3; g.strokeStyle = '#ff9aa6'; g.stroke();
    }
    g.beginPath(); g.arc(x, y, r * 0.34, 0, PI2); g.fillStyle = BLANCO; g.fill(); g.lineWidth = 4; g.strokeStyle = TINTA; g.stroke();
  }

  // ---------- Dibujos chicos ----------
  function dibujaBillete(g, w, h) {
    caja(g, -w / 2, -h / 2, w, h, 4); g.fillStyle = '#a9dba0'; g.fill(); g.lineWidth = 4; g.strokeStyle = TINTA; g.stroke();
    g.lineWidth = 2; g.strokeStyle = '#3f8a4a'; g.strokeRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10);
    g.beginPath(); g.arc(0, 0, h * 0.27, 0, PI2); g.fillStyle = BLANCO; g.fill(); g.stroke();
    g.fillStyle = '#2f7a3b'; g.font = Math.round(h * 0.5) + 'px ' + FUENTE; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 0, 1);
  }
  function dibujaEstallido(g, r) {
    var i, a, q;
    g.beginPath();
    for (i = 0; i < 28; i++) {
      a = i / 28 * PI2; q = i % 2 ? r * 0.62 : r * (i % 4 ? 0.86 : 1);
      if (i) g.lineTo(Math.cos(a) * q, Math.sin(a) * q); else g.moveTo(q, 0);
    }
    g.closePath(); g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = TINTA; g.stroke(); g.fillStyle = ROJO; g.fill();
    g.beginPath();
    for (i = 0; i < 28; i++) {
      a = i / 28 * PI2; q = (i % 2 ? 0.42 : 0.66) * r;
      if (i) g.lineTo(Math.cos(a) * q, Math.sin(a) * q); else g.moveTo(q, 0);
    }
    g.closePath(); g.fillStyle = BLANCO; g.fill();
  }
  function dibujaBombo(g, r) {     // bombo de cancha visto de frente
    var i, a;
    g.beginPath(); g.arc(0, 0, r, 0, PI2); g.fillStyle = CELESTE; g.fill(); g.lineWidth = 9; g.strokeStyle = TINTA; g.stroke();
    g.beginPath(); g.arc(0, 0, r * 0.8, 0, PI2); g.fillStyle = BLANCO; g.fill(); g.lineWidth = 5; g.stroke();
    for (i = 0; i < 10; i++) {
      a = i / 10 * PI2; g.beginPath(); g.arc(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, r * 0.055, 0, PI2);
      g.fillStyle = TINTA; g.fill();
    }
    pincel(g, espiral(-r * 0.24, 0, r * 0.3, 0, 1.2, -1), r * 0.13, ROJO, 1);
    pincel(g, espiral(r * 0.24, 0, r * 0.3, Math.PI, 1.2, -1), r * 0.13, ROJO, 1);
  }
  function dibujaMaza(g, l) {
    g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(l, 0);
    g.lineWidth = 18; g.strokeStyle = TINTA; g.stroke(); g.lineWidth = 9; g.strokeStyle = '#c98f55'; g.stroke();
    g.beginPath(); g.arc(l, 0, l * 0.24, 0, PI2); g.fillStyle = BLANCO; g.fill(); g.lineWidth = 6; g.strokeStyle = TINTA; g.stroke();
  }
  function dibujaFlecha(g, color, r) {   // punta en (0,0), apunta hacia +x
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-r, -r * 0.82); g.lineTo(-r, -r * 0.34); g.lineTo(-r * 1.75, -r * 0.34);
    g.lineTo(-r * 1.75, r * 0.34); g.lineTo(-r, r * 0.34); g.lineTo(-r, r * 0.82); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = TINTA; g.stroke();
    g.lineWidth = 7; g.strokeStyle = BLANCO; g.stroke(); g.fillStyle = color; g.fill();
  }

  // =====================================================================
  function Render(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
    this.t = 0; this.calidad = 2;            // 2 plena, 1 = 720p, 0 = 720p a 30 fps
    this.sellos = {}; this.nSellos = 0;
    this.vis = {};                            // estado visual por personaje
    this.part = []; this.libre = 0;
    for (var i = 0; i < MAX_PART; i++) this.part.push({ tipo: 0, t: 0, dura: 1, x: 0, y: 0, vx: 0, vy: 0, ang: 0, va: 0, tam: 1, col: 0, x0: 0, y0: 0, x1: 0, y1: 0, pts: 0 });
    this.flot = []; for (i = 0; i < 12; i++) this.flot.push({ t: 9, x: 0, y: 0, txt: '' });
    this.carteles = []; this.vuelos = [];
    this.orden = []; this.rots = [];
    this.fase = ''; this.sim = null; this.fondoClave = ''; this.salaClave = '';
    this.camX = 0; this.camY = 0; this.temblor = 0;
    this.puntosVis = 0; this.enVuelo = 0; this.golpePts = 9; this.golpePresas = 9; this.presasVis = 0;
    this.cuentaVis = -1; this.cuentaT = 9; this.guias = null;
    this.reloj0 = 0; this.media = 16.7; this.muestras = 0; this.salto = false; this.dtPend = 0; this.ms = 0;
    this.rotTurno = 0; this.avisado = false;
    this.medir(); this.sellosComunes();
    var self = this;
    if (document.fonts && document.fonts.load) document.fonts.load('40px "Lilita One"', '¡Ñá1').then(function () { self.vaciar(); }, function () {});
    root.addEventListener('resize', function () { self.medir(); });
  }

  /** Cuadros por segundo, promedio móvil. */
  Render.prototype.fps = function () { return Math.round(10000 / this.media / (this.calidad ? 1 : 2)) / 10; };

  // ---------- Resolución y calidad ----------
  Render.prototype.medir = function () {
    var w = this.canvas.clientWidth || root.innerWidth || W;
    w = this.calidad < 2 ? 1280 : Math.round(lim(w, 1280, W) / 16) * 16;
    if (this.canvas.width === w && this.s) return;
    this.canvas.width = w; this.canvas.height = Math.round(w * 9 / 16);
    this.s = w / W; this.vaciar();
  };
  Render.prototype.vaciar = function () { this.sellos = {}; this.nSellos = 0; this.fondoClave = ''; this.salaClave = ''; this.sellosComunes(); };

  Render.prototype.controlar = function (juego) {
    var a = performance.now(), d = a - this.reloj0; this.reloj0 = a;
    if (d > 250 || d <= 0) return;                  // pestaña tapada o fondo recién armado
    this.media += (d - this.media) * 0.03;
    this.muestras++;
    // Saltear cuadros solo si de verdad no llega: una pantalla de 30 Hz ronda los 33 ms y anda bien.
    if (this.muestras > 150 && this.media > (this.calidad === 2 ? 24 : 42) && this.calidad > 0) {
      this.calidad--; this.muestras = 0; this.media = 20; this.medir();
    } else if ((juego.fase === 'sala' || juego.fase === 'roles') && this.muestras > 200 && this.media < 18.5 && this.calidad < 2 && (this.subidas || 0) < 2) {
      this.subidas = (this.subidas || 0) + 1; this.calidad++; this.muestras = 0; this.medir();   // fue un atasco pasajero
    }
  };

  // ---------- Sellos ----------
  Render.prototype.lienzo = function (w, h, pintar) {
    var c = document.createElement('canvas'), s = this.s;
    c.width = Math.max(1, Math.ceil(w * s)); c.height = Math.max(1, Math.ceil(h * s));
    var g = c.getContext('2d'); g.scale(s, s); pintar.call(this, g);
    return { c: c, w: c.width / s, h: c.height / s };
  };
  Render.prototype.sello = function (clave, w, h, pintar) {   // pintar recibe el origen en el centro
    var q = this.sellos[clave]; if (q) return q;
    if (this.nSellos > MAX_SELLOS) { this.sellos = {}; this.nSellos = 0; this.sellosComunes(); }
    this.nSellos++;
    return (this.sellos[clave] = this.lienzo(w, h, function (g) { g.translate(w / 2, h / 2); pintar.call(this, g); }));
  };
  Render.prototype.texto = function (txt, tam, relleno, trazo, grosor) {
    var clave = 'T' + txt + '|' + tam + '|' + relleno + '|' + trazo, q = this.sellos[clave];
    if (q) return q;
    var g = this.ctx; g.font = tam + 'px ' + FUENTE;
    var an = Math.ceil(g.measureText(txt).width); grosor = grosor || Math.max(6, tam * 0.24);
    q = this.sello(clave, an + grosor * 2, tam * 1.2 + grosor, function (g) {
      g.font = tam + 'px ' + FUENTE; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      if (trazo) { g.lineWidth = grosor; g.strokeStyle = trazo; g.strokeText(txt, 0, tam * 0.03); }
      g.fillStyle = relleno; g.fillText(txt, 0, tam * 0.03);
    });
    q.an = an; return q;
  };
  Render.prototype.sellosComunes = function () {
    function puf(color, borde) { return function (g) {
      g.beginPath(); g.arc(-7, 3, 11, 0, PI2); g.arc(7, 4, 10, 0, PI2); g.arc(1, -6, 11, 0, PI2);
      g.lineWidth = 5; g.strokeStyle = borde; g.stroke(); g.fillStyle = color; g.fill();
    }; }
    this.sPolvo = this.lienzo(28, 28, function (g) { g.beginPath(); g.arc(14, 14, 11, 0, PI2); g.fillStyle = '#efe6d4'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(28,35,64,.45)'; g.stroke(); });
    this.sHumo = this.lienzo(52, 52, function (g) { g.translate(26, 26); puf('#a7dd6f', '#3d7a35')(g); });
    this.sBillete = this.lienzo(58, 38, function (g) { g.translate(29, 19); dibujaBillete(g, 50, 30); });
    this.sEstrella = this.lienzo(34, 34, function (g) {
      g.translate(17, 17); g.beginPath();
      for (var i = 0; i < 10; i++) { var a = i / 10 * PI2 - Math.PI / 2, q = i % 2 ? 6 : 13; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      g.closePath(); g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = TINTA; g.stroke(); g.fillStyle = '#fff3b8'; g.fill();
    });
    this.sEstallido = this.lienzo(230, 230, function (g) { g.translate(115, 115); dibujaEstallido(g, 104); });
    this.sBombo = this.lienzo(210, 210, function (g) { g.translate(105, 105); dibujaBombo(g, 94); });
    this.sMaza = this.lienzo(150, 70, function (g) { g.translate(14, 35); dibujaMaza(g, 100); });
    this.hud = {};
  };

  // Matriz lógica → píxeles, sin save/restore. `mundo` suma el temblor.
  Render.prototype.pon = function (x, y, ang, ex, ey, mundo) {
    var s = this.s, c = ang ? Math.cos(ang) : 1, n = ang ? Math.sin(ang) : 0;
    if (mundo) { x += this.camX; y += this.camY; }
    this.ctx.setTransform(s * c * ex, s * n * ex, -s * n * ey, s * c * ey, s * x, s * y);
  };
  Render.prototype.estampa = function (q, x, y, ang, ex, ey, mundo) {
    this.pon(x, y, ang, ex, ey === undefined ? ex : ey, mundo);
    this.ctx.drawImage(q.c, -q.w / 2, -q.h / 2, q.w, q.h);
  };
  // Sello derecho y sin escala, alineado al píxel: es el camino más barato y nítido.
  Render.prototype.pega = function (q, x, y, mundo) {
    var s = this.s; if (mundo) { x += this.camX; y += this.camY; }
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.drawImage(q.c, Math.round((x - q.w / 2) * s), Math.round((y - q.h / 2) * s));
  };
  Render.prototype.plano = function (mundo) { this.pon(0, 0, 0, 1, 1, mundo); };

  // =====================================================================
  Render.prototype.cuadro = function (juego, dt) {
    var a = performance.now();
    this.controlar(juego);
    dt = lim(dt || 0.016, 0, 0.1);
    if (this.calidad === 0) {                        // 30 fps parejos en vez de tirones
      this.salto = !this.salto; this.dtPend += dt;
      if (this.salto) return;
      dt = this.dtPend; this.dtPend = 0;
    }
    this.t += dt; this.dt = dt;
    if (juego.fase !== this.fase) this.cambioFase(juego);
    if (juego.sim !== this.sim) this.nuevaSim(juego);
    if (this.cola && this.cola.length) this.cola.shift()();
    this.ctx.globalAlpha = 1;
    if (!juego.sim || juego.fase === 'sala' || juego.fase === 'arranque') this.sala(juego);
    else this.partida(juego);
    this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.globalAlpha = 1;
    this.ms += (performance.now() - a - this.ms) * 0.05;
  };

  Render.prototype.cambioFase = function (juego) {
    var f = juego.fase;
    this.fase = f; this.guias = null; this.tapado = false; this.miro = 0;
    if (f === 'juego') this.cartel('VIVA', '¡VIVA LA LIBERTAD, CARAJO!', W / 2, V.Y + 9 * T, 1360, 210, 1.35, -0.025, 'grande');
    if (f === 'sala' || f === 'roles') this.limpiar();
    if (f === 'roles') {                             // se arma todo acá, con las pantallas arriba
      this.preparar(juego);
    }
    if (f === 'fin') this.limpiar();
  };
  // Cola de sellos pesados: uno por cuadro durante los roles, así nada tironea jugando.
  Render.prototype.preparar = function (juego) {
    var c = this.cola = [], self = this;
    [['¡VIVA LA LIBERTAD, CARAJO!', 1360, 210, ROJO], ['¡AFUERA!', 430, 104, ROJO], ['¡PARO GENERAL!', 800, 136, AZUL], ['¡ÚLTIMOS ' + K.ULTIMO_TRAMO + '!', 520, 104, ROJO],
      ['¡LA CASTA RESISTE!', 1280, 240, AZUL], ['NO HAY PLATA', 1280, 240, ROJO], ['¡AFUERA TODOS!', 1280, 240, ROJO]].forEach(function (q) {
      c.push(function () { self.selloCinta(q[0], q[1], q[2], q[3]); });
    });
    [3, 2, 1].forEach(function (n) { c.push(function () { self.cifra(n); }); });
    ['+1', '+2'].forEach(function (n) { c.push(function () { self.mas(n); }); });
    juego.jugadores.forEach(function (j) { if (j.rol) c.push(function () { self.rotulo(j, j.rol === 'leon', 30); self.rotulo(j, j.rol === 'leon', 42); }); });
  };
  Render.prototype.limpiar = function () {
    for (var i = 0; i < MAX_PART; i++) this.part[i].tipo = 0;
    for (i = 0; i < this.flot.length; i++) this.flot[i].t = 9;
    this.carteles.length = 0; this.vuelos.length = 0; this.temblor = 0; this.enVuelo = 0; this.avisado = false;
  };
  Render.prototype.nuevaSim = function (juego) {
    this.sim = juego.sim; this.vis = {}; this.limpiar(); this.guias = null;
    this.puntosVis = juego.sim ? juego.sim.puntos : 0; this.presasVis = 0;
  };

  // ---------- Fondos ----------
  Render.prototype.fondoMapa = function (mapa) {
    var clave = mapa.id + '|' + this.s + '|' + !!(CL.ArteMapa && CL.ArteMapa.estatico);
    if (this.fondoClave === clave) return this.fondo;
    this.fondoClave = clave;
    this.fondo = this.lienzo(W, H, function (g) {
      g.fillStyle = NOCHE; g.fillRect(0, 0, W, H);
      this.costados(g);
      g.save(); g.translate(V.X, V.Y); g.beginPath(); g.rect(0, 0, mapa.W * T, mapa.H * T); g.clip();
      if (CL.ArteMapa && CL.ArteMapa.estatico) CL.ArteMapa.estatico(g, mapa, T);
      g.restore();
      this.marcoTablero(g, V.X, V.Y, mapa.W * T, mapa.H * T);
    });
    this.reloj0 = 0;
    return this.fondo;
  };
  Render.prototype.marcoTablero = function (g, x, y, w, h) {
    g.lineJoin = 'round';
    g.lineWidth = 20; g.strokeStyle = TINTA; g.strokeRect(x - 3, y - 3, w + 6, h + 6);
    g.lineWidth = 11; g.strokeStyle = DORADO; g.strokeRect(x - 3, y - 3, w + 6, h + 6);
    g.lineWidth = 2.5; g.strokeStyle = BLANCO; g.strokeRect(x - 5, y - 5, w + 10, h + 10);
    g.lineWidth = 2; g.strokeStyle = DORADO2; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  };
  Render.prototype.costados = function (g) {
    // Tablero de madera pintada: filete simétrico a cada lado, como en la caja de un camión.
    g.strokeStyle = 'rgba(116,199,236,.13)'; g.lineWidth = 3;
    for (var i = -H; i < W; i += 46) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke(); }
    g.save(); this.columna(g); g.restore();
    g.save(); g.translate(W, 0); g.scale(-1, 1); this.columna(g); g.restore();
  };
  Render.prototype.columna = function (g) {
    var cx = 47, cy = 590, d;
    g.lineWidth = 3; g.strokeStyle = CELESTE;
    pincel(g, [[cx, 150], [cx, 590], [cx, 1040]], 6, CELESTE, 0);
    for (d = -1; d <= 1; d += 2) {
      hoja(g, cx, cy + d * 62, 78, d * 1.57 - 0.5, VERDE, '#cdeaa9'); hoja(g, cx, cy + d * 62, 78, d * 1.57 + 0.5, '#4f9c57', '#cdeaa9');
      voluta(g, cx - 4, cy + d * 190, 34, d * -1.57, 1.45, d, 15, ROJO);
      hoja(g, cx + 4, cy + d * 236, 70, d * 1.57 + d * 0.42, CELESTE, BLANCO);
      voluta(g, cx + 5, cy + d * 338, 32, d * -1.57, 1.45, -d, 15, CELESTE);
      hoja(g, cx - 4, cy + d * 382, 64, d * 1.57 - d * 0.4, ROJO, '#ffc2c8');
      g.beginPath(); g.arc(cx, cy + d * 278, 7, 0, PI2); g.fillStyle = BLANCO; g.fill(); g.lineWidth = 4; g.strokeStyle = TINTA; g.stroke();
    }
    flor(g, cx, cy, 38, ROJO);
  };

  // =====================================================================
  // Partida: roles, cuenta, juego y fin
  Render.prototype.partida = function (juego) {
    var g = this.ctx, sim = juego.sim, m = sim.mapa, f = juego.fase, t = this.t, dt = this.dt, s = this.s;
    var fondo = this.fondoMapa(m), fiesta = f === 'fin';
    this.temblar(dt);
    // La micro-pausa de la sim congela también patas y objetos.
    var quieto = sim.pausa > 0 && !sim.fin;
    if (!quieto) this.tMundo = (this.tMundo || 0) + dt;
    var tm = this.tMundo || 0;

    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.camX || this.camY) { g.fillStyle = NOCHE; g.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    g.drawImage(fondo.c, Math.round(this.camX * s), Math.round(this.camY * s));

    this.pon(V.X, V.Y, 0, 1, 1, true);
    g.save(); if (CL.ArteMapa && CL.ArteMapa.animado) CL.ArteMapa.animado(g, m, T, tm, sim); g.restore();

    if (f === 'roles' || fiesta) {
      // Si la pantalla DOM cubre todo, no vale la pena pintar abajo.
      if (juego.faseT > 0.7 && (this.miro = (this.miro || 0) - dt) < 0) { this.miro = 0.5; this.tapado = !!root.document.querySelector('.fondo.lleno'); }
      if (this.tapado) return;
      this.plano(); g.globalAlpha = 0.62; g.fillStyle = TINTA; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      if (fiesta) this.festejo(juego);
      return;
    }
    if (f !== 'cuenta') { this.tuneles(juego, sim); this.puerta(sim); this.aroLiberar(sim); }
    this.particulas(dt, true);
    this.objetos(sim, tm);
    if (f === 'cuenta') { this.plano(); g.globalAlpha = 0.42; g.fillStyle = TINTA; g.fillRect(V.X, V.Y, m.W * T, m.H * T); g.globalAlpha = 1; }
    this.personajes(juego, sim, tm);
    this.pon(V.X, V.Y, 0, 1, 1, true);
    g.save(); if (CL.ArteMapa && CL.ArteMapa.encima) CL.ArteMapa.encima(g, m, T, tm); g.restore();
    this.volando(juego, dt);
    this.particulas(dt, false);
    if (f === 'juego') { this.nombres(juego, sim); this.apuro(sim, m); }
    this.dibujaHud(juego, sim);
    this.flotantes(dt);
    if (f === 'cuenta') this.cuenta(juego, sim);
    this.dibujaCarteles(dt);
  };

  Render.prototype.temblar = function (dt) {
    if (this.temblor < 0.4) { this.temblor = 0; this.camX = this.camY = 0; return; }
    this.temblor *= Math.exp(-dt * 9);
    this.camX = Math.sin(this.t * 71) * this.temblor; this.camY = Math.cos(this.t * 83) * this.temblor * 0.8;
  };

  // ---------- Personajes ----------
  Render.prototype.visual = function (e) {
    var v = this.vis[e.id];
    if (!v) v = this.vis[e.id] = { ang: e.ang, paso0: e.paso, rx: 0, ry: 0, cand: 0, candT: 0, w: 0, h: 0, x: 0, y: 0, humo: 0, nace: 0, op: { t: 0 } };
    var d = CL.difAng(e.ang, v.ang), k = Math.min(1, this.dt * 18);
    v.ang += d * k; return v;
  };
  Render.prototype.personajes = function (juego, sim, tm) {
    var g = this.ctx, o = this.orden, i, j, e, v, op, jug;
    if (o.length !== sim.gente.length || o.de !== sim) { this.orden = o = sim.gente.slice(); o.de = sim; }
    for (i = 1; i < o.length; i++) { e = o[i]; for (j = i - 1; j >= 0 && o[j].y > e.y; j--) o[j + 1] = o[j]; o[j + 1] = e; }
    for (i = 0; i < o.length; i++) {
      e = o[i]; v = this.visual(e); jug = juego.porId(e.id) || e; op = v.op;
      if (e.tunel) continue;
      this.pon(V.X, V.Y, 0, 1, 1, true);
      op.t = tm; op.paso = e.paso; op.quieta = e.vel < 0.2; op.color = jug.color; op.ang = v.ang; op.escala = 1;
      if (e.rol === 'leon') {
        op.fase = e.fase; op.brazo = e.brazo; op.brazoAng = e.brazoAng; op.contento = this.fase === 'fin' && sim.fin && sim.fin.gana === 'leones';
        if (e.fase !== 'nada') op.ang = v.ang = e.ang;
        CL.Arte.leon(g, e.x * T, e.y * T, T, op);
      } else {
        op.sigla = jug.sigla; op.estado = e.estado; op.mareo = e.mareo; op.inmune = this.fase === 'cuenta' ? 0 : e.inmune; op.miedo = e.rol === 'cuca' && sim.peligro(e.id) === 2;
        op.contenta = this.fase === 'fin' && sim.fin && sim.fin.gana === 'cucas';
        if (e.estado === 'presa') { if (this.enCamino(e.id)) continue; op.escala = 0.66; }
        CL.Arte.cuca(g, e.x * T, e.y * T, T, op);
        if (e.gas > K.GAS_MAX * 0.5) this.medidorGas(e);
      }
      if (e.vel > 2 && e.paso - v.paso0 > (e.rol === 'leon' ? 0.75 : 0.9)) {
        v.paso0 = e.paso;
        this.nueva(POLVO, V.X + e.x * T - Math.cos(e.ang) * 20 + az(-6, 6), V.Y + e.y * T - Math.sin(e.ang) * 20 + az(-4, 8),
          -Math.cos(e.ang) * 34, -Math.sin(e.ang) * 34 - 12, 0.42, e.rol === 'leon' ? 0.95 : 0.6);
      }
    }
  };
  Render.prototype.medidorGas = function (e) {
    var g = this.ctx, k = lim(e.gas / K.GAS_MAX, 0, 1), x = V.X + e.x * T, y = V.Y + e.y * T, v = this.vis[e.id];
    this.plano(true); g.lineCap = 'butt';
    var r = 47 + (k > 0.8 ? Math.sin(this.t * 14) * 2 : 0);
    g.beginPath(); g.arc(x, y, r, 0, PI2); g.lineWidth = 15; g.strokeStyle = TINTA; g.stroke();
    g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + PI2 * k); g.lineWidth = 9; g.strokeStyle = k > 0.8 ? ROJO : '#a7dd6f'; g.stroke();
    if ((v.humo -= this.dt) < 0) { v.humo = 0.11; k = az(-2.6, -0.5); this.nueva(HUMO, x + Math.cos(k) * r, y + Math.sin(k) * r, Math.cos(k) * 40, Math.sin(k) * 40 - 20, 0.6, 0.55); }
  };
  Render.prototype.tuneles = function (juego, sim) {
    var g = this.ctx, i, e, j, k, u, x, y;
    for (j = 0; j < sim.mapa.tuneles.length; j++) {
      u = sim.mapa.tuneles[j];
      for (i = 0, k = 0; i < sim.cucas.length; i++) if (sim.cucas[i].tunel && sim.cucas[i].tunel.t === u) k = 1;
      if (!k) continue;
      this.pon(V.X, V.Y, 0, T, T, true); g.lineCap = 'round';
      g.beginPath(); g.moveTo(u.a.x, u.a.y); g.lineTo(u.b.x, u.b.y);
      g.lineWidth = 0.98; g.strokeStyle = 'rgba(28,35,64,.20)'; g.stroke();
      g.lineWidth = 0.78; g.strokeStyle = 'rgba(28,35,64,.24)'; g.stroke();
    }
    for (i = 0; i < sim.cucas.length; i++) {
      e = sim.cucas[i]; if (!e.tunel) continue;
      x = V.X + e.x * T; y = V.Y + e.y * T;
      this.pon(x, y, e.ang, 1, 1, true); g.globalAlpha = 0.5; g.fillStyle = TINTA; g.strokeStyle = TINTA;
      g.beginPath(); g.ellipse(-3, 0, 33, 19, 0, 0, PI2); g.fill(); g.beginPath(); g.arc(28, 0, 11, 0, PI2); g.fill();
      g.lineWidth = 4; g.lineCap = 'round'; g.beginPath();
      for (j = -1; j <= 1; j++) for (k = -1; k <= 1; k += 2) {
        var q = Math.sin(e.paso * 9 + j * 2.1 + k) * 6;
        g.moveTo(j * 14, k * 14); g.lineTo(j * 17 + q, k * 29);
      }
      g.moveTo(34, -5); g.quadraticCurveTo(48, -8, 54, -18); g.moveTo(34, 5); g.quadraticCurveTo(48, 8, 54, 18); g.stroke();
      j = juego.porId(e.id); g.globalAlpha = 0.85;
      this.pega(this.texto((j && j.sigla) || '', 24, BLANCO, TINTA, 7), x, y, true); g.globalAlpha = 1;
      if (e.gas > K.GAS_MAX * 0.5) { this.visual(e); this.medidorGas(e); }
    }
  };
  // Zona de rescate: late despacio mientras haya presas.
  Render.prototype.centroPuerta = function (m) {
    if (this.cpMapa === m) return this.cp;
    var x = 0, y = 0, n = m.puertaCarcel.length || 1;
    m.puertaCarcel.forEach(function (p) { x += p.x / n; y += p.y / n; });
    this.cpMapa = m; return (this.cp = { x: V.X + x * T, y: V.Y + y * T });
  };
  Render.prototype.puerta = function (sim) {
    var i, n = 0; for (i = 0; i < sim.cucas.length; i++) if (sim.cucas[i].estado === 'presa') n++;
    if (!n || sim.liberando > 0) return;
    var g = this.ctx, p = this.centroPuerta(sim.mapa), k = (this.t * 0.8) % 1;
    this.plano(true); g.globalAlpha = 0.75 * (1 - k); g.beginPath(); g.arc(p.x, p.y, 20 + 52 * k, 0, PI2);
    g.lineWidth = 9; g.strokeStyle = BLANCO; g.stroke(); g.globalAlpha = 1;
  };
  Render.prototype.aroLiberar = function (sim) {
    var k = sim.liberando; if (!(k > 0.01)) return;
    var g = this.ctx, p = this.centroPuerta(sim.mapa), r = 84 + Math.sin(this.t * 12) * 2, a0 = -Math.PI / 2;
    this.plano(true); g.lineCap = 'butt';
    g.beginPath(); g.arc(p.x, p.y, r, 0, PI2); g.lineWidth = 30; g.strokeStyle = TINTA; g.stroke();
    g.lineWidth = 20; g.strokeStyle = '#4b5a86'; g.stroke();
    g.beginPath(); g.arc(p.x, p.y, r, a0, a0 + PI2 * k); g.strokeStyle = CELESTE; g.stroke();
    g.beginPath(); g.arc(p.x, p.y, r + 5, a0, a0 + PI2 * k); g.lineWidth = 4; g.strokeStyle = BLANCO; g.stroke();
  };
  Render.prototype.objetos = function (sim, tm) {
    var g = this.ctx, i, o, k;
    for (i = 0; i < sim.objetos.length; i++) {
      o = sim.objetos[i]; k = this.fase === 'juego' ? rebote((sim.t - o.desde + 0.02) / 0.32) : 1;
      this.pon(V.X + o.x * T, V.Y + o.y * T, 0, k, k, true); CL.Arte.objeto(g, o.tipo, 0, 0, T, tm + o.n);
    }
  };

  // Presa recién capturada: sale revoleada hasta su celda.
  Render.prototype.enCamino = function (id) {
    for (var i = 0; i < this.vuelos.length; i++) if (this.vuelos[i].id === id) return true;
    return false;
  };
  Render.prototype.volando = function (juego, dt) {
    var g = this.ctx, i, q, e, k, j, x, y;
    for (i = this.vuelos.length - 1; i >= 0; i--) {
      q = this.vuelos[i]; e = this.sim.porId[q.id];
      if (!(this.sim.pausa > 0) || this.sim.fin) q.t += dt;
      k = q.t / q.dura;
      if (k >= 1 || e.estado !== 'presa') {
        this.vuelos.splice(i, 1);
        if (e.estado === 'presa') this.rafaga(POLVO, V.X + e.x * T, V.Y + e.y * T, 5, 60, 0.4, 0.7);
        continue;
      }
      j = juego.porId(q.id) || e; x = mezcla(q.x, V.X + e.x * T, k); y = mezcla(q.y, V.Y + e.y * T, k) - Math.sin(k * Math.PI) * 170; y = Math.max(y, 205);
      var esc = mezcla(1.25, 0.66, k) + Math.sin(k * Math.PI) * 0.5;
      this.pon(x, y, k * 9, esc, esc, true);
      q.op.paso = this.t * 5; q.op.t = this.t; q.op.color = j.color; q.op.sigla = j.sigla;
      CL.Arte.cuca(g, 0, 0, T, q.op);
    }
  };

  // ---------- Nombres ----------
  // Prueba arriba, abajo y más lejos hasta encontrar lugar; se queda donde está si puede.
  Render.prototype.nombres = function (juego, sim) {
    var r = this.rots, n = 0, i, j, e, v, jug, q, c, mejor, y, x;
    var o = this.orden;
    for (i = o.length - 1; i >= 0; i--) {
      e = o[i]; if (e.estado === 'presa') continue;
      v = this.vis[e.id]; jug = juego.porId(e.id); if (!jug) continue;
      q = this.rotulo(jug, e.rol === 'leon', 30);
      x = lim(V.X + e.x * T, MARGEN + q.w / 2, W - MARGEN - q.w / 2);
      v.candT -= this.dt;
      var base = e.rol === 'leon' ? 74 : (e.gas > K.GAS_MAX * 0.5 ? 76 : 62);
      if (v.candT > 0 && this.cabe(r, n, x, V.Y + e.y * T + lugar(v.cand, base), q)) mejor = v.cand;
      else {
        for (c = 0, mejor = 0; c < 9; c++) if (this.cabe(r, n, x, V.Y + e.y * T + lugar(c, base), q)) { mejor = c; break; }
        if (mejor !== v.cand || v.candT <= 0) v.candT = 0.45;
        v.cand = mejor;
      }
      y = lugar(mejor, base);
      if (!v.nace) { v.nace = 1; v.ry = y; } else {
        v.ry += (y - v.ry) * Math.min(1, this.dt * 20);
        // Si en el camino pisa a otro, salta directo a su lugar.
        for (c = 0; c < n; c++) if (Math.abs(r[c].x - x) < (r[c].w + q.w - 14) / 2 && Math.abs(r[c].yr - V.Y - e.y * T - v.ry) < 34) { v.ry = y; break; }
      }
      j = r[n] || (r[n] = {}); n++;
      j.x = x; j.y = V.Y + e.y * T + y; j.yr = V.Y + e.y * T + v.ry; j.w = q.w - 14; j.h = 34; j.q = q; j.v = v; j.e = e; j.jug = jug;
    }
    for (i = n - 1; i >= 0; i--) {
      j = r[i]; this.ctx.globalAlpha = j.e.tunel ? 0.8 : 1;
      this.pega(j.q, j.x, V.Y + j.e.y * T + j.v.ry, true);
      if (j.jug.con === false && !j.jug.bot) {
        c = j.x + j.w / 2 + 20; y = V.Y + j.e.y * T + j.v.ry;
        this.plano(true); this.ctx.beginPath(); this.ctx.arc(c, y, 18, 0, PI2); this.ctx.fillStyle = TINTA; this.ctx.fill();
        CL.Arte.icono(this.ctx, 'wifi', c, y, 28);
      }
    }
    this.ctx.globalAlpha = 1;
  };
  function lugar(c, base) { var p = c >> 1; return c & 1 ? 66 + p * 40 : -base - p * 40; }
  Render.prototype.cabe = function (r, n, x, y, q) {
    if (y < 158 || y > H - MARGEN - 16) return false;
    for (var i = 0; i < n; i++) if (Math.abs(r[i].x - x) < (r[i].w + q.w - 14) / 2 && Math.abs(r[i].y - y) < 39) return false;
    return true;
  };
  Render.prototype.rotulo = function (jug, leon, tam) {
    var n = String(jug.nombre || '').slice(0, 14), clave = 'N' + n + '|' + jug.color + '|' + leon + '|' + tam, q = this.sellos[clave];
    if (q) return q;
    this.ctx.font = tam + 'px ' + FUENTE;
    var an = Math.ceil(this.ctx.measureText(n).width), color = jug.color;
    return this.sello(clave, an + 18, tam * 1.42, function (g) {
      g.font = tam + 'px ' + FUENTE; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
      // Subrayado del color del jugador, para enganchar nombre y bicho de un vistazo.
      g.beginPath(); g.moveTo(-an / 2 + 3, tam * 0.5); g.lineTo(an / 2 - 3, tam * 0.5);
      g.lineWidth = tam * 0.38; g.strokeStyle = TINTA; g.stroke(); g.lineWidth = tam * 0.17; g.strokeStyle = leon ? DORADO : color; g.stroke();
      g.lineWidth = tam * 0.28; g.strokeStyle = TINTA; g.strokeText(n, 0, -tam * 0.06);
      g.fillStyle = leon ? '#ffd766' : BLANCO; g.fillText(n, 0, -tam * 0.06);
    });
  };

  // ---------- Partículas ----------
  Render.prototype.nueva = function (tipo, x, y, vx, vy, dura, tam) {
    for (var i = 0; i < MAX_PART; i++) {
      this.libre = (this.libre + 1) % MAX_PART;
      var p = this.part[this.libre];
      if (p.tipo) continue;
      p.tipo = tipo; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.t = 0; p.dura = dura; p.tam = tam; p.ang = Math.random() * PI2; p.va = az(-7, 7);
      p.col = (Math.random() * COL_PAPEL.length) | 0; p.pts = 0; return p;
    }
    return null;
  };
  Render.prototype.cant = function (n) { return this.calidad === 2 ? n : Math.ceil(n * 0.55); };
  Render.prototype.rafaga = function (tipo, x, y, n, vel, dura, tam) {
    for (n = this.cant(n); n > 0; n--) {
      var a = Math.random() * PI2, v = vel * az(0.4, 1);
      this.nueva(tipo, x, y, Math.cos(a) * v, Math.sin(a) * v, dura * az(0.7, 1.15), tam * az(0.7, 1.2));
    }
  };
  // piso = true: lo que va debajo de los personajes (polvo)
  Render.prototype.particulas = function (dt, piso) {
    var g = this.ctx, i, p, k, a, e;
    for (i = 0; i < MAX_PART; i++) {
      p = this.part[i]; if (!p.tipo || (p.tipo === POLVO) !== piso) continue;
      p.t += dt; k = p.t / p.dura;
      if (k >= 1) { a = p.tipo; p.tipo = 0; if (a === BILLETE) this.llego(p); continue; }
      if (k < 0) continue;
      if (p.tipo === BILLETE) {                      // curva hacia el marcador
        e = k * k * (2.2 - 1.2 * k); a = 1 - e;
        p.x = a * a * p.x0 + 2 * a * e * p.vx + e * e * p.x1; p.y = a * a * p.y0 + 2 * a * e * p.vy + e * e * p.y1;
        a = p.tam * mezcla(1.1, 0.75, k);
        this.estampa(this.sBillete, p.x, p.y, p.ang + p.t * p.va, a, a * (0.55 + 0.45 * Math.abs(Math.cos(p.t * 9 + p.ang)))); continue;
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.tipo === POLVO) { g.globalAlpha = 0.8 * (1 - k); this.estampa(this.sPolvo, p.x, p.y, 0, p.tam * (0.6 + k * 0.7), undefined, true); p.vx *= 0.94; p.vy *= 0.94; }
      else if (p.tipo === HUMO) { g.globalAlpha = 0.92 * (1 - k * k); this.estampa(this.sHumo, p.x, p.y, p.ang, p.tam * (0.7 + k * 0.9), undefined, true); p.vx *= 0.95; p.vy = p.vy * 0.95 - 40 * dt; }
      else if (p.tipo === ESTRELLA) { this.estampa(this.sEstrella, p.x, p.y, p.ang + p.t * p.va, p.tam * (1 - k * k), undefined, true); p.vx *= 0.94; p.vy *= 0.94; }
      else if (p.tipo === PAPEL) {
        p.vy += 520 * dt; p.vx *= 0.985; if (p.vy > 190) p.vy = 190;
        g.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1;
        this.pon(p.x + Math.sin(p.t * 5 + p.ang) * 9, p.y, p.ang + p.t * p.va * 0.5, p.tam, p.tam * Math.cos(p.t * 8 + p.ang), false);
        g.fillStyle = COL_PAPEL[p.col]; g.fillRect(-9, -6, 18, 12);
      } else if (p.tipo === RAYA) {
        this.pon(p.x, p.y, p.ang, 1, 1, true); g.globalAlpha = 1 - k;
        g.fillStyle = TINTA; g.fillRect(-p.tam / 2 - 3, -5, p.tam + 6, 10); g.fillStyle = BLANCO; g.fillRect(-p.tam / 2, -2.5, p.tam, 5);
      } else if (p.tipo === ARO) {
        this.plano(true); g.globalAlpha = 1 - k; g.beginPath(); g.arc(p.x, p.y, p.tam * (0.3 + 0.7 * suave(k)), 0, PI2);
        g.lineWidth = 12 * (1 - k) + 2; g.strokeStyle = p.col < 0 ? DORADO : BLANCO; g.stroke();
      }
      g.globalAlpha = 1;
    }
  };
  Render.prototype.llego = function (p) {
    this.enVuelo = Math.max(0, this.enVuelo - 1); this.golpePts = 0;
    if (p.pts) this.puntosVis += p.pts;
  };
  Render.prototype.mas = function (txt) { return this.texto(txt, 70, txt === '+2' ? '#ffd766' : BLANCO, TINTA, 16); };
  Render.prototype.flotantes = function (dt) {
    for (var i = 0; i < this.flot.length; i++) {
      var f = this.flot[i]; if (f.t > 0.95) continue;
      f.t += dt; var k = f.t / 0.95;
      this.ctx.globalAlpha = k > 0.7 ? Math.max(0, (1 - k) / 0.3) : 1;
      this.estampa(this.mas(f.txt), f.x, f.y - 60 * suave(k * 1.3), -0.08, rebote(f.t / 0.2), undefined, true);
    }
    this.ctx.globalAlpha = 1;
  };

  // ---------- Carteles ----------
  Render.prototype.selloCinta = function (txt, an, al, fondo) {
    return this.sello('C' + txt, an + 90, al * 1.7, function (g) {
      if (CL.Arte.cinta) CL.Arte.cinta(g, txt, 0, 0, an, al, { fondo: fondo, texto: BLANCO });
    });
  };
  Render.prototype.cartel = function (id, txt, x, y, an, al, dura, ang, tipo) {
    var fondo = tipo === 'paro' || tipo === 'casta' ? AZUL : ROJO;
    for (var i = this.carteles.length - 1; i >= 0; i--) if (this.carteles[i].id === id) this.carteles.splice(i, 1);
    this.carteles.push({ id: id, q: txt, an: an, al: al, fondo: fondo, x: x, y: y, t: 0, dura: dura, ang: ang, tipo: tipo });
  };
  Render.prototype.dibujaCarteles = function (dt) {
    var g = this.ctx, i, c, e, a, sx, sy, q, y;
    for (i = this.carteles.length - 1; i >= 0; i--) {
      c = this.carteles[i]; c.t += dt;
      if (c.t >= c.dura) { this.carteles.splice(i, 1); continue; }
      a = c.t / 0.13; e = c.dura - c.t; y = c.y; g.globalAlpha = 1;
      if (a < 1) { sx = sy = mezcla(2.3, 0.94, a * a); g.globalAlpha = lim(a * 1.6, 0, 1); }   // cae sobre la tele
      else { a = lim((c.t - 0.13) / 0.16, 0, 1); sx = 1 + Math.sin(a * Math.PI) * 0.07; sy = 1 - Math.sin(a * Math.PI) * 0.09; }
      if (e < 0.16) { a = e / 0.16; g.globalAlpha = a; sy *= mezcla(0.5, 1, a); y -= (1 - a) * 26; }
      if (c.tipo === 'paro') this.bombos(c, y, sx);
      q = this.selloCinta(c.q, c.an, c.al, c.fondo);
      this.estampa(q, c.x, y, c.ang, sx, sy);
    }
    g.globalAlpha = 1;
  };
  Render.prototype.bombos = function (c, y, sx) {
    var golpe = Math.abs(Math.sin(c.t * 8)), d;
    for (d = -1; d <= 1; d += 2) {
      var x = c.x + d * (c.an / 2 + 72) * sx, pum = 1 + (golpe < 0.25 ? 0.07 : 0);
      this.estampa(this.sBombo, x, y + 6, 0, pum);
      this.pon(x + d * 98, y - 74, 0, -d, 1, false); this.ctx.rotate(0.75 - golpe * 0.6);
      this.ctx.drawImage(this.sMaza.c, -14, -35, this.sMaza.w, this.sMaza.h);
    }
  };
  Render.prototype.cartelFin = function (juego) {
    var f = juego.sim.fin, cucas = f.gana === 'cucas', txt = cucas ? '¡LA CASTA RESISTE!' : (f.motivo === 'tiempo' ? 'NO HAY PLATA' : '¡AFUERA TODOS!');
    this.carteles.length = 0;
    this.cartel('FIN', txt, W / 2, V.Y + 9 * T, 1280, 240, CARTEL_FIN, -0.025, cucas ? 'casta' : 'grande');
    this.temblor = 12; this.papelitos(W / 2, 560, 110, 950);
  };
  Render.prototype.papelitos = function (x, y, n, vel) {
    for (n = this.cant(n); n > 0; n--) { var a = az(-Math.PI * 0.95, -Math.PI * 0.05), v = vel * az(0.25, 1); this.nueva(PAPEL, x, y, Math.cos(a) * v, Math.sin(a) * v, az(1.6, 2.6), az(0.8, 1.35)); }
  };

  // ---------- Eventos ----------
  Render.prototype.evento = function (ev, juego) {
    var x = V.X + ev.x * T, y = V.Y + ev.y * T, i, p, n, e;
    if (juego.sim !== this.sim) this.nuevaSim(juego);
    switch (ev.tipo) {
      case 'captura':
        this.temblor = 11;
        this.estallido = { x: x, y: y, t: 0 };
        this.rafaga(ESTRELLA, x, y, 9, 420, 0.5, 1);
        this.vuelos.push({ id: ev.cuca, x: x, y: y, t: -0.05, dura: 0.7, op: { ang: 0, estado: 'libre', mareo: 1, inmune: 0, escala: 1 } });
        n = y < V.Y + 5 * T ? y + 118 : y - 118;
        this.cartel('AFUERA', '¡AFUERA!', lim(x, V.X + 220, V.X + 32 * T - 220), n, 330, 82, 0.7, -0.05, 'afuera');
        break;
      case 'junta':
        n = ev.objeto === 'caja' ? 8 : 4;
        for (i = 0; i < n; i++) {
          p = this.nueva(BILLETE, x, y, 0, 0, 0.55 + i * 0.05, 1); if (!p) break;
          p.x0 = x; p.y0 = y; p.x1 = HUD.ix; p.y1 = HUD.iy; p.vx = x + az(-190, 190); p.vy = y - az(40, 260); p.t = -i * 0.035;
          p.pts = i === 0 ? ev.puntos : 0; this.enVuelo++;
        }
        if (i === 0) this.golpePts = 0;
        for (i = 0; i < this.flot.length; i++) if (this.flot[i].t > 0.95) { e = this.flot[i]; e.t = 0; e.x = x + (x > W - 230 ? -106 : 106); e.y = Math.max(y - 8, 230); e.txt = '+' + ev.puntos; break; }
        this.rafaga(ESTRELLA, x, y, ev.objeto === 'caja' ? 8 : 4, 260, 0.4, 0.8);
        break;
      case 'zarpazo':
        for (i = -2; i <= 2; i++) {
          p = this.nueva(RAYA, x + Math.cos(ev.ang) * 34 - Math.sin(ev.ang) * i * 15, y + Math.sin(ev.ang) * 34 + Math.cos(ev.ang) * i * 15,
            Math.cos(ev.ang) * 420, Math.sin(ev.ang) * 420, 0.2 + Math.abs(i) * 0.02, 62 - Math.abs(i) * 12);
          if (p) p.ang = ev.ang;
        }
        this.temblor = Math.max(this.temblor, 2.5); break;
      case 'aviso':
        if ((p = this.nueva(ARO, x, y, 0, 0, 0.22, 74))) p.col = -1; break;
      case 'pifia': this.rafaga(POLVO, x, y + 14, 7, 130, 0.5, 1); this.rafaga(ESTRELLA, x, y - 30, 3, 120, 0.5, 0.8); break;
      case 'gas':
        this.rafaga(HUMO, x, y, 9, 130, 0.9, 1.1); this.rafaga(HUMO, V.X + ev.sx * T, V.Y + ev.sy * T, 12, 210, 1.1, 1.3); break;
      case 'tunel': this.rafaga(POLVO, x, y, 6, 120, 0.4, 0.9); if ((p = this.nueva(ARO, x, y, 0, 0, 0.28, 48))) p.col = 0; break;
      case 'aparece': if ((p = this.nueva(ARO, x, y, 0, 0, 0.4, 54))) p.col = ev.objeto === 'caja' ? -1 : 0; break;
      case 'fin': this.cartelFin(juego); break;
      case 'libera':
        this.cartel('PARO', '¡PARO GENERAL!', W / 2, 250, 800, 136, 1.25, -0.02, 'paro');
        this.temblor = 7; p = this.centroPuerta(juego.sim.mapa);
        this.papelitos(p.x, p.y, 70, 780); this.papelitos(W / 2 - 480, 250, 26, 520); this.papelitos(W / 2 + 480, 250, 26, 520);
        break;
    }
  };

  // ---------- Último tramo ----------
  Render.prototype.apuro = function (sim, m) {
    if (this.estallido) {
      var q = this.estallido, a; q.t += this.dt; a = q.t / 0.24;
      if (a >= 1) this.estallido = null;
      else { this.ctx.globalAlpha = a > 0.6 ? (1 - a) / 0.4 : 1; this.estampa(this.sEstallido, q.x, q.y, q.x % 1.5, 0.55 + 0.6 * rebote(a * 1.5), undefined, true); this.ctx.globalAlpha = 1; }
    }
    if (sim.tiempo > K.ULTIMO_TRAMO || sim.fin) return;
    if (!this.avisado) { this.avisado = true; if (sim.tiempo > K.ULTIMO_TRAMO - 2) this.cartel('30', '¡ÚLTIMOS ' + K.ULTIMO_TRAMO + '!', W / 2, 220, 520, 104, 1.1, -0.02, 'apuro'); }
    var g = this.ctx, k = 1 - (sim.tiempo % 1), pul = Math.pow(k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85, 1.4), w = m.W * T, h = m.H * T;
    this.plano(); g.strokeStyle = ROJO; g.lineJoin = 'miter';
    g.globalAlpha = 0.35 + 0.65 * pul; g.lineWidth = 12; g.strokeRect(V.X - 3, V.Y - 3, w + 6, h + 6);
    g.globalAlpha = 0.38 * pul; g.lineWidth = 26; g.strokeRect(V.X + 14, V.Y + 14, w - 28, h - 28);
    g.globalAlpha = 0.2 * pul; g.lineWidth = 26; g.strokeRect(V.X + 40, V.Y + 40, w - 80, h - 80);
    g.globalAlpha = 1;
  };

  // ---------- HUD ----------
  // Si hay alguien en la fila de arriba, la placa se transparenta para no taparle la cara.
  Render.prototype.tapaGente = function (juego, x, w) {
    var l = juego.sim ? juego.sim.gente : [], i, px;
    for (i = 0; i < l.length; i++) {
      if (l[i].estado === 'presa' || l[i].y > 2.4) continue;
      px = V.X + l[i].x * T; if (px > x - 40 && px < x + w + 40) return true;
    }
    return false;
  };
  // Tres placas; cada una se repinta solo cuando cambia lo que muestra.
  var HUD = { y: 22, h: 110, px: 118, pw: 640, rx: 822, rw: 276, cx: 1162, cw: 350, ix: 176, iy: 77 };
  Render.prototype.panel = function (nombre, clave, w, h, pintar) {
    var q = this.hud[nombre];
    if (q && q.clave === clave) return q;
    if (!q) { q = this.hud[nombre] = this.lienzo(w, h, function () {}); q.g = q.c.getContext('2d'); }
    q.clave = clave; q.g.setTransform(1, 0, 0, 1, 0, 0); q.g.clearRect(0, 0, q.c.width, q.c.height);
    q.g.setTransform(this.s, 0, 0, this.s, 0, 0); pintar.call(this, q.g); return q;
  };
  function numero(g, txt, x, y, tam, color, alinear) {
    g.font = tam + 'px ' + FUENTE; g.textBaseline = 'middle'; g.textAlign = alinear || 'left'; g.fillStyle = color; g.fillText(txt, x, y + tam * 0.03);
    return g.measureText(txt).width;
  }
  Render.prototype.dibujaHud = function (juego, sim) {
    var g = this.ctx, dt = this.dt, i, presas = 0, q, k, esc;
    if (!this.enVuelo) this.puntosVis = sim.puntos;
    var pts = Math.min(this.puntosVis, sim.puntos), meta = sim.meta;
    for (i = 0; i < sim.cucas.length; i++) if (sim.cucas[i].estado === 'presa') presas++;
    if (presas !== this.presasVis) { this.presasVis = presas; this.golpePresas = 0; }
    this.golpePts += dt; this.golpePresas += dt;

    // Travesaño entre placas
    q = this.panel('puente', '-', 460, 116, function (g) {
      g.fillStyle = TINTA; g.fillRect(0, 10, 460, 104); g.fillStyle = DORADO; g.fillRect(0, 16, 460, 6); g.fillRect(0, 102, 460, 6);
      g.fillStyle = NOCHE; g.fillRect(0, 26, 460, 72);
      flor(g, 60, 62, 19, ROJO); flor(g, 400, 62, 19, ROJO);
    });
    this.pega(q, 960, HUD.y + 60);

    // Marcador
    k = lim(this.golpePts / 0.25, 0, 1); esc = 1 + Math.sin(k * Math.PI) * 0.07;
    q = this.panel('pts', pts + '/' + meta, HUD.pw + 30, HUD.h + 40, function (g) {
      placa(g, 15, 15, HUD.pw, HUD.h, BLANCO);
      CL.Arte.icono(g, 'plan', 15 + 58, 15 + HUD.h / 2, 84);
      var x = 15 + 114, cy = 15 + HUD.h / 2;
      x += numero(g, String(pts), x, cy, 106, TINTA) + 10;
      x += numero(g, '/ ' + meta, x, cy + 9, 62, '#5d678c') + 22;
      var bw = 15 + HUD.pw - 28 - x, bh = 44, by = cy - bh / 2, n = pts / meta, j;
      caja(g, x, by, bw, bh, bh / 2); g.lineWidth = 8; g.strokeStyle = TINTA; g.stroke(); g.fillStyle = '#d9d2c3'; g.fill();
      if (n > 0) {
        g.save(); caja(g, x, by, bw, bh, bh / 2); g.clip();
        g.fillStyle = '#3aa35a'; g.fillRect(x, by, bw * Math.min(1, n), bh); g.fillStyle = '#8fdc93'; g.fillRect(x, by + 6, bw * Math.min(1, n) - 6, 8);
        g.restore();
      }
      if (meta <= 20) { g.fillStyle = 'rgba(28,35,64,.55)'; for (j = 1; j < meta; j++) g.fillRect(x + bw * j / meta - 1.5, by, 3, bh); }
    });
    this.ctx.globalAlpha = this.tapaGente(juego, HUD.px, HUD.pw) ? 0.42 : 1;
    this.estampa(q, HUD.px - 15 + q.w / 2, HUD.y - 15 + q.h / 2, 0, esc);
    this.ctx.globalAlpha = 1;

    // Reloj
    var seg = Math.ceil(sim.tiempo - 1e-6), rojo = this.fase !== 'cuenta' && seg <= K.ULTIMO_TRAMO, txt = Math.floor(seg / 60) + ':' + (seg % 60 < 10 ? '0' : '') + seg % 60;
    q = this.panel('reloj', txt + rojo, HUD.rw + 30, HUD.h + 52, function (g) {
      placa(g, 15, 15, HUD.rw, HUD.h + 10, rojo ? ROJO : BLANCO);
      var an = 63, x = 15 + HUD.rw / 2 - (an * 3 + 28) / 2, j, c;
      for (j = 0; j < txt.length; j++) { c = txt.charAt(j); i = c === ':' ? 28 : an; numero(g, c, x + i / 2, 15 + HUD.h / 2 + 5, 110, rojo ? BLANCO : TINTA, 'center'); x += i; }
    });
    k = rojo && !sim.fin ? 1 - (Math.ceil(sim.tiempo) - sim.tiempo) : 0;
    esc = 1 + (k > 0.7 ? (k - 0.7) / 0.3 * (seg <= 10 ? 0.16 : 0.08) : 0);
    this.ctx.globalAlpha = this.tapaGente(juego, HUD.rx, HUD.rw) ? 0.42 : 1;
    this.estampa(q, HUD.rx - 15 + q.w / 2, HUD.y - 15 + q.h / 2, 0, esc);
    this.ctx.globalAlpha = 1;

    // Libres y presas
    var libres = sim.cucas.length - presas;
    k = lim(this.golpePresas / 0.3, 0, 1); esc = 1 + Math.sin(k * Math.PI) * 0.1;
    q = this.panel('cucas', libres + '|' + presas, HUD.cw + 30, HUD.h + 40, function (g) {
      placa(g, 15, 15, HUD.cw, HUD.h, BLANCO);
      var cy = 15 + HUD.h / 2;
      CL.Arte.icono(g, 'cuca', 15 + 54, cy, 82); numero(g, String(libres), 15 + 101, cy, 92, TINTA);
      g.fillStyle = '#d9d2c3'; g.fillRect(15 + HUD.cw / 2 - 2, 15 + 16, 4, HUD.h - 32);
      CL.Arte.icono(g, 'preso', 15 + HUD.cw / 2 + 54, cy, 82); numero(g, String(presas), 15 + HUD.cw / 2 + 101, cy, 92, presas ? ROJO : '#a7a69f');
    });
    this.ctx.globalAlpha = this.tapaGente(juego, HUD.cx, HUD.cw) ? 0.42 : 1;
    this.estampa(q, HUD.cx - 15 + q.w / 2, HUD.y - 15 + q.h / 2, 0, esc);
    this.ctx.globalAlpha = 1;
    g.globalAlpha = 1;
  };

  // ---------- Cuenta regresiva ----------
  // Acomoda una sola vez los señaladores: cada uno busca el lugar con menos cosas encima.
  Render.prototype.armarGuias = function (juego, sim) {
    var puestos = [], r = [], self = this;
    var gente = sim.gente.map(function (e) { return { e: e, x: V.X + e.x * T, y: V.Y + e.y * T }; });
    var cifra = { x: W / 2, y: V.Y + 9 * T, w: 420, h: 420 };
    function choca(a, x, y, w, h) {
      var ox = Math.min(a.x + a.w / 2, x + w / 2) - Math.max(a.x - a.w / 2, x - w / 2), oy = Math.min(a.y + a.h / 2, y + h / 2) - Math.max(a.y - a.h / 2, y - h / 2);
      return ox > 0 && oy > 0 ? ox * oy : 0;
    }
    gente.forEach(function (p) {
      var jug = juego.porId(p.e.id) || p.e, q = self.rotulo(jug, p.e.rol === 'leon', 42), mejor = null, mc = 1e12;
      [130, 150, 175, 210, 260].forEach(function (d) {
        for (var i = 0; i < 16; i++) {
          var a = i / 16 * PI2 - Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a);
          // Distancia al borde del rótulo, así los de costado no pisan al bicho.
          var x = p.x + ux * (d + Math.abs(ux) * (q.w / 2 - 10)), y = p.y + uy * d, c = d * 6 + (i % 4 ? 160 : 0) + (i === 0 ? 0 : 90), k;
          if (x - q.w / 2 < MARGEN || x + q.w / 2 > W - MARGEN || y < 175 || y > H - MARGEN - 24) continue;
          for (k = 0; k < puestos.length; k++) c += choca(puestos[k], x, y, q.w + 8, 58) * 3;
          for (k = 0; k < gente.length; k++) if (gente[k] !== p) c += choca({ x: gente[k].x, y: gente[k].y, w: 76, h: 76 }, x, y, q.w, 52) * 1.6;
          c += choca(cifra, x, y, q.w, 52);
          // Que la flecha no pase por arriba de otro bicho
          for (k = 0; k < gente.length; k++) if (gente[k] !== p) {
            var gx = gente[k].x - p.x, gy = gente[k].y - p.y, al = gx * ux + gy * uy;
            if (al > 55 && al < d + 20 && Math.abs(gx * uy - gy * ux) < 48) c += 6000;
          }
          var fx = p.x + ux * 66, fy = p.y + uy * 66;
          for (k = 0; k < puestos.length; k++) c += choca(puestos[k], fx, fy, 40, 40) * 3;
          if (c < mc) { mc = c; mejor = { x: x, y: y, a: a, d: d }; }
        }
      });
      mejor = mejor || { x: p.x, y: p.y - 100, a: -Math.PI / 2 };
      puestos.push({ x: mejor.x, y: mejor.y, w: q.w, h: 54 }, { x: p.x + Math.cos(mejor.a) * 66, y: p.y + Math.sin(mejor.a) * 66, w: 44, h: 44 });
      r.push({ p: p, x: mejor.x, y: mejor.y, a: mejor.a, lejos: mejor.d > 150, jug: jug, leon: p.e.rol === 'leon' });
    });
    return r;
  };
  Render.prototype.cifra = function (n) {
    return this.sello('K' + n, 460, 520, function (g) {
      g.font = '440px ' + FUENTE; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 58; g.strokeStyle = TINTA; g.strokeText(String(n), 0, 12); g.lineWidth = 34; g.strokeStyle = DORADO; g.strokeText(String(n), 0, 12);
      g.lineWidth = 12; g.strokeStyle = BLANCO; g.strokeText(String(n), 0, 12); g.fillStyle = ROJO; g.fillText(String(n), 0, 12);
    });
  };
  Render.prototype.cuenta = function (juego, sim) {
    var g = this.ctx, i, q, u, d, color;
    if (!this.guias) this.guias = this.armarGuias(juego, sim);
    for (i = 0; i < this.guias.length; i++) {
      u = this.guias[i]; color = u.leon ? DORADO : u.jug.color; d = 62 + Math.abs(Math.sin(this.t * 5 + i * 0.7)) * 14;
      this.plano(); g.beginPath(); g.arc(u.p.x, u.p.y, 57 + Math.sin(this.t * 5) * 2, 0, PI2);
      g.lineWidth = 10; g.strokeStyle = TINTA; g.stroke(); g.lineWidth = 5; g.strokeStyle = color; g.stroke();
      if (u.lejos) {                                 // rótulo corrido: un hilo lo ata a su bicho
        g.beginPath(); g.moveTo(u.x, u.y); g.lineTo(u.p.x + Math.cos(u.a) * 100, u.p.y + Math.sin(u.a) * 100);
        g.lineCap = 'round'; g.lineWidth = 14; g.strokeStyle = TINTA; g.stroke(); g.lineWidth = 7; g.strokeStyle = color; g.stroke();
      }
      q = this.sello('F' + color, 96, 76, function (g) { g.translate(38, 0); dibujaFlecha(g, color, 40); });
      this.pon(u.p.x + Math.cos(u.a) * d, u.p.y + Math.sin(u.a) * d, u.a + Math.PI, 0.72, 0.72); g.drawImage(q.c, -86, -38, q.w, q.h);
    }
    for (i = 0; i < this.guias.length; i++) { u = this.guias[i]; this.pega(this.rotulo(u.jug, u.leon, 42), u.x, u.y); }
    if (juego.cuenta !== this.cuentaVis) { this.cuentaVis = juego.cuenta; this.cuentaT = 0; }
    this.cuentaT += this.dt;
    if (juego.cuenta > 0) {
      q = this.cifra(juego.cuenta);
      var k = this.cuentaT; g.globalAlpha = k > 0.8 ? lim((1 - k) / 0.2, 0, 1) : 1;
      this.estampa(q, W / 2, V.Y + 9 * T, 0, k < 0.2 ? mezcla(1.8, 1, suave(k / 0.2)) : 1 - (k - 0.2) * 0.1); g.globalAlpha = 1;
    }
  };

  // =====================================================================
  // Fiesta final y sala: bichos caminando por la franja de abajo
  Render.prototype.festejo = function (juego) {
    var g = this.ctx, sim = juego.sim, gana = (juego.fin || sim.fin || {}).gana, l = gana === 'leones' ? sim.leones : sim.cucas, i, e, j, x, y, paso = Math.min(250, 1640 / l.length);
    if (Math.random() < this.dt * this.cant(26)) this.nueva(PAPEL, az(0, W), -20, az(-40, 40), 120, 6, az(0.9, 1.5));
    for (i = 0; i < l.length; i++) {
      e = l[i]; j = juego.porId(e.id) || e; x = W / 2 + (i - (l.length - 1) / 2) * paso;
      var s = Math.abs(Math.sin(this.t * 5.2 + i * 0.9)); y = 968 - s * 34;
      this.plano(); g.globalAlpha = 0.35; g.fillStyle = TINTA; g.beginPath(); g.ellipse(x, 1012, 54 - s * 12, 13, 0, 0, PI2); g.fill(); g.globalAlpha = 1;
      this.pon(x, y, 0, 1, 1);
      if (e.rol === 'leon') CL.Arte.leon(g, 0, 0, 84, { ang: Math.PI / 2, paso: this.t * 2, quieta: false, fase: 'nada', brazo: 0, brazoAng: 0, t: this.t, escala: 1, contento: true, color: j.color });
      else CL.Arte.cuca(g, 0, 0, 84, { ang: -Math.PI / 2 + Math.sin(this.t * 5.2 + i) * 0.35, paso: this.t * 3, quieta: false, color: j.color, sigla: j.sigla, estado: 'libre', mareo: 0, inmune: 0, t: this.t, escala: 1, contenta: true });
      this.pega(this.rotulo(j, e.rol === 'leon', 30), x, 870 + (i % 2) * (l.length > 6 ? 34 : 0));
    }
    this.particulas(this.dt, false);
  };

  Render.prototype.sala = function (juego) {
    var g = this.ctx, clave = 'sala' + this.s, i, j, p, n, dt = this.dt;
    if (this.salaClave !== clave) { this.salaClave = clave; this.fondoSala = this.lienzo(W, H, pintarSala); this.reloj0 = 0; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.fondoSala.c, 0, 0);
    this.lamparitas();
    this.camX = this.camY = 0; this.temblor = 0;
    this.particulas(dt, true);
    if (juego.fase !== 'sala') return;
    var js = juego.jugadores; n = js.length; this.peat = this.peat || {};
    var o = this.fila || (this.fila = []); o.length = 0;
    for (i = 0; i < n; i++) {
      j = js[i]; p = this.peat[j.id];
      var ancho = (W - 220) / Math.max(n, 5), casa = W / 2 + (i - (n - 1) / 2) * ancho;
      if (!p) {
        p = this.peat[j.id] = { x: casa < W / 2 ? -90 : W + 90, ang: 0, meta: casa, espera: 0, paso: 0, op: {} };
        p.ang = p.x < 0 ? 0 : Math.PI;
      }
      p.y = PISO_Y + (i % 2 ? 5 : -5); p.alto = n > 6 && i % 2 ? 32 : 0;
      if (Math.abs(p.meta - casa) > ancho * 0.45) p.meta = casa;
      var dx = p.meta - p.x, lejos = Math.abs(dx), v = lejos > ancho * 1.2 ? 330 : 120, anda = lejos > 4;
      if (anda) { p.x += (dx > 0 ? 1 : -1) * Math.min(lejos, v * dt); p.paso += v * dt / 84; p.espera = az(0.5, 2.4); }
      else if ((p.espera -= dt) < 0) p.meta = casa + az(-0.5, 0.5) * Math.max(12, ancho - (n > 6 ? 128 : 190));
      var quiere = anda ? (dx > 0 ? 0 : Math.PI) : (Math.cos(p.ang) >= 0 ? -0.12 : Math.PI + 0.12);
      p.ang += CL.difAng(quiere, p.ang) * Math.min(1, dt * 9);
      p.j = j; p.anda = anda; o.push(p);
    }
    o.sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < n; i++) {
      p = o[i]; j = p.j; var op = p.op;
      op.ang = p.ang; op.paso = p.paso; op.quieta = !p.anda; op.color = j.color; op.sigla = j.sigla; op.estado = 'libre'; op.mareo = 0; op.inmune = 0; op.t = this.t; op.escala = 1; op.contenta = false;
      g.globalAlpha = j.con === false ? 0.45 : 1;
      this.pon(p.x, p.y, 0, 1, 1); CL.Arte.cuca(g, 0, 0, n > 6 ? 58 : 76, op); g.globalAlpha = 1;
    }
    for (i = 0; i < n; i++) { p = o[i]; this.pega(this.rotulo(p.j, false, 32), p.x, (n > 6 ? 941 : 921) - p.alto); }
  };
  Render.prototype.lamparitas = function () {
    var g = this.ctx, i, b;
    if (!this.sLuz || this.sLuz.s !== this.s) {
      this.sLuz = this.lienzo(90, 90, function (g) {
        var r = g.createRadialGradient(45, 45, 6, 45, 45, 44); r.addColorStop(0, 'rgba(255,226,140,.75)'); r.addColorStop(1, 'rgba(255,226,140,0)');
        g.fillStyle = r; g.fillRect(0, 0, 90, 90);
      }); this.sLuz.s = this.s;
    }
    for (i = 0; i < LUCES.length; i++) { b = LUCES[i]; g.globalAlpha = 0.55 + 0.45 * Math.sin(this.t * 2 + i * 1.9); this.pega(this.sLuz, b[0], b[1]); }
    g.globalAlpha = 1;
  };

  // ---------- Escenografía de la sala ----------
  var LUCES = [];
  function cuelga(x0, y0, x1, y1, panza, k) { return [mezcla(x0, x1, k), mezcla(y0, y1, k) + Math.sin(k * Math.PI) * panza]; }
  function guirnalda(g, x0, y0, x1, y1, panza, n, tipo) {
    var i, p, q;
    g.beginPath(); for (i = 0; i <= 40; i++) { p = cuelga(x0, y0, x1, y1, panza, i / 40); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
    g.lineWidth = 5; g.strokeStyle = TINTA; g.stroke();
    var col = [ROJO, CELESTE, BLANCO, VERDE];
    for (i = 0; i < n; i++) {
      p = cuelga(x0, y0, x1, y1, panza, (i + 0.5) / n);
      if (tipo === 'luz') {
        g.beginPath(); g.arc(p[0], p[1] + 15, 10, 0, PI2); g.fillStyle = '#ffe9a8'; g.fill(); g.lineWidth = 4; g.strokeStyle = TINTA; g.stroke();
        g.fillStyle = TINTA; g.fillRect(p[0] - 5, p[1] - 1, 10, 8); LUCES.push([p[0], p[1] + 15]); continue;
      }
      q = cuelga(x0, y0, x1, y1, panza, (i + 0.52) / n);
      g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]));
      var a = (Math.abs(x1 - x0) / n) * 0.42;
      g.beginPath(); g.moveTo(-a, 0); g.lineTo(a, 0); g.lineTo(a * 0.85, 40); g.lineTo(0, 58); g.lineTo(-a * 0.85, 40); g.closePath();
      g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = TINTA; g.stroke(); g.fillStyle = col[i % 4]; g.fill();
      pincel(g, espiral(0, 24, a * 0.42, 0, 1.1, 1), a * 0.2, i % 4 === 2 ? ROJO : BLANCO, 1);
      g.restore();
    }
  }
  function ventana(g, x, y, w, h, luz) {
    g.fillStyle = luz ? '#ffd98a' : '#35487f'; g.fillRect(x, y, w, h); g.lineWidth = 6; g.strokeStyle = TINTA; g.strokeRect(x, y, w, h);
    g.lineWidth = 4; g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.moveTo(x, y + h * 0.35); g.lineTo(x + w, y + h * 0.35); g.stroke();
    g.fillStyle = BLANCO; g.fillRect(x - 8, y - 14, w + 16, 11); g.strokeRect(x - 8, y - 14, w + 16, 11);
  }
  function balcon(g, x, y, w) {
    var i; g.lineWidth = 4; g.strokeStyle = TINTA;
    g.fillStyle = '#e9e1d0'; g.fillRect(x - 6, y + 38, w + 12, 10); g.strokeRect(x - 6, y + 38, w + 12, 10);
    for (i = 0; i <= w; i += 13) { g.beginPath(); g.moveTo(x + i, y); g.lineTo(x + i, y + 38); g.stroke(); }
    g.lineWidth = 7; g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + w + 4, y); g.stroke();
  }
  function casa(g, x, w, alto, pared, sombra, letrero, tono, puerta) {
    var base = 846, y = base - alto, i;
    g.fillStyle = pared; g.fillRect(x, y, w, alto); g.fillStyle = sombra; g.fillRect(x, base - 26, w, 26);
    g.lineWidth = 8; g.strokeStyle = TINTA; g.strokeRect(x, y, w, alto);
    g.fillStyle = sombra; g.fillRect(x - 10, y - 20, w + 20, 26); g.strokeRect(x - 10, y - 20, w + 20, 26);
    for (i = x + 14; i < x + w - 10; i += 30) { g.beginPath(); g.arc(i, y + 6, 8, 0, Math.PI); g.fillStyle = BLANCO; g.fill(); g.lineWidth = 3; g.stroke(); }
    var n = Math.max(2, Math.floor(w / 130)), paso = w / n;
    for (i = 0; i < n; i++) { var vx = x + paso * (i + 0.5) - 32; ventana(g, vx, y + 66, 64, 108, (i * 7 + x) % 3 !== 0); balcon(g, vx - 10, y + 142, 84); }
    // Local de planta baja, con toldo a rayas
    var ly = base - 190; g.fillStyle = '#ffd98a'; g.fillRect(x + 26, ly + 60, w - 52, 116); g.lineWidth = 6; g.strokeStyle = TINTA; g.strokeRect(x + 26, ly + 60, w - 52, 116);
    g.fillStyle = tono; g.fillRect(x + w * puerta, ly + 66, 74, 124); g.strokeRect(x + w * puerta, ly + 66, 74, 124);
    g.fillStyle = '#ffeebf'; g.fillRect(x + w * puerta + 12, ly + 80, 50, 46); g.lineWidth = 4; g.strokeRect(x + w * puerta + 12, ly + 80, 50, 46);
    for (i = 0; i < 9; i++) {
      var tw = (w - 24) / 9, tx = x + 12 + i * tw; g.beginPath(); g.moveTo(tx, ly + 32); g.lineTo(tx + tw, ly + 32); g.lineTo(tx + tw, ly + 66); g.arc(tx + tw / 2, ly + 66, tw / 2, 0, Math.PI); g.closePath();
      g.fillStyle = i % 2 ? BLANCO : tono; g.fill(); g.lineWidth = 4; g.stroke();
    }
    if (CL.Arte && CL.Arte.cinta) CL.Arte.cinta(g, letrero, x + w / 2, ly + 10, w * 0.8, 58, { fondo: tono, texto: BLANCO });
  }
  function farol(g, x) {
    g.fillStyle = TINTA; g.fillRect(x - 9, 470, 18, 400); g.fillStyle = '#3c5a8f'; g.fillRect(x - 4, 474, 8, 392);
    g.fillStyle = TINTA; g.fillRect(x - 24, 838, 48, 36);
    voluta(g, x + 27, 520, 22, Math.PI, 1.2, 1, 9, '#3c5a8f'); voluta(g, x - 27, 520, 22, 0, 1.2, -1, 9, '#3c5a8f');
    g.beginPath(); g.moveTo(x - 24, 386); g.lineTo(x + 24, 386); g.lineTo(x + 17, 466); g.lineTo(x - 17, 466); g.closePath();
    g.fillStyle = '#ffe9a8'; g.fill(); g.lineWidth = 7; g.strokeStyle = TINTA; g.stroke();
    g.beginPath(); g.moveTo(x - 34, 388); g.lineTo(x, 346); g.lineTo(x + 34, 388); g.closePath(); g.fillStyle = '#3c5a8f'; g.fill(); g.stroke(); LUCES.push([x, 428]);
  }
  function pintarSala(g) {
    var i, j; LUCES.length = 0;
    g.fillStyle = NOCHE; g.fillRect(0, 0, W, H); g.fillStyle = '#2b4486'; g.fillRect(0, 330, W, 520);
    var az2 = CL.azar(7);
    g.fillStyle = CLARO; for (i = 0; i < 70; i++) { g.beginPath(); g.arc(az2() * W, az2() * 330, 1 + az2() * 2.2, 0, PI2); g.fill(); }
    g.fillStyle = '#1f3062';       // ciudad lejana con el Obelisco
    for (i = 0; i < 26; i++) { var h = 120 + az2() * 170; g.fillRect(i * 76 - 10, 600 - h, 66 + az2() * 20, h + 200); }
    g.beginPath(); g.moveTo(932, 700); g.lineTo(942, 190); g.lineTo(960, 158); g.lineTo(978, 190); g.lineTo(988, 700); g.closePath(); g.fill();
    casa(g, 24, 372, 520, '#5fb0d6', '#3f86ad', 'BAR LA ROSCA', ROJO, 0.66);
    casa(g, 404, 330, 432, '#d98a63', '#ad6242', 'CHORIPÁN', '#2f8f5b', 0.1);
    casa(g, 742, 436, 380, '#8fbf7a', '#64935a', 'UNIDAD BÁSICA', '#2b6fb3', 0.42);
    casa(g, 1186, 330, 446, '#c96f86', '#9c4a63', 'KIOSCO', '#2b6fb3', 0.66);
    casa(g, 1524, 372, 520, '#7fa6d8', '#567db0', 'ESCRIBANÍA', ROJO, 0.1);
    // Vereda de vainillas, vista desde arriba como el tablero
    g.fillStyle = '#d9d2c3'; g.fillRect(0, 846, W, 234); g.fillStyle = '#b9b09d'; g.fillRect(0, 846, W, 14); g.fillStyle = TINTA; g.fillRect(0, 842, W, 6);
    g.lineWidth = 2.5; g.strokeStyle = '#bdb4a2';
    for (i = 0; i < 33; i++) for (j = 0; j < 3; j++) {
      var x = i * 60, y = 864 + j * 60; g.strokeRect(x, y, 60, 60); g.beginPath();
      for (var k = 1; k < 5; k++) if ((i + j) % 2) { g.moveTo(x + k * 12, y + 8); g.lineTo(x + k * 12, y + 52); } else { g.moveTo(x + 8, y + k * 12); g.lineTo(x + 52, y + k * 12); }
      g.stroke();
    }
    g.fillStyle = '#efe8da'; g.fillRect(0, 1044, W, 12); g.fillStyle = TINTA; g.fillRect(0, 1056, W, 5); g.fillStyle = '#6d7488'; g.fillRect(0, 1061, W, 20);
    farol(g, 72); farol(g, W - 72);
    guirnalda(g, -20, 60, 660, 40, 110, 13, 'luz'); guirnalda(g, 660, 40, 1260, 40, 90, 12, 'luz'); guirnalda(g, 1260, 40, 1940, 60, 110, 13, 'luz');
    guirnalda(g, -20, 150, 980, 10, 120, 15); guirnalda(g, 940, 10, 1940, 150, 120, 15);
  }

  CL.Render = Render;
})(window);
