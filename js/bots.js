/* Bots: juegan como una persona de la familia, no como una máquina.
   Ven el mundo con ~¼ de segundo de atraso, se distraen, tienen carácter y le erran.
   Solo tocan la simulación a través de sim.entrada(), igual que un celular.

     var bot = new CL.Bot(sim, id, semilla, {habilidad: 0..1});   // el 4.º es opcional
     bot.pensar(dt);                                              // una vez por paso

   Costos de camino en unidades de 1/5 de casilla: 5 recto, 7 en diagonal.
   La cuca tarda costo/25 segundos; el león, costo/20. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  if (typeof module !== 'undefined' && module.exports && !CL.Sim) require('./sim.js');
  var K = CL.CFG;

  var LEJOS = 30000, U_CUCA = 5 * K.VEL_CUCA, U_LEON = 5 * K.VEL_LEON;
  var DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

  function acotar(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function dist(a, b) { var x = a.x - b.x, y = a.y - b.y; return Math.sqrt(x * x + y * y); }
  function sigmoide(v) { return 1 / (1 + Math.exp(-v)); }

  // ================= Camino mínimo sobre la grilla =================
  // Cola por baldes (los costos son enteros chicos): sin alocar nada por búsqueda.
  var BALDES = 512, POZO = 8192;
  var cab = new Int16Array(BALDES), sig = new Int16Array(POZO), cel = new Int16Array(POZO), val = new Int32Array(POZO);

  function Red(mapa) {
    var W = mapa.W, H = mapa.H, N = W * H, x, y, k, r, self = this;
    this.mapa = mapa; this.W = W; this.N = N;
    this.vec = [new Int16Array(N * 8), new Int16Array(N * 8)];   // [cuca, león]
    this.boca = new Int16Array(N).fill(-1);                      // boca → la otra boca
    this.bocaCosto = new Int16Array(N);
    this.cano = new Uint8Array(N);
    this.salidas = new Uint8Array(N);                            // vecinos transitables para la cuca
    this.campos = [[], []];
    mapa.tuneles.forEach(function (t) {
      var a = self.en(t.a), b = self.en(t.b), c = Math.round(t.largo * 5);
      self.boca[a] = b; self.boca[b] = a; self.bocaCosto[a] = self.bocaCosto[b] = c;
    });
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var i = y * W + x;
      this.cano[i] = mapa.tile(x, y) === 'c' ? 1 : 0;
      for (r = 0; r < 2; r++) for (k = 0; k < 8; k++) {
        var nx = x + DX[k], ny = y + DY[k], leon = r === 1;
        var ok = !mapa.bloquea(x, y, leon) && !mapa.bloquea(nx, ny, leon) &&
          (k < 4 || (!mapa.bloquea(nx, y, leon) && !mapa.bloquea(x, ny, leon)));
        this.vec[r][i * 8 + k] = ok ? ny * W + nx : -1;
        if (ok && !r) this.salidas[i]++;
      }
    }
    // Aire libre alrededor (0..1): en los rincones te arrinconan.
    this.abierto = new Float32Array(N);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var a = 0, b = 0;
      for (var oy = -3; oy <= 3; oy++) for (var ox = -3; ox <= 3; ox++) { b++; if (!mapa.bloquea(x + ox, y + oy, false)) a++; }
      this.abierto[y * W + x] = a / b;
    }
  }
  Red.prototype.en = function (p) { return Math.floor(p.y) * this.W + Math.floor(p.x); };
  Red.prototype.punto = function (i) { return { x: i % this.W + 0.5, y: Math.floor(i / this.W) + 0.5 }; };

  /** Dijkstra desde una casilla. G = costo con miedo, T = costo real, P = de dónde vino.
      llega (opcional) = cuándo puede pegarme un león en cada casilla, en las mismas unidades. */
  Red.prototype.buscar = function (ini, r, G, T, P, llega, margen, veto) {
    var vec = this.vec[r], boca = this.boca, n = 0, vivos = 0, g = 0, i, k;
    G.fill(LEJOS); cab.fill(-1);
    if (P) P.fill(-1);
    G[ini] = 0; T[ini] = 0;
    cel[0] = ini; val[0] = 0; sig[0] = -1; cab[0] = 0; n = 1; vivos = 1;
    while (vivos > 0) {
      var b = g & (BALDES - 1), q = cab[b];
      if (q < 0) { g++; continue; }
      cab[b] = sig[q]; vivos--;
      var u = cel[q];
      if (val[q] !== G[u]) continue;
      for (k = 0; k < 8; k++) {
        var v = vec[u * 8 + k];
        if (v < 0) continue;
        var w = k < 4 ? 5 : 7;
        // Pisar una boca es meterse: se sale por la otra punta.
        if (r === 0 && boca[v] >= 0) {
          if (k > 3 || v === veto) continue;
          w += this.bocaCosto[v]; v = boca[v];
        }
        var t = T[u] + w, c = G[u] + w;
        if (llega) {
          var h = llega[v] - t * 0.8;        // lo lejano es incierto: se va viendo al acercarse
          if (h < margen) c += h < 0 ? 60 : Math.round((margen - h) * 0.9);
        }
        if (c < G[v] && n < POZO) {
          G[v] = c; T[v] = t; if (P) P[v] = u;
          i = c & (BALDES - 1); cel[n] = v; val[n] = c; sig[n] = cab[i]; cab[i] = n++; vivos++;
        }
      }
    }
  };

  /** Distancias fijas hasta una casilla; se calcula una sola vez por casilla y mapa. */
  Red.prototype.campo = function (celda, r) {
    var c = this.campos[r][celda];
    if (!c) {
      c = this.campos[r][celda] = new Int16Array(this.N);
      this.buscar(celda, r, c, tmpT, null, null, 0, -1);
    }
    return c;
  };

  var tmpT = new Int16Array(CL.ANCHO * CL.ALTO);
  function redDe(mapa) {
    if (!mapa._red) {
      mapa._red = new Red(mapa);
      if (tmpT.length < mapa.W * mapa.H) tmpT = new Int16Array(mapa.W * mapa.H);
    }
    return mapa._red;
  }

  // ================= Memoria corta compartida (para ver con atraso) =================
  var CUADROS = 40, memorias = new WeakMap();
  function memoriaDe(sim) {
    var m = memorias.get(sim);
    if (!m) {
      var n = sim.gente.length;
      m = { t: -1, i: -1, ts: new Float32Array(CUADROS).fill(-99), x: new Float32Array(CUADROS * n), y: new Float32Array(CUADROS * n),
            de: {}, n: n };
      sim.gente.forEach(function (e, k) { m.de[e.id] = k; });
      memorias.set(sim, m);
    }
    if (m.t !== sim.t) {
      m.t = sim.t; m.i = (m.i + 1) % CUADROS; m.ts[m.i] = sim.t;
      for (var k = 0; k < m.n; k++) { m.x[m.i * m.n + k] = sim.gente[k].x; m.y[m.i * m.n + k] = sim.gente[k].y; }
    }
    return m;
  }

  // ================= Bot =================
  function Bot(sim, id, semilla, op) {
    if (!(this instanceof Bot)) return new Bot(sim, id, semilla, op);
    var e = sim.porId[id], r = CL.azar(Math.imul(semilla === undefined ? 7 : semilla, 0x9E3779B1) + 99), N, self = this;
    this.sim = sim; this.id = id; this.yo = e; this.rnd = r;
    this.red = redDe(sim.mapa); N = this.red.N;
    // Default: entre pibe entusiasmado y tío que juega bien.
    var h = this.habilidad = op && op.habilidad !== undefined ? acotar(op.habilidad, 0, 1) : 0.4 + r() * 0.4;
    this.reaccion = 0.32 - 0.12 * h;
    this.caracter = {
      coraje: r(),        // cuánto se arrima al león por un plan
      codicia: r(),       // cuánto le tira la caja
      solidaria: r(),     // cuánto le importan las presas
      terca: r()          // cuánto insiste con lo que venía haciendo
    };
    this.modo = 'nada'; this.meta = null; this.metaN = -1;
    this.ruta = []; this.iRuta = 0; this.punto = null;
    this.espera = 0.15 + r() * 0.6;        // cada uno arranca cuando se aviva
    this.mirar = 0; this.temblor = r() * 6; this.ansia = 0; this.puntosVistos = 0;
    this.quieto = 0; this.destrabe = 0; this.trabas = 0; this.ax = e.x; this.ay = e.y; this.moviendo = false;
    this.despiste = 0; this.proxDespiste = 2 + r() * 6; this.confianza = 0;
    this.gatillo = 0; this.presa = -1; this.persigue = 0; this.guardia = 0; this.vetoCarcel = 0; this.puesto = null; this.puestoT = 0;
    this.mx = 0; this.my = 0; this.rumbo = 0; this.enTunel = false; this.repunteo = 0; this.volvio = null; this.ref = -1;
    this.vistos = sim.gente.map(function (g) { return { e: g, x: g.x, y: g.y, vx: 0, vy: 0 }; });
    this.leones = this.vistos.filter(function (v) { return v.e.rol === 'leon'; });
    this.cucas = this.vistos.filter(function (v) { return v.e.rol === 'cuca'; });
    this.otros = this.vistos.filter(function (v) { return v.e.rol === e.rol && v.e !== e; });
    if (e.rol === 'cuca') { this.G = new Int16Array(N); this.T = new Int16Array(N); this.P = new Int16Array(N); this.llega = new Int16Array(N); }
    this.puerta = sim.mapa.puertaCarcel.map(function (p) { return self.red.en(p); });
  }

  Bot.prototype.pensar = function (dt) {
    var e = this.yo, sim = this.sim;
    if (sim.fin) return;
    var mem = memoriaDe(sim);
    this.temblor += dt;
    if (this.vetoCarcel > 0) this.vetoCarcel -= dt;
    if (e.rol === 'cuca' && e.estado === 'presa') { this.enCana(dt); return; }
    if (this.modo === 'presa') { this.modo = 'nada'; this.espera = 0.1 + this.rnd() * 0.25; this.ruta.length = 0; this.punto = null; }

    // Cada tanto se distrae y se queda con la foto vieja.
    this.proxDespiste -= dt;
    if (this.despiste > 0) this.despiste -= dt;
    else if (this.proxDespiste <= 0) {
      this.despiste = (0.4 + this.rnd() * 1.2) * (1.3 - this.habilidad);
      this.proxDespiste = 2.5 + this.rnd() * 9 * (0.4 + this.habilidad);
      // Y cada tanto cambia de humor: a veces cree que tiene más margen del que tiene.
      this.confianza = (this.rnd() * 1.3 - 0.4) * 0.7 * (1.2 - this.habilidad);
    }
    this.mirar -= dt;
    if (this.mirar <= 0) { this.mirar = 0.06; this.ver(mem); }

    if (e.tunel) { this.porTunel(); this.enTunel = true; return; }
    if (this.enTunel) { this.enTunel = false; this.espera = Math.min(this.espera, 0.05); this.punto = null; this.ruta.length = 0; }

    this.trabado(dt);
    this.espera -= dt;
    if (this.espera <= 0) {
      this.espera = 0.16 + (1 - this.habilidad) * 0.12 + this.rnd() * 0.08;
      if (e.rol === 'cuca') this.decidirCuca(); else this.decidirLeon();
      this.punto = null;
    }
    if (e.rol === 'leon') this.zarpar(dt);
    this.caminar(dt);
  };

  /** Actualiza lo que cree ver: posiciones de hace ~¼ s, estiradas a ojo hasta ahora. */
  Bot.prototype.ver = function (m) {
    var cuando = this.sim.t - this.reaccion, i = m.i, k, pasos = 0, n = m.n;
    while (pasos < CUADROS - 6 && m.ts[i] > cuando) { i = (i + CUADROS - 1) % CUADROS; pasos++; }
    if (m.ts[i] < 0) i = m.i;
    var j = (i + CUADROS - 4) % CUADROS, lapso = m.ts[i] - m.ts[j], ojo = this.reaccion * (0.45 + 0.5 * this.habilidad);
    var e = this.yo;
    for (k = 0; k < this.vistos.length; k++) {
      var v = this.vistos[k];
      if (v.e === e) { v.x = e.x; v.y = e.y; continue; }
      var x = m.x[i * n + k], y = m.y[i * n + k];
      if (this.despiste > 0 && v.e.rol !== e.rol && Math.abs(x - e.x) + Math.abs(y - e.y) > 3) continue;
      var vx = 0, vy = 0;
      if (lapso > 0.01 && lapso < 0.4) {
        vx = (x - m.x[j * n + k]) / lapso; vy = (y - m.y[j * n + k]) / lapso;
        if (vx * vx + vy * vy > 50) { vx = 0; vy = 0; }     // lo teletransportaron
      }
      v.vx = vx; v.vy = vy;
      var nx = x + vx * ojo, ny = y + vy * ojo, leon = v.e.rol === 'leon';
      if (this.sim.mapa.bloquea(Math.floor(nx), Math.floor(ny), leon)) { nx = x; ny = y; }
      v.x = nx; v.y = ny;
    }
  };

  /** Presa: se agarra de los barrotes y protesta. */
  Bot.prototype.enCana = function () {
    this.modo = 'presa'; this.enTunel = false; this.meta = null;
    var s = Math.sin(this.temblor * 2.3 + this.caracter.terca * 9);
    this.salida(Math.cos(s * 1.4 + 2.2), Math.sin(s * 1.4 + 2.2), Math.sin(this.temblor * 0.9) > 0 ? 1 : 0);
  };

  Bot.prototype.salida = function (x, y, fuerza) {
    this.mx = x * fuerza; this.my = y * fuerza; this.moviendo = fuerza > 0.5;
    this.sim.entrada(this.id, this.mx, this.my);
  };

  // ---------- Destrabarse ----------
  Bot.prototype.trabado = function (dt) {
    var e = this.yo, d = Math.abs(e.x - this.ax) + Math.abs(e.y - this.ay);
    this.ax = e.x; this.ay = e.y;
    if (this.destrabe > 0) this.destrabe -= dt;
    var puede = this.moviendo && this.sim.pausa <= 0 && !(e.mareo > 0) && (e.rol === 'cuca' || e.fase === 'nada' || e.fase === 'aviso');
    if (!puede) { this.quieto = 0; return; }
    if (d < dt * 1.2) this.quieto += dt; else this.quieto = Math.max(0, this.quieto - dt * 3);
    if (this.quieto > 0.3) {               // va de centro en centro un ratito
      this.quieto = 0; this.trabas++; this.destrabe = 0.8; this.espera = 0; this.punto = null;
    }
  };

  // ---------- Seguir la ruta ----------
  /** ¿Entra derechito de a hasta b sin rozar nada ni caer en una boca? */
  Bot.prototype.derecho = function (bx, by) {
    var e = this.yo, m = this.sim.mapa, leon = e.rol === 'leon', r = (leon ? K.RADIO_LEON : K.RADIO_CUCA) + 0.03;
    var dx = bx - e.x, dy = by - e.y, L = Math.sqrt(dx * dx + dy * dy), n = Math.ceil(L / 0.25), W = m.W;
    var c0 = Math.floor(e.y) * W + Math.floor(e.x), c1 = Math.floor(by) * W + Math.floor(bx);
    for (var i = 1; i <= n; i++) {
      var x = e.x + dx * i / n, y = e.y + dy * i / n;
      var x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y - r), y1 = Math.floor(y + r);
      if (m.bloquea(x0, y0, leon) || m.bloquea(x1, y0, leon) || m.bloquea(x0, y1, leon) || m.bloquea(x1, y1, leon)) return false;
      if (!leon) { var c = Math.floor(y) * W + Math.floor(x); if (this.red.boca[c] >= 0 && c !== c0 && c !== c1) return false; }
    }
    return true;
  };

  Bot.prototype.elegirPunto = function () {
    var r = this.ruta, red = this.red, i, p, e = this.yo;
    if (this.destrabe > 0) {
      while (this.iRuta < r.length - 1 && r[this.iRuta] >= 0 && dist(e, red.punto(r[this.iRuta])) < 0.12) this.iRuta++;
      return r.length && r[this.iRuta] >= 0 ? red.punto(r[this.iRuta]) : null;
    }
    var fin = r.length;
    for (i = this.iRuta; i < r.length; i++) if (r[i] >= 0 && red.boca[r[i]] >= 0 && e.rol === 'cuca' && i > 0) { fin = i + 1; break; }
    if (this.meta && fin === r.length && r.length <= 8 && this.derecho(this.meta.x, this.meta.y)) return this.meta;
    for (i = Math.min(fin - 1, 7); i >= 0; i--) {
      p = red.punto(r[i]);
      if (this.derecho(p.x, p.y)) return p;
    }
    // Ni la primera se ve derecho: al centro de la casilla propia y de ahí sigue.
    p = red.punto(red.en(e));
    if (dist(e, p) > 0.1) return p;
    return r.length > 1 ? red.punto(r[1]) : (r.length ? red.punto(r[0]) : null);
  };

  Bot.prototype.caminar = function (dt) {
    var e = this.yo, p = this.punto;
    this.repunteo -= dt;
    if (!p || this.repunteo <= 0) { this.repunteo = 0.07; p = this.punto = this.elegirPunto(); this.avanzarRuta(); }
    if (!p) { this.salida(1, 0, 0); return; }
    var dx = p.x - e.x, dy = p.y - e.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.1) {
      if (p === this.meta || this.ruta.length < 2) { this.salida(1, 0, 0); return; }
      this.punto = null; return;
    }
    // El pulgar no es una regla: rumbo con vaivén y giro no instantáneo.
    var fino = d < 1 || this.destrabe > 0 ? 0.25 : 1;
    var a = Math.atan2(dy, dx) + Math.sin(this.temblor * 3.1 + this.caracter.coraje * 7) * 0.16 * (1.2 - this.habilidad) * fino;
    var giro = CL.difAng(a, this.rumbo), tope = dt * (13 + 9 * this.habilidad);
    this.rumbo += Math.abs(giro) > 2.6 ? giro : acotar(giro, -tope, tope);
    this.salida(Math.cos(this.rumbo), Math.sin(this.rumbo), d < 0.25 && p === this.meta ? 0.5 : 1);
  };

  Bot.prototype.avanzarRuta = function () {
    var c = this.red.en(this.yo), k = this.ruta.indexOf(c);
    if (k > 0) this.ruta.splice(0, k);
  };

  // ================= CUCA =================
  /** Cuándo podría atraparme el león más cercano en cada casilla (en unidades de cuca). */
  Bot.prototype.calcularPeligro = function () {
    var red = this.red, N = red.N, L = this.llega, i, k, e = this.yo;
    L.fill(LEJOS);
    for (k = 0; k < this.leones.length; k++) {
      var v = this.leones[k], l = v.e, f = red.campo(red.en(v), 1);
      // Con el zarpazo listo llega más lejos; clavado, llega tarde.
      var alc = l.cooldown < 0.5 ? 0.9 + 1.3 * this.habilidad : 0.85, extra = 0;
      if (l.fase === 'clavado') extra = K.ZARPAZO_CLAVADO - l.faseT; else if (l.fase === 'vuelve') extra = 0.4;
      var off = Math.round((e.inmune + extra + this.confianza - alc / K.VEL_LEON) * U_CUCA);
      for (i = 0; i < N; i++) if (f[i] < LEJOS) { var c = f[i] * 1.25 + off; if (c < L[i]) L[i] = c; }
    }
    // En la reja no entra, pero la mano sí: se mira desde al lado.
    for (i = 0; i < N; i++) if (red.cano[i]) {
      var m = Math.min(L[i - 1], L[i + 1], L[i - red.W], L[i + red.W]);
      L[i] = m < LEJOS ? m + 12 : LEJOS;
    }
  };

  Bot.prototype.decidirCuca = function () {
    var e = this.yo, sim = this.sim, red = this.red, q = this.caracter, h = this.habilidad, i, k, self = this;
    if (sim.puntos !== this.puntosVistos) { this.puntosVistos = sim.puntos; this.ansia = 0; }
    if (sim.objetos.length) this.ansia += 0.25;
    var ini = red.en(e), presas = 0, libres = 0;
    for (i = 0; i < sim.cucas.length; i++) if (sim.cucas[i].estado === 'presa') presas++; else libres++;
    this.calcularPeligro();
    // Con poco tiempo, hace rato sin puntos o siendo muchas, se juega más.
    var apuro = sim.tiempo < 60 && sim.puntos < sim.meta ? 0.4 : 0;
    var audacia = q.coraje * 0.7 + Math.min(2.2, this.ansia / 8) + apuro + acotar((libres / sim.leones.length - 2) * 0.2, -0.2, 0.3) + (e.inmune > 0.4 ? 0.3 : 0);
    var margen = Math.round(26 - 12 * Math.min(1, audacia));
    var veto = e.tunelVeto ? red.en(e.tunelVeto) : -1;
    red.buscar(ini, 0, this.G, this.T, this.P, this.llega, margen, veto);
    var aire = (this.llega[ini]) / U_CUCA;               // segundos hasta que me alcancen parado acá

    var mejor = null, mu = 0;
    function probar(u, modo, p, n) {
      if (self.modo === modo && self.metaN === n) u *= 1.2 + 0.3 * q.terca;
      if (u > mu) { mu = u; mejor = { modo: modo, p: p, n: n }; }
    }
    // Objetos
    for (i = 0; i < sim.objetos.length; i++) {
      var o = sim.objetos[i], c = red.en(o);
      if (this.G[c] >= LEJOS) continue;
      var t = this.T[c] / U_CUCA, sobra = this.llega[c] / U_CUCA - t * 0.8;
      var miedo = (this.G[c] - this.T[c]) / U_CUCA;
      var pr = sigmoide((sobra - 0.55 + 0.55 * audacia) / 0.22) / (1 + miedo * 0.8 * Math.max(0.2, 1 - 0.6 * audacia));
      var pts = o.tipo === 'caja' ? 1.6 + q.codicia * 0.9 : 1;
      var u = pts * pr / (t + 1.1);
      // Si una compañera está bastante más cerca, se lo deja.
      for (k = 0; k < this.otros.length; k++) {
        var z = this.otros[k];
        if (z.e.estado !== 'libre' || z.e.tunel) continue;
        var suyo = red.campo(c, 0)[red.en(z)] / U_CUCA - t;
        if (suyo < -0.25) { u *= 0.4; break; }
        if (suyo < 0.25 && z.e.id < e.id) { u *= 0.7; break; }
      }
      probar(u, 'objeto', { x: o.x, y: o.y }, o.n);
    }
    // Rescate
    if (presas) {
      var bp = -1, bs = -1e9, adentro = sim.mapa.tile(Math.floor(e.x), Math.floor(e.y)) === 'P';
      for (i = 0; i < this.puerta.length; i++) {
        c = this.puerta[i];
        if (this.G[c] >= LEJOS) continue;
        var s = Math.min(this.llega[c] - this.T[c], 90) - this.G[c] * 0.7;
        if (s > bs) { bs = s; bp = c; }
      }
      if (bp >= 0) {
        t = this.T[bp] / U_CUCA; sobra = this.llega[bp] / U_CUCA - t - K.TIEMPO_LIBERAR * (1 - (adentro ? sim.liberando : 0));
        miedo = (this.G[bp] - this.T[bp]) / U_CUCA;
        pr = sigmoide((sobra + 0.15 + 0.5 * audacia * (0.5 + q.solidaria)) / 0.3) / (1 + miedo * 0.6);
        var peso = (0.6 + presas * 0.8) * (0.8 + 0.9 * q.solidaria) * (libres === 1 ? 2.4 : (presas >= libres ? 1.6 : 1));
        u = peso * pr / (t + K.TIEMPO_LIBERAR * 0.7 + 0.6);
        for (k = 0; k < this.otros.length; k++) {
          z = this.otros[k];
          if (z.e.estado === 'libre' && !z.e.tunel && red.campo(bp, 0)[red.en(z)] / U_CUCA < t - 0.3) { u *= 0.3; break; }
        }
        if (adentro) u *= 2;
        probar(u, 'rescate', red.punto(bp), -2);
      }
    }
    // ¿Rajar, o no hay nada que valga la pena?
    var umbral = 0.8 + 0.7 * h - 0.35 * Math.min(1, audacia);
    var susto = aire < umbral;
    if (!mejor || mu < 0.05 || (susto && mu < 0.5 / (1 + 0.6 * audacia))) {
      var ref = this.refugio(susto, presas);
      mejor = { modo: susto ? 'huir' : 'rondar', p: red.punto(ref), n: -3 };
    }
    this.modo = mejor.modo; this.meta = mejor.p; this.metaN = mejor.n;
    this.trazar(red.en(mejor.p));
  };

  /** Casilla cercana donde me quede más aire, sin alejarme de lo que sirve. */
  Bot.prototype.refugio = function (susto, presas) {
    var red = this.red, N = red.N, G = this.G, T = this.T, L = this.llega, sim = this.sim, obj = [], i, k;
    for (k = 0; k < sim.objetos.length; k++) obj.push(red.campo(red.en(sim.objetos[k]), 0));
    if (presas) { obj.push(red.campo(this.puerta[0], 0)); if (presas > 1) obj.splice(0, obj.length - 1); }
    var e = this.yo, yaca = red.en(e), mejor = yaca, ms = -1e9, tope = susto ? 75 : 60;
    // Paseo: nadie espera clavado al piso, da vueltitas.
    var pa = this.temblor * (this.caracter.terca > 0.5 ? 0.8 : -0.8) + this.caracter.coraje * 6;
    var px = Math.cos(pa) * 1.8, py = Math.sin(pa) * 1.8;
    for (i = 0; i < N; i++) {
      if (G[i] >= LEJOS || T[i] > tope || red.cano[i]) continue;
      var cerca = 200, s = -(G[i] - T[i]) * 0.5 + red.abierto[i] * 14;
      for (k = 0; k < obj.length; k++) if (obj[k][i] < cerca) cerca = obj[k][i];
      if (i === this.ref) s += 7;                                  // no cambiar de idea a cada rato
      if (red.boca[i] >= 0 && i !== yaca) s += susto ? 24 : 8;     // la alcantarilla: el león queda pagando
      if (susto) s += Math.min(L[i], 140) - cerca * 0.08;
      else s += Math.min(L[i], 52) * 0.8 - cerca * 0.3 - T[i] * 0.1 + (i % red.W + 0.5 - e.x) * px + (Math.floor(i / red.W) + 0.5 - e.y) * py;
      for (k = 0; k < this.otros.length; k++) {          // desparramarse: el león no puede tapar todo
        var o = this.otros[k], d = Math.abs(o.x - (i % red.W) - 0.5) + Math.abs(o.y - Math.floor(i / red.W) - 0.5);
        if (d < 6 && o.e.estado === 'libre') s -= (6 - d) * 1.6;
      }
      if (s > ms) { ms = s; mejor = i; }
    }
    this.ref = mejor;
    return mejor;
  };

  /** Arma la ruta desde los "de dónde vino", intercalando la boca de entrada si hay alcantarilla. */
  Bot.prototype.trazar = function (c) {
    var red = this.red, r = this.ruta, n = 0;
    r.length = 0; this.iRuta = 0;
    while (c >= 0 && n++ < 200) {
      r.push(c);
      var a = this.P[c];
      if (a >= 0 && red.boca[c] >= 0) r.push(red.boca[c]);
      c = a;
    }
    r.reverse();
  };

  /** Adentro de la alcantarilla: para adelante, salvo que del otro lado espere un león. */
  Bot.prototype.porTunel = function () {
    var e = this.yo, tu = e.tunel, t = tu.t, ida = tu.rumbo, sale = ida > 0 ? t.b : t.a, entra = ida > 0 ? t.a : t.b;
    var falta = (ida > 0 ? t.largo - tu.pos : tu.pos) / K.VEL_CUCA, hecho = t.largo / K.VEL_CUCA - falta;
    if (this.volvio !== tu && hecho > this.reaccion && hecho + e.gas < K.GAS_MAX - 0.15) {
      var ds = 99, de = 99;
      this.leones.forEach(function (v) { ds = Math.min(ds, dist(v, sale)); de = Math.min(de, dist(v, entra)); });
      if (ds < 1.6 + falta * 2 && de > ds + 2.5 && this.habilidad > 0.35) { this.volvio = tu; ida = -ida; }
    }
    this.modo = 'tunel'; this.rumbo = Math.atan2(t.uy * ida, t.ux * ida); this.quieto = 0;
    this.salida(t.ux * ida, t.uy * ida, 1);
  };

  // ================= LEÓN =================
  Bot.prototype.decidirLeon = function () {
    var e = this.yo, sim = this.sim, red = this.red, h = this.habilidad, q = this.caracter, i, k, self = this;
    var mio = red.campo(red.en(e), 1), presas = 0, lib = [];
    for (i = 0; i < sim.cucas.length; i++) if (sim.cucas[i].estado === 'presa') presas++;
    for (i = 0; i < this.cucas.length; i++) if (this.cucas[i].e.estado === 'libre') lib.push(this.cucas[i]);
    var mejor = null, mu = 0, ataja;
    function tiempo(c) {            // del león a una casilla; si es reja, hasta el borde
      var f = mio[c];
      if (red.cano[c]) f = Math.min(mio[c - 1], mio[c + 1], mio[c - red.W], mio[c + red.W]);
      return f / U_LEON;
    }
    this.mirarBlancos(presas);
    // Unos leones son perseguidores y otros guardianes: cuánto les duele dejar el botín solo.
    var correa = 0.13 * (0.5 + h) * (0.6 + 0.8 * q.codicia), aca = this.cubre(red.en(e));
    for (i = 0; i < lib.length; i++) {
      var v = lib[i], c = v.e, p = v, eta, u, cv = red.en(v), corte = -1, tc = 0; ataja = false;
      if (c.tunel) {                // la espera a la salida
        p = c.tunel.rumbo > 0 ? c.tunel.t.b : c.tunel.t.a; cv = red.en(p);
        eta = Math.max(tiempo(cv), dist(v, p) / K.VEL_CUCA) + 0.6;
      } else {
        var tl = tiempo(cv), va = this.adivinar(v, presas);
        if (va >= 0 && tl > 0.9) {
          // Recorre el camino que ella haría y busca la primera casilla donde llego antes.
          var f = red.campo(va, 0), x = cv, n = 0;
          while (n++ < 45 && f[x] > 0) {
            var sg = -1, bf = f[x], peso = 0;
            for (k = 0; k < 8; k++) { var y = red.vec[0][x * 8 + k]; if (y >= 0 && f[y] < bf) { bf = f[y]; sg = y; peso = k < 4 ? 5 : 7; } }
            if (sg < 0) break;
            x = sg; tc += peso / U_CUCA;
            if (!red.cano[x] && tiempo(x) <= tc + 0.1) { corte = x; break; }
          }
        }
        if (corte >= 0 && (h > 0.25 || tc < 1.5)) {
          p = red.punto(corte);
          // ¿De verdad viene para acá? Entonces salir a taparle el camino.
          var sv = Math.sqrt(v.vx * v.vx + v.vy * v.vy), dp = dist(v, p);
          ataja = tc < 2.2 && sv > 2 && (dp < 1 || ((p.x - v.x) * v.vx + (p.y - v.y) * v.vy) / (dp * sv) > 0.5);
        }
        if (ataja) eta = tc + 0.3;
        else {                      // corretearla apuntando un poco adelante
          var ad = Math.min(0.55, tl * 0.4) * h;
          p = { x: v.x + v.vx * ad, y: v.y + v.vy * ad };
          if (mio[red.en(p)] >= LEJOS || !this.paso(v, p)) p = { x: v.x, y: v.y };
          eta = tl * 1.6 + 0.3;
        }
        if (red.cano[red.en(p)]) p = this.borde(p, mio);
      }
      if (c.inmune > eta) continue;
      u = 1 / (eta + 0.6) + (ataja ? 0.45 * (0.4 + h) : 0);
      if (e.cooldown < 0.6 && eta < 1.8) u *= 1.3;
      if (presas && this.puerta.indexOf(red.en(v)) >= 0) u *= 1.7;     // está liberando: ¡corré!
      u *= 1 + 0.5 * presas / sim.cucas.length;                         // olor a victoria
      for (k = 0; k < this.otros.length; k++)                          // que no vayan todos atrás de la misma
        if (this.leGana(this.otros[k], red.campo(red.en(this.otros[k]), 1)[cv] / U_LEON, tiempo(cv))) { u *= lib.length > 1 ? 0.45 : 0.8; break; }
      if (this.presa === c.id) u *= this.persigue > 4 + 4 * q.terca ? 0.5 : 1.3 + 0.3 * q.terca;
      u -= correa * Math.max(0, aca - this.cubre(red.en(p)));
      if (u > mu) { mu = u; mejor = { id: c.id, p: { x: p.x, y: p.y } }; }
    }
    if (mejor && mu > 0.32 + 0.3 * h) {
      this.persigue = this.presa === mejor.id ? this.persigue + 0.25 : 0;
      this.presa = mejor.id; this.modo = 'caza'; this.meta = mejor.p;
    } else {
      this.presa = -1; this.persigue = 0; this.modo = 'guardia'; this.meta = this.custodiar(mio);
    }
    // Rato pegado a Tribunales sin nadie cerca: a otra cosa.
    if (dist(e, red.punto(this.puerta[0])) < 6 && this.modo === 'guardia') this.guardia += 0.25; else this.guardia = Math.max(0, this.guardia - 0.12);
    if (this.guardia > 2.5 + 2 * q.terca) { this.guardia = 0; this.vetoCarcel = 9; this.puesto = null; }
    this.bajar(red.en(this.meta));
  };

  Bot.prototype.paso = function (a, b) { return this.sim.hayPaso(a, b, false); };

  Bot.prototype.borde = function (p, mio) {
    var red = this.red, c = red.en(p), b = c, m = LEJOS;
    [c - 1, c + 1, c - red.W, c + red.W].forEach(function (x) { if (mio[x] < m) { m = mio[x]; b = x; } });
    return red.punto(b);
  };

  /** ¿A dónde va esta cuca? Lo más cercano que quede más o menos para donde corre. */
  Bot.prototype.adivinar = function (v, presas) {
    var red = this.red, c = red.en(v), mejor = -1, m = 1e9, sv = Math.sqrt(v.vx * v.vx + v.vy * v.vy), i, sim = this.sim;
    function probar(p, extra) {
      var g = red.en(p), f = red.campo(g, 0)[c];
      if (f >= LEJOS) return;
      var d = dist(v, p), cos = sv > 1 && d > 0.5 ? ((p.x - v.x) * v.vx + (p.y - v.y) * v.vy) / (d * sv) : 0;
      var s = f * (1.5 - cos) + extra;
      if (s < m) { m = s; mejor = g; }
    }
    for (i = 0; i < sim.objetos.length; i++) probar(sim.objetos[i], sim.objetos[i].tipo === 'caja' ? -12 : 0);
    if (presas) probar(red.punto(this.puerta[2] === undefined ? this.puerta[0] : this.puerta[2]), 10);
    return mejor;
  };

  /** ¿El otro llega antes? Si están igual, tiene prioridad el que figura primero. */
  Bot.prototype.leGana = function (v, suyo, mio) {
    return suyo < mio - 0.3 || (suyo < mio + 0.3 && this.sim.gente.indexOf(v.e) < this.sim.gente.indexOf(this.yo));
  };

  /** Lo que hay que cuidar: objetos y, si hay presas, la puerta. tc = lo que tarda la cuca más cercana. */
  Bot.prototype.mirarBlancos = function (presas) {
    var sim = this.sim, red = this.red, self = this, out = [], i;
    function sumar(celda, peso) {
      var f0 = red.campo(celda, 0), f1 = red.campo(celda, 1), tc = 9, k, t;
      for (k = 0; k < self.cucas.length; k++) if (self.cucas[k].e.estado === 'libre') {
        t = f0[red.en(self.cucas[k])] / U_CUCA; if (t < tc) tc = t;
      }
      for (k = 0; k < self.otros.length; k++) if (f1[red.en(self.otros[k])] / U_LEON < tc + 0.3) { peso *= 0.35; break; }
      out.push({ f: f1, tc: tc, peso: peso });
    }
    for (i = 0; i < sim.objetos.length; i++) sumar(red.en(sim.objetos[i]), sim.objetos[i].tipo === 'caja' ? 1.7 : 1);
    if (presas && this.vetoCarcel <= 0) sumar(this.puerta[0], 0.3 + 1.8 * presas / sim.cucas.length);
    this.brazo = this.yo.cooldown < 0.5 ? 0.5 : 0.25;
    this.blancos = out;
  };

  /** Cuánto botín queda cuidado si me paro en esta casilla. */
  Bot.prototype.cubre = function (c) {
    for (var k = 0, s = 0; k < this.blancos.length; k++) {
      var b = this.blancos[k];
      s += b.peso * sigmoide((b.tc + this.brazo - b.f[c] / U_LEON) / 0.35);
    }
    return s;
  };

  /** Sin presa a mano: se para donde tapa más botín, llegando antes que las cucas. */
  Bot.prototype.custodiar = function (mio) {
    var red = this.red, c;
    this.puestoT -= 0.2;
    if (this.puesto && this.puestoT > 0) return this.puesto;
    var mejor = red.en(this.yo), ms = -1e9, era = this.puesto ? red.en(this.puesto) : -1;
    for (c = (Math.floor(this.rnd() * 2)); c < red.N; c += 2) {
      if (mio[c] > 160) continue;
      var s = -mio[c] / U_LEON * 0.12 + red.abierto[c] * 0.3 + this.rnd() * 0.25 * (1.3 - this.habilidad) + this.cubre(c) + (Math.abs(c - era) <= 1 ? 0.3 : 0);
      for (var k = 0; k < this.otros.length; k++) {     // cada león en su zona
        var o = this.otros[k], ox = o.x - (c % red.W) - 0.5, oy = o.y - Math.floor(c / red.W) - 0.5, d2 = ox * ox + oy * oy;
        if (d2 < 36) s -= 1.2 * (1 - d2 / 36);
      }
      if (this.vetoCarcel > 0 && red.campo(this.puerta[0], 1)[c] < 30) s -= 2;
      if (s > ms) { ms = s; mejor = c; }
    }
    this.puesto = red.punto(mejor); this.puestoT = 0.35 + this.rnd() * 0.5;
    return this.puesto;
  };

  /** Ruta del león: bajar por el campo de distancias hasta la meta. */
  Bot.prototype.bajar = function (meta) {
    var red = this.red, r = this.ruta, c = red.en(this.yo), f = red.campo(meta, 1), n = 0, k;
    r.length = 0; this.iRuta = 0; r.push(c);
    while (n++ < 16 && f[c] > 0 && f[c] < LEJOS) {
      var s = -1, b = LEJOS;
      for (k = 0; k < 8; k++) { var y = red.vec[1][c * 8 + k]; if (y >= 0 && f[y] + (k < 4 ? 5 : 7) < b) { b = f[y] + (k < 4 ? 5 : 7); s = y; } }
      if (s < 0) break;
      r.push(c = s);
    }
  };

  /** Zarpazo solo con chance real; los más torpes calculan mal y pifian. */
  Bot.prototype.zarpar = function (dt) {
    var e = this.yo, sim = this.sim, h = this.habilidad, i;
    if (e.fase !== 'nada' || e.cooldown > 0) { this.gatillo = 0; return; }
    var t = K.ZARPAZO_AVISO + K.ZARPAZO_ESTIRAR * 0.8, hay = false;
    var yo = { x: e.x + Math.cos(e.ang) * e.vel * K.ZARPAZO_AVISO, y: e.y + Math.sin(e.ang) * e.vel * K.ZARPAZO_AVISO };
    if (sim.mapa.bloquea(Math.floor(yo.x), Math.floor(yo.y), true)) yo = { x: e.x, y: e.y };
    var alcance = K.ZARPAZO_ALCANCE + 0.55 - 0.45 * h;
    for (i = 0; i < this.cucas.length && !hay; i++) {
      var v = this.cucas[i], c = v.e;
      if (c.estado !== 'libre' || c.tunel || c.inmune > 0.1) continue;
      var p = { x: v.x + v.vx * t, y: v.y + v.vy * t };
      if (sim.mapa.bloquea(Math.floor(p.x), Math.floor(p.y), false)) { p.x = v.x; p.y = v.y; }
      if (dist(yo, p) > alcance) continue;
      if (Math.abs(CL.difAng(Math.atan2(p.y - yo.y, p.x - yo.x), e.ang)) > K.ZARPAZO_AYUDA + 0.1) continue;
      if (sim.hayPaso(yo, p, true)) hay = true;
    }
    if (!hay) { this.gatillo = Math.max(0, this.gatillo - dt * 2); return; }
    this.gatillo += dt;
    if (this.gatillo < 0.05 + (1 - h) * 0.22) return;
    this.gatillo = -0.2;
    sim.entrada(this.id, this.mx, this.my, (e.toques + 1) & 255);
  };

  CL.Bot = Bot;
  if (typeof module !== 'undefined' && module.exports) module.exports = CL;
})(typeof window !== 'undefined' ? window : global);
