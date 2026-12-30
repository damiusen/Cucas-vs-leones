/* La tele: sala, roles, partida, resultados. Es la única autoridad del juego. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {}, K = CL.CFG;
  CL.VISTA = CL.VISTA || { W: 1920, H: 1080, T: 54, X: 96, Y: 92 };

  var PASO = 1 / 60, DURA_ROLES = 5, DURA_CUENTA = 3, CIERRE = 2.2;
  var CORTE_INPUT = 700;       // ms sin noticias del stick hasta frenar al personaje
  var OLVIDO_SALA = 20;        // segundos que se guarda el lugar de alguien sin señal en la sala
  var NOMBRES_BOT = ['Ñoqui', 'Puntero', 'Asesor', 'Suplente', 'Vocero', 'Tesorero', 'Fiscal', 'Gestor', 'Escriba', 'Sereno', 'Bombo'];

  function Tele(raiz) {
    var self = this;
    this.canvas = raiz.querySelector('canvas');
    this.net = new CL.Net.Host();
    this.prox = 1; this.proxBot = 0; this.acum = 0; this.ultimo = 0; this.relojUi = 0; this.relojEstado = 0;
    this.enviado = {};         // último mensaje 'sala' por jugador, para no repetir
    var j = this.juego = CL.juego = {
      fase: 'arranque', faseT: 0, codigo: '', url: '', urlCorta: '', problema: null, saludador: false,
      jugadores: [], config: { mapa: CL.MAPAS[0].id, meta: CL.metaSugerida(0), metaAuto: true, bots: 0 },
      minimo: K.MIN_JUGADORES, leonesProx: 1, faltan: K.MIN_JUGADORES,
      sim: null, cuenta: 0, fin: null, sonido: false,
      porId: function (id) { for (var i = 0; i < j.jugadores.length; i++) if (j.jugadores[i].id === id) return j.jugadores[i]; return null; }
    };
    this.render = new CL.Render(this.canvas);
    this.ui = new CL.Pantallas(raiz.querySelector('.pantallas'));
    var gira = root.document.createElement('div'); gira.className = 'gira-tele'; gira.textContent = 'Girá el celular y tocá la pantalla'; raiz.appendChild(gira);

    this.ui.alPremio = function () { CL.Audio.sfx('premio'); };
    CL.Audio.desbloquear();        // hay teles que dejan sonar sin tocar nada
    // La letra puede llegar tarde: lo que se dibujó con la de reemplazo se rehace.
    try { root.document.fonts.load('40px "Lilita One"').then(function () { CL.Arte.limpiar(); }, function () {}); } catch (e) {}

    var falta = CL.Net.faltantes();
    if (falta.length) { j.problema = 'webrtc'; j.falta = falta; }
    else this.conectar();

    ['keydown', 'click', 'touchend'].forEach(function (n) {
      root.addEventListener(n, function () { CL.Audio.desbloquear(); if (n !== 'keydown') self.agrandar(); setTimeout(function () { self.sonar(); }, 60); });
    });
    root.document.addEventListener('visibilitychange', function () { self.ultimo = 0; self.despierta(); });
    this.despierta();
    root.requestAnimationFrame(function c(ms) { root.requestAnimationFrame(c); self.cuadro(ms); });
  }

  // Si la "tele" es un celular duplicando pantalla, que no se apague.
  Tele.prototype.despierta = function () {
    try { if (root.navigator.wakeLock && root.document.visibilityState === 'visible') root.navigator.wakeLock.request('screen').catch(function () {}); } catch (e) {}
  };

  Tele.prototype.conectar = function () {
    var self = this, j = this.juego, net = this.net;
    net.on('sala', function (cod) {
      var base = root.location.href.replace(/[?#].*$/, ''), b = CL.param('broker');
      j.codigo = cod; j.url = base + '?sala=' + cod + (b ? '&broker=' + b : '');
      j.urlCorta = base.replace(/^https?:\/\//, '').replace(/index\.html$/, '').replace(/\/$/, '');
      if (j.fase === 'arranque') { self.recordar(); self.irA('sala'); }
    });
    net.on('saludador', function (si) { j.saludador = si; if (si) j.problema = null; });
    net.on('error', function (q) { j.problema = q; });
    net.on('mensaje', function (en, m) { self.mensaje(en, m); });
    net.on('entrada', function (en, mx, my, toques) { self.entrada(en, mx, my, toques); });
    net.on('cerrado', function (en) { if (en.jug && en.jug.enlace === en) { en.jug.enlace = null; en.jug.sinSenal = Date.now(); } });
    net.abrir();
  };

  // Si la tele se cerró o recargó hace poco, vuelve con el mismo mapa, meta y bots.
  Tele.prototype.recordar = function () {
    if (!this.net.retoma) return;
    try {
      var c = JSON.parse(root.localStorage.getItem('cl-config') || 'null'); if (!c) return;
      if (CL.MAPAS.some(function (x) { return x.id === c.mapa; })) this.juego.config.mapa = c.mapa;
      this.juego.config.metaAuto = c.metaAuto !== false; if (c.meta > 0) this.juego.config.meta = c.meta;
      this.ponerBots(+c.bots || 0);
    } catch (e) {}
  };

  // Pantalla completa donde se pueda: importa cuando la "tele" es un celular duplicado.
  Tele.prototype.agrandar = function () {
    var d = root.document, e = d.documentElement;
    try {
      if (d.fullscreenElement || !e.requestFullscreen) return;
      var p = e.requestFullscreen();
      if (p && p.then) p.then(function () { try { root.screen.orientation.lock('landscape').catch(function () {}); } catch (x) {} }, function () {});
    } catch (x) {}
  };

  // ---------- Jugadores ----------
  function limpiarNombre(s) {
    s = String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim();
    return s.slice(0, 12) || 'Anónimo';
  }
  function limpiarSigla(s) { return CL.SIGLAS.indexOf(s) >= 0 ? s : CL.SIGLAS[0]; }

  Tele.prototype.colorLibre = function () {
    var usados = this.juego.jugadores.map(function (p) { return p.color; });
    for (var i = 0; i < CL.COLORES.length; i++) if (usados.indexOf(CL.COLORES[i]) < 0) return CL.COLORES[i];
    return CL.COLORES[this.prox % CL.COLORES.length];
  };
  Tele.prototype.humanos = function () { return this.juego.jugadores.filter(function (p) { return !p.bot; }); };
  Tele.prototype.listos = function () { return this.juego.jugadores.filter(function (p) { return p.bot || p.con; }); };

  Tele.prototype.mensaje = function (en, m) {
    var j = this.juego, p = en.jug;
    if (m.k === 'hola') { this.entra(en, m); return; }
    if (!p || p.enlace !== en) return;
    if (m.k === 'perfil') {
      p.nombre = limpiarNombre(m.nombre); p.sigla = limpiarSigla(m.sigla); this.presentar(p);
    } else if (p.delegado) {
      if (m.k === 'config' && j.fase === 'sala') {
        if (CL.MAPAS.some(function (x) { return x.id === m.mapa; })) j.config.mapa = m.mapa;
        j.config.metaAuto = !(m.meta > 0);
        if (m.meta > 0) j.config.meta = Math.max(K.META_MIN, Math.min(K.META_MAX, Math.round(m.meta)));
        this.ponerBots(+m.bots || 0);
        try { root.localStorage.setItem('cl-config', JSON.stringify(j.config)); } catch (e) {}
      } else if (m.k === 'arrancar' && j.fase === 'sala') this.arrancar();
      else if (m.k === 'revancha' && j.fase === 'fin' && j.faseT > 2) this.arrancar();
      else if (m.k === 'volver' && j.fase === 'fin') this.irA('sala');
    }
  };

  Tele.prototype.entra = function (en, m) {
    var j = this.juego, pid = String(m.pid || en.pid), p = null, i;
    for (i = 0; i < j.jugadores.length; i++) if (j.jugadores[i].pid === pid) p = j.jugadores[i];
    if (!p) {
      if (j.jugadores.length >= K.MAX_JUGADORES) {
        // Una persona siempre desplaza a un bot, salvo en plena partida.
        var bots = j.jugadores.filter(function (x) { return x.bot; });
        if (!bots.length || (j.fase !== 'sala' && j.fase !== 'fin')) { this.net.enviar(en, { k: 'lleno' }); return; }
        j.jugadores.splice(j.jugadores.indexOf(bots[bots.length - 1]), 1); j.config.bots--;
      }
      p = { id: 'j' + this.prox++, pid: pid, color: this.colorLibre(), bot: false, delegado: false, rol: null, vecesLeon: this.minLeon(), sinSenal: 0,
        espera: j.fase !== 'sala' && j.fase !== 'fin' };
      j.jugadores.push(p);
      CL.Audio.sfx('entra');
    } else if (p.enlace && p.enlace !== en) {
      var viejo = p.enlace, net = this.net;
      p.enlace = null; viejo.jug = null;
      net.enviar(viejo, { k: 'reemplazado' });
      setTimeout(function () { net.cerrar(viejo); }, 500);
    }
    p.nombre = limpiarNombre(m.nombre); p.sigla = limpiarSigla(m.sigla);
    p.enlace = en; en.jug = p; en.base = false; p.con = true;
    this.enviado[p.id] = '';
    this.elegirDelegado();
    this.presentar(p);
    this.enviarFase(p);
    this.sincronizar();
  };

  // El que llega tarde no arranca con más chances de ser león que el resto.
  Tele.prototype.minLeon = function () {
    var m = this.juego.jugadores.map(function (p) { return p.vecesLeon; });
    return m.length ? Math.min.apply(null, m) : 0;
  };

  Tele.prototype.elegirDelegado = function () {
    var hs = this.humanos(), actual = hs.filter(function (p) { return p.delegado; })[0];
    if (actual && (actual.con || Date.now() - actual.sinSenal < 6000)) return;
    var nuevo = hs.filter(function (p) { return p.con; })[0];
    if (!nuevo || nuevo === actual) return;
    if (actual) { actual.delegado = false; this.presentar(actual); }
    nuevo.delegado = true; this.presentar(nuevo);
  };

  Tele.prototype.ponerBots = function (n) {
    var j = this.juego, self = this;
    n = Math.max(0, Math.min(n, K.MAX_JUGADORES - this.humanos().length));
    var bots = j.jugadores.filter(function (p) { return p.bot; });
    while (bots.length > n) j.jugadores.splice(j.jugadores.indexOf(bots.pop()), 1);
    while (bots.length < n) {
      var usados = bots.map(function (b) { return b.nombre; });
      var nom = NOMBRES_BOT.filter(function (x) { return usados.indexOf(x) < 0; })[0] || 'Bot';
      var b = { id: 'b' + (++self.proxBot), nombre: nom, sigla: CL.SIGLAS[self.proxBot * 3 % CL.SIGLAS.length], color: self.colorLibre(),
        bot: true, con: true, delegado: false, rol: null, vecesLeon: self.minLeon(), espera: false };
      j.jugadores.push(b); bots.push(b);
    }
    j.config.bots = n;
  };

  Tele.prototype.entrada = function (en, mx, my, toques) {
    var p = en.jug, s = this.juego.sim;
    if (!p || p.enlace !== en) return;
    p.mx = mx; p.my = my;
    var e = s && s.porId[p.id];
    if (!en.base || p.botSuplente) {
      // Primer paquete de esta conexión: fija el contador para no inventar un botonazo.
      en.base = true; p.botSuplente = null;
      if (e) e.toques = e.toquesVistos = toques;
    }
    p.toques = toques;
    if (e && this.juego.fase === 'juego') s.entrada(p.id, mx, my, toques);
  };

  // ---------- Fases ----------
  Tele.prototype.irA = function (fase) {
    var j = this.juego;
    j.fase = fase; j.faseT = 0;
    if (fase === 'sala') { j.sim = null; j.fin = null; j.jugadores.forEach(function (p) { p.rol = null; p.espera = false; }); }
    var self = this;
    this.humanos().forEach(function (p) { self.enviarFase(p); });
    this.sincronizar(); this.sonar();
  };

  Tele.prototype.arrancar = function () {
    var j = this.juego, self = this;
    // Quien se distrajo un minuto (WhatsApp, pantalla bloqueada) juega igual: un bot lo cubre hasta que vuelva.
    var ya = Date.now(), van = j.jugadores.filter(function (p) { return p.bot || p.con || ya - p.sinSenal < 60000; });
    if (van.length < K.MIN_JUGADORES) { if (j.fase === 'fin') this.irA('sala'); return; }
    j.jugadores = j.jugadores.filter(function (p) { return p.bot || p.con || Date.now() - p.sinSenal < 60000; });
    j.jugadores.forEach(function (p) { p.espera = van.indexOf(p) < 0; p.rol = null; p.botSuplente = null; });
    // Rotación: son leones las personas presentes que menos veces lo fueron; empates al azar.
    // Si hay tan pocas personas que les tocaría siempre (jugar solo con bots), alternan: una de león, una de cuca.
    var n = CL.cuantosLeones(van.length), pocas = van.filter(function (p) { return !p.bot; }).length <= n;
    function turno(p) { return p.bot ? 2 : (pocas && p.ultimoLeon ? 3 : (p.con ? 0 : 1)); }
    var orden = CL.barajar(van, Math.random).sort(function (a, b) { return turno(a) - turno(b) || a.vecesLeon - b.vecesLeon; });
    orden.forEach(function (p, i) { p.ultimoLeon = i < n; p.rol = i < n ? 'leon' : 'cuca'; if (i < n) p.vecesLeon++; });
    if (j.config.metaAuto) j.config.meta = CL.metaSugerida(van.length);
    j.fin = null;
    j.sim = new CL.Sim(van.map(function (p) { return { id: p.id, rol: p.rol }; }),
      { mapa: j.config.mapa, meta: j.config.meta, semilla: Math.floor(Math.random() * 1e9) });
    van.forEach(function (p) {
      var e = j.sim.porId[p.id];
      if (p.bot) p.cerebro = new CL.Bot(j.sim, p.id, Math.floor(Math.random() * 1e9));
      else { e.toques = e.toquesVistos = p.toques || 0; }
    });
    this.acum = 0; this.apuro = false;
    this.irA('roles');
    self.ui.actualizar(j);
    setTimeout(function () { if (j.fase === 'roles') CL.Arte.precalentar(CL.VISTA.T, van); }, 700);
  };

  Tele.prototype.enviarFase = function (p) {
    var j = this.juego, m = { k: 'fase', fase: j.fase === 'arranque' ? 'sala' : j.fase, rol: p.rol, mapa: j.config.mapa, meta: j.config.meta };
    function nombre(id) { var x = j.porId(id); return x ? x.nombre : '—'; }
    if (p.espera && j.fase !== 'sala') m.fase = 'espera';
    m.leones = j.jugadores.filter(function (x) { return x.rol === 'leon'; }).map(function (x) { return x.nombre; });
    if (j.fase === 'roles') m.dura = Math.max(0, DURA_ROLES - j.faseT);
    if (j.fase === 'cuenta') m.dura = Math.max(0, DURA_CUENTA - j.faseT);
    if (j.fase === 'fin' && j.fin) {
      m.gana = j.fin.gana; m.motivo = j.fin.motivo;
      m.premios = j.fin.premios.map(function (a) { return { premio: a.premio, titulo: a.titulo, id: a.id, nombre: nombre(a.id), detalle: a.detalle }; });
    }
    this.net.enviar(p.enlace, m);
  };

  Tele.prototype.presentar = function (p) {
    this.net.enviar(p.enlace, { k: 'vos', id: p.id, nombre: p.nombre, sigla: p.sigla, color: p.color, delegado: p.delegado });
  };

  // Manda la sala a cada celular solo si cambió algo.
  Tele.prototype.sincronizar = function () {
    var j = this.juego, van = this.listos(), n = CL.cuantosLeones(Math.max(van.length, K.MIN_JUGADORES)), self = this;
    j.leonesProx = n; j.faltan = Math.max(0, K.MIN_JUGADORES - van.length);
    if (j.fase === 'sala' && j.config.metaAuto) j.config.meta = CL.metaSugerida(van.length);
    if (j.fase !== 'sala' && j.fase !== 'fin') return;
    var m = { k: 'sala',
      jugadores: j.jugadores.map(function (p) { return { id: p.id, nombre: p.nombre, sigla: p.sigla, color: p.color, bot: p.bot, con: p.con, delegado: p.delegado }; }),
      config: { mapa: j.config.mapa, meta: j.config.meta, metaAuto: j.config.metaAuto, bots: j.config.bots },
      metaSugerida: CL.metaSugerida(van.length),
      mapas: CL.MAPAS.map(function (x) { return { id: x.id, nombre: x.nombre, bajada: x.bajada }; }),
      faltan: j.faltan, leonesProx: n, maxBots: K.MAX_JUGADORES - this.humanos().length };
    var s = JSON.stringify(m);
    this.humanos().forEach(function (p) {
      if (!p.enlace || self.enviado[p.id] === s) return;
      self.enviado[p.id] = s; self.net.enviar(p.enlace, m);
    });
  };

  // ---------- Bucle ----------
  Tele.prototype.cuadro = function (ms) {
    var j = this.juego, dt = this.ultimo ? Math.min(0.12, (ms - this.ultimo) / 1000) : PASO;
    this.ultimo = ms;
    j.faseT += dt;
    if (j.fase === 'roles' && j.faseT >= DURA_ROLES) this.irA('cuenta');
    else if (j.fase === 'cuenta') {
      var c = Math.max(0, Math.ceil(DURA_CUENTA - j.faseT));
      if (c !== j.cuenta) { j.cuenta = c; if (c) CL.Audio.sfx('cuenta'); }
      if (j.faseT >= DURA_CUENTA) { this.irA('juego'); CL.Audio.sfx('ya'); }
    } else if (j.fase === 'juego') this.jugar(dt);
    this.render.cuadro(j, dt);
    this.relojUi -= dt;
    if (this.relojUi <= 0) {
      this.relojUi = 0.1; j.sonido = CL.Audio.listo();
      this.presencia(); this.sincronizar(); this.ui.actualizar(j);
    }
  };

  Tele.prototype.jugar = function (dt) {
    var j = this.juego, s = j.sim, self = this;
    this.acum += dt;
    while (this.acum >= PASO) {
      this.acum -= PASO;
      if (!s.fin) {
        for (var i = 0; i < j.jugadores.length; i++) {
          var p = j.jugadores[i], b = p.bot ? p.cerebro : p.botSuplente;
          if (b && s.porId[p.id]) b.pensar(PASO);
        }
        s.paso(PASO);
        s.eventos.forEach(function (ev) { self.evento(ev); });
      }
    }
    if (s.fin) {
      this.cierre = (this.cierre || 0) + dt;
      if (this.cierre >= CIERRE) {
        this.cierre = 0;
        j.fin = { gana: s.fin.gana, motivo: s.fin.motivo, premios: s.premios(), puntos: s.puntos, meta: s.meta, t: s.t };
        this.irA('fin');
      }
      return;
    }
    if (!this.apuro && s.tiempo <= K.ULTIMO_TRAMO) {
      this.apuro = true; this.sonar();
      this.humanos().forEach(function (p) { if (p.rol) self.avisar(p.id, { q: 'apuro' }); });
    }
    if (s.tiempo <= 10 && Math.ceil(s.tiempo) !== this.tic) { this.tic = Math.ceil(s.tiempo); CL.Audio.sfx('tictac'); }
    this.relojEstado -= dt;
    if (this.relojEstado <= 0) { this.relojEstado = 1 / K.ESTADO_HZ; this.mandarEstado(); }
  };

  Tele.prototype.mandarEstado = function () {
    var j = this.juego, s = j.sim, self = this;
    var presas = s.cucas.filter(function (c) { return c.estado === 'presa'; }).length;
    this.humanos().forEach(function (p) {
      var e = s.porId[p.id]; if (!e || !p.enlace) return;
      self.net.enviar(p.enlace, { k: 'e', est: e.estado, cd: Math.round(e.cooldown * 100) / 100, pts: s.puntos, meta: s.meta, t: Math.ceil(s.tiempo),
        pel: s.peligro(p.id), gas: Math.round(e.gas / K.GAS_MAX * 100) / 100, inm: e.inmune > 0,
        libres: s.cucas.length - presas, presas: presas, lib: Math.round(s.liberando * 100) / 100 });
    });
  };

  Tele.prototype.avisar = function (id, m) {
    var p = this.juego.porId(id); if (!p || p.bot) return;
    m.k = 'av'; this.net.enviar(p.enlace, m);
  };

  var SONIDO = { captura: 'captura', libera: 'libera', zarpazo: 'zarpazo', aviso: 'aviso', pifia: 'pifia', gas: 'gas', tunel: 'tunel', aparece: 'aparece' };

  Tele.prototype.evento = function (ev) {
    var j = this.juego, self = this;
    function nom(id) { var p = j.porId(id); return p ? p.nombre : ''; }
    this.render.evento(ev, j);
    var pan = ev.x === undefined ? 0 : (ev.x / 16 - 1) * 0.6;
    if (ev.tipo === 'junta') CL.Audio.sfx(ev.objeto === 'caja' ? 'caja' : 'junta', { pan: pan });
    else if (ev.tipo === 'fin') { CL.Audio.musica('no'); CL.Audio.sfx(ev.gana === 'cucas' ? 'ganan-cucas' : 'ganan-leones'); this.mandarEstado(); }
    else if (SONIDO[ev.tipo]) CL.Audio.sfx(SONIDO[ev.tipo], { pan: pan });

    if (ev.tipo === 'captura') { this.avisar(ev.leon, { q: 'capture', con: nom(ev.cuca) }); this.avisar(ev.cuca, { q: 'capturado', con: nom(ev.leon) }); }
    else if (ev.tipo === 'junta') this.avisar(ev.cuca, { q: 'junte', pts: ev.puntos });
    else if (ev.tipo === 'pifia') this.avisar(ev.leon, { q: 'pifie' });
    else if (ev.tipo === 'sale') { CL.Audio.sfx('puerta', { pan: pan }); this.avisar(ev.cuca, { q: 'liberado', con: '' }); }
    else if (ev.tipo === 'gas') this.avisar(ev.cuca, { q: 'gas' });
    else if (ev.tipo === 'libera') {
      this.avisar(ev.cuca, { q: 'libere', pts: ev.cuantas });
      ev.presas.forEach(function (id) { self.avisar(id, { q: 'liberado', con: nom(ev.cuca) }); });
    }
  };

  // Quién sigue ahí; en partida, un bot cubre al que perdió la señal hasta que vuelva.
  Tele.prototype.presencia = function () {
    var j = this.juego, ahora = Date.now(), self = this, s = j.sim, enJuego = j.fase === 'juego';
    this.humanos().forEach(function (p) {
      var callado = p.enlace ? (ahora - p.enlace.visto) / 1000 : 99, con = callado < 3;
      if (p.con && !con) p.sinSenal = ahora - (p.enlace ? callado * 1000 : 0);
      p.con = con;
      var e = s && s.porId[p.id];
      // Microcorte: sigue con el último rumbo; si dura más, frena para no irse solo contra el león.
      if (e && enJuego && !p.botSuplente && p.enlace && ahora - (p.enlace.vistoInput || 0) > CORTE_INPUT) e.mx = e.my = 0;
      if (!con && e && enJuego) {
        if (!p.botSuplente) {
          e.mx = e.my = 0;
          if (ahora - p.sinSenal > K.BOT_POR_DESCONEXION * 1000) p.botSuplente = new CL.Bot(s, p.id, ahora & 0xffff);
        }
      }
    });
    if (j.fase === 'sala') {
      var antes = j.jugadores.length;
      j.jugadores = j.jugadores.filter(function (p) { return p.bot || p.con || ahora - p.sinSenal < OLVIDO_SALA * 1000; });
      if (antes !== j.jugadores.length) self.ponerBots(j.config.bots);
    }
    this.elegirDelegado();
  };

  Tele.prototype.sonar = function () {
    var f = this.juego.fase;
    if (f === 'sala' || f === 'fin' || f === 'roles') CL.Audio.musica('sala');
    else if (f === 'juego' && this.juego.sim && !this.juego.sim.fin) CL.Audio.musica(this.apuro ? 'apuro' : 'juego');
    else CL.Audio.musica('no');
  };

  CL.Tele = Tele;
})(window);
