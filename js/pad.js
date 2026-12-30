/* El celular: entrar, sala, joystick y resultado. La red la maneja CL.Net.Pad. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  var K = CL.CFG, doc = root.document, nav = root.navigator;
  var TINTA = '#1c2340', CREMA = '#fffaf0', DORADO = '#f6b40e', DORADO_OSC = '#c47f00', ROJO = '#d7263d', CELESTE = '#74c7ec';
  var FUENTE = '"Lilita One", "Arial Black", sans-serif';
  var COLOR_SIN = '#8a5a34';              // cuca sin color asignado todavía
  var HORIZONTALES = { roles: 1, mando: 1, fin: 1 };

  // ---------- Utilidades ----------
  function ahora() { return root.performance.now(); }
  function lee(alm, k) { try { return root[alm].getItem(k) || ''; } catch (e) { return ''; } }
  function guarda(alm, k, v) { try { root[alm].setItem(k, v); } catch (e) {} }

  // n('div.a.b', {atributos u 'onclick'}, hijos). Los textos van SIEMPRE como texto.
  function n(def, at, hijos) {
    var p = def.split('.'), e = doc.createElement(p[0]), k;
    if (p.length > 1) e.className = p.slice(1).join(' ');
    if (at) for (k in at) {
      if (typeof at[k] === 'function') e[k] = at[k];
      else if (k === 'texto') e.textContent = at[k];
      else e.setAttribute(k, at[k]);
    }
    if (hijos) hijos.forEach(function (h) { if (h) e.appendChild(typeof h === 'string' ? doc.createTextNode(h) : h); });
    return e;
  }
  function vaciar(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function texto(e, t) { t = String(t); if (e._t !== t) { e._t = t; e.textContent = t; } }
  function clase(e, c, si) { if (!!si !== e.classList.contains(c)) { if (si) e.classList.add(c); else e.classList.remove(c); } }
  function juntar(a) { return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]; }
  function reloj(s) { s = Math.max(0, Math.ceil(s)); var r = s % 60; return Math.floor(s / 60) + ':' + (r < 10 ? '0' : '') + r; }
  function plural(c, uno, muchos) { return c + ' ' + (c === 1 ? uno : muchos); }
  function limpiarNombre(s) { return String(s || '').replace(/\s+/g, ' ').replace(/^ /, '').slice(0, 12); }

  function lienzo(w, h) {
    var c = doc.createElement('canvas'), d = Math.min(3, root.devicePixelRatio || 1);
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    c.style.width = w + 'px'; c.style.height = h + 'px';
    c._w = w; c._h = h; c._d = d;
    return c;
  }
  function limpio(c) {
    var x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(c._d, 0, 0, c._d, 0, 0);
    return x;
  }

  function id() {
    var forzado = CL.param('pid');
    if (forzado) return forzado;
    var p = lee('sessionStorage', 'cl-pid') || lee('localStorage', 'cl-pid');
    if (!p) { p = 'p'; for (var i = 0; i < 12; i++) p += Math.floor(Math.random() * 36).toString(36); }
    guarda('sessionStorage', 'cl-pid', p); guarda('localStorage', 'cl-pid', p);
    return p;
  }

  // ---------- Fileteado ----------
  // Adorno de CL.Arte como imagen de CSS. apagado = en tonos del fondo, para que apenas se insinúe.
  function adornoUrl(nombre, w, h, tam, espejo, apagado) {
    var c = doc.createElement('canvas'), x = c.getContext('2d'), ex = espejo.indexOf('x') >= 0, ey = espejo.indexOf('y') >= 0;
    c.width = w; c.height = h;
    if (!CL.Arte || !CL.Arte.adorno) return 'none';
    var op = { espejo: espejo }; if (apagado) op.color = op.hojas = op.flor = '#4a63a8';
    if (nombre === 'esquina') CL.Arte.adorno(x, nombre, ex ? w - tam * 0.07 : tam * 0.07, ey ? h - tam * 0.07 : tam * 0.07, tam, op);
    else CL.Arte.adorno(x, nombre, w / 2, h / 2, tam, op);
    if (apagado) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(34,53,107,.72)'; x.fillRect(0, 0, w, h); }
    return 'url(' + c.toDataURL() + ')';
  }

  // Letras de cartel: dos tonos, filete y volumen. partes: [[texto, estilo, escala]]. Devuelve un canvas de alto fijo.
  var LETRAS = { cielo: ['#e4f5fd', '#4ea8da', '#22356b'], oro: ['#ffd75a', '#dc8c00', '#96142a'], papel: ['#fffaf0', '#d9d2c3', '#22356b'] };
  function letrero(partes, tam, max) {
    var m = doc.createElement('canvas').getContext('2d'), total = 0, c, x, g = tam * 0.17;
    partes.forEach(function (p) { p[3] = tam * (p[2] || 1); m.font = p[3] + 'px ' + FUENTE; p[4] = m.measureText(p[0]).width; total += p[4]; });
    total += (partes.length - 1) * tam * 0.24;
    if (max && total + g * 2.4 > max) return letrero(partes.map(function (p) { return p.slice(0, 3); }), tam * max / (total + g * 2.4) * 0.995, 0);
    c = lienzo(Math.ceil(total + g * 2.4), Math.ceil(tam * 1.5)); x = limpio(c);
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', partes.map(function (p) { return p[0]; }).join(' '));
    x.lineJoin = 'round'; x.textBaseline = 'alphabetic';
    function pasada(f) { var px = g * 1.1; partes.forEach(function (p) { x.font = p[3] + 'px ' + FUENTE; f(p, px, tam * 1.08 - (tam - p[3]) * 0.3, p[3] / tam, LETRAS[p[1]]); px += p[4] + tam * 0.24; }); }
    function trazo(w, col, dy) { return function (p, px, py, k, l) { x.lineWidth = tam * w * k; x.strokeStyle = col || l[2]; x.strokeText(p[0], px, py + tam * dy); }; }
    pasada(trazo(0.34, TINTA, 0.1)); pasada(trazo(0.27, '', 0.07)); pasada(trazo(0.34, TINTA, 0)); pasada(trazo(0.25, CREMA, 0)); pasada(trazo(0.17, TINTA, 0));
    pasada(function (p, px, py, k, l) {
      x.fillStyle = l[0]; x.fillText(p[0], px, py);
      x.save(); x.beginPath(); x.rect(px - 9, py - p[3] * 0.33, p[4] + 18, p[3]); x.clip(); x.fillStyle = l[1]; x.fillText(p[0], px, py); x.restore();
    });
    return c;
  }

  // Zarpa de goma del botón.
  function zarpa(x, cx, cy, r, luz) {
    var d = [[-0.62, -0.16, 0.24, -0.5], [-0.24, -0.52, 0.27, -0.18], [0.24, -0.52, 0.27, 0.18], [0.62, -0.16, 0.24, 0.5]];
    x.save(); x.translate(cx, cy); x.scale(r, r); x.lineJoin = 'round';
    function almohada(grosor, color) {
      x.fillStyle = x.strokeStyle = color; x.lineWidth = grosor;
      x.beginPath(); x.moveTo(0, -0.1); x.bezierCurveTo(0.3, -0.1, 0.56, 0.24, 0.52, 0.5); x.bezierCurveTo(0.48, 0.78, 0.2, 0.66, 0, 0.66);
      x.bezierCurveTo(-0.2, 0.66, -0.48, 0.78, -0.52, 0.5); x.bezierCurveTo(-0.56, 0.24, -0.3, -0.1, 0, -0.1); x.closePath(); x.fill();
      if (grosor) x.stroke();
      d.forEach(function (q) {
        x.save(); x.translate(q[0], q[1]); x.rotate(q[3]); x.scale(1, 1.3); x.beginPath(); x.arc(0, 0, q[2], 0, 7); x.restore(); x.fill(); if (grosor) x.stroke();
      });
    }
    d.forEach(function (q) {   // garras
      x.save(); x.translate(q[0], q[1]); x.rotate(q[3]);
      x.fillStyle = CREMA; x.strokeStyle = TINTA; x.lineWidth = 0.075;
      x.beginPath(); x.moveTo(-0.13, -0.24); x.quadraticCurveTo(-0.05, -0.5, 0.05, -0.6); x.quadraticCurveTo(0.14, -0.42, 0.13, -0.24); x.closePath(); x.fill(); x.stroke();
      x.restore();
    });
    almohada(0.15, TINTA); almohada(0, luz);
    x.fillStyle = 'rgba(255,255,255,.5)';
    d.concat([[-0.12, 0.2, 0.3, -0.5]]).forEach(function (q) { x.beginPath(); x.arc(q[0] - 0.06, q[1] - 0.1, q[2] * 0.26, 0, 7); x.fill(); });
    x.restore();
  }

  // ---------- Aplicación ----------
  function App(el, codigo) {
    this.el = el;
    this.codigo = String(codigo || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (this.codigo.length < 4) this.codigo = '';
    this.pid = id();
    this.nombre = limpiarNombre(lee('localStorage', 'cl-nombre'));
    this.sigla = lee('localStorage', 'cl-sigla');
    if (CL.SIGLAS.indexOf(this.sigla) < 0) this.sigla = CL.SIGLAS[Math.floor(Math.random() * CL.SIGLAS.length)];
    this.color = ''; this.yo = ''; this.delegado = false;
    this.entro = !!this.codigo && !!this.nombre && lee('localStorage', 'cl-entro') === this.codigo;   // vuelve a su personaje
    this.editando = false; this.lleno = false; this.reemplazado = false; this.leFalta = null;
    this.sala = null; this.fase = null; this.e = null; this.eT = 0;
    this.red = 'conectando'; this.redDesde = ahora(); this.hubo = false;
    this.vista = ''; this.partes = {}; this.dibujos = [];
    this.stick = null; this.dedoBoton = null; this.cdFin = 0; this.cdTocado = 0; this.vibraHasta = 0; this.proxPulso = 0;
    this.teclas = {};
  }
  var P = App.prototype;

  P.iniciar = function () {
    var self = this;
    this.prepararPagina();
    vaciar(this.el);
    this.base = n('div.pad');
    this.hoja = n('div.pad-hoja');
    this.cuerpo = n('div.pad-cuerpo');
    this.sonda = n('div.pad-sonda');
    this.borde = n('div.pad-borde');
    this.capaRed = n('div.pad-red');
    this.chip = n('div.pad-chip', null, [this.chipPunto = n('i'), this.chipTxt = n('span', { texto: '' })]);
    [this.sonda, this.cuerpo, this.borde, this.capaRed, this.chip].forEach(function (h) { self.hoja.appendChild(h); });
    this.base.appendChild(this.hoja); this.el.appendChild(this.base);
    this.adornos();
    this.escucharDedos(); this.escucharTeclas();
    this.medir(); this.pintar();
    var medir = function () { self.medir(); };
    root.addEventListener('resize', medir);
    root.addEventListener('orientationchange', function () { medir(); setTimeout(medir, 120); setTimeout(medir, 450); });
    if (root.visualViewport) root.visualViewport.addEventListener('resize', medir);
    doc.addEventListener('visibilitychange', function () {
      if (doc.visibilityState === 'hidden') self.soltarTodo(); else { self.despierto(); medir(); if (self.pad) self.saludar(); }
    });
    root.addEventListener('blur', function () { self.soltarTodo(); });
    // El primer toque sirve para el audio, la pantalla completa y que no se apague.
    ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (ev) { doc.addEventListener(ev, function () { self.gesto(); }, true); });
    // El gesto de "atrás" en medio de la partida no te saca del juego.
    root.addEventListener('popstate', function () { if (HORIZONTALES[self.vista]) self.taparAtras(); });
    root.requestAnimationFrame(function cuadro() { root.requestAnimationFrame(cuadro); self.cuadro(ahora()); });
    setInterval(function () { self.latido(); }, 200);
    if (doc.fonts && doc.fonts.load && !doc.fonts.check('40px "Lilita One"')) doc.fonts.load('40px "Lilita One"').then(function () { self.pintar(true); }).catch(function () {});
    if (this.codigo) this.conectar();
  };

  P.prepararPagina = function () {
    var m = doc.querySelector('meta[name=viewport]');
    if (!m) { m = n('meta', { name: 'viewport' }); doc.head.appendChild(m); }
    m.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    this.meta = doc.querySelector('meta[name=theme-color]');
    if (!this.meta) { this.meta = n('meta', { name: 'theme-color' }); doc.head.appendChild(this.meta); }
    doc.documentElement.classList.add('pad-pagina');
    function no(e) { if (e.cancelable !== false) e.preventDefault(); }
    ['contextmenu', 'gesturestart', 'gesturechange', 'dblclick', 'dragstart'].forEach(function (ev) { doc.addEventListener(ev, no, { passive: false }); });
    doc.addEventListener('selectstart', function (e) { if (!e.target || e.target.tagName !== 'INPUT') no(e); });
    doc.addEventListener('touchmove', function (e) { if (e.touches.length > 1) no(e); }, { passive: false });
  };

  // Los adornos se dibujan una sola vez y quedan como variables de CSS.
  P.adornos = function () {
    var est = this.base.style, i, l = ['ai', 'ad', 'bi', 'bd'], esp = ['', 'x', 'y', 'xy'];
    for (i = 0; i < 4; i++) {
      est.setProperty('--esq-' + l[i], adornoUrl('esquina', 220, 220, 152, esp[i]));
      est.setProperty('--som-' + l[i], adornoUrl('esquina', 560, 560, 390, esp[i], true));
    }
    est.setProperty('--remate', adornoUrl('centro', 480, 250, 380, ''));
  };

  // ---------- Medidas y giro ----------
  P.medir = function () {
    var W = root.innerWidth, H = root.innerHeight, hz = !!HORIZONTALES[this.vista], giro = hz && H > W;
    if (W === this.W && H === this.H && this.medida === this.vista) return;
    this.medida = this.vista;
    this.W = W; this.H = H; this.hz = hz; this.giro = giro;
    this.ancho = giro ? H : W; this.alto = giro ? W : H;
    var s = this.hoja.style;
    s.width = this.ancho + 'px'; s.height = this.alto + 'px';
    s.transform = giro ? 'translate(' + W + 'px,0) rotate(90deg)' : 'none';
    // Lo que se comen el notch y la barra de inicio, según cómo está la hoja.
    clase(this.hoja, 'girada', giro);
    var e = root.getComputedStyle(this.sonda), px = function (k) { return parseFloat(e['padding' + k]) || 0; };
    var utilA = this.ancho - px('Left') - px('Right'), utilH = this.alto - px('Top') - px('Bottom');
    // Unidad de dibujo: horizontal pensada en 84×39, vertical en 39 de ancho.
    // (el alto máximo visto, así el teclado no achica todo).
    if (this.altoDe !== W) { this.altoDe = W; this.altoMax = 0; }
    this.altoMax = Math.max(this.altoMax, H);
    var an = Math.min(this.ancho, 460), ap = !hz && W > H && W > 540;
    if (ap) this.u = Math.max(5.6, Math.min(W / 76, H / 39, 11.8));
    else this.u = hz ? Math.min(utilA / 84, utilH / 38) : (this.vista === 'sala' ? an / 39 : Math.max(an / 47, Math.min(an / 39, this.altoMax / 65)));
    this.base.style.setProperty('--u', this.u.toFixed(3) + 'px');
    clase(this.hoja, 'horizontal', hz);
    clase(this.hoja, 'apaisada', ap); clase(this.hoja, 'alta', hz && utilH / this.u > 43);
    this.soltarTodo();
    if (this.alMedir) this.alMedir();
    else if (this.tituloU && Math.abs(this.tituloU - this.u) > 0.4) { var t = this.cuerpo.querySelector('.pad-titulo'); if (t) t.parentNode.replaceChild(titulo(), t); }
  };
  // Coordenadas del toque → coordenadas de la hoja tal como la ve quien juega.
  P.aHoja = function (x, y) { return this.giro ? { x: y, y: this.W - x } : { x: x, y: y }; };

  // ---------- Red ----------
  P.conectar = function () {
    var self = this;
    var f = []; try { f = CL.Net.faltantes(); } catch (e) {}
    if (f.length) { this.leFalta = f; this.pintar(); return; }
    var pad = this.pad = new CL.Net.Pad(this.codigo, this.pid);
    pad.on('conexion', function (e) {
      self.red = e; self.redDesde = ahora();
      if (e === 'lista') { self.hubo = true; self.saludar(); }
      else clearTimeout(self.reHola);
      self.pintar();
    });
    pad.on('mensaje', function (m) { if (m && m.k) self.mensaje(m); });
    pad.on('ping', function (ms, via) { self.ms = ms; self.via = via; self.pintarChip(); });
    pad.abrir();
  };
  P.saludar = function () {
    var self = this;
    clearTimeout(this.reHola);
    if (!this.entro || !this.pad || this.red !== 'lista') return;
    this.pad.enviar({ k: 'hola', pid: this.pid, nombre: this.nombre, sigla: this.sigla, v: K.VERSION });
    this.respondio = false;
    this.reHola = setTimeout(function () { if (!self.respondio) self.saludar(); }, 2500);
  };
  // Otra pestaña tomó el personaje: esta se calla para no pelearse por el lugar.
  P.apagarRed = function () {
    var p = this.pad; if (!p) return;
    p.cerrar();
    clearTimeout(this.reHola);
  };

  P.mensaje = function (m) {
    var self = this;
    if (m.k === 'vos') {
      this.respondio = true; this.lleno = false;
      this.yo = m.id; this.color = m.color || this.color; this.delegado = !!m.delegado;
      if (!this.editando) {
        if (m.nombre) this.nombre = m.nombre;
        if (m.sigla) this.sigla = m.sigla;
      }
      this.pintar();
    } else if (m.k === 'sala') {
      this.sala = m; this.pintar();
    } else if (m.k === 'fase') {
      var antes = this.fase && this.fase.fase;
      this.fase = m; this.faseT = ahora();
      if (m.fase !== antes) this.cambioFase(m.fase, antes);
      this.pintar();
    } else if (m.k === 'e') {
      this.e = m; this.eT = ahora(); this.corregirCooldown(m);
    } else if (m.k === 'av') this.aviso(m);
    else if (m.k === 'lleno') { this.respondio = true; this.lleno = true; this.pintar(); clearTimeout(this.reHola); this.reHola = setTimeout(function () { self.saludar(); }, 4000); }
    else if (m.k === 'reemplazado') { this.reemplazado = true; this.apagarRed(); this.pintar(); }
  };

  P.cambioFase = function (f, antes) {
    var enJuego = f === 'cuenta' || f === 'juego';
    if (this.pad) this.pad.ritmo = enJuego ? 1000 / K.INPUT_HZ : 500;
    if (f === 'roles' || f === 'cuenta') { this.e = null; this.cdFin = 0; }
    if (f !== 'sala') this.editando = false;
    if (f === 'roles') { this.vibrar([90, 60, 90], 200); this.sonar(this.fase.rol === 'leon' ? 'aviso' : 'entra', 0.6); }
    if (f === 'juego' && antes === 'cuenta') { this.vibrar([180], 200); }
    if (f === 'fin') {
      var g = this.gane();
      this.vibrar(g ? [60, 60, 60, 60, 220] : [350], 600);
      this.sonar(this.fase.gana === 'leones' ? 'ganan-leones' : 'ganan-cucas', 0.5);
    }
    if (!enJuego) this.soltarTodo();
    this.despierto();
  };

  // ---------- Qué se ve ----------
  P.cual = function () {
    if (this.leFalta) return 'nosirve';
    if (!this.codigo) return 'codigo';
    if (this.reemplazado) return 'reemplazado';
    if (!this.entro || this.editando) return 'entrada';
    if (this.lleno) return 'lleno';
    if (!this.fase || !this.yo) return 'conectando';
    var f = this.fase.fase;
    if (f === 'juego' || f === 'cuenta') return this.fase.rol ? 'mando' : 'espera';
    if (f === 'roles') return this.fase.rol ? 'roles' : 'espera';
    return f === 'fin' ? 'fin' : (f === 'espera' ? 'espera' : (this.sala ? 'sala' : 'conectando'));
  };
  P.pintar = function (forzar) {
    var v = this.cual(), clave = v + (HORIZONTALES[v] ? this.fase.rol : ''), nueva = clave !== this.clave;
    if (nueva || forzar) {
      this.vista = v; this.clave = clave; this.dibujos = []; this.alMedir = null; this.partes = {};
      if (doc.activeElement && doc.activeElement.blur && nueva) doc.activeElement.blur();
      vaciar(this.cuerpo); this.cuerpo.className = 'pad-cuerpo v-' + v; this.cuerpo.scrollTop = 0;
      this.medir();
      this['ver_' + v]();
      if (nueva) { this.orientacion(); if (HORIZONTALES[v]) this.taparAtras(); }
    }
    this.base.style.setProperty('--mio', this.color || COLOR_SIN);
    if (this['pone_' + v]) this['pone_' + v]();
    this.pintarRed(); this.pintarChip();
    var fondo = HORIZONTALES[v] ? (v === 'roles' && this.fase.rol === 'leon' ? DORADO : (this.color || COLOR_SIN)) : '#22356b';
    if (this.fondo !== fondo) { this.fondo = fondo; this.meta.setAttribute('content', fondo); this.base.style.backgroundColor = fondo; }
  };

  // ---------- Pantallas verticales ----------
  function boton(txt, cls, f, sub) {
    return n('button.pad-boton' + (cls ? '.' + cls : ''), { type: 'button', onclick: f }, [n('b', { texto: txt }), sub ? n('small', { texto: sub }) : null]);
  }
  function titulo() {
    var u = CL.PadApp.app.tituloU = CL.PadApp.app.u;
    return n('div.pad-titulo', null, [letrero([['CUCAS', 'cielo'], ['vs.', 'papel', 0.55], ['EL LEÓN', 'oro']], u * 5, u * 35)]);
  }
  P.cuca = function (x, cx, cy, T, op) {
    if (!CL.Arte || !CL.Arte.cuca) return;
    op.sigla = op.sigla || this.sigla; op.color = op.color || this.color || COLOR_SIN; op.estado = op.estado || 'libre';
    x.save(); CL.Arte.cuca(x, cx, cy, T, op); x.restore();
  };
  // Vidriera con la cuca caminando en el lugar.
  P.vidriera = function (alto, op) {
    var self = this, caja = n('div.pad-vidriera'), c = null;
    caja.style.height = 'calc(var(--u) * ' + alto + ')';
    this.dibujos.push(function (t) {
      var w = caja.clientWidth, h = caja.clientHeight;
      if (!w) return;
      if (!c || c._w !== w || c._h !== h) { if (c) caja.removeChild(c); c = lienzo(w, h); caja.appendChild(c); }
      var x = limpio(c), s = t / 1000, T = h * 0.6;
      // Baldosas que pasan: parece que camina.
      x.fillStyle = '#d9d2c3'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#c3baa7'; x.lineWidth = 2;
      var b = h / 2.5, corr = op && op.quieta ? 0 : (s * b * 1.1) % b, i;
      x.beginPath();
      for (i = -corr; i < w + b; i += b) { x.moveTo(i, 0); x.lineTo(i, h); }
      for (i = b * 0.25; i < h; i += b) { x.moveTo(0, i); x.lineTo(w, i); }
      x.stroke();
      self.cuca(x, w / 2, h * 0.52 + Math.sin(s * 2.1) * h * 0.03, T, { ang: Math.sin(s * 1.7) * 0.16, paso: s * 2.4, t: s, contenta: self.brinco > t, quieta: !!(op && op.quieta) });
    });
    return caja;
  };

  P.ver_codigo = function () {
    var self = this, caja, b, n1, n2;
    caja = n('input.pad-codigo', { type: 'text', maxlength: 4, autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Código de la sala', placeholder: 'ABCD', enterkeyhint: 'go' });
    function ir() {
      if (caja.value.length < 4) { sacudir(caja); caja.focus(); return; }
      self.boton(); self.codigo = caja.value;
      try { root.history.replaceState(null, '', self.enlace('sala=' + self.codigo)); } catch (e) {}
      self.entro = !!self.nombre && lee('localStorage', 'cl-entro') === self.codigo;
      self.conectar(); self.pintar();
    }
    caja.oninput = function () { caja.value = caja.value.toUpperCase().replace(/[^A-Z]/g, ''); clase(b, 'apagado', caja.value.length < 4); };
    caja.onkeydown = function (e) { if (e.keyCode === 13) ir(); };
    n1 = n('div.pad-col', null, [titulo(), this.vidriera(12)]);
    n2 = n('div.pad-col', null, [
      n('div.pad-placa', null, [n('label.pad-rotulo', { texto: 'Escribí el código que ves en la tele' }), caja, b = boton('JUGAR', 'apagado', ir)]),
      n('p.pad-nota', { texto: 'O apuntá la cámara al QR de la tele y entrás de una.' }),
      n('div.pad-o', { texto: '¿Esto es la tele o la compu?' }),
      boton('Usar este dispositivo como pantalla', 'segundo', function () { self.boton(); root.location.href = self.enlace('pantalla=1'); })]);
    this.cuerpo.appendChild(n1); this.cuerpo.appendChild(n2);
  };
  // Conserva los parámetros de prueba al cambiar de pantalla.
  P.enlace = function (q) {
    var b = CL.param('broker'), p = CL.param('pid');
    return root.location.pathname + '?' + q + (b ? '&broker=' + encodeURIComponent(b) : '') + (p ? '&pid=' + encodeURIComponent(p) : '');
  };
  function sacudir(e) { e.classList.remove('sacudida'); void e.offsetWidth; e.classList.add('sacudida'); }

  P.ver_entrada = function () {
    var self = this, caja, chips = n('div.pad-siglas'), b, ed = this.editando;
    caja = n('input.pad-nombre', { type: 'text', maxlength: 12, autocomplete: 'off', autocapitalize: 'words', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Tu nombre', placeholder: 'Tu nombre', enterkeyhint: 'done' });
    caja.value = this.nombre;
    caja.oninput = function () { self.nombre = limpiarNombre(caja.value); clase(b, 'apagado', !self.nombre); };
    caja.onkeydown = function (e) { if (e.keyCode === 13) caja.blur(); };
    CL.SIGLAS.forEach(function (s) {
      var c = n('button.pad-sigla' + (s.length > 6 ? '.doble' : ''), { type: 'button', texto: s, onclick: function () {
        self.sigla = s; self.brinco = ahora() + 900; self.boton();
        [].forEach.call(chips.children, function (h) { clase(h, 'elegida', h === c); });
      } });
      clase(c, 'elegida', s === self.sigla);
      chips.appendChild(c);
    });
    function listo() {
      self.nombre = limpiarNombre(caja.value).replace(/ $/, '');
      if (!self.nombre) { sacudir(caja); caja.focus(); return; }
      self.boton();
      guarda('localStorage', 'cl-nombre', self.nombre); guarda('localStorage', 'cl-sigla', self.sigla); guarda('localStorage', 'cl-entro', self.codigo);
      if (self.editando) { self.editando = false; if (self.pad) self.pad.enviar({ k: 'perfil', nombre: self.nombre, sigla: self.sigla }); }
      else { self.entro = true; self.saludar(); }
      self.pintar(); self.pantallaCompleta();
    }
    b = boton(ed ? 'LISTO' : 'ENTRAR', this.nombre ? '' : 'apagado', listo);
    var izq = n('div.pad-col', null, [titulo(), this.vidriera(11), n('div.pad-campo', null, [caja])]);
    var der = n('div.pad-col', null, [n('div.pad-rotulo', { texto: 'Elegí tu sigla' }), chips, b]);
    this.cuerpo.appendChild(izq); this.cuerpo.appendChild(der);
  };

  P.ver_conectando = function () {
    this.cuerpo.appendChild(titulo()); this.cuerpo.appendChild(this.vidriera(18));
    this.cuerpo.appendChild(n('h2.pad-grande', { texto: 'Buscando la tele…' }));
    this.cuerpo.appendChild(n('p.pad-nota', { texto: 'Sala ' + this.codigo }));
  };
  P.cartelon = function (tit, txt, botones, quieta) {
    var self = this;
    this.cuerpo.appendChild(titulo());
    this.cuerpo.appendChild(this.vidriera(16, { quieta: quieta }));
    this.cuerpo.appendChild(n('div.pad-placa', null, [n('h2.pad-grande', { texto: tit }), n('p.pad-nota', { texto: txt })].concat(botones || [])));
  };
  P.ver_nosirve = function () {
    this.cartelon('Este navegador no alcanza', 'Abrí el mismo link en Chrome o en Safari. Si lo abriste desde WhatsApp o Instagram, tocá “Abrir en el navegador”.', [], true);
  };
  P.ver_reemplazado = function () {
    this.cartelon('Seguís en otra pestaña', 'Tu personaje se abrió en otro lado. Podés cerrar esta.', [boton('Jugar en esta', '', function () { root.location.reload(); })], true);
  };
  P.ver_lleno = function () {
    var self = this;
    this.cartelon('No entra ni un ñoqui más', 'La sala ya tiene ' + K.MAX_JUGADORES + ' jugadores. Si alguien se va, entrás vos.', [boton('Probar de nuevo', '', function () { self.boton(); self.saludar(); })], true);
  };
  P.ver_espera = function () {
    var self = this;
    this.cartelon('Ya están jugando', 'Mirá la tele: entrás en la próxima partida.', [
      this.partes.yo = n('div.pad-yo', null, [n('b', { texto: '' }), n('span', { texto: '' })])]);
  };
  P.pone_espera = function () { texto(this.partes.yo.firstChild, this.nombre); texto(this.partes.yo.lastChild, this.sigla); };

  // ---------- Sala ----------
  P.ver_sala = function () {
    var self = this, p = this.partes, c = this.cuerpo;
    function paso(txt, f) {     // botón +/- que repite si lo dejás apretado
      var t = 0, b = n('button.pad-paso', { type: 'button', texto: txt, 'aria-label': txt === '+' ? 'Más' : 'Menos' });
      function dale() { if (!b.classList.contains('apagado')) { f(); self.boton(true); } }
      function para() { clearTimeout(t); t = 0; }
      function sigue() { dale(); t = setTimeout(sigue, 110); }
      b.onclick = function () { if (b._largo) { b._largo = false; return; } dale(); };
      var baja = function () { para(); b._largo = false; t = setTimeout(function () { b._largo = true; sigue(); }, 420); };
      if (root.PointerEvent) { b.onpointerdown = baja; b.onpointerup = b.onpointercancel = b.onpointerleave = para; }
      return b;
    }
    p.cab = n('div.pad-cabecera', null, [p.cabCuca = n('div.pad-mini'), n('div.pad-quien', null, [p.nom = n('b'), p.sig = n('span'), p.ms = n('small')]),
      n('button.pad-cambiar', { type: 'button', texto: 'Cambiar', onclick: function () { self.boton(); self.editando = true; self.pintar(); } })]);
    var mini = lienzo(84, 64); p.cabCuca.appendChild(mini);
    this.dibujos.push(function (t) { self.cuca(limpio(mini), 42, 34, 44, { ang: 0, paso: t / 700, t: t / 1000 }); });
    p.gente = n('div.pad-gente'); p.cuantos = n('div.pad-rotulo');
    p.mapas = n('div.pad-mapas'); p.mapaTxt = n('div.pad-bajada');
    p.meta = n('b'); p.bots = n('b');
    p.auto = n('button.pad-auto', { type: 'button', texto: 'Auto', onclick: function () { self.boton(); self.config({ metaAuto: true, meta: self.sala.metaSugerida }); } });
    p.metaMenos = paso('−', function () { self.config({ metaAuto: false, meta: Math.max(K.META_MIN, self.cfg().meta - 1) }); });
    p.metaMas = paso('+', function () { self.config({ metaAuto: false, meta: Math.min(K.META_MAX, self.cfg().meta + 1) }); });
    p.botsMenos = paso('−', function () { self.config({ bots: Math.max(0, self.cfg().bots - 1) }); });
    p.botsMas = paso('+', function () { self.config({ bots: Math.min(self.maxBots(), self.cfg().bots + 1) }); });
    p.ajustes = n('div.pad-ajustes', null, [
      n('div.pad-rotulo', { texto: 'Elegí dónde se juega' }), p.mapas, p.mapaTxt,
      n('div.pad-fila', null, [n('div.pad-que', null, [n('b', { texto: 'Meta' }), n('small', { texto: 'para ganar' })]), p.auto, n('div.pad-cuenta', null, [p.metaMenos, p.meta, p.metaMas])]),
      n('div.pad-fila', null, [n('div.pad-que', null, [n('b', { texto: 'Bots' }), n('small', { texto: 'cucas de relleno' })]), n('div.pad-cuenta', null, [p.botsMenos, p.bots, p.botsMas])])
    ]);
    p.resumen = n('div.pad-resumen');
    function regla(ico, tit, txt) { return n('div.pad-regla', null, [self.dibujito(ico, 52), n('div', null, [n('b', { texto: tit }), n('span', { texto: txt })])]); }
    p.reglas = n('div.pad-reglas', null, [
      regla('caja', 'Cucas', 'Junten planes y cajas hasta la meta.'),
      regla('leon', 'León', 'Cazalas a todas. Solo él abre las puertas.'),
      regla('preso', 'Comodoro Py', 'Quedate en la puerta y salen todas.')]);
    p.dar = boton('ARRANCAR', '', function () {
      if (self.sala.faltan > 0) { sacudir(p.dar); p.botsMas.scrollIntoView({ block: 'center' }); sacudir(p.botsMas); return; }
      self.boton(); if (self.pad) self.pad.enviar({ k: 'arrancar' });
    });
    p.falta = n('div.pad-falta');
    p.pie = n('div.pad-pie', null, [p.falta, p.dar]);
    c.appendChild(n('div.pad-rollo', null, [p.cab, n('div.pad-seccion', null, [p.cuantos, p.gente]), p.ajustes, p.resumen, p.reglas]));
    c.appendChild(p.pie);
  };
  // Lo que acaba de tocar el delegado se ve ya, sin esperar el eco de la tele.
  P.cfg = function () {
    var c = this.sala.config || {}, l = this.cfgLocal;
    if (l && ahora() - l.t > 700) l = this.cfgLocal = null;
    function v(k) { return l && l[k] !== undefined ? l[k] : c[k]; }
    return { mapa: v('mapa'), meta: v('meta'), metaAuto: v('metaAuto'), bots: v('bots') || 0 };
  };
  P.maxBots = function () { return this.sala.maxBots === undefined ? K.MAX_JUGADORES - 1 : this.sala.maxBots; };
  P.config = function (cambio) {
    var c = this.cfg(), k, self = this;
    for (k in cambio) c[k] = cambio[k];
    c.t = ahora(); this.cfgLocal = c;
    if (this.pad) this.pad.enviar({ k: 'config', mapa: c.mapa, meta: c.metaAuto ? null : c.meta, bots: c.bots });
    this.pintar();
    clearTimeout(this.cfgT); this.cfgT = setTimeout(function () { self.pintar(); }, 750);
  };
  P.quienManda = function () {
    var d = ((this.sala && this.sala.jugadores) || []).filter(function (j) { return j.delegado; })[0];
    return d ? d.nombre : '';
  };
  P.miniatura = function (idm, w, h) {
    this.minis = this.minis || {};
    var k = idm + w, c = this.minis[k];
    if (!c && CL.ArteMapa) { try { c = CL.ArteMapa.miniatura(CL.cargarMapa(idm), w, h); this.minis[k] = c; } catch (e) {} }
    return c;
  };
  P.pone_sala = function () {
    var self = this, p = this.partes, s = this.sala, c = this.cfg(), js = s.jugadores || [], yo = this.yo;
    texto(p.nom, this.nombre); texto(p.sig, this.sigla); clase(p.nom, 'largo', this.nombre.length > 8);
    texto(p.cuantos, js.length === 1 ? 'Por ahora estás solo vos' : 'En la sala: ' + js.length);
    var huella = JSON.stringify([js, yo]);
    if (p.huella !== huella) {
      p.huella = huella; vaciar(p.gente);
      js.forEach(function (j) {
        var f = n('div.pad-ficha' + (j.con === false && !j.bot ? '.ida' : '') + (j.id === yo ? '.yo' : ''), null, [
          n('i', { texto: j.sigla }), n('b', { texto: j.nombre }),
          j.delegado ? self.dibujito('corona', 20) : (j.bot ? n('small', { texto: 'bot' }) : (j.con === false ? n('small', { texto: 'se fue' }) : null))]);
        f.firstChild.style.backgroundColor = j.color;
        if (j.sigla && j.sigla.length > 5) f.firstChild.className = 'larga';
        if (j.nombre && j.nombre.length > (j.bot ? 7 : 8)) f.children[1].className = 'largo';
        p.gente.appendChild(f);
      });
    }
    var mapas = s.mapas || [], del = this.delegado;
    clase(this.cuerpo, 'delegado', del);
    p.ajustes.style.display = del ? '' : 'none'; p.resumen.style.display = p.reglas.style.display = del ? 'none' : '';
    var actual = mapas.filter(function (m) { return m.id === c.mapa; })[0] || mapas[0] || { nombre: '', bajada: '' };
    if (del) {
      var hm = mapas.map(function (m) { return m.id; }).join();
      if (p.hm !== hm) {
        p.hm = hm; vaciar(p.mapas);
        mapas.forEach(function (m) {
          var img = self.miniatura(m.id, 320, 180), t = n('button.pad-mapa', { type: 'button', onclick: function () { self.boton(); self.config({ mapa: m.id }); } }, [n('div.pad-foto', null, [img]), n('b', { texto: m.nombre })]);
          t._id = m.id; p.mapas.appendChild(t);
        });
      }
      [].forEach.call(p.mapas.children, function (t) { clase(t, 'elegida', t._id === c.mapa); });
      texto(p.mapaTxt, actual.bajada || '');
      texto(p.meta, c.meta); texto(p.bots, c.bots); clase(p.auto, 'elegida', c.metaAuto);
      clase(p.metaMenos, 'apagado', c.meta <= K.META_MIN); clase(p.metaMas, 'apagado', c.meta >= K.META_MAX);
      clase(p.botsMenos, 'apagado', c.bots <= 0); clase(p.botsMas, 'apagado', c.bots >= this.maxBots());
      var f = s.faltan || 0;
      clase(p.dar, 'apagado', f > 0); p.dar.style.display = '';
      texto(p.falta, f > 0 ? (f === 1 ? 'Falta 1: que escanee el QR o sumá un bot' : 'Faltan ' + f + ': que escaneen el QR o sumá bots')
        : 'Estamos todos: ' + plural(s.leonesProx || 1, 'león', 'leones') + ' contra ' + plural(Math.max(0, js.length - (s.leonesProx || 1)), 'cuca', 'cucas'));
    } else {
      var hr = c.mapa + '|' + c.meta;
      if (p.hr !== hr) {
        p.hr = hr; vaciar(p.resumen);
        var im = c.mapa && this.miniatura(c.mapa, 320, 180);
        p.resumen.appendChild(n('div.pad-foto', null, [im]));
        p.resumen.appendChild(n('div.pad-resu', null, [n('b', { texto: actual.nombre }), n('small', { texto: 'Las cucas ganan con ' + c.meta + ' puntos' })]));
      }
      p.dar.style.display = 'none';
      var q = this.quienManda();
      texto(p.falta, s.faltan > 0 ? (s.faltan === 1 ? 'Falta 1 más para jugar' : 'Faltan ' + s.faltan + ' más para jugar') : (q ? q + ' arranca la partida' : 'Ya arranca'));
    }
    clase(p.pie, 'solo', !del);
  };
  P.dibujito = function (nombre, tam) {
    var c = lienzo(tam, tam); c.className = 'pad-icono';
    if (CL.Arte && CL.Arte.icono) { try { CL.Arte.icono(c.getContext('2d'), nombre, c.width / 2, c.height / 2, c.width * 0.94); } catch (e) {} }
    return c;
  };

  // ---------- Roles ----------
  P.ver_roles = function () {
    var self = this, f = this.fase, leon = f.rol === 'leon', c, caja = n('div.pad-retrato');
    var otros = (f.leones || []).filter(function (x) { return x !== self.nombre; });
    var meta = f.meta || (this.sala && this.sala.config && this.sala.config.meta) || K.META_BASE;
    var frase = leon ? 'Cazá a todas las cucas antes de que junten ' + meta + ' puntos.'
      : 'Junten ' + meta + ' puntos entre todas sin que las ' + ((f.leones || []).length > 1 ? 'cacen ' : 'cace ') + (juntar(f.leones || []) || 'el león') + '.';
    this.cuerpo.classList.add(leon ? 'leon' : 'cuca');
    this.cuerpo.appendChild(n('div.pad-fondo'));
    this.cuerpo.appendChild(caja);
    this.cuerpo.appendChild(n('div.pad-sos', null, [
      n('span', { texto: 'SOS' }), n('strong', null, [letrero([[leon ? 'LEÓN' : 'CUCA', leon ? 'oro' : 'cielo']], this.u * 13)]), n('p', { texto: frase }),
      leon ? n('em', { texto: otros.length ? 'Cazás con ' + juntar(otros) : 'Botón derecho: ZARPAZO' }) : n('em', { texto: 'Si cae alguna, sacala de Comodoro Py' })]));
    this.dibujos.push(function (t) {
      var w = caja.clientWidth, h = caja.clientHeight; if (!w) return;
      if (!c || c._w !== w || c._h !== h) { vaciar(caja); c = lienzo(w, h); caja.appendChild(c); }
      var x = limpio(c), s = t / 1000, T = Math.min(w * (leon ? 0.48 : 0.42), h * (leon ? 0.37 : 0.45));
      if (leon) { if (CL.Arte && CL.Arte.leon) { x.save(); CL.Arte.leon(x, w / 2, h * 0.56, T, { ang: 0, paso: s * 1.4, fase: 'nada', brazo: 0, brazoAng: 0, t: s, color: self.color, contento: true }); x.restore(); } }
      else self.cuca(x, w / 2, h / 2, T, { ang: Math.sin(s * 2) * 0.12, paso: s * 2.4, t: s });
    });
    if (this.giro) this.cuerpo.appendChild(n('div.pad-gira', null, [n('i'), n('span', { texto: 'Girá el celular' })]));
  };

  // ---------- Joystick ----------
  P.ver_mando = function () {
    var self = this, p = this.partes, leon = this.fase.rol === 'leon', c = this.cuerpo;
    c.classList.add(leon ? 'leon' : 'cuca');
    p.base = n('div.pad-base'); p.perilla = n('div.pad-perilla');
    p.fantasma = n('div.pad-fantasma', null, [n('i'), n('i'), n('i'), n('i'), n('span', { texto: 'Mové acá' })]);
    p.retrato = n('div.pad-mini');
    var mini = null;
    this.dibujos.push(function (t) {
      var w = p.retrato.clientWidth, h = p.retrato.clientHeight; if (!w) return;
      if (!mini || mini._w !== w) { vaciar(p.retrato); mini = lienzo(w, h); p.retrato.appendChild(mini); mini._u = 0; }
      if (t - mini._u < 60) return; mini._u = t;       // 16 cuadros por segundo le sobran
      var x = limpio(mini), s = t / 1000, m = self.stick && self.stick.m || 0; self.andado = (self.andado || 0) + m * 0.3;
      if (leon) { if (CL.Arte && CL.Arte.leon) { x.save(); CL.Arte.leon(x, w / 2, h * 0.58, h * 0.46, { ang: self.miraA || 0, paso: self.andado, fase: 'nada', brazo: 0, brazoAng: 0, t: s, color: self.color }); x.restore(); } }
      else self.cuca(x, w / 2, h / 2, h * 0.56, { ang: self.miraA || 0, paso: self.andado, t: s, estado: self.e && self.e.est === 'presa' ? 'presa' : 'libre' });
    });
    p.sigla = n('strong', { texto: leon ? 'LEÓN' : this.sigla }); p.nombre = n('span', { texto: this.nombre });
    if (!leon && this.sigla.length > 6) p.sigla.className = 'larga';
    c.appendChild(n('div.pad-fondo'));
    c.appendChild(p.fantasma);
    c.appendChild(n('div.pad-identidad', null, [p.retrato, n('div', null, [p.sigla, p.nombre])]));
    p.pts = n('b', { texto: '0' }); p.meta = n('small', { texto: '/' + (this.fase.meta || '') }); p.t = n('b', { texto: reloj(K.DURACION) });
    p.cinta = n('div.pad-cinta', null, [n('span')]);
    if (leon) {
      p.presas = n('b', { texto: '0' });
      c.appendChild(n('div.pad-datos', null, [n('div', null, [n('i', { texto: 'Tiempo' }), p.t]), n('div', null, [n('i', { texto: 'Juntaron' }), n('span', null, [p.pts, p.meta])]), n('div', null, [n('i', { texto: 'Presas' }), p.presas])]));
      p.boton = n('div.pad-zarpazo', null, [p.zCuerpo = n('div.pad-zcuerpo'), p.zAro = n('div.pad-zaro'), p.zNum = n('div.pad-znum')]);
      c.appendChild(p.boton); c.appendChild(p.cinta);
    } else {
      p.tablero = n('div.pad-tablero.pad-marco', null, [
        n('div.pad-puntos', null, [n('i', { texto: 'Puntos' }), n('div', null, [p.pts, p.meta])]),
        n('div.pad-tiempo', null, [n('i', { texto: 'Tiempo' }), p.t]), p.cinta]);
      p.gas = n('div.pad-gas', null, [n('i')]); p.tablero.appendChild(p.gas);
      c.appendChild(p.tablero);
      p.preso = n('div.pad-preso', null, [n('div.pad-rejas'), n('div.pad-celda', null, [n('strong', { texto: '¡Te mandaron a Comodoro Py!' }), p.aguanta = n('p', { texto: 'Aguantá que te sacan' }), n('div.pad-barra', null, [p.lib = n('i')])])]);
      c.appendChild(p.preso);
    }
    c.appendChild(p.base); c.appendChild(p.perilla);
    p.globo = n('div.pad-globo', null, [n('span')]); c.appendChild(p.globo);
    p.conteo = n('div.pad-conteo'); c.appendChild(p.conteo);
    this.alMedir = function () { self.armarMando(); }; this.armarMando();
  };
  P.armarMando = function () {
    var p = this.partes, u = this.u, r;
    this.R = Math.max(44, Math.min(66, u * 7.2));                   // recorrido del stick
    if (p.boton) {
      r = p.boton.clientWidth / 2; this.zr = r;
      vaciar(p.zCuerpo); vaciar(p.zAro);
      var c = lienzo(r * 2, r * 2), x = c.getContext('2d'); x.scale(c._d, c._d); this.pintarZarpazo(x, r); p.zCuerpo.appendChild(c);
      this.aro = lienzo(r * 2, r * 2); p.zAro.appendChild(this.aro); this.aroV = -1;
    }
  };
  P.pintarZarpazo = function (x, r) {
    var i, a;
    function disco(rr, col, dy) { x.fillStyle = col; x.beginPath(); x.arc(r, r + (dy || 0), rr, 0, 7); x.fill(); }
    disco(r * 0.86, TINTA, r * 0.07); disco(r * 0.86, TINTA); disco(r * 0.82, DORADO_OSC, r * 0.05); disco(r * 0.82, DORADO);
    x.save(); x.beginPath(); x.arc(r, r, r * 0.82, 0, 7); x.clip();
    x.fillStyle = '#ffc93c';
    for (i = 0; i < 12; i++) { a = i * Math.PI / 6; x.beginPath(); x.moveTo(r, r); x.arc(r, r, r, a, a + Math.PI / 12); x.closePath(); x.fill(); }
    x.restore();
    x.strokeStyle = CREMA; x.lineWidth = r * 0.022; x.beginPath(); x.arc(r, r, r * 0.75, 0, 7); x.stroke();
    if (CL.Arte && CL.Arte.adorno) for (i = -1; i < 2; i += 2) CL.Arte.adorno(x, 'punta', r + i * r * 0.36, r * 0.86, r * 0.32, { espejo: i < 0 ? 'x' : '' , color: ROJO, hojas: CREMA });
    zarpa(x, r, r * 0.86, r * 0.42, ROJO);
    x.font = (r * 0.27) + 'px ' + FUENTE; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.strokeStyle = TINTA; x.lineWidth = r * 0.085; x.strokeText('¡ZARPAZO!', r, r * 1.42); x.fillStyle = CREMA; x.fillText('¡ZARPAZO!', r, r * 1.42);
  };

  P.pone_mando = function () {
    var f = this.fase, p = this.partes;
    texto(p.nombre, this.nombre);
    if (f.meta) texto(p.meta, '/' + f.meta);
    clase(this.cuerpo, 'contando', f.fase === 'cuenta');
  };
  var CUANTO = { 3: '3', 2: '2', 1: '1' };
  P.cuadroMando = function (t) {
    var p = this.partes, f = this.fase, e = this.e, leon = f.rol === 'leon', s = (t - this.faseT) / 1000;
    if (!p.t) return;
    // Cuenta regresiva
    var q = '';
    if (f.fase === 'cuenta') q = CUANTO[Math.max(1, Math.min(3, Math.ceil((f.dura || 3) - s)))];
    else if (s < 0.9 && !this.e || (s < 0.9 && this.e && this.e.t > K.DURACION - 2)) q = '¡YA!';
    if (p.q !== q) {
      p.q = q; texto(p.conteo, q);
      if (q) { p.conteo.classList.remove('salta'); void p.conteo.offsetWidth; p.conteo.classList.add('salta'); if (q !== '¡YA!') this.vibrar([25], 0); }
      clase(p.conteo, 'visible', !!q);
    }
    if (leon) this.cuadroAro(t);
    if (!e) return;
    // El reloj sigue solo entre dos avisos de la tele.
    var resta = Math.max(0, e.t - (this.red === 'lista' ? Math.min(1, (t - this.eT) / 1000) : 0));
    texto(p.t, reloj(resta)); clase(p.t, 'apuro', resta <= K.ULTIMO_TRAMO);
    if (p.ptsV !== e.pts) { if (p.ptsV !== undefined && e.pts > p.ptsV) sacudir(p.pts); p.ptsV = e.pts; texto(p.pts, e.pts); clase(p.pts.parentNode, 'ancho', e.pts > 9); }
    if (e.meta) texto(p.meta, '/' + e.meta);
    var presa = e.est === 'presa', msj, tono;
    if (leon) {
      texto(p.presas, e.presas + '/' + (e.presas + e.libres));
      if (e.lib > 0) { msj = '¡Están sacando a las presas!'; tono = 'rojo'; }
      else if (resta <= K.ULTIMO_TRAMO) { msj = '¡Último tramo!'; tono = 'azul'; }
      else { msj = ''; tono = ''; }
    } else {
      clase(this.cuerpo, 'presa', presa);
      if (presa) { texto(p.aguanta, e.lib > 0 ? '¡Te están sacando!' : 'Aguantá que te sacan' + (K.CONDENA_MAX ? ' (si no, salís en ' + Math.max(1, Math.ceil(K.CONDENA_MAX - (ahora() - (this.presoDesde = this.presoDesde || ahora())) / 1000)) + ')' : '')); p.lib.style.transform = 'scaleX(' + Math.max(0, Math.min(1, e.lib || 0)) + ')'; }
      p.gas.firstChild.style.transform = 'scaleX(' + Math.max(0, Math.min(1, e.gas || 0)) + ')'; clase(p.tablero, 'congas', e.gas > 0.03);
      if (e.gas > 0.35) { msj = '¡Te fumigan! ¡Salí!'; tono = 'verde'; }
      else if (e.pel === 2) { msj = '¡Corré, lo tenés encima!'; tono = 'rojo'; }
      else if (e.pel === 1) { msj = 'Ojo: león cerca'; tono = 'naranja'; }
      else if (e.inm) { msj = 'Tenés fueros: ni te tocan'; tono = 'celeste'; }
      else if (e.presas > 0) { msj = e.presas === 1 ? 'Hay 1 presa: ¡sacala!' : 'Hay ' + e.presas + ' presas: ¡sacalas!'; tono = 'azul'; }
      else if (resta <= K.ULTIMO_TRAMO) { msj = '¡Último tramo!'; tono = 'azul'; }
      else { msj = 'Juntá planes y cajas'; tono = 'azul'; }
    }
    if (p.msj !== msj + tono) { p.msj = msj + tono; texto(p.cinta.firstChild, msj); p.cinta.className = 'pad-cinta ' + tono + (msj ? ' visible' : ''); }
    var pel = f.fase === 'juego' && !presa && !leon && this.red === 'lista' ? e.pel || 0 : 0;
    if (this.pelV !== pel) { this.pelV = pel; clase(this.borde, 'cerca', pel === 1); clase(this.borde, 'encima', pel === 2); this.proxPulso = 0; }
    if (pel && t >= this.proxPulso) {      // dos ritmos distintos: latido lento o galope
      this.proxPulso = t + (pel === 2 ? 480 : 1100);
      if (t > this.vibraHasta) this.vibrar(pel === 2 ? [55, 70, 55] : [28], 0, true);
      if (!nav.vibrate) this.sonar('tictac', pel === 2 ? 0.6 : 0.3);
    }
  };

  P.cuadroAro = function (t) {
    var falta = Math.max(0, this.cdFin - t) / 1000, k = 1 - Math.min(1, falta / K.ZARPAZO_COOLDOWN), p = this.partes, r = this.zr;
    if (this.aroV === k || !this.aro) return;
    var estaba = this.aroV; this.aroV = k;
    clase(p.boton, 'cargando', k < 1);
    texto(p.zNum, k < 1 ? Math.ceil(falta) : '');
    if (k === 1 && estaba >= 0 && estaba < 1) { this.vibrar([18], 0, true); sacudir(p.zCuerpo); }
    var x = limpio(this.aro);
    x.lineCap = 'butt';
    x.lineWidth = r * 0.12; x.strokeStyle = TINTA; x.beginPath(); x.arc(r, r, r * 0.92, 0, 7); x.stroke();
    x.lineWidth = r * 0.075; x.strokeStyle = k < 1 ? '#5b6b8f' : CREMA; x.beginPath(); x.arc(r, r, r * 0.92, 0, 7); x.stroke();
    if (k < 1) { x.strokeStyle = CELESTE; x.beginPath(); x.arc(r, r, r * 0.92, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); x.stroke(); }
  };
  P.zarpazo = function () {
    var t = ahora();
    if (!this.pad || this.fase.fase !== 'juego') return;
    this.pad.tocar();
    var p = this.partes;
    if (t < this.cdFin) { sacudir(p.zNum); return; }
    this.cdFin = t + K.ZARPAZO_COOLDOWN * 1000; this.cdTocado = t;
    this.vibrar([35], 0); this.sonar('zarpazo', 0.5);
  };
  // La tele tiene la última palabra, salvo en el instante en que todavía no le llegó el toque.
  P.corregirCooldown = function (m) {
    if (m.cd === undefined) return;
    var t = ahora(), fin = m.cd > 0 ? t + m.cd * 1000 : 0;
    if (t - this.cdTocado < 700 && Math.abs(fin - this.cdFin) > 700) return;
    if (!fin || Math.abs(fin - this.cdFin) > 220) this.cdFin = fin;
  };

  // ---------- Dedos ----------
  P.escucharDedos = function () {
    var self = this, z = this.cuerpo;
    var dedos = {};                    // dónde se apoyó cada dedo
    function enMando() { return self.vista === 'mando'; }
    // Un dedo ya apoyado toma el stick si no lo tiene nadie, o si lo tiene otro que está quieto (una palma).
    function tomar(e) {
      var o = dedos[e.pointerId], st = self.stick;
      if (!o || !e.buttons || e.pointerId === self.dedoBoton) return;
      if (st && (st.m || st.dedo === e.pointerId || Math.abs(e.clientX - o[0]) + Math.abs(e.clientY - o[1]) <= 10)) return;
      if (self.fase.rol === 'leon' && self.aHoja(e.clientX, e.clientY).x >= self.ancho / 2) return;
      self.stick = null; self.baja(e.pointerId, e.clientX, e.clientY);
    }
    if (root.PointerEvent) {
      z.addEventListener('pointerdown', function (e) {
        if (!HORIZONTALES[self.vista] || (e.pointerType === 'mouse' && e.button)) return;
        dedos[e.pointerId] = [e.clientX, e.clientY];
        if (!enMando()) {              // pulgar listo antes del ¡YA!: que sobreviva al cambio de pantalla
          if (!(e.target.closest && e.target.closest('button'))) try { z.setPointerCapture(e.pointerId); } catch (x) {}
          return;
        }
        e.preventDefault();
        try { z.setPointerCapture(e.pointerId); } catch (x) {}
        self.baja(e.pointerId, e.clientX, e.clientY);
      });
      z.addEventListener('pointermove', function (e) { if (enMando()) { tomar(e); self.mueve(e.pointerId, e.clientX, e.clientY); } });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { z.addEventListener(ev, function (e) { if (ev !== 'lostpointercapture') delete dedos[e.pointerId]; self.sube(e.pointerId); }); });
    }
    function toque(f) { return function (e) {
      if (!enMando()) return;
      if (e.cancelable) e.preventDefault();            // nada de zoom, lupa ni scroll
      if (!root.PointerEvent) for (var i = 0; i < e.changedTouches.length; i++) { var d = e.changedTouches[i]; f(d.identifier, d.clientX, d.clientY); }
      if (!e.touches.length && (e.type === 'touchend' || e.type === 'touchcancel')) self.soltarTodo();   // red de seguridad
    }; }
    var op = { passive: false };
    z.addEventListener('touchstart', toque(function (i, x, y) { self.baja(i, x, y); }), op);
    z.addEventListener('touchmove', toque(function (i, x, y) { self.mueve(i, x, y); }), op);
    z.addEventListener('touchend', toque(function (i) { self.sube(i); }), op);
    z.addEventListener('touchcancel', toque(function (i) { self.sube(i); }), op);
  };
  P.baja = function (dedo, cx, cy) {
    var q = this.aHoja(cx, cy), leon = this.fase.rol === 'leon', izq = q.x < this.ancho / 2;
    if (leon && !izq) {
      if (this.dedoBoton === null) { this.dedoBoton = dedo; clase(this.partes.boton, 'apretado', true); }
      this.zarpazo(); return;
    }
    if (this.stick) return;            // la cuca puede usar cualquiera de las dos mitades
    this.stick = { dedo: dedo, bx: q.x, by: q.y, m: 0 };
    clase(this.cuerpo, 'moviendo', true);
    this.partes.fantasma.classList.add('usado');
    this.mueve(dedo, cx, cy);
  };
  P.mueve = function (dedo, cx, cy) {
    var s = this.stick; if (!s || s.dedo !== dedo) return;
    var q = this.aHoja(cx, cy), R = this.R, dx = q.x - s.bx, dy = q.y - s.by, d = Math.sqrt(dx * dx + dy * dy);
    if (d > R * 1.12) {                // el dedo se fue lejos: la base lo sigue
      var k = (d - R * 1.12) / d; s.bx += dx * k; s.by += dy * k; dx = q.x - s.bx; dy = q.y - s.by; d = R * 1.12;
    }
    // Cerca del borde hay menos recorrido: se llega al máximo antes de salirse de la pantalla.
    var lx = Math.min(R, Math.max(22, (dx < 0 ? s.bx : this.ancho - s.bx) - 4)), ly = Math.min(R, Math.max(22, (dy < 0 ? s.by : this.alto - s.by) - 4));
    var ox = dx * R / lx, oy = dy * R / ly, od = Math.sqrt(ox * ox + oy * oy);
    var m = Math.min(1, od / R), z = K.ZONA_MUERTA;
    m = m <= z ? 0 : (m - z) / (1 - z);
    s.m = m;
    if (m) this.miraA = Math.atan2(oy, ox);
    if (this.pad) this.pad.mover(od ? ox / od * m : 0, od ? oy / od * m : 0);
    var p = this.partes, vis = Math.min(1, R / (d || 1));
    p.base.style.transform = 'translate3d(' + s.bx + 'px,' + s.by + 'px,0)';
    p.perilla.style.transform = 'translate3d(' + (s.bx + dx * vis) + 'px,' + (s.by + dy * vis) + 'px,0)';
  };
  P.sube = function (dedo) {
    if (this.dedoBoton === dedo) { this.dedoBoton = null; if (this.partes.boton) clase(this.partes.boton, 'apretado', false); }
    if (this.stick && this.stick.dedo === dedo) this.soltarStick();
  };
  P.soltarStick = function () {
    this.stick = null; clase(this.cuerpo, 'moviendo', false);
    if (this.pad) this.pad.mover(0, 0);
  };
  P.soltarTodo = function () {
    if (this.stick) this.soltarStick(); else if (this.pad) this.pad.mover(0, 0);
    if (this.dedoBoton !== null) this.sube(this.dedoBoton);
    this.teclas = {};
  };
  // Flechas/WASD y espacio, para probar o jugar desde una compu.
  P.escucharTeclas = function () {
    var self = this, M = { 37: 'i', 65: 'i', 39: 'd', 68: 'd', 38: 'a', 87: 'a', 40: 'b', 83: 'b' };
    function va(e, si) {
      if (self.vista !== 'mando') return;
      if (e.keyCode === 32) { e.preventDefault(); if (si && !e.repeat && self.fase.rol === 'leon') self.zarpazo(); return; }
      var k = M[e.keyCode]; if (!k || e.repeat) return;
      e.preventDefault(); self.teclas[k] = si;
      var t = self.teclas, x = (t.d ? 1 : 0) - (t.i ? 1 : 0), y = (t.b ? 1 : 0) - (t.a ? 1 : 0), l = Math.sqrt(x * x + y * y) || 1;
      if (self.pad) self.pad.mover(x / l, y / l);
      if (x || y) self.miraA = Math.atan2(y, x);
    }
    root.addEventListener('keydown', function (e) { va(e, true); });
    root.addEventListener('keyup', function (e) { va(e, false); });
  };

  // ---------- Avisos personales ----------
  P.aviso = function (m) {
    var con = m.con || '', q = m.q;
    if (q === 'capture') { this.globo('¡AFUERA ' + (con || 'ESA').toUpperCase() + '!', 'oro'); this.vibrar([50, 40, 180], 300); this.destello('oro'); this.sonar('captura', 0.6); }
    else if (q === 'capturado') { this.presoDesde = ahora(); this.vibrar([400, 90, 250], 500); this.destello('rojo'); this.sonar('captura', 0.8); }
    else if (q === 'liberado') { this.globo(con ? '¡Te sacó ' + con + '!' : '¡Libre!', 'celeste'); this.vibrar([60, 50, 60, 50, 60], 300); this.destello('celeste'); this.sonar('libera', 0.7); }
    else if (q === 'libere') { this.globo('¡PARO GENERAL!', 'celeste'); this.vibrar([60, 50, 160], 300); this.destello('celeste'); this.sonar('libera', 0.7); }
    else if (q === 'junte') { this.globo('+' + (m.pts || 1), 'oro'); this.vibrar(m.pts > 1 ? [35, 45, 35] : [35], 100); this.destello('crema'); this.sonar(m.pts > 1 ? 'caja' : 'junta', 0.6); }
    else if (q === 'pifie') { this.globo('¡Le pifiaste!', 'azul'); this.vibrar([20, 30, 20], 100); this.sonar('pifia', 0.5); }
    else if (q === 'gas') { this.globo('¡Fumigada!', 'verde'); this.vibrar([120, 50, 120], 300); this.destello('verde'); this.sonar('gas', 0.6); }
    else if (q === 'apuro') { this.globo('¡Quedan ' + K.ULTIMO_TRAMO + ' segundos!', 'azul'); this.vibrar([90, 60, 90], 200); }
  };
  P.globo = function (t, tono) {
    var g = this.partes.globo; if (!g) return;
    texto(g.firstChild, t);
    g.firstChild.style.fontSize = 'calc(var(--u) * ' + (t.length < 4 ? 15 : Math.min(7.5, 118 / t.length)).toFixed(1) + ')';
    g.className = 'pad-globo ' + tono + (t.length < 4 ? ' corto' : ''); void g.offsetWidth; g.classList.add('sale');
  };
  P.destello = function (tono) {
    var b = this.borde; b.className = 'pad-borde'; this.pelV = -1; void b.offsetWidth; b.className = 'pad-borde destello ' + tono;
    clearTimeout(this.destT); this.destT = setTimeout(function () { b.classList.remove('destello'); b.classList.remove(tono); }, 750);
  };
  // reserva: ms en los que el latido de peligro no pisa este patrón.
  P.vibrar = function (patron, reserva, suave) {
    if (!nav.vibrate || doc.visibilityState === 'hidden') return;
    if (!suave) this.vibraHasta = ahora() + patron.reduce(function (a, b) { return a + b; }, 0) + (reserva || 0);
    try { nav.vibrate(patron); } catch (e) {}
  };
  P.sonar = function (q, vol) {
    try { if (CL.Audio && CL.Audio.sfx) CL.Audio.sfx(q, { vol: nav.vibrate ? vol * 0.6 : vol }); } catch (e) {}
  };
  P.boton = function (suave) { this.vibrar([suave ? 8 : 14], 0); this.sonar('boton', 0.4); };

  // ---------- Fin ----------
  P.gane = function () { var f = this.fase; return !!f.rol && (f.gana === 'cucas') === (f.rol === 'cuca'); };
  P.ver_fin = function () {
    var self = this, f = this.fase, p = this.partes, g = this.gane(), rol = f.rol, porque, c = null, caja = n('div.pad-retrato');
    var meta = f.meta || (this.e && this.e.meta) || '';
    if (f.gana === 'cucas') porque = '¡La casta resiste! Juntaron ' + (meta ? 'los ' + meta + ' puntos' : 'todo') + '.';
    else if (f.motivo === 'presas') porque = '¡Afuera! No quedó ni una cuca suelta.';
    else porque = 'No hay plata: se acabó el tiempo.';
    this.cuerpo.classList.add(!rol || g ? 'gano' : 'perdio');
    this.cuerpo.appendChild(n('div.pad-fondo'));
    this.cuerpo.appendChild(n('div.pad-resultado', null, [caja,
      n('strong', null, [letrero([[rol ? (g ? '¡GANASTE!' : 'PERDISTE') : (f.gana === 'cucas' ? 'GANARON LAS CUCAS' : 'GANÓ EL LEÓN'), rol && !g ? 'papel' : (f.gana === 'cucas' ? 'cielo' : 'oro')]], this.u * 7.4, this.ancho * 0.42)]), n('p', { texto: porque })]));
    this.dibujos.push(function (t) {
      var w = caja.clientWidth, h = caja.clientHeight, s = t / 1000; if (!w) return;
      if (!c || c._w !== w) { vaciar(caja); c = lienzo(w, h); caja.appendChild(c); }
      var x = limpio(c), y = h * 0.54 - (g ? Math.abs(Math.sin(s * 5)) * h * 0.08 : 0);
      if (rol === 'leon') { if (CL.Arte && CL.Arte.leon) { x.save(); CL.Arte.leon(x, w / 2, y + h * 0.05, Math.min(h * 0.42, w * 0.4), { ang: 0, paso: g ? s * 2 : 0, quieta: !g, fase: 'nada', brazo: 0, brazoAng: 0, t: s, color: self.color, contento: g }); x.restore(); } }
      else self.cuca(x, w * 0.47, y, Math.min(h * 0.46, w * 0.42), { ang: 0, paso: g ? s * 3 : 0, quieta: !g, t: s, contenta: g, mareo: g ? 0 : 1 });
    });
    var lista = n('div.pad-premios');
    (f.premios || []).forEach(function (r) {
      var mio = r.id === self.yo;
      var fila = n('div.pad-premio' + (mio ? '.mio' : ''), null, [self.dibujito(r.premio, Math.round(self.u * 5)), n('div', null, [n('b', { texto: r.titulo }), n('span', { texto: (mio ? '¡Vos!' : r.nombre || '') + (r.detalle ? ' · ' + r.detalle : '') })])]);
      if (mio) lista.insertBefore(fila, lista.firstChild); else lista.appendChild(fila);
    });
    p.pie = n('div.pad-finpie');
    this.cuerpo.appendChild(n('div.pad-derecha.pad-marco', null, [n('h3', { texto: (f.premios || []).some(function (r) { return r.id === self.yo; }) ? '¡Te llevaste un premio!' : 'Premios de la partida' }), lista, p.pie]));
  };
  // El que venía golpeando ZARPAZO no tiene que apretar REVANCHA sin querer: espera a que afloje.
  P.esperarCalma = function (pie) {
    var self = this, t0 = ahora(), ult = 0, c = this.cuerpo;
    if (pie.calma) return;
    pie.calma = true; pie.style.pointerEvents = 'none'; pie.style.opacity = '.4';
    function toco() { ult = ahora(); }
    c.addEventListener('pointerdown', toco); c.addEventListener('touchstart', toco);
    (function mirar() {
      var se_fue = self.partes.pie !== pie;
      if (!se_fue && (ahora() - t0 < 2500 || ahora() - ult < 1000)) { setTimeout(mirar, 150); return; }
      c.removeEventListener('pointerdown', toco); c.removeEventListener('touchstart', toco);
      if (!se_fue) { pie.style.pointerEvents = ''; pie.style.opacity = ''; }
    })();
  };
  P.pone_fin = function () {
    var self = this, p = this.partes, q = this.quienManda(), h = this.delegado + '|' + q;
    if (p.hp === h) return;
    p.hp = h; vaciar(p.pie); if (this.delegado) this.esperarCalma(p.pie);
    if (this.delegado) {
      p.pie.appendChild(boton('REVANCHA', '', function () { self.boton(); self.pad.enviar({ k: 'revancha' }); }));
      p.pie.appendChild(boton('Volver a la sala', 'segundo', function () { self.boton(); self.pad.enviar({ k: 'volver' }); }));
    } else p.pie.appendChild(n('p', { texto: (q || 'El delegado') + ' decide si hay revancha' }));
  };

  // ---------- Capa de red ----------
  P.pintarRed = function () {
    var self = this, r = this.red, v = this.vista, modo = '', tit = '', txt = '', botones = [];
    var quieto = { codigo: 1, reemplazado: 1, nosirve: 1 }[v], hace = ahora() - this.redDesde;
    if (!quieto && this.codigo) {
      if (r === 'sin-sala') {
        modo = 'llena';
        if (this.hubo) { tit = 'Se fue la tele'; txt = 'La sala ' + this.codigo + ' no responde. Dejá esto abierto: apenas vuelva, seguís con tu personaje.'; }
        else { tit = 'No encuentro la sala ' + this.codigo; txt = 'Fijate que en la tele esté abierto el juego y que el código sea ese. Mientras, sigo buscando.'; }
        botones = ['otro'];
      } else if (r === 'sin-internet') {
        modo = 'llena'; tit = 'No me puedo conectar';
        txt = nav.onLine === false ? 'El celular está sin internet. Prendé el wifi, mejor si es el mismo de la tele.' : 'Fijate que el celular tenga internet, mejor si es el mismo wifi de la tele. Sigo probando.';
        botones = ['otro'];
      } else if (r === 'perdida' && hace > 350 && v !== 'entrada') {
        if (hace > 3500 && nav.onLine === false) { modo = 'llena'; tit = 'Te quedaste sin internet'; txt = 'Tu personaje te espera. Apenas vuelva la señal, seguís.'; }
        else { modo = 'finita'; tit = 'Reconectando…'; txt = HORIZONTALES[v] ? 'No sueltes, ya volvés' : 'Ya volvés, no cierres'; }
      }
    }
    var h = [modo, tit, txt].join('|');
    if (this.redH === h) return;
    this.redH = h; vaciar(this.capaRed); this.capaRed.className = 'pad-red ' + modo;
    if (!modo) return;
    var placa = n('div.pad-placa' + (modo === 'llena' ? '.pad-marco' : ''), null, [modo === 'llena' ? this.dibujito('wifi', 76) : null, n('div.pad-ondas', null, [n('i'), n('i'), n('i')]), n('h2.pad-grande', { texto: tit }), n('p.pad-nota', { texto: txt })]);
    if (botones.length) placa.appendChild(boton('Escribir otro código', 'segundo', function () { root.location.href = self.enlace(''); }));
    this.capaRed.appendChild(placa);
  };
  P.pintarChip = function () {
    var ok = this.red === 'lista' && this.ms !== undefined, ms = this.ms || 0;
    var t = ok ? ms + ' ms' + (this.via ? (this.via === 'directa' ? ' · directa' : ' · por internet') : '') : '';
    this.chip.style.display = ok && (this.vista === 'mando' || this.vista === 'fin') ? '' : 'none';
    if (this.partes.ms) texto(this.partes.ms, ok ? ms + ' ms' + (this.via === 'internet' ? ' · por internet' : '') : '');
    if (!ok) return;
    texto(this.chipTxt, t);
    this.chipPunto.className = ms < 70 ? 'bien' : (ms < 160 ? 'masomenos' : 'mal');
  };

  // ---------- Ritmo ----------
  P.cuadro = function (t) {
    if (doc.visibilityState === 'hidden') return;
    for (var i = 0; i < this.dibujos.length; i++) this.dibujos[i](t);
    if (this.vista === 'mando') this.cuadroMando(t);
    else if (this.pelV) { this.pelV = 0; this.borde.className = 'pad-borde'; }
  };
  P.latido = function () { if (this.codigo && !this.leFalta) this.pintarRed(); };

  // ---------- Teléfono: audio, pantalla completa, giro, pantalla prendida ----------
  var MANZANA = /iP(hone|od|ad)/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  var TACTIL = 'ontouchstart' in root || nav.maxTouchPoints > 0;
  P.gesto = function () {
    if (!this.sonido) { try { this.sonido = !!(CL.Audio && CL.Audio.desbloquear && CL.Audio.desbloquear()); } catch (e) {} }
    this.despierto();
    if (this.entro) this.pantallaCompleta();
  };
  P.pantallaCompleta = function () {
    var d = doc.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen, self = this, r;
    if (!TACTIL || MANZANA || !f || doc.fullscreenElement || doc.webkitFullscreenElement) return;
    if (this.vista === 'entrada' || ahora() - (this.fsT || -9e9) < 4000) return;
    this.fsT = ahora();
    try { r = f.call(d, { navigationUI: 'hide' }); if (r && r.then) r.then(function () { self.orientacion(); }).catch(function () {}); } catch (e) {}
  };
  P.orientacion = function () {
    var o = root.screen && root.screen.orientation, r;
    if (!o || !o.lock || !(doc.fullscreenElement || doc.webkitFullscreenElement)) return;
    try {
      if (HORIZONTALES[this.vista]) { r = o.lock('landscape'); if (r && r.catch) r.catch(function () {}); }
      else o.unlock();
    } catch (e) {}
  };
  P.despierto = function () {
    var self = this;
    if (!nav.wakeLock || !this.codigo || this.vela || this.velaPide || doc.visibilityState === 'hidden') return;
    this.velaPide = true;
    try {
      nav.wakeLock.request('screen').then(function (v) {
        self.velaPide = false; self.vela = v;
        v.addEventListener('release', function () { self.vela = null; });
      }).catch(function () { self.velaPide = false; });
    } catch (e) { this.velaPide = false; }
  };
  P.taparAtras = function () { try { if (!root.history.state || !root.history.state.cl) root.history.pushState({ cl: 1 }, ''); } catch (e) {} };

  CL.PadApp = {
    iniciar: function (el, codigo) { var a = CL.PadApp.app = new App(el, codigo); a.iniciar(); return a; }
  };
})(window);
