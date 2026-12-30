/* Simulación pura: sin DOM, sin red, determinista con semilla.
   Corre igual en la tele y en Node (tests y balance). */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  if (typeof module !== 'undefined' && module.exports && !CL.cargarMapa) require('./maps.js');
  var K = CL.CFG;

  function azar(semilla) {           // mulberry32
    var a = semilla >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  CL.azar = azar;

  function dist(a, b) { var x = a.x - b.x, y = a.y - b.y; return Math.sqrt(x * x + y * y); }
  function difAng(a, b) { var d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
  CL.difAng = difAng;

  /** jugadores: [{id, rol:'cuca'|'leon'}]  op: {mapa, meta, semilla} */
  function Sim(jugadores, op) {
    this.mapa = CL.cargarMapa(op.mapa);
    this.rnd = azar(op.semilla === undefined ? 1 : op.semilla);
    this.meta = op.meta;
    this.puntos = 0;
    this.tiempo = K.DURACION;      // lo que falta
    this.t = 0;                    // lo que pasó
    this.pausa = 0;                // micro-pausa al capturar
    this.fin = null;               // {gana:'cucas'|'leones', motivo:'meta'|'tiempo'|'presas'}
    this.eventos = [];             // se vacía al empezar cada paso
    this.objetos = [];
    this.porAparecer = [];
    this.liberando = 0;            // 0..1 progreso en Comodoro Py
    this.proxObjeto = 1;
    this.gente = [];
    this.porId = {};
    var ic = 0, il = 0, m = this.mapa, self = this;
    var pc = barajar(m.cucas, this.rnd), pl = barajar(m.leones, this.rnd);
    jugadores.forEach(function (j) {
      var leon = j.rol === 'leon';
      var p = leon ? pl[il++ % pl.length] : pc[ic++ % pc.length];
      var e = {
        id: j.id, rol: j.rol, x: p.x, y: p.y,
        ang: leon ? Math.PI : 0,   // hacia dónde mira, radianes, 0 = derecha
        mx: 0, my: 0,              // stick, ya con zona muerta, |m| <= 1
        toques: 0, toquesVistos: 0,// contador de botón (soporta paquetes perdidos)
        vel: 0,                    // velocidad real del último paso
        paso: 0,                   // distancia acumulada, para animar patas
        estado: 'libre',           // cuca: libre | presa
        celda: -1, presaDesde: 0,
        inmune: K.INMUNIDAD_INICIO,
        mareo: 0, gas: 0, enCano: false, bocaEntrada: null,
        tunel: null, tunelVeto: null,   // {t, pos, sentido}
        // Zarpazo (solo león): fase nada|aviso|estira|vuelve|clavado
        pedido: false, fase: 'nada', faseT: 0, brazo: 0, brazoAng: 0, brazoMax: 0, cooldown: 0, acerto: null,
        stats: { capturas: 0, puntos: 0, objetos: 0, liberadas: 0, distancia: 0, presaTiempo: 0 }
      };
      if (!leon && ic > pc.length) { e.x += (self.rnd() - 0.5) * 0.4; e.y += (self.rnd() - 0.5) * 0.4; }
      self.gente.push(e); self.porId[e.id] = e;
    });
    this.cucas = this.gente.filter(function (e) { return e.rol === 'cuca'; });
    this.leones = this.gente.filter(function (e) { return e.rol === 'leon'; });
    var n = this.cucas.length <= 4 ? K.OBJETOS_POCOS : K.OBJETOS_MUCHOS;
    for (var i = 0; i < n; i++) this.nuevoObjeto();
    this.eventos = [];
  }

  function barajar(a, rnd) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  CL.barajar = barajar;

  /** Entrada de un jugador. mx,my en [-1,1]; toques = contador acumulado del botón. */
  Sim.prototype.entrada = function (id, mx, my, toques) {
    var e = this.porId[id]; if (!e) return;
    var l = Math.sqrt(mx * mx + my * my);
    if (!(l > 0.02)) { mx = 0; my = 0; } else if (l > 1) { mx /= l; my /= l; }
    e.mx = mx; e.my = my;
    if (toques !== undefined) e.toques = toques;
  };

  Sim.prototype.paso = function (dt) {
    this.eventos = [];
    if (this.fin) return;
    if (this.pausa > 0) { this.pausa -= dt; return; }
    this.t += dt; this.tiempo = Math.max(0, this.tiempo - dt);
    var i;
    for (i = 0; i < this.leones.length; i++) this.pasoLeon(this.leones[i], dt);
    for (i = 0; i < this.cucas.length; i++) this.pasoCuca(this.cucas[i], dt);
    this.contactos();
    this.objetosPaso(dt);
    this.carcel(dt);
    if (!this.fin) {
      if (this.puntos >= this.meta) this.terminar('cucas', 'meta');
      else if (this.cucas.every(function (c) { return c.estado === 'presa'; })) this.terminar('leones', 'presas');
      else if (this.tiempo <= 0) this.terminar('leones', 'tiempo');
    }
  };

  Sim.prototype.terminar = function (gana, motivo) {
    this.fin = { gana: gana, motivo: motivo };
    this.eventos.push({ tipo: 'fin', gana: gana, motivo: motivo });
  };

  // ---------- Movimiento ----------
  Sim.prototype.mover = function (e, dx, dy, r) {
    var leon = e.rol === 'leon', x0 = e.x, y0 = e.y, m = this.mapa;
    // El borde del radio con dos pasadas alcanza a esta velocidad (0,08 casillas por paso).
    e.x += dx; e.y += dy;
    for (var n = 0; n < 2; n++) {
      var tx0 = Math.floor(e.x - r), tx1 = Math.floor(e.x + r), ty0 = Math.floor(e.y - r), ty1 = Math.floor(e.y + r);
      for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) {
        if (!m.bloquea(tx, ty, leon)) continue;
        var cx = Math.max(tx, Math.min(e.x, tx + 1)), cy = Math.max(ty, Math.min(e.y, ty + 1));
        var ox = e.x - cx, oy = e.y - cy, d2 = ox * ox + oy * oy;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) { var d = Math.sqrt(d2), k = (r - d) / d; e.x += ox * k; e.y += oy * k; }
        else { e.x = x0; e.y = y0; }
      }
    }
    // Ayuda en esquinas: si apunta a un hueco y choca con el canto, lo acomoda.
    var ax = e.x - x0, ay = e.y - y0, hecho = Math.sqrt(ax * ax + ay * ay), quiso = Math.sqrt(dx * dx + dy * dy);
    if (quiso > 0 && hecho < quiso * 0.35) {
      var horiz = Math.abs(dx) > Math.abs(dy);
      var fx = Math.floor(e.x), fy = Math.floor(e.y), s = horiz ? (dx > 0 ? 1 : -1) : (dy > 0 ? 1 : -1);
      var libre = horiz ? !m.bloquea(fx + s, fy, leon) : !m.bloquea(fx, fy + s, leon);
      if (libre) {
        var c = horiz ? fy + 0.5 - e.y : fx + 0.5 - e.x, paso = Math.max(-quiso, Math.min(quiso, c));
        if (horiz) e.y += paso; else e.x += paso;
      }
    }
    ax = e.x - x0; ay = e.y - y0;
    return Math.sqrt(ax * ax + ay * ay);
  };

  function andar(sim, e, dt, v, r) {
    var l = Math.sqrt(e.mx * e.mx + e.my * e.my);
    if (l < 0.02) { e.vel = 0; return; }
    e.ang = Math.atan2(e.my, e.mx);
    var d = sim.mover(e, e.mx * v * dt, e.my * v * dt, r);
    e.vel = d / dt; e.paso += d; e.stats.distancia += d;
  }

  // ---------- León ----------
  Sim.prototype.pasoLeon = function (e, dt) {
    e.cooldown = Math.max(0, e.cooldown - dt);
    // Un toque apenas antes de que termine la recarga no se pierde: sale cuando llega a cero.
    if (e.toques !== e.toquesVistos && e.cooldown <= 0.3) e.pedido = true;
    e.toquesVistos = e.toques;
    if (e.pedido && e.fase === 'nada' && e.cooldown <= 0) {
      e.pedido = false; e.fase = 'aviso'; e.faseT = 0; e.acerto = null; e.cooldown = K.ZARPAZO_COOLDOWN;
      e.brazoAng = this.apuntar(e);
      this.eventos.push({ tipo: 'aviso', leon: e.id, x: e.x, y: e.y });
    }
    if (e.fase === 'nada' || e.fase === 'aviso') andar(this, e, dt, K.VEL_LEON, K.RADIO_LEON); else e.vel = 0;
    if (e.fase === 'nada') return;
    if (e.fase !== 'aviso') e.ang = e.brazoAng;
    e.faseT += dt;
    if (e.fase === 'aviso') {
      e.brazo = 0;
      if (e.faseT >= K.ZARPAZO_AVISO) {
        e.brazoAng = this.apuntar(e); e.ang = e.brazoAng;   // reapunta al soltar: compensa la latencia
        e.brazoMax = this.largoBrazo(e);
        e.fase = 'estira'; e.faseT = 0;
        this.eventos.push({ tipo: 'zarpazo', leon: e.id, x: e.x, y: e.y, ang: e.brazoAng });
      }
    } else if (e.fase === 'estira') {
      e.brazo = Math.min(1, e.faseT / K.ZARPAZO_ESTIRAR) * e.brazoMax;
      var v = this.tocaBrazo(e);
      if (v) { this.capturar(e, v, 'zarpazo'); e.acerto = v.id; e.fase = 'vuelve'; e.faseT = 0; }
      else if (e.faseT >= K.ZARPAZO_ESTIRAR) { e.fase = 'vuelve'; e.faseT = 0; }
    } else if (e.fase === 'vuelve') {
      e.brazo = Math.max(0, e.brazo - dt / K.ZARPAZO_VOLVER * K.ZARPAZO_ALCANCE);
      if (e.faseT >= K.ZARPAZO_VOLVER) {
        e.brazo = 0; e.faseT = 0;
        if (e.acerto === null) { e.fase = 'clavado'; this.eventos.push({ tipo: 'pifia', leon: e.id, x: e.x, y: e.y }); }
        else e.fase = 'nada';
      }
    } else if (e.fase === 'clavado' && e.faseT >= K.ZARPAZO_CLAVADO) { e.fase = 'nada'; e.faseT = 0; }
  };

  // Hacia donde mira, con ayuda leve hacia la cuca más cercana dentro del cono.
  Sim.prototype.apuntar = function (e) {
    var ang = e.ang, mejor = null, md = K.ZARPAZO_ALCANCE + 0.8;
    for (var i = 0; i < this.cucas.length; i++) {
      var c = this.cucas[i];
      if (c.estado !== 'libre' || c.tunel || c.inmune > 0) continue;
      var d = dist(e, c), a = Math.atan2(c.y - e.y, c.x - e.x);
      if (d < md && Math.abs(difAng(a, ang)) <= K.ZARPAZO_AYUDA) { md = d; mejor = a; }
    }
    return mejor === null ? ang : mejor;
  };

  // Largo útil: lo frenan las paredes; en una cañería entra solo la boca.
  Sim.prototype.largoBrazo = function (e) {
    var ux = Math.cos(e.brazoAng), uy = Math.sin(e.brazoAng), s = 0.1, cano = 0, l;
    for (l = 0; l < K.ZARPAZO_ALCANCE; l += s) {
      var tx = Math.floor(e.x + ux * (l + s)), ty = Math.floor(e.y + uy * (l + s));
      if (this.mapa.frenaMano(tx, ty)) break;
      if (this.mapa.tile(tx, ty) === 'c') { cano += s; if (cano > K.ZARPAZO_EN_CANO) break; }
    }
    return Math.min(l, K.ZARPAZO_ALCANCE);
  };

  Sim.prototype.tocaBrazo = function (e) {
    var ux = Math.cos(e.brazoAng), uy = Math.sin(e.brazoAng), mejor = null, mp = 99;
    for (var i = 0; i < this.cucas.length; i++) {
      var c = this.cucas[i];
      if (!this.atrapable(c)) continue;
      var px = c.x - e.x, py = c.y - e.y, p = Math.max(0, Math.min(e.brazo, px * ux + py * uy));
      var ox = px - ux * p, oy = py - uy * p;
      if (ox * ox + oy * oy <= K.ZARPAZO_ANCHO * K.ZARPAZO_ANCHO && p < mp && this.hayPaso(e, c, true)) { mejor = c; mp = p; }
    }
    return mejor;
  };

  Sim.prototype.atrapable = function (c) { return c.estado === 'libre' && !c.tunel && c.inmune <= 0; };

  // ¿Hay línea libre entre los dos? Evita capturas a través de paredes.
  Sim.prototype.hayPaso = function (a, b, mano) {
    var d = dist(a, b), n = Math.ceil(d / 0.1), cano = 0;
    for (var i = 1; i < n; i++) {
      var tx = Math.floor(a.x + (b.x - a.x) * i / n), ty = Math.floor(a.y + (b.y - a.y) * i / n);
      if (this.mapa.frenaMano(tx, ty)) return false;
      if (this.mapa.tile(tx, ty) === 'c') { cano += d / n; if (!mano || cano > K.ZARPAZO_EN_CANO) return false; }
    }
    return true;
  };

  Sim.prototype.contactos = function () {
    for (var i = 0; i < this.leones.length; i++) for (var j = 0; j < this.cucas.length; j++) {
      var l = this.leones[i], c = this.cucas[j];
      if (l.fase === 'clavado' || !this.atrapable(c) || c.enCano) continue;
      if (dist(l, c) <= K.RADIO_CAPTURA && this.hayPaso(l, c, false)) this.capturar(l, c, 'contacto');
    }
  };

  Sim.prototype.capturar = function (l, c, via) {
    var ocupadas = {}, i, m = this.mapa;
    this.cucas.forEach(function (o) { if (o.estado === 'presa') ocupadas[o.celda] = 1; });
    for (i = 0; i < m.celdas.length && ocupadas[i]; i++);
    c.celda = i % m.celdas.length;
    var x = c.x, y = c.y;
    c.estado = 'presa'; c.presaDesde = this.t; c.gas = 0; c.mareo = 0; c.enCano = false; c.vel = 0;
    c.x = m.celdas[c.celda].x; c.y = m.celdas[c.celda].y;
    l.stats.capturas++;
    this.pausa = K.HITSTOP;
    this.eventos.push({ tipo: 'captura', leon: l.id, cuca: c.id, via: via, x: x, y: y });
  };

  // ---------- Cuca ----------
  Sim.prototype.pasoCuca = function (e, dt) {
    if (e.estado === 'presa') { e.vel = 0; e.stats.presaTiempo += dt; if (e.mx || e.my) e.ang = Math.atan2(e.my, e.mx); return; }
    e.inmune = Math.max(0, e.inmune - dt);
    if (e.tunel) { this.pasoTunel(e, dt); return; }
    if (e.mareo > 0) { e.mareo -= dt; e.vel = 0; e.gas = 0; return; }
    var antes = { x: Math.floor(e.x) + 0.5, y: Math.floor(e.y) + 0.5 };
    andar(this, e, dt, K.VEL_CUCA, K.RADIO_CUCA);
    var estaba = e.enCano;
    e.enCano = this.mapa.tile(Math.floor(e.x), Math.floor(e.y)) === 'c';
    if (e.enCano) {
      if (!estaba) e.bocaEntrada = antes;
      e.gas += dt;
      if (e.gas >= K.GAS_MAX) this.fumigar(e, e.bocaEntrada || antes);
    } else {
      e.gas = Math.max(0, e.gas - dt);
      this.bocas(e);
    }
  };

  Sim.prototype.fumigar = function (e, salida) {
    this.eventos.push({ tipo: 'gas', cuca: e.id, x: e.x, y: e.y, sx: salida.x, sy: salida.y });
    e.x = salida.x; e.y = salida.y; e.enCano = false; e.gas = 0; e.mareo = K.GAS_MAREO; e.vel = 0;
  };

  // Entrar a una alcantarilla: pisar el centro de la boca.
  Sim.prototype.bocas = function (e) {
    var ts = this.mapa.tuneles;
    if (e.tunelVeto && dist(e, e.tunelVeto) > K.TUNEL_REINGRESO) e.tunelVeto = null;
    for (var i = 0; i < ts.length; i++) for (var s = 0; s < 2; s++) {
      var b = s ? ts[i].b : ts[i].a;
      if (e.tunelVeto && e.tunelVeto.x === b.x && e.tunelVeto.y === b.y) continue;
      if (dist(e, b) < 0.4 && (e.mx || e.my)) {
        e.tunel = { t: ts[i], pos: s ? ts[i].largo : 0, entro: b, rumbo: s ? -1 : 1 };
        e.gas = 0;
        this.eventos.push({ tipo: 'tunel', cuca: e.id, x: b.x, y: b.y, entra: true });
        return;
      }
    }
  };

  // Adentro se avanza con el stick a lo largo del caño; de costado sigue el rumbo que traía.
  Sim.prototype.pasoTunel = function (e, dt) {
    var tu = e.tunel, t = tu.t, k = e.mx * t.ux + e.my * t.uy, l = Math.sqrt(e.mx * e.mx + e.my * e.my), v = 0;
    if (l > 0.02) {
      if (k > 0.35 * l) tu.rumbo = 1; else if (k < -0.35 * l) tu.rumbo = -1;
      v = tu.rumbo * l * K.VEL_CUCA;
    }
    tu.pos += v * dt; e.vel = Math.abs(v); e.paso += Math.abs(v) * dt; e.stats.distancia += Math.abs(v) * dt;
    e.gas += dt;
    var sale = tu.pos <= 0 && v < 0 ? t.a : (tu.pos >= t.largo && v > 0 ? t.b : null);
    tu.pos = Math.max(0, Math.min(t.largo, tu.pos));
    e.x = t.a.x + t.ux * tu.pos; e.y = t.a.y + t.uy * tu.pos;
    if (v) e.ang = Math.atan2(t.uy * tu.rumbo, t.ux * tu.rumbo);
    if (sale) {
      e.x = sale.x; e.y = sale.y; e.tunel = null; e.tunelVeto = sale; e.gas = 0;
      this.eventos.push({ tipo: 'tunel', cuca: e.id, x: sale.x, y: sale.y, entra: false });
    } else if (e.gas >= K.GAS_MAX) {
      var b = tu.pos < t.largo / 2 ? t.a : t.b;
      e.tunel = null; e.tunelVeto = b; this.fumigar(e, b);
    }
  };

  // ---------- Objetos ----------
  Sim.prototype.nuevoObjeto = function () {
    var self = this, cajas = this.objetos.filter(function (o) { return o.tipo === 'caja'; }).length;
    var caja = cajas < K.MAX_CAJAS && this.rnd() < K.PROB_CAJA;
    var total = 0, cand = [], relajar;
    for (relajar = 0; relajar < 2 && !cand.length; relajar++) {
      this.mapa.objetos.forEach(function (p) {
        if (caja && p.d > K.RADIO_CAJA) return;
        if (self.objetos.some(function (o) { return dist(o, p) < K.DIST_ENTRE_OBJETOS; })) return;
        if (!relajar && self.cucas.some(function (c) { return c.estado === 'libre' && dist(c, p) < K.DIST_OBJETO_CUCA; })) return;
        var w = Math.exp(-(p.d * p.d) / (2 * K.CONCENTRACION * K.CONCENTRACION));
        total += w; cand.push([p, w]);
      });
    }
    if (!cand.length) return;
    var r = this.rnd() * total, i = 0;
    while (i < cand.length - 1 && (r -= cand[i][1]) > 0) i++;
    var o = { n: this.proxObjeto++, tipo: caja ? 'caja' : 'plan', x: cand[i][0].x, y: cand[i][0].y, desde: this.t };
    this.objetos.push(o);
    this.eventos.push({ tipo: 'aparece', objeto: o.tipo, x: o.x, y: o.y });
  };

  Sim.prototype.objetosPaso = function (dt) {
    var i, j;
    for (i = this.objetos.length - 1; i >= 0; i--) for (j = 0; j < this.cucas.length; j++) {
      var c = this.cucas[j], o = this.objetos[i];
      if (c.estado !== 'libre' || c.tunel || dist(c, o) > K.RADIO_JUNTAR) continue;
      var pts = o.tipo === 'caja' ? K.PUNTOS_CAJA : K.PUNTOS_PLAN;
      this.objetos.splice(i, 1); this.puntos += pts; c.stats.puntos += pts; c.stats.objetos++;
      this.porAparecer.push(K.REAPARICION);
      this.eventos.push({ tipo: 'junta', cuca: c.id, objeto: o.tipo, puntos: pts, x: o.x, y: o.y });
      break;
    }
    for (i = this.porAparecer.length - 1; i >= 0; i--) {
      this.porAparecer[i] -= dt;
      if (this.porAparecer[i] <= 0) { this.porAparecer.splice(i, 1); this.nuevoObjeto(); }
    }
  };

  // ---------- Comodoro Py ----------
  Sim.prototype.carcel = function (dt) {
    var m = this.mapa, quien = null, self = this;
    function soltar(p, n) {
      var s = m.puertaCarcel[n % m.puertaCarcel.length];
      p.estado = 'libre'; p.celda = -1; p.x = s.x; p.y = s.y; p.inmune = K.INMUNIDAD_LIBERADO; p.tunelVeto = null;
    }
    if (K.CONDENA_MAX) this.cucas.forEach(function (c, n) {
      if (c.estado !== 'presa' || self.t - c.presaDesde < K.CONDENA_MAX) return;
      soltar(c, n); self.eventos.push({ tipo: 'sale', cuca: c.id, x: c.x, y: c.y });
    });
    var presas = this.cucas.filter(function (c) { return c.estado === 'presa'; });
    if (presas.length) for (var i = 0; i < this.cucas.length && !quien; i++) {
      var c = this.cucas[i];
      if (c.estado === 'libre' && !c.tunel && m.tile(Math.floor(c.x), Math.floor(c.y)) === 'P') quien = c;
    }
    if (!quien) { this.liberando = Math.max(0, this.liberando - dt / K.TIEMPO_LIBERAR); return; }
    this.liberando += dt / K.TIEMPO_LIBERAR;
    if (this.liberando < 1) return;
    this.liberando = 0;
    presas.forEach(soltar);
    quien.stats.liberadas += presas.length;
    quien.inmune = Math.max(quien.inmune, K.INMUNIDAD_LIBERADO);
    this.eventos.push({ tipo: 'libera', cuca: quien.id, cuantas: presas.length, presas: presas.map(function (p) { return p.id; }),
      x: quien.x, y: quien.y });
  };

  /** 0 = tranqui, 1 = león cerca, 2 = león encima. */
  Sim.prototype.peligro = function (id) {
    var c = this.porId[id], d = 99;
    if (!c || c.rol !== 'cuca' || c.estado !== 'libre') return 0;
    this.leones.forEach(function (l) { d = Math.min(d, dist(l, c)); });
    return d < 2.6 ? 2 : (d < 4.5 ? 1 : 0);
  };

  /** Premios de fin de partida: [{premio, detalle, id, valor}] */
  Sim.prototype.premios = function () {
    var out = [], g = this.gente;
    function max(arr, f) { var b = null; arr.forEach(function (e) { if (f(e) > 0 && (!b || f(e) > f(b))) b = e; }); return b; }
    var a = max(this.leones, function (e) { return e.stats.capturas; });
    if (a) out.push({ premio: 'motosierra', titulo: 'Motosierra de oro', id: a.id, valor: a.stats.capturas, detalle: a.stats.capturas + (a.stats.capturas === 1 ? ' captura' : ' capturas') });
    a = max(this.cucas, function (e) { return e.stats.puntos; });
    if (a) out.push({ premio: 'caja', titulo: 'Rey de la caja', id: a.id, valor: a.stats.puntos, detalle: a.stats.puntos + (a.stats.puntos === 1 ? ' punto' : ' puntos') });
    a = max(this.cucas, function (e) { return e.stats.liberadas; });
    if (a) out.push({ premio: 'abogado', titulo: 'Abogado estrella', id: a.id, valor: a.stats.liberadas, detalle: a.stats.liberadas + (a.stats.liberadas === 1 ? ' liberada' : ' liberadas') });
    // El que menos se movió, descontando el tiempo preso.
    var t = this.t, n = null, vn = 1e9;
    g.forEach(function (e) { var libre = t - e.stats.presaTiempo; if (libre < 5) return; var v = e.stats.distancia / libre; if (v < vn) { vn = v; n = e; } });
    if (n) out.push({ premio: 'noqui', titulo: 'Ñoqui del mes', id: n.id, valor: Math.round(n.stats.distancia), detalle: 'caminó ' + Math.round(n.stats.distancia) + ' m' });
    return out;
  };

  CL.Sim = Sim;
  if (typeof module !== 'undefined' && module.exports) module.exports = CL;
})(typeof window !== 'undefined' ? window : global);
