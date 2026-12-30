/* Red: PeerJS para el saludo inicial, después WebRTC directo tele <-> celular.
   Dos canales por celular:
     - confiable y ordenado (PeerJS, JSON): entrar, sala, estado, avisos.
     - rápido sin reintentos (binario): stick + botón, y el ping. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  var PREFIJO = 'cucas-leon-v1-', CANAL_RAPIDO = 100;
  var LETRAS = 'ABCDEFGHJKLMNPRSTUVWXYZ';   // sin I, O, Q: se confunden

  function param(n) {
    var m = new RegExp('[?&]' + n + '=([^&#]*)').exec(root.location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
  }
  CL.param = param;

  // ?broker=host:puerto usa un saludador propio (pruebas, o si se cae el público).
  function opcionesPeer() {
    var o = { debug: 0 }, b = param('broker');
    if (b) {
      var p = b.split(':');
      o.host = p[0]; o.port = +(p[1] || 9000); o.path = '/'; o.secure = false;
      o.config = { iceServers: [] };
    }
    return o;
  }

  function Emisor() { this._f = {}; }
  Emisor.prototype.on = function (n, f) { (this._f[n] = this._f[n] || []).push(f); return this; };
  Emisor.prototype.emitir = function (n, a, b, c, d) {
    (this._f[n] || []).slice().forEach(function (f) { f(a, b, c, d); });
  };

  /** Qué le falta a este navegador para jugar. [] = todo bien. */
  function faltantes() {
    var f = [];
    if (!root.WebSocket) f.push('websocket');
    if (!root.RTCPeerConnection) f.push('webrtc');
    else {
      try {
        var pc = new root.RTCPeerConnection();
        if (!pc.createDataChannel) f.push('datachannel'); else pc.createDataChannel('x').close();
        pc.close();
      } catch (e) { f.push('webrtc'); }
    }
    if (!root.Peer) f.push('peerjs');
    return f;
  }

  function abrirRapido(conn, alRecibir, alTexto) {
    try {
      var c = conn.peerConnection.createDataChannel('rapido',
        { negotiated: true, id: CANAL_RAPIDO, ordered: false, maxRetransmits: 0 });
      c.binaryType = 'arraybuffer';
      c.onmessage = function (ev) {
        if (typeof ev.data === 'string') { if (alTexto) alTexto(ev.data); }
        else if (ev.data instanceof ArrayBuffer && ev.data.byteLength) alRecibir(new DataView(ev.data));
      };
      c.onerror = function () {};
      return c;
    } catch (e) { return null; }
  }

  // ================= TELE =================
  // Eventos: 'sala'(codigo) 'saludador'(bool conectado) 'mensaje'(enlace, obj)
  //          'entrada'(enlace, mx, my, toques) 'cerrado'(enlace) 'error'(tipo)
  function Host() {
    Emisor.call(this);
    this.codigo = ''; this.enlaces = []; this._intentos = 0;
  }
  Host.prototype = Object.create(Emisor.prototype);

  Host.prototype.abrir = function () {
    var self = this, guardado = '';
    try {
      guardado = root.sessionStorage.getItem('cl-sala') || '';
      // Si el navegador de la tele se cerró, retoma la sala de hace un rato: los celulares la están buscando.
      var v = JSON.parse(root.localStorage.getItem('cl-sala') || 'null');
      if (!guardado && v && Date.now() - v.t < 6 * 3600e3) guardado = v.c;
    } catch (e) {}
    this.retoma = !!guardado;
    this._abrir(/^[A-Z]{4}$/.test(param('codigo')) ? param('codigo') : (guardado || nuevoCodigo()));
    setInterval(function () { self._latido(); }, 1000);
  };

  function nuevoCodigo() {
    var s = ''; for (var i = 0; i < 4; i++) s += LETRAS.charAt(Math.floor(Math.random() * LETRAS.length)); return s;
  }

  Host.prototype._abrir = function (codigo) {
    var self = this, listo = false;
    var peer = this.peer = new root.Peer(PREFIJO + codigo, opcionesPeer());
    peer.on('open', function () {
      listo = true; self._intentos = 0;
      if (self.codigo !== codigo) {
        self.codigo = codigo;
        try { root.sessionStorage.setItem('cl-sala', codigo); root.localStorage.setItem('cl-sala', JSON.stringify({ c: codigo, t: Date.now() })); } catch (e) {}
        self.emitir('sala', codigo);
      }
      self.emitir('saludador', true);
    });
    peer.on('open', function () { self._vigilar(peer); });
    setTimeout(function () { if (!listo && self.peer === peer && !peer.destroyed) { self.emitir('error', 'saludador'); peer.destroy(); self._abrir(codigo); } }, 12000);
    peer.on('connection', function (conn) { self._entrante(conn); });
    peer.on('disconnected', function () {
      if (self.peer !== peer || peer.destroyed) return;
      self.emitir('saludador', false);
      // Los celulares ya conectados siguen jugando; esto solo afecta a los que quieran entrar.
      setTimeout(function () { if (self.peer === peer && !peer.destroyed && peer.disconnected) { try { peer.reconnect(); } catch (e) {} } }, 2500);
    });
    peer.on('error', function (err) {
      if (self.peer !== peer) return;
      if (err.type === 'unavailable-id' && !self.codigo) {
        // Tras recargar la tele, el código viejo tarda unos segundos en liberarse.
        self._intentos++;
        peer.destroy();
        var otro = self._intentos > 4 ? nuevoCodigo() : codigo;
        setTimeout(function () { self._abrir(otro); }, 1500);
      } else if (!listo && (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed')) {
        self.emitir('error', 'saludador');
        peer.destroy();
        setTimeout(function () { self._abrir(codigo); }, 3000);
      } else if (err.type === 'browser-incompatible') self.emitir('error', 'webrtc');
    });
  };

  // Tras un corte el WebSocket puede quedar "abierto" pero muerto. Se manda un mensaje a sí misma
  // por el saludador; si antes volvía y deja de volver, lo da por caído y reconecta.
  Host.prototype._vigilar = function (peer) {
    var so = peer.socket, eco = 0, self = this;
    if (!so || peer._vigia) return;
    peer._vigia = setInterval(function () {
      if (peer.destroyed || self.peer !== peer) { clearInterval(peer._vigia); return; }
      if (peer.disconnected) { if (eco) eco = Date.now(); return; }
      if (eco && Date.now() - eco > 10000) { eco = Date.now(); peer.disconnect(); return; }
      try { so.send({ type: 'CANDIDATE', dst: peer.id, payload: { connectionId: 'eco' } }); } catch (e) {}
    }, 3000);
    so.on('message', function (m) {
      if (!m || !m.payload || m.payload.connectionId !== 'eco') return;
      eco = Date.now();
      try { peer._lostMessages.delete('eco'); } catch (e) {}
    });
  };

  Host.prototype._entrante = function (conn) {
    var self = this;
    var en = { conn: conn, pid: (conn.metadata || {}).pid || conn.peer, visto: Date.now(), seq: -1, abierto: false, cerrado: false, rapido: null };
    conn.on('open', function () {
      en.abierto = true; en.visto = Date.now();
      en.rapido = abrirRapido(conn, function (v) { self._rapido(en, v); });
      self.enlaces.push(en);
    });
    conn.on('data', function (d) {
      en.visto = Date.now();
      if (!d || typeof d !== 'object') return;
      if (d.k === 'i') self._input(en, d.s, d.x / 127, d.y / 127, d.b);
      else if (d.k === 'ping') self.enviar(en, { k: 'pong', t: d.t });
      else self.emitir('mensaje', en, d);
    });
    conn.on('close', function () { self._cerrar(en); });
    conn.on('error', function () { self._cerrar(en); });
  };

  Host.prototype._rapido = function (en, v) {
    en.visto = Date.now();
    var tipo = v.getUint8(0);
    if (tipo === 1 && v.byteLength >= 6) this._input(en, v.getUint16(1), v.getInt8(3) / 127, v.getInt8(4) / 127, v.getUint8(5));
    else if (tipo === 2) {
      v.setUint8(0, 3);
      try { en.rapido.send(v.buffer); } catch (e) {}
    }
  };

  // Descarta lo que llega tarde: siempre vale el paquete más nuevo.
  Host.prototype._input = function (en, seq, mx, my, toques) {
    if (en.seq >= 0) { var d = (seq - en.seq) & 0xffff; if (d === 0 || d > 0x7fff) return; }
    en.seq = seq; en.vistoInput = Date.now(); this.recibidos = (this.recibidos || 0) + 1;
    this.emitir('entrada', en, mx, my, toques);
  };

  // El estado periódico va en 14 bytes por el canal sin reintentos: si se pierde, ya viene otro,
  // y nunca frena a los avisos importantes. Sin cambios se manda solo cada medio segundo.
  function armarEstado(o) {
    var v = new DataView(new ArrayBuffer(14));
    function b(i, n) { v.setUint8(i, Math.max(0, Math.min(255, Math.round(n)))); }
    b(0, 4);
    b(3, (o.est === 'presa' ? 1 : 0) | (o.inm ? 2 : 0) | (o.pel << 2));
    b(4, o.cd * 40); b(5, o.pts); b(6, o.meta); v.setUint16(7, Math.max(0, o.t));
    b(9, o.gas * 100); b(10, o.lib * 100); b(11, o.libres); b(12, o.presas);
    return v;
  }
  function leerEstado(v) {
    var f = v.getUint8(3);
    return { k: 'e', est: f & 1 ? 'presa' : 'libre', inm: !!(f & 2), pel: (f >> 2) & 3, cd: v.getUint8(4) / 40, pts: v.getUint8(5), meta: v.getUint8(6),
      t: v.getUint16(7), gas: v.getUint8(9) / 100, lib: v.getUint8(10) / 100, libres: v.getUint8(11), presas: v.getUint8(12) };
  }

  Host.prototype._estado = function (en, obj) {
    var v = armarEstado(obj), firma = obj.est + obj.inm + obj.pel + '|' + (obj.cd > 0) + obj.pts + '|' + obj.t + '|' + obj.gas + obj.lib + obj.libres + '|' + obj.presas;
    var ahora = Date.now();
    if (firma === en.firma && ahora - en.ultE < 450) return true;
    if (en.rapido.bufferedAmount > 400) return true;
    en.firma = firma; en.ultE = ahora; en.seqE = ((en.seqE || 0) + 1) & 0xffff;
    v.setUint16(1, en.seqE);
    try { en.rapido.send(v.buffer); return true; } catch (e) { return false; }
  };

  Host.prototype.enviar = function (en, obj) {
    if (!en || en.cerrado || !en.abierto) return;
    var dc = en.conn.dataChannel;
    if (obj.k === 'e') {
      if (en.rapido && en.rapido.readyState === 'open' && this._estado(en, obj)) return;
      if (dc && dc.bufferedAmount > 2000) return;
    }
    if (obj.k === 'av' || obj.k === 'fase') {
      en.n = (en.n || 0) + 1; obj.n = en.n;
      var txt = JSON.stringify(obj);
      if (txt.length < 1100) [0, 25, 70, 200, 420].forEach(function (ms) {
        setTimeout(function () { if (!en.cerrado && en.rapido && en.rapido.readyState === 'open') { try { en.rapido.send(txt); } catch (e) {} } }, ms);
      });
    }
    try { en.conn.send(obj); } catch (e) {}
  };

  Host.prototype.cerrar = function (en) { try { en.conn.close(); } catch (e) {} this._cerrar(en); };

  Host.prototype._cerrar = function (en) {
    if (en.cerrado) return;
    en.cerrado = true;
    var i = this.enlaces.indexOf(en); if (i >= 0) this.enlaces.splice(i, 1);
    this.emitir('cerrado', en);
  };

  Host.prototype._latido = function () {
    var ahora = Date.now(), self = this;
    this.enlaces.slice().forEach(function (en) { if (ahora - en.visto > 180000) self.cerrar(en); });
  };

  // ================= CELULAR =================
  // Pensado para wifi malo:
  //  - solo se transmite cuando el pulgar cambia de verdad (64 direcciones, 8 fuerzas);
  //  - cada cambio sale enseguida y se repite unas veces por si se pierde, sin esperar confirmación;
  //  - quieto o sin cambios, alcanza con un latido;
  //  - si hay silencio se arma otra conexión SIN cortar la vieja, y gana la primera que ande.
  // Eventos: 'conexion'('conectando'|'lista'|'perdida'|'sin-sala'|'sin-internet') 'mensaje'(obj) 'ping'(ms, via)
  var LATIDO = 70, MINIMO = 45, SILENCIO = 4500;

  function Pad(codigo, pid) {
    Emisor.call(this);
    this.codigo = codigo; this.pid = pid;
    this.x = 0; this.y = 0; this.toques = 0; this.seq = 0;
    this.estado = ''; this.ms = 0; this.via = ''; this.enviados = 0;
    this.ritmo = 500;        // ms entre latidos fuera de la partida; en partida baja a 1000/INPUT_HZ
    this._ult = 0; this._rep = 0; this._raf = 0; this._ex = 0; this._ey = 0; this._espera = 600; this._pongs = 0;
    this.actual = null;      // enlace en uso {peer, conn, rapido}
    this.intento = null;     // enlace que se está armando
  }
  Pad.prototype = Object.create(Emisor.prototype);

  Pad.prototype._pone = function (e) { if (this.estado !== e) { this.estado = e; this.emitir('conexion', e); } };

  Pad.prototype.abrir = function () {
    var self = this;
    this._pone('conectando');
    this._conectar();
    setInterval(function () { self._latido(); }, 1000);
    setInterval(function () { self._tic(); }, 1000 / CL.CFG.INPUT_HZ);
    var revisar = function () {
      if (root.document.visibilityState === 'hidden') { self._oculto = Date.now(); return; }
      self._oculto = 0;
      self._espera = 300;
      if (self.actual) { self._visto = Math.min(self._visto, Date.now() - SILENCIO + 1500); self._ping(); }
      else if (!self.intento) self._conectar();
    };
    root.document.addEventListener('visibilitychange', revisar);
    root.addEventListener('pageshow', revisar);
    root.addEventListener('online', revisar);
  };

  function tirar(a) {
    if (!a) return;
    a.muerto = true; clearTimeout(a.tope);
    try { a.peer.destroy(); } catch (e) {}
  }

  Pad.prototype._conectar = function () {
    var self = this;
    clearTimeout(this._reint); tirar(this.intento);
    var a = this.intento = { peer: new root.Peer(opcionesPeer()), conn: null, rapido: null, abierto: false, muerto: false };
    function falla(estado) {
      if (a.muerto) return;
      var era = self.actual === a;
      tirar(a);
      if (self.intento === a) self.intento = null;
      if (era) self.actual = null;
      // La sala ya no existe y hace rato que no llega nada: no hay nada que esperar de la conexión vieja.
      if (estado === 'sin-sala' && self.actual && Date.now() - self._visto > 20000) { tirar(self.actual); self.actual = null; }
      if (self.actual) { if (self.estado === 'lista') return; }      // la vieja revivió: no hace falta otra
      else self._pone(estado || (self._alguna ? 'perdida' : 'conectando'));
      if (self.intento) return;
      clearTimeout(self._reint);
      self._reint = setTimeout(function () { if (!self.intento && self.estado !== 'lista') self._conectar(); }, self._espera);
      self._espera = Math.min(4000, self._espera * 1.6);
    }
    a.falla = falla;
    a.tope = setTimeout(function () { falla(self._alguna ? 'perdida' : 'sin-internet'); }, 15000);
    a.peer.on('open', function () {
      if (a.muerto || a.conn) return;
      var conn = a.conn = a.peer.connect(PREFIJO + self.codigo, { reliable: true, serialization: 'json', metadata: { pid: self.pid } });
      conn.on('open', function () {
        if (a.muerto) return;
        clearTimeout(a.tope);
        var vieja = self.actual;
        self.actual = a; self.intento = null; a.abierto = true;
        if (vieja) setTimeout(function () { tirar(vieja); }, 400);
        self._alguna = true; self._visto = Date.now(); self._espera = 600; self._pongs = 0; self._seqE = -1; self._vistos = {}; self._ultFase = 0;
        a.rapido = abrirRapido(conn, function (v) { self._llega(a, v); },
          function (t) { var d; try { d = JSON.parse(t); } catch (e) { return; } if (a === self.actual) { self._vive(); self._una(d); } });
        self.estado = self.estado === 'lista' ? 'perdida' : self.estado;   // conexión nueva: hay que volver a saludar
        self._pone('lista');
        self._rep = 3; self._ping();
      });
      conn.on('data', function (d) {
        if (a !== self.actual) return;
        self._vive();
        if (d && d.k === 'pong') self._pong(d.t); else self._una(d);
      });
      conn.on('close', function () { falla('perdida'); });
      conn.on('error', function () { falla('perdida'); });
    });
    a.peer.on('error', function (err) {
      if (err.type === 'peer-unavailable') falla('sin-sala');
      else if (!a.abierto) falla(self._alguna ? 'perdida' : 'sin-internet');
      // Abierta la conexión, que se caiga internet o el saludador no importa: la partida va por el wifi.
    });
  };

  // Llegó algo por la conexión en uso: si se la daba por perdida, revivió.
  Pad.prototype._vive = function () {
    this._visto = Date.now();
    if (this.estado !== 'lista') {
      if (this.intento) { tirar(this.intento); this.intento = null; }
      clearTimeout(this._reint);
      this._pone('lista');
    }
  };

  // Avisos y cambios de fase llegan repetidos por los dos canales: vale la primera copia,
  // y un cambio de fase viejo que llega tarde no pisa al nuevo.
  Pad.prototype._una = function (d) {
    if (!d || typeof d !== 'object') return;
    if (d.n) {
      if (this._vistos[d.n]) return;
      this._vistos[d.n] = 1;
      if (d.k === 'fase') { if (d.n < this._ultFase) return; this._ultFase = d.n; }
    }
    this.emitir('mensaje', d);
  };

  Pad.prototype._llega = function (a, v) {
    if (a !== this.actual) return;
    this._vive();
    var tipo = v.getUint8(0);
    if (tipo === 3) this._pong(v.getUint32(1));
    else if (tipo === 4 && v.byteLength >= 14) {
      var s = v.getUint16(1), d = (s - this._seqE) & 0xffff;
      if (this._seqE >= 0 && (d === 0 || d > 0x7fff)) return;
      this._seqE = s;
      this.emitir('mensaje', leerEstado(v));
    }
  };

  Pad.prototype.enviar = function (obj) { if (this.actual) { try { this.actual.conn.send(obj); return true; } catch (e) {} } return false; };

  function redondear(mx, my) {
    var l = Math.min(1, Math.sqrt(mx * mx + my * my));
    if (l < 0.03) return { x: 0, y: 0 };
    var a = Math.round(Math.atan2(my, mx) / (Math.PI / 32)) * (Math.PI / 32), f = Math.max(1, Math.round(l * 8)) / 8;
    return { x: Math.round(Math.cos(a) * f * 127), y: Math.round(Math.sin(a) * f * 127) };
  }

  /** Llamar en cada movimiento del pulgar: transmite solo si cambió algo que se note. */
  Pad.prototype.mover = function (mx, my) {
    var q = redondear(mx, my);
    if (q.x === this.x && q.y === this.y) return;
    var frena = !q.x && !q.y, arranca = !this.x && !this.y;
    // Se compara con lo último TRANSMITIDO, así un giro lento tampoco se atrasa.
    var giro = Math.abs(Math.atan2(this._ey * q.x - this._ex * q.y, this._ex * q.x + this._ey * q.y));
    this.x = q.x; this.y = q.y;
    if (frena || arranca || giro > 0.3) this._rafaga();
    else { this._rep = Math.max(this._rep, 2); if (Date.now() - this._ult >= 33) this._mandar(); }
  };
  Pad.prototype.tocar = function () { this.toques = (this.toques + 1) & 255; this._rafaga(); };

  // Lo que se tiene que sentir ya: sale en el acto y se repite a los 12, 30 y 60 ms por si se pierde.
  Pad.prototype._rafaga = function () {
    var self = this, n = ++this._raf;
    this._mandar();
    [12, 30, 60].forEach(function (ms) { setTimeout(function () { if (n === self._raf) self._mandar(); }, ms); });
    this._rep = 6;           // y sigue insistiendo ~0,3 s, lo que dura un microcorte
  };

  Pad.prototype._tic = function () {
    var hace = Date.now() - this._ult;
    if (this._rep > 0 ? hace >= MINIMO : hace >= Math.max(LATIDO, this.ritmo) - 5) this._mandar();
  };

  Pad.prototype._mandar = function () {
    var a = this.actual;
    if (!a || this._ausente()) return;
    this._ult = Date.now(); this._ex = this.x; this._ey = this.y;
    if (a.rapido && a.rapido.readyState === 'open') {
      if (a.rapido.bufferedAmount > 120) return;      // cola llena: que salga lo próximo, que es más nuevo
      this.seq = (this.seq + 1) & 0xffff; if (this._rep > 0) this._rep--;
      var v = new DataView(new ArrayBuffer(6));
      v.setUint8(0, 1); v.setUint16(1, this.seq); v.setInt8(3, this.x); v.setInt8(4, this.y); v.setUint8(5, this.toques);
      try { a.rapido.send(v.buffer); this.enviados++; return; } catch (e) {}
    }
    this.seq = (this.seq + 1) & 0xffff; if (this._rep > 0) this._rep--;
    this.enviar({ k: 'i', s: this.seq, x: this.x, y: this.y, b: this.toques }); this.enviados++;
  };

  // En segundo plano se calla (tras avisar que soltó el stick), así la tele pone un bot en su lugar.
  Pad.prototype._ausente = function () { return !!this._oculto && Date.now() - this._oculto > 400; };

  function reloj() { return Math.floor(root.performance.now()) >>> 0; }

  Pad.prototype._ping = function () {
    var a = this.actual; if (!a || this._ausente()) return;
    if (a.rapido && a.rapido.readyState === 'open') {
      var v = new DataView(new ArrayBuffer(5)); v.setUint8(0, 2); v.setUint32(1, reloj());
      try { a.rapido.send(v.buffer); return; } catch (e) {}
    }
    this.enviar({ k: 'ping', t: reloj() });
  };
  Pad.prototype._pong = function (t) {
    var ms = reloj() - t; if (ms < 0 || ms > 20000) return;
    this.ms = this._pongs ? this.ms * 0.7 + ms * 0.3 : ms;
    if (this._pongs++ % 10 === 1) this._ruta();
    this.emitir('ping', Math.round(this.ms), this.via);
  };

  // ¿Va directo por el wifi o rebota por internet?
  Pad.prototype._ruta = function () {
    var self = this;
    try {
      this.actual.conn.peerConnection.getStats().then(function (st) {
        var par = null, cand = {};
        st.forEach(function (r) {
          if (r.type === 'candidate-pair' && (r.selected || (r.nominated && r.state === 'succeeded'))) par = r;
          if (r.type === 'local-candidate' || r.type === 'remote-candidate') cand[r.id] = r;
        });
        if (!par) return;
        var l = (cand[par.localCandidateId] || {}).candidateType, r = (cand[par.remoteCandidateId] || {}).candidateType;
        self.via = l === 'relay' || r === 'relay' ? 'internet' : 'directa';
      }).catch(function () {});
    } catch (e) {}
  };

  /** Corta todo y no vuelve a intentar (otra pestaña tomó el lugar). */
  Pad.prototype.cerrar = function () {
    this._conectar = function () {};
    clearTimeout(this._reint); tirar(this.intento); tirar(this.actual); this.intento = this.actual = null;
  };

  Pad.prototype._latido = function () {
    if (!this.actual || this._ausente()) return;
    this._ping();
    if (Date.now() - this._visto > SILENCIO) {
      this._pone('perdida');
      if (!this.intento) this._conectar();
    }
  };

  CL.Net = { Host: Host, Pad: Pad, faltantes: faltantes };
})(window);
