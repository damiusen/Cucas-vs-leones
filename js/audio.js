/* CL.Audio — música y efectos, todo sintetizado (tele y celular).
   Los timbres se calculan una vez en JS a AudioBuffer y después cada nota cuesta 2 nodos: apto para tele floja.
   Los timbres los calcula un Worker con este mismo archivo (si no se puede, el hilo principal de a poquito).
   Partes: Taller (síntesis) → sonidos → Banco (timbres calculados) → canciones → Motor (mezcla + secuenciador) → CL.Audio. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  var DOSPI = Math.PI * 2;

  function semilla(a) {              // mulberry32 propio: el celular no carga sim.js
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  // ====================================================================
  // TALLER: sintetiza sobre Float32Array
  // ====================================================================
  function Taller(sr) {
    var TAM = 2048, tablas = {}, azar = semilla(7);

    // Tabla de un ciclo, con armónicos limitados para que no haya aliasing.
    function tabla(forma, n) {
      var k = forma + n, t = tablas[k], i, h, a, m = 0;
      if (t) return t;
      t = tablas[k] = new Float32Array(TAM + 1);
      for (h = 1; h <= n; h++) {
        a = forma === 'sen' ? (h === 1 ? 1 : 0)
          : forma === 'cua' ? (h % 2 ? 1 / h : 0)
          : forma === 'tri' ? (h % 2 ? (h % 4 === 1 ? 1 : -1) / (h * h) : 0)
          : forma === 'fue' ? [1, 0.62, 0.8, 0.34, 0.5, 0.16, 0.26, 0.1, 0.13, 0.07, 0.08, 0.04][h - 1] || 0   // lengüeta de fuelle
          : forma === 'tec' ? (h % 2 ? 1 / h : 0.35 / h)                                                       // teclado cumbiero
          : 1 / h;
        if (a) for (i = 0; i < TAM; i++) t[i] += a * Math.sin(DOSPI * h * i / TAM);
      }
      for (i = 0; i < TAM; i++) m = Math.max(m, Math.abs(t[i]));
      for (i = 0; i < TAM; i++) t[i] /= m;
      t[TAM] = t[0];
      return t;
    }

    // Valor o lista de puntos equiespaciados, interpolada geométricamente (alturas, cortes).
    function curva(p, x) {
      if (typeof p === 'number') return p;
      var y = x * (p.length - 1), i = Math.min(p.length - 2, Math.floor(y));
      return p[i] * Math.pow(p[i + 1] / p[i], y - i);
    }
    function maximo(p) { return typeof p === 'number' ? p : Math.max.apply(null, p); }

    /* Suma una capa a b. o: {en, dur, forma, f, a (ataque), d (caída, constante de tiempo), r (soltar),
       vib:[hz,prof], am:[hz,prof], filtro:'lp'|'hp'|'bp', c (corte), q, sat, vol} */
    function capa(b, o) {
      var i0 = Math.floor((o.en || 0) * sr), n = Math.min(Math.floor(o.dur * sr), b.length - i0);
      var ruido = o.forma === 'ruido', f = o.f || 0;
      var tb = ruido ? null : tabla(o.forma || 'sen', o.forma && o.forma !== 'sen' ? Math.max(1, Math.min(o.arm || 28, Math.floor(sr * 0.42 / maximo(f)))) : 1);
      var at = Math.max(1, (o.a === undefined ? 0.002 : o.a) * sr), so = Math.max(1, (o.r || 0.006) * sr);
      var caida = o.d ? Math.exp(-1 / (o.d * sr)) : 1, env = 1, vol = o.vol === undefined ? 1 : o.vol;
      var fase = o.fase || 0, inc = 0, fv = 0, fa = 0, am = 1, s1 = 0, s2 = 0, g = 0, k = 1 / (o.q || 0.8), a1 = 0, a2 = 0, a3 = 0;
      for (var i = 0; i < n; i++) {
        if (i % 24 === 0) {                              // tasa de control
          var x = i / n;
          if (!ruido) {
            inc = curva(f, x) / sr * TAM;
            if (o.vib) { fv += curva(o.vib[0], x) * 24 / sr; inc *= 1 + o.vib[1] * Math.sin(DOSPI * fv); }
          }
          if (o.am) { fa += curva(o.am[0], x) * 24 / sr; am = 1 - o.am[1] * (0.5 + 0.5 * Math.cos(DOSPI * fa)); }
          if (o.filtro) {
            g = Math.tan(Math.PI * Math.min(0.45, curva(o.c, x) / sr));
            a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
          }
        }
        var v;
        if (ruido) v = azar() * 2 - 1;
        else {
          var j = fase | 0; v = tb[j] + (tb[j + 1] - tb[j]) * (fase - j);
          fase += inc; while (fase >= TAM) fase -= TAM;
        }
        if (o.filtro) {
          var v3 = v - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
          s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
          v = o.filtro === 'lp' ? v2 : (o.filtro === 'bp' ? v1 * k : v - k * v1 - v2);
        }
        var e = env * am; env *= caida;
        if (i < at) e *= i / at;
        if (n - i < so) e *= (n - i) / so;
        v *= e;
        if (o.sat) v = Math.tanh(v * o.sat);
        b[i0 + i] += v * vol;
      }
      return b;
    }

    // Golpe metálico: parciales inarmónicos.
    function campana(b, en, f, dur, vol, parciales) {
      (parciales || [[1, 1], [2.76, 0.5], [5.4, 0.28]]).forEach(function (p, i) {
        if (f * p[0] < sr * 0.42) capa(b, { en: en, dur: dur, f: f * p[0], a: 0.001, d: dur / (4 + i * 2.2), vol: vol * p[1] });
      });
    }
    function bombo(b, en, vol, f) {
      f = f || 1;
      capa(b, { en: en, dur: 0.42, f: [190 * f, 78 * f, 62 * f, 56 * f], d: 0.11, vol: vol, sat: 1.6 });
      capa(b, { en: en, dur: 0.05, forma: 'ruido', filtro: 'bp', c: 900, q: 0.8, d: 0.012, vol: vol * 0.7 });
    }
    function silbato(b, en, dur, vol, f) {             // pito de murga: bolita girando adentro
      capa(b, { en: en, dur: dur, f: f || 2350, vib: [38, 0.035], am: [38, 0.55], a: 0.012, r: 0.03, vol: vol });
      capa(b, { en: en, dur: dur, forma: 'ruido', filtro: 'bp', c: 2600, q: 5, am: [38, 0.6], a: 0.01, r: 0.03, vol: vol * 0.55 });
    }
    // Cuarto chico: dos peines y listo.
    function cuarto(b, mezcla, tam) {
      [0.0297 * tam, 0.0411 * tam].forEach(function (s, q) {
        var d = Math.floor(s * sr), z = new Float32Array(d), lp = 0;
        for (var i = 0, j = 0; i < b.length; i++) {
          var y = z[j]; lp += (y - lp) * 0.45; z[j] = b[i] + lp * (0.6 - q * 0.06); b[i] += y * mezcla; if (++j === d) j = 0;
        }
      });
      return b;
    }
    // Lleva b a un volumen percibido (ventana de 80 ms más fuerte, con graves descontados) sin pasar de pico.
    function nivelar(b, obj, pico) {
      var w = Math.floor(0.08 * sr), acc = 0, m = 0, p = 0, lp = 0, i, c = 1 - Math.exp(-DOSPI * 130 / sr), q = new Float32Array(b.length);
      for (i = 0; i < b.length; i++) {
        lp += (b[i] - lp) * c; var h = b[i] - lp * 0.85; q[i] = h * h; acc += q[i]; if (i >= w) acc -= q[i - w];
        if (acc > m) m = acc; if (Math.abs(b[i]) > p) p = Math.abs(b[i]);
      }
      var k = Math.min(obj / Math.sqrt(m / w + 1e-12), (pico || 0.95) / (p + 1e-9));
      for (i = 0; i < b.length; i++) b[i] *= k;
      return b;
    }
    // Achata picos (y ensucia un poco) para que suene más fuerte con el mismo techo.
    function apretar(b, k) {
      var p = 0, i; for (i = 0; i < b.length; i++) p = Math.max(p, Math.abs(b[i]));
      for (i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] / p * k);
      return b;
    }
    function lienzo(s) { return new Float32Array(Math.ceil(s * sr)); }
    return { sr: sr, azar: azar, tabla: tabla, capa: capa, campana: campana, bombo: bombo, silbato: silbato, cuarto: cuarto, nivelar: nivelar, apretar: apretar, lienzo: lienzo, TAM: TAM };
  }

  // ====================================================================
  // INSTRUMENTOS: cada uno devuelve {d: datos, base: midi, lazo: [ini,fin] en segundos}
  // ====================================================================
  // Notas con lazo de 1 s: dos lengüetas en frecuencias enteras, así el lazo cierra perfecto.
  function sostenida(T, midi, forma, arm, batido, brillo, aire) {
    var sr = T.sr, f = Math.max(1, Math.round(hz(midi))), ini = 0.12, b = T.lienzo(ini + 1), n = Math.min(arm, Math.floor(sr * 0.42 / f));
    var tb = T.tabla(forma, n), M = T.TAM, p1 = 0, p2 = M * 0.3, i1 = f / sr * M, i2 = (f + batido) / sr * M;
    for (var i = 0; i < b.length; i++) {
      var s = i / sr, k = brillo && s < ini ? 1 + brillo * (1 - s / ini) : 1;
      b[i] = (tb[p1 | 0] + (batido ? tb[p2 | 0] * 0.8 : 0)) * 0.5 * k;
      p1 += i1; if (p1 >= M) p1 -= M; p2 += i2; if (p2 >= M) p2 -= M;
    }
    if (aire) T.capa(b, { dur: 0.05, forma: 'ruido', filtro: 'bp', c: 2500, q: 1, d: 0.012, vol: aire });
    return { d: b, base: 69 + 12 * Math.log(f / 440) / Math.LN2, lazo: [ini, ini + 1] };
  }
  function golpe(T, dur, f, base) { var b = T.lienzo(dur); f(b, T); return { d: b, base: base || 60, lazo: null }; }

  // alturas: notas que se calculan de verdad; las demás se afinan por velocidad desde la más cercana.
  var INSTR = {
    bajo: { alturas: [38, 43, 48, 53, 58], nivel: 0.30, hacer: function (T, m) {
      return golpe(T, 0.75, function (b) {
        var f = hz(m);
        T.capa(b, { dur: 0.75, forma: 'sie', arm: 14, f: f, a: 0.003, d: 0.28, filtro: 'lp', c: [f * 9, f * 4, f * 2.6, f * 2.2], q: 1.1, vol: 0.8 });
        T.capa(b, { dur: 0.75, f: f, a: 0.004, d: 0.4, vol: 0.55 });
        T.capa(b, { dur: 0.02, forma: 'ruido', filtro: 'bp', c: 1400, d: 0.005, vol: 0.25 });
      }, m);
    } },
    cuerda: { alturas: [52, 58, 64, 70, 76, 82, 88], nivel: 0.24, hacer: function (T, m) {     // Karplus-Strong
      var sr = T.sr, b = T.lienzo(0.7), f = hz(m), N = Math.round(sr / f + 0.5), z = new Float32Array(N), i, a = 0;
      for (i = 0; i < N; i++) { a += ((T.azar() * 2 - 1) - a) * 0.62; z[i] = a; }
      for (i = N - 1; i > 0; i--) z[i] -= 0.7 * z[Math.max(0, i - Math.floor(N / 5))];         // púa cerca del puente
      var am = Math.pow(0.001, 1 / (f * (0.95 - (m - 52) * 0.006))), j = 0;
      for (i = 0; i < b.length; i++) {
        var j2 = j + 1 === N ? 0 : j + 1; b[i] = z[j]; z[j] = am * 0.5 * (z[j] + z[j2]); j = j2;
      }
      for (i = 0, a = Math.floor(sr * 0.03); i < a; i++) b[b.length - 1 - i] *= i / a;
      return { d: b, base: 69 + 12 * Math.log(sr / (N - 0.5) / 440) / Math.LN2, lazo: null };
    } },
    fuelle: { alturas: [57, 63, 69, 75, 81, 87], nivel: 0.20, hacer: function (T, m) { return sostenida(T, m, 'fue', 12, m < 66 ? 3 : 5, 0.35, 0.25); } },
    teclado: { alturas: [62, 70, 78, 86], nivel: 0.17, hacer: function (T, m) { return sostenida(T, m, 'tec', 11, 2, 0.5, 0.1); } },
    bronce: { alturas: [40, 46, 52, 58], nivel: 0.26, hacer: function (T, m) {               // el león: tubazo ronco
      return golpe(T, 0.8, function (b) {
        var f = hz(m);
        T.capa(b, { dur: 0.8, forma: 'sie', arm: 26, f: [f * 0.94, f, f, f, f, f, f], a: 0.02, d: 0.42, r: 0.08, filtro: 'lp', c: [f * 3, f * 9, f * 5, f * 3, f * 2.5], q: 1.6, am: [24, 0.22], sat: 1.5 });
      }, m);
    } },
    bombo: { nivel: 0.30, hacer: function (T) { return golpe(T, 0.45, function (b) { T.bombo(b, 0, 1, 1); }); } },
    platillo: { nivel: 0.15, hacer: function (T) { return golpe(T, 0.4, function (b) {
      T.capa(b, { dur: 0.4, forma: 'ruido', filtro: 'hp', c: 5200, q: 0.9, a: 0.001, d: 0.07, vol: 0.8 });
      T.campana(b, 0, 3170, 0.35, 0.2, [[1, 1], [1.41, 0.8], [1.93, 0.7], [2.36, 0.6]]);
    }); } },
    choque: { nivel: 0.16, hacer: function (T) { return golpe(T, 1.5, function (b) {
      T.capa(b, { dur: 1.5, forma: 'ruido', filtro: 'hp', c: [3000, 4600], q: 0.7, a: 0.002, d: 0.33, r: 0.2, vol: 0.8 });
      T.campana(b, 0, 2790, 1.3, 0.16, [[1, 1], [1.34, 0.8], [1.77, 0.7], [2.31, 0.6]]);
    }); } },
    piano: { nivel: 0.24, hacer: function (T) { return golpe(T, 0.36, function (b) {           // tambor piano (el grave)
      T.capa(b, { dur: 0.36, f: [168, 124, 112, 108], d: 0.09, vol: 1, sat: 1.3 });
      T.capa(b, { dur: 0.2, f: [300, 262], d: 0.03, vol: 0.35 });
      T.capa(b, { dur: 0.04, forma: 'ruido', filtro: 'bp', c: 1100, q: 0.7, d: 0.01, vol: 0.6 });
    }); } },
    repique: { nivel: 0.22, hacer: function (T) { return golpe(T, 0.26, function (b) {
      T.capa(b, { dur: 0.26, f: [330, 262, 250], d: 0.055, vol: 1, sat: 1.2 });
      T.capa(b, { dur: 0.1, f: 610, d: 0.02, vol: 0.4 });
      T.capa(b, { dur: 0.04, forma: 'ruido', filtro: 'bp', c: 2300, q: 0.8, d: 0.009, vol: 0.9 });
    }); } },
    chico: { nivel: 0.17, hacer: function (T) { return golpe(T, 0.16, function (b) {
      T.capa(b, { dur: 0.16, f: [520, 445, 436], d: 0.03, vol: 1 });
      T.capa(b, { dur: 0.03, forma: 'ruido', filtro: 'bp', c: 3400, q: 0.9, d: 0.006, vol: 0.8 });
    }); } },
    madera: { nivel: 0.16, hacer: function (T) { return golpe(T, 0.12, function (b) {
      T.campana(b, 0, 1480, 0.12, 0.9, [[1, 1], [1.62, 0.5]]);
      T.capa(b, { dur: 0.02, forma: 'ruido', filtro: 'bp', c: 3000, d: 0.004, vol: 0.4 });
    }); } },
    guiro: { nivel: 0.12, hacer: function (T) { return golpe(T, 0.24, function (b) {           // raspada larga
      T.capa(b, { dur: 0.24, forma: 'ruido', filtro: 'bp', c: [3300, 5200], q: 1.6, am: [[70, 125], 0.95], a: 0.03, d: 0.22, r: 0.05 });
    }); } },
    guirito: { nivel: 0.11, hacer: function (T) { return golpe(T, 0.07, function (b) {
      T.capa(b, { dur: 0.07, forma: 'ruido', filtro: 'bp', c: 4700, q: 1.6, am: [120, 0.9], a: 0.004, d: 0.03 });
    }); } },
    redoblante: { nivel: 0.17, hacer: function (T) { return golpe(T, 0.2, function (b) {
      T.capa(b, { dur: 0.2, forma: 'ruido', filtro: 'hp', c: 1700, q: 0.7, d: 0.045, vol: 0.8 });
      T.capa(b, { dur: 0.12, f: [250, 196], d: 0.035, vol: 0.7 });
    }); } },
    cencerro: { nivel: 0.13, hacer: function (T) { return golpe(T, 0.22, function (b) {
      T.capa(b, { dur: 0.22, forma: 'cua', arm: 9, f: 587, d: 0.045, vol: 0.6, filtro: 'bp', c: 1500, q: 0.9 });
      T.capa(b, { dur: 0.22, forma: 'cua', arm: 9, f: 845, d: 0.05, vol: 0.6, filtro: 'bp', c: 1700, q: 0.9 });
    }); } },
    pito: { nivel: 0.13, hacer: function (T) { return golpe(T, 0.3, function (b) { T.silbato(b, 0, 0.3, 1); }); } }
  };

  // ====================================================================
  // EFECTOS. nivel = volumen percibido; varia = desafinación al azar por disparo; agacha = cuánto baja la música.
  // ====================================================================
  function moneda(T, b, en, f, vol) {
    T.campana(b, en, f, 0.13, vol, [[1, 1], [1.5, 0.55], [2.3, 0.3]]);
  }
  function registradora(T, b, en, vol) {      // "chac" del cajón + campanilla
    T.capa(b, { en: en, dur: 0.05, forma: 'ruido', filtro: 'bp', c: 1900, q: 1, d: 0.012, vol: 1.1 * vol });
    T.capa(b, { en: en + 0.055, dur: 0.05, forma: 'ruido', filtro: 'bp', c: 3300, q: 1, d: 0.01, vol: 0.8 * vol });
    T.capa(b, { en: en, dur: 0.08, f: [240, 150], d: 0.02, vol: 0.8 * vol });
  }
  var SFX = {
    junta: { dur: 0.42, nivel: 0.20, varia: 0.02, hacer: function (T, b) {
      registradora(T, b, 0, 0.55);
      T.campana(b, 0.075, 1568, 0.34, 0.6); T.campana(b, 0.125, 1976, 0.29, 0.75);
    } },
    caja: { dur: 1.5, nivel: 0.26, agacha: 0.6, hacer: function (T, b) {
      registradora(T, b, 0, 0.8);
      T.campana(b, 0.08, 1568, 0.7, 0.55); T.campana(b, 0.14, 2349, 0.7, 0.6);
      T.capa(b, { en: 0.22, dur: 0.16, forma: 'ruido', filtro: 'bp', c: [500, 1100], q: 1.4, a: 0.05, d: 0.08, vol: 0.5 });   // se abre el cajón
      for (var i = 0; i < 26; i++) {
        var x = i / 26, en = 0.3 + 0.95 * Math.pow(x, 1.25) + T.azar() * 0.03;
        moneda(T, b, en, 2900 + T.azar() * 2900, 0.5 * (1 - x * 0.65) * (0.6 + T.azar() * 0.5));
      }
    } },
    captura: { dur: 0.95, nivel: 0.44, aprieta: 2.6, varia: 0.03, agacha: 0.45, hacer: function (T, b) {
      T.capa(b, { dur: 0.26, f: [230, 90, 55], d: 0.07, sat: 2, vol: 1 });                              // piña
      T.capa(b, { dur: 0.09, forma: 'ruido', filtro: 'lp', c: [5200, 900], d: 0.022, vol: 0.9 });
      T.campana(b, 0.005, 720, 0.16, 0.5, [[1, 1], [1.58, 0.5]]);                                      // toc de cabeza hueca
      // "rrrÑAU": formantes que se abren y se cierran sobre una garganta que raspa
      [[[420, 950, 820, 360], 3.2, 1], [[1250, 1900, 1500, 900], 4, 0.55]].forEach(function (p) {
        T.capa(b, { en: 0.17, dur: 0.74, forma: 'sie', arm: 40, f: [105, 175, 160, 92], am: [[34, 26, 21], 0.75], vib: [31, 0.05], filtro: 'bp', c: p[0], q: p[1], a: 0.04, r: 0.2, sat: 1.7, vol: p[2] });
      });
      T.capa(b, { en: 0.17, dur: 0.6, forma: 'ruido', filtro: 'bp', c: [700, 1500, 600], q: 1.2, am: [26, 0.8], a: 0.05, r: 0.2, vol: 0.22 });
    } },
    libera: { dur: 2.0, nivel: 0.30, agacha: 0.35, hacer: function (T, b) {
      [0, 0.36, 0.72, 0.96, 1.2].forEach(function (t, i) { T.bombo(b, t, i === 4 ? 1.1 : 0.85, i % 2 ? 1.12 : 1); });
      [0.18, 0.54, 0.84, 1.2].forEach(function (t, i) {
        T.capa(b, { en: t, dur: i === 3 ? 0.7 : 0.16, forma: 'ruido', filtro: 'hp', c: 4800, d: i === 3 ? 0.2 : 0.045, vol: 0.38 });
      });
      T.silbato(b, 0.0, 0.13, 0.4); T.silbato(b, 0.2, 0.13, 0.4); T.silbato(b, 0.4, 0.42, 0.45, 2480);
      T.silbato(b, 1.2, 0.14, 0.4); T.silbato(b, 1.4, 0.42, 0.5, 2620);
      // "¡eeeh!" de tribuna
      [196, 233, 262, 311].forEach(function (f, i) {
        [[560, 3], [1850, 6]].forEach(function (p, j) {
          T.capa(b, { en: 1.18 + i * 0.012, dur: 0.75, forma: 'sie', arm: 20, f: [f * 0.92, f * 1.06, f * 1.03, f * 0.94], vib: [5 + i, 0.012], filtro: 'bp', c: p[0], q: p[1], a: 0.06, r: 0.4, vol: j ? 0.2 : 0.26 });
        });
      });
    } },
    zarpazo: { dur: 0.42, nivel: 0.26, varia: 0.05, hacer: function (T, b) {                              // goma que sale disparada y vuelve
      T.capa(b, { dur: 0.13, forma: 'tri', arm: 7, f: [170, 420, 980], a: 0.004, r: 0.01, vol: 0.8 });
      T.capa(b, { dur: 0.16, forma: 'ruido', filtro: 'bp', c: [700, 3600], q: 1.4, a: 0.05, r: 0.05, vol: 0.55 });
      T.capa(b, { en: 0.13, dur: 0.05, forma: 'ruido', filtro: 'hp', c: 1500, d: 0.009, vol: 1 });       // latigazo
      T.capa(b, { en: 0.135, dur: 0.28, forma: 'tri', arm: 7, f: [900, 420, 260], vib: [34, 0.3], d: 0.09, vol: 0.75 });
    } },
    aviso: { dur: 0.24, nivel: 0.19, varia: 0.03, hacer: function (T, b) {                               // trinquete que se carga
      for (var i = 0; i < 9; i++) {
        var t = 0.2 * (1 - Math.pow(1 - i / 9, 1.6)) * 0.95;
        T.capa(b, { en: t, dur: 0.022, forma: 'cua', arm: 9, f: 300 * Math.pow(1.155, i), d: 0.008, a: 0.0006, vol: 0.5 + i * 0.05 });
        T.capa(b, { en: t, dur: 0.012, forma: 'ruido', filtro: 'bp', c: 2600, d: 0.003, vol: 0.4 });
      }
    } },
    pifia: { dur: 1.0, nivel: 0.24, varia: 0.03, agacha: 0.75, hacer: function (T, b) {                     // boioioing con bajón
      T.capa(b, { dur: 0.05, f: [150, 90], d: 0.02, vol: 0.9 });
      T.capa(b, { dur: 0.98, forma: 'tri', arm: 5, f: [430, 330, 240, 165, 112], vib: [[17, 11, 6], 0.27], a: 0.003, d: 0.36, r: 0.12, vol: 0.8 });
      T.capa(b, { dur: 0.6, f: [1720, 1320, 960], vib: [[17, 13], 0.27], d: 0.13, vol: 0.22 });
    } },
    gas: { dur: 1.05, nivel: 0.19, varia: 0.02, hacer: function (T, b) {                                  // bolita de la lata y pssss
      [0, 0.07].forEach(function (t, i) { T.campana(b, t, 1350 + i * 260, 0.06, 0.8, [[1, 1], [2.1, 0.7]]); });
      T.capa(b, { en: 0.15, dur: 0.12, forma: 'ruido', filtro: 'bp', c: 6200, q: 0.8, a: 0.004, r: 0.02, vol: 0.8 });
      T.capa(b, { en: 0.33, dur: 0.7, forma: 'ruido', filtro: 'bp', c: [7400, 6300, 5000], q: 0.8, a: 0.008, d: 0.38, r: 0.15, vol: 1 });
    } },
    tunel: { dur: 0.6, nivel: 0.21, varia: 0.02, hacer: function (T, b) {                                 // tapa, chupada y burbujas con eco de caño
      T.campana(b, 0, 410, 0.18, 0.35, [[1, 1], [2.3, 0.6], [3.9, 0.35]]);
      T.capa(b, { en: 0.02, dur: 0.26, forma: 'ruido', filtro: 'bp', c: [1500, 260], q: 5, a: 0.05, r: 0.08, vol: 1.3 });
      [0.2, 0.29, 0.37].forEach(function (t, i) { T.capa(b, { en: t, dur: 0.075, f: [190 + i * 45, 480 + i * 120], a: 0.006, r: 0.03, vol: 0.75 - i * 0.14 }); });
      T.cuarto(b, 0.5, 0.42);
    } },
    puerta: { dur: 0.42, nivel: 0.12, varia: 0.06, hacer: function (T, b) {                               // bisagra y tope
      T.capa(b, { dur: 0.27, forma: 'sie', arm: 30, f: [52, 78, 60, 88], filtro: 'bp', c: [900, 1500, 1150], q: 7, a: 0.03, r: 0.05, vol: 1.6 });
      T.capa(b, { en: 0.27, dur: 0.14, f: [170, 105], d: 0.03, vol: 1.1 });
      T.capa(b, { en: 0.27, dur: 0.03, forma: 'ruido', filtro: 'lp', c: 1300, d: 0.008, vol: 0.8 });
    } },
    cuenta: { dur: 0.42, nivel: 0.27, aprieta: 1.5, agacha: 0.7, hacer: function (T, b) {
      T.bombo(b, 0, 0.7, 1.25);
      T.capa(b, { dur: 0.3, forma: 'tri', arm: 7, f: 659, d: 0.07, vol: 0.8 });
      T.capa(b, { dur: 0.2, f: 1318, d: 0.035, vol: 0.35 });
    } },
    ya: { dur: 1.5, nivel: 0.30, aprieta: 1.6, agacha: 0.4, partitura: { bpm: 120, notas: [
      ['bombo', 0, 60, 0, 1], ['choque', 0, 60, 0, 1], ['bajo', 0, 40, 6, 1],
      ['fuelle', 0, 71, 6, 0.8], ['fuelle', 0, 76, 6, 0.9], ['fuelle', 0, 83, 6, 0.8], ['cuerda', 0, 88, 6, 0.6],
      ['bombo', 3, 63, 0, 0.7], ['redoblante', 4, 60, 0, 0.7], ['redoblante', 5, 62, 0, 0.8], ['bombo', 6, 60, 0, 0.9]] },
      hacer: function (T, b) { T.silbato(b, 0.03, 0.55, 0.17, 2550); } },
    entra: { dur: 0.75, nivel: 0.20, partitura: { bpm: 140, notas: [
      ['fuelle', 0, 74, 1, 0.8], ['fuelle', 1, 79, 1, 0.9], ['fuelle', 2, 83, 3, 1], ['fuelle', 2, 79, 3, 0.6],
      ['repique', 0, 62, 0, 0.7], ['repique', 1, 65, 0, 0.7], ['bombo', 2, 64, 0, 0.6]] } },
    boton: { dur: 0.09, nivel: 0.17, varia: 0.02, hacer: function (T, b) {
      T.campana(b, 0, 980, 0.09, 0.9, [[1, 1], [1.5, 0.5]]);
      T.capa(b, { dur: 0.015, forma: 'ruido', filtro: 'bp', c: 2400, d: 0.004, vol: 0.4 });
    } },
    tictac: { dur: 0.62, nivel: 0.17, hacer: function (T, b) {                                           // un segundo de reloj: tic y, a los 0,5 s, tac
      [[0, 2150, 1], [0.5, 1440, 0.85]].forEach(function (p) {
        T.campana(b, p[0], p[1], 0.09, 0.8 * p[2], [[1, 1], [1.83, 0.5]]);
        T.capa(b, { en: p[0], dur: 0.02, forma: 'ruido', filtro: 'bp', c: p[1] * 2, d: 0.004, vol: 0.6 * p[2] });
      });
    } },
    aparece: { dur: 0.42, nivel: 0.11, varia: 0.04, hacer: function (T, b) {                              // burbuja que revienta en brillitos
      T.capa(b, { dur: 0.09, f: [330, 1050], a: 0.012, r: 0.012, vol: 0.9 });
      [1760, 2217, 2960].forEach(function (f, i) { T.capa(b, { en: 0.085 + i * 0.045, dur: 0.2, f: f, d: 0.05, vol: 0.4 }); });
    } },
    premio: { dur: 1.9, cola: 0.45, nivel: 0.27, aprieta: 1.5, agacha: 0.5, partitura: { bpm: 125, notas: (function () {
      var n = [], i;
      for (i = 0; i < 8; i++) n.push(['redoblante', i * 0.5, 60 + (i > 5 ? 2 : 0), 0, 0.25 + i * 0.07]);
      [69, 74, 78, 81].forEach(function (m) { n.push(['fuelle', 4, m, 1, 0.7]); });
      [71, 74, 79, 83, 91].forEach(function (m) { n.push(['fuelle', 5.5, m, 6, 0.7]); });
      n.push(['bombo', 4, 60, 0, 0.8], ['bombo', 5.5, 60, 0, 1], ['choque', 5.5, 62, 0, 0.8], ['bajo', 4, 50, 1, 0.8], ['bajo', 5.5, 43, 5, 0.9]);
      return n;
    })() }, hacer: function (T, b) {
      for (var i = 0; i < 9; i++) T.capa(b, { en: 0.72 + i * 0.07, dur: 0.25, f: hz([91, 95, 98, 103][i % 4]) * (i % 8 > 3 ? 2 : 1), d: 0.06, vol: 0.05 });
    } },
    // Festejo murguero: pregunta, respuesta y remate.
    'ganan-cucas': { dur: 4.6, cola: 0.9, nivel: 0.27, aprieta: 1.5, agacha: 0.0, partitura: { bpm: 132, notas: (function () {
      var n = [], mel = [[0, 74, 2], [2, 79, 1], [3, 79, 2], [5, 81, 1], [6, 83, 4], [10, 81, 2], [12, 79, 2], [14, 81, 2],
        [16, 83, 2], [18, 86, 1], [19, 86, 2], [21, 84, 1], [22, 83, 2], [24, 81, 3], [27, 78, 3], [30, 79, 9]];
      var segunda = { 74: 71, 78: 74, 79: 74, 81: 78, 83: 79, 84: 81, 86: 83 };
      mel.forEach(function (m) { n.push(['fuelle', m[0], m[1], m[2], 0.85], ['teclado', m[0], m[0] === 10 ? 76 : segunda[m[1]], m[2], 0.4]); });
      [[0, 43], [3, 43], [6, 47], [10, 48], [12, 48], [14, 50], [16, 43], [19, 47], [22, 43], [24, 50], [27, 50], [30, 43]].forEach(function (p) { n.push(['bajo', p[0], p[1], p[0] === 30 ? 7 : 2.5, 0.9]); });
      [0, 3, 6, 8, 11, 14, 16, 19, 22, 24, 27, 30].forEach(function (t) { n.push(['bombo', t, 60, 0, t % 8 ? 0.7 : 0.95]); });
      [2, 4, 7, 10, 12, 15, 18, 20, 23, 26, 28].forEach(function (t) { n.push(['platillo', t, 60, 0, 0.8]); });
      [28, 28.5, 29, 29.5].forEach(function (t, i) { n.push(['redoblante', t, 60, 0, 0.5 + i * 0.12]); });
      n.push(['choque', 0, 60, 0, 0.7], ['choque', 30, 58, 0, 1], ['pito', 8, 60, 0, 0.6], ['pito', 24, 60, 0, 0.6], ['pito', 26, 62, 0, 0.6], ['pito', 30, 62, 0, 0.7], ['fuelle', 30, 74, 9, 0.6], ['fuelle', 30, 71, 9, 0.6], ['pito', 32, 63, 0, 0.7]);
      return n;
    })() } },
    // Milonga ceremoniosa del león, rugido y cierre seco.
    'ganan-leones': { dur: 4.6, nivel: 0.28, aprieta: 1.5, agacha: 0.0, partitura: { bpm: 112, notas: (function () {
      var n = [];
      [[0, 52, 3], [3, 55, 1], [4, 59, 3], [7, 57, 1], [8, 55, 2], [10, 54, 2], [12, 51, 3]].forEach(function (m) { n.push(['bronce', m[0], m[1], m[2], 1], ['fuelle', m[0], m[1] + 12, m[2], 0.45], ['fuelle', m[0], m[1] + 24, m[2], 0.3]); });
      [[0, 40], [3, 47], [6, 43], [8, 45], [11, 42], [12, 47]].forEach(function (p) { n.push(['bajo', p[0], p[1], 2.5, 0.9], ['bombo', p[0], 60, 0, 0.8]); });
      [2, 4, 10, 14].forEach(function (t) { n.push(['redoblante', t, 58, 0, 0.45]); });
      [59, 63, 66, 69].forEach(function (m) { n.push(['fuelle', 24, m, 1.2, 0.7]); });
      [64, 67, 71, 76].forEach(function (m) { n.push(['fuelle', 27, m, 1.6, 0.6]); });
      n.push(['bajo', 24, 47, 2, 1], ['bronce', 24, 47, 1.5, 0.9], ['bombo', 24, 60, 0, 1], ['bajo', 27, 40, 3, 1], ['bronce', 27, 40, 2.5, 1], ['bombo', 27, 58, 0, 1], ['choque', 27, 57, 0, 0.6], ['choque', 14, 55, 0, 0.8]);
      return n;
    })() }, hacer: function (T, b) {
      [[[380, 1000, 900, 700, 330], 2.6, 0.30], [[1100, 1900, 1700, 1300, 800], 4, 0.17]].forEach(function (p) {
        T.capa(b, { en: 1.88, dur: 1.3, forma: 'sie', arm: 40, f: [88, 150, 142, 120, 74], am: [[33, 25, 18], 0.75], vib: [29, 0.05], filtro: 'bp', c: p[0], q: p[1], a: 0.08, r: 0.35, sat: 1.8, vol: p[2] });
      });
      T.capa(b, { en: 1.88, dur: 1.2, forma: 'ruido', filtro: 'bp', c: [600, 1500, 500], q: 1, am: [24, 0.8], a: 0.1, r: 0.4, vol: 0.12 });
    } }
  };

  // ====================================================================
  // CANCIONES. Compás de 16 pasos. Melodía: "E5/3" = nota/pasos, "-/2" = silencio, "|" separa compases.
  // ====================================================================
  var NOTA = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function altura(s) { var m = /^([A-G])([#b]?)(\d)$/.exec(s); return 12 * (+m[3] + 1) + NOTA[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); }
  function melodia(s) {
    return s.split('|').map(function (c) {
      var p = 0, out = [];
      c.trim().split(/\s+/).forEach(function (x) { var q = x.split('/'), d = +q[1]; if (q[0] !== '-') out.push([p, altura(q[0]), d]); p += d; });
      if (p !== 16) throw new Error('compás de ' + p + ': ' + c);
      return out;
    });
  }
  function acorde(s) {
    var m = /^([A-G]#?)(m7b5|m|7)?$/.exec(s), r = NOTA[m[1].charAt(0)] + (m[1].length > 1 ? 1 : 0), t = m[2];
    return { r: r, ter: t === 'm' || t === 'm7b5' ? 3 : 4, qui: t === 'm7b5' ? 6 : 7, tope: t === '7' || t === 'm7b5' ? 10 : 12 };
  }
  function acordes(s) { return s.split('|').map(function (c) { return c.trim().split(/\s+/).map(acorde); }); }

  // Bajos: [paso, grado, duración, fuerza]; grados: número = semitonos, 't' tercera, 'q' quinta.
  var BAJO = {
    cumbia: [[0, 0, 5, 0.9], [8, 't', 3, 0.7], [12, 'q', 3, 0.8]],
    cumbia2: [[0, 0, 5, 0.9], [6, 'q', 2, 0.6], [8, 12, 3, 0.75], [12, 'q', 3, 0.8]],
    vamp: [[0, 0, 3, 0.9], [3, 0, 2, 0.7], [6, 'q', 3, 0.8], [12, 12, 2, 0.7], [14, 'q', 2, 0.6]],
    acecho1: [[0, 0, 3, 0.95], [3, 0, 2.5, 0.75], [6, 't', 2, 0.8], [10, 5, 2, 0.75], [12, 6, 2, 0.8], [14, 7, 2, 0.85]],
    acecho2: [[0, 0, 3, 0.95], [3, 0, 2.5, 0.75], [6, -2, 2, 0.8], [10, 7, 2, 0.8], [12, 5, 2, 0.75], [14, 't', 2, 0.75]],
    corrido: [[0, 0, 3, 0.95], [3, 'q', 2.5, 0.75], [6, 12, 2, 0.8], [10, 'q', 1.5, 0.65], [12, 't', 2, 0.75], [14, 'q', 1.5, 0.7]],
    pedal: [[0, 0, 5, 1], [6, 0, 1.5, 0.6], [14, 0, 1.5, 0.6]],
    marcado: [[0, 0, 2.5, 0.95], [3, 0, 2.5, 0.8], [6, 0, 1.5, 0.9], [8, 0, 1.5, 0.65], [10, 'q', 1.5, 0.7], [12, 12, 2, 0.8]],
    medio: [[0, 0, 2.5, 0.95], [3, 'q', 2.5, 0.75], [6, 12, 1.5, 0.8]]          // para compases con dos acordes: se repite
  };
  // Percusión: dígito = fuerza, punto = nada. Varias versiones se alternan por compás.
  var PERC = {
    cumbia: { guiro: ['6.......6.......'], guirito: ['....6.5.....6.5.'], bombo: ['7.......5.......', '7.......5.....4.'], repique: ['......4.......5.', '......4....3..5.'], cencerro: ['4...3...4...3...'] },
    cumbiaSuave: { guiro: ['5.......5.......'], guirito: ['....5.4.....5.4.'], bombo: ['6.......4.......'], madera: ['..........4.....'] },
    candombito: { madera: ['5..5..5...5.5...'], chico: ['.423.423.423.423'], piano: ['6.....5.....6...', '6.....5...4.6...'], bombo: ['6...............'] },
    candombe: { madera: ['6..6..6...6.6...'], chico: ['.635.635.635.635'], piano: ['8..4..7.....6.5.', '8..4..7...5.6...'], bombo: ['9.....6...8.....'], repique: ['..5..5....5.4...', '..5.45......5.5.', '..5..5..4.5.4.4.'], platillo: ['....5.......5...'] },
    acecho: { madera: ['5..5..5...5.5...'], chico: ['.524.524.524.524'], bombo: ['9.....7...7.....', '9.....7...7...5.'], platillo: ['....4.......4...'], repique: ['................', '.............4.5'] },
    murga: { bombo: ['9..8..9...9.8...', '9..8..9.8.9.8.7.'], platillo: ['..6..6..6..6..6.'], redoblante: ['5.343.535.343.53', '5.343.535.3455.6'] },
    corte: { bombo: ['9.....9.....9...'], madera: ['6..6..6...6.6...'], chico: ['.3.2.3.2.3.2.3.2'] },
    apuro: { cencerro: ['7.4.6.4.7.4.6.4.'], bombo: ['9.....8...9.....', '9.....8...9...7.'], redoblante: ['..3.7.3...3.7.33', '..3.7.3..33.7.35'], chico: ['.635.635.635.635'], platillo: ['..5...5...5...5.'] }
  };
  var REMATE = { repique: ['....5.6.7.787889', '..6.6.7..7.7.898'], bombo: ['9.....7...8.8.8.'], redoblante: ['........4.5.6778'] };
  var REMATITO = { repique: ['..........5.6.7.'], bombo: ['6.......5.......'], guiro: ['5...............'] };

  var MEL = {
    salaA: melodia('-/2 B4/2 D5/2 B4/2 D5/3 E5/1 D5/4 | -/2 B4/2 D5/2 B4/2 G#4/6 -/2 | -/2 A4/2 C5/2 A4/2 C5/3 D5/1 E5/4 | -/2 C5/2 A4/2 C5/2 F#4/6 -/2 |' +
      'D5/2 -/1 D5/1 E5/2 D5/2 B4/3 D5/1 G5/4 | G#5/3 F5/1 E5/2 D5/2 B4/4 D5/4 | C5/2 -/1 E5/1 D5/2 C5/2 A4/2 F#4/2 A4/2 C5/2 | B4/3 G4/3 -/10'),
    salaAr: melodia('-/16 | -/10 B4/2 D5/2 E5/2 | -/16 | -/10 A4/2 B4/2 C5/2 | -/16 | -/16 | -/16 | -/8 D5/2 E5/2 F#5/2 G5/2'),
    salaB: melodia('E5/6 G5/2 E5/4 C5/4 | D5/10 -/2 B4/2 C5/2 | D5/3 C5/3 A4/2 F#4/4 A4/4 | B4/10 -/6 | E5/6 G5/2 A5/4 G5/4 | B5/3 A5/1 G5/4 D5/6 -/2 |' +
      'C#5/3 E5/3 G5/2 E5/4 C#5/4 | D5/4 F#5/2 A5/2 C6/2 A5/2 F#5/4'),
    salaC: melodia('G4/2 -/1 B4/1 D5/2 -/2 D5/2 E5/2 D5/2 -/2 | F4/2 -/1 A4/1 C5/2 -/2 C5/2 D5/2 C5/2 -/2 | E4/2 -/1 G4/1 C5/2 -/2 E5/2 D5/2 C5/2 G4/2 | B4/4 -/2 G4/2 -/8 |' +
      'G4/2 -/1 B4/1 D5/2 -/2 G5/2 E5/2 D5/2 -/2 | F4/2 -/1 A4/1 C5/2 -/2 F5/2 D5/2 C5/2 -/2 | A4/2 C5/2 E5/2 A5/2 G5/2 E5/2 C5/2 E5/2 | F#5/3 E5/3 D5/2 -/8'),
    salaCr: melodia('-/16 | -/16 | -/16 | -/8 D5/2 G5/2 F5/2 D5/2 | -/16 | -/16 | -/16 | -/10 D5/2 F#5/2 A5/2'),
    juegoA: melodia('-/4 E5/1 -/1 E5/1 -/1 G5/2 E5/2 -/4 | -/4 D#5/1 -/1 E5/1 -/1 B4/3 -/5 | -/4 A4/1 -/1 C5/1 -/1 E5/2 C5/2 -/4 | -/4 B4/1 -/1 C5/1 -/1 A4/3 -/5 |' +
      '-/4 E5/1 -/1 E5/1 -/1 G5/2 B5/2 -/4 | A#5/2 A5/2 G5/2 E5/2 D5/2 B4/2 -/4 | C5/3 E5/3 G5/2 A5/2 G5/2 E5/2 C5/2 | B4/3 D#5/3 F#5/2 A5/4 -/4'),
    juegoAr: melodia('-/12 B4/1 -/1 E5/2 | -/10 G4/2 F#4/2 E4/2 | -/12 E5/1 -/1 A5/2 | -/10 E4/2 D#4/2 E4/2 | -/12 E6/1 -/1 E6/2 | -/16 | -/16 | -/12 B5/1 A5/1 F#5/2'),
    juegoB: melodia('E5/3 F#5/3 G5/2 F#5/2 E5/2 B4/4 | D5/3 E5/3 F#5/2 E5/2 D5/2 A4/4 | C5/3 D5/3 E5/2 G5/4 E5/4 | D#5/3 F#5/3 A5/2 F#5/4 B4/4 |' +
      'G5/3 F#5/3 E5/2 B5/6 -/2 | A5/3 G5/3 F#5/2 D5/6 -/2 | E5/3 D5/3 C5/2 D#5/3 F#5/3 A5/2 | G5/2 F#5/1 G5/1 E5/4 -/8 |' +
      'A5/3 C6/3 B5/2 A5/2 E5/2 C5/4 | F#5/3 A5/3 G5/2 F#5/2 D5/2 C5/4 | G5/3 B5/3 A5/2 G5/2 D5/2 B4/4 | E5/3 G5/3 F#5/2 E5/4 C5/4 |' +
      'A4/3 C5/3 E5/2 F#5/4 E5/4 | D#5/3 F#5/3 B5/2 A5/4 F#5/4 | G5/2 F#5/2 E5/4 B4/2 E5/2 G5/4 | F#5/2 E5/2 D#5/4 B4/4 -/4'),
    juegoBr: melodia('-/16 | -/16 | -/16 | -/16 | -/16 | -/16 | -/16 | -/8 B5/1 -/1 B5/1 -/1 E6/2 -/2 | E5/8 E5/8 | D5/8 D5/8 | D5/8 B4/8 | C5/8 G4/8 | E4/8 A4/8 | F#4/8 D#5/8 | B4/8 G4/8 | A4/8 -/8'),
    leon: melodia('E3/3 F3/3 E3/2 -/8 | E3/3 F3/3 G3/2 -/8 | F3/3 A3/3 G3/2 F3/4 -/4 | E3/6 -/10 | E3/3 F3/3 E3/2 -/8 | G3/3 F3/3 E3/2 -/8 | F3/3 E3/3 D3/2 C3/4 -/4 | B2/6 -/10 |' +
      'E3/2 -/14 | F3/2 -/14 | G3/2 -/14 | F3/2 -/14 | E3/2 -/4 E3/2 -/8 | F3/2 -/4 F3/2 -/8 | F#3/2 -/4 F#3/2 -/4 F#3/2 -/2 | B2/3 B2/3 B2/2 -/8'),
    cucasC: melodia('-/8 B5/1 -/1 C6/1 -/1 B5/1 A#5/1 B5/1 -/1 | -/8 B5/1 -/1 C6/1 -/1 D6/1 C6/1 B5/1 -/1 | -/16 | -/6 G5/1 A5/1 B5/1 -/1 G5/1 -/1 E5/2 -/2 |' +
      '-/8 B5/1 -/1 C6/1 -/1 B5/1 A#5/1 B5/1 -/1 | -/8 E6/1 -/1 D6/1 -/1 C6/1 B5/1 A5/1 -/1 | -/16 | -/6 F#5/1 G5/1 A5/1 -/1 F#5/1 -/1 D#5/2 -/2 |' +
      '-/4 E5/1 -/1 G5/1 -/1 B5/1 -/1 G5/1 -/1 E5/1 -/3 | -/4 F5/1 -/1 A5/1 -/1 C6/1 -/1 A5/1 -/1 F5/1 -/3 | -/4 G5/1 -/1 B5/1 -/1 D6/1 -/1 B5/1 -/1 G5/1 -/3 | -/4 F5/1 -/1 A5/1 -/1 C6/1 -/1 A5/1 -/1 F5/1 -/3 |' +
      'E5/1 -/1 G5/1 -/1 B5/1 -/1 E5/1 -/1 G5/1 -/1 B5/1 -/1 E6/1 -/3 | F5/1 -/1 A5/1 -/1 C6/1 -/1 F5/1 -/1 A5/1 -/1 C6/1 -/1 F6/1 -/3 | F#5/1 -/1 A5/1 -/1 C6/1 -/1 E6/1 -/1 C6/1 -/1 A5/1 -/1 F#5/1 -/1 E5/1 -/1 | D#5/3 F#5/3 B5/2 -/8'),
    juegoD: melodia('-/2 D5/2 G5/2 B5/4 A5/2 G5/4 | -/2 F#5/2 A5/2 F#5/4 E5/2 D5/4 | -/2 E5/2 G5/2 B5/4 A5/2 G5/4 | E5/6 G5/2 E5/4 C5/4 |' +
      '-/2 D5/2 G5/2 B5/4 C6/2 B5/4 | -/2 A5/2 F#5/2 A5/4 G5/2 F#5/4 | E5/3 G5/3 C6/2 A5/3 F#5/3 D5/2 | G5/8 -/8 |' +
      '-/2 C5/2 E5/2 A5/4 G5/2 E5/4 | -/2 D#5/2 F#5/2 A5/4 F#5/2 D#5/4 | -/2 E5/2 G5/2 B5/4 A5/2 G5/4 | G5/6 E5/2 C5/4 -/4 |' +
      'A5/2 -/1 A5/1 G5/2 E5/2 C5/4 E5/4 | A5/2 -/1 A5/1 G5/2 E5/2 C5/4 A4/4 | B4/2 D#5/2 F#5/2 A5/2 B5/8 | -/16'),
    juegoDr: melodia('B4/8 D5/8 | A4/8 A4/8 | G4/8 B4/8 | G4/8 E4/8 | B4/8 D5/8 | A4/8 D5/8 | G4/8 F#4/8 | -/8 D5/2 G5/2 B5/2 D6/2 | -/16 | -/16 | -/16 | -/12 C5/2 B4/2 | -/16 | -/16 | -/16 | B5/1 -/1 A5/1 -/1 F#5/1 -/1 D#5/1 -/1 B4/2 -/6')
  };
  var ACO = {
    salaA: acordes('G|E7|Am|D7|G|E7|Am D7|G'), salaB: acordes('C|G|D7|G|C|G|A7|D7'), salaC: acordes('G|F|C|G|G|F|Am|D7'),
    juegoA: acordes('Em|Em|Am|Am|Em|Em|C|B7'),
    juegoB: acordes('Em|D|C|B7|Em|D|C B7|Em|Am|D7|G|C|F#m7b5|B7|Em|B7'),
    juegoC: acordes('Em|Em|F|Em|Em|Em|F|B7|Em|F|G|F|Em|F|F#m7b5|B7'),
    juegoD: acordes('G|D|Em|C|G|D|C D|G|Am|B7|Em|C|Am|F#m7b5|B7|B7')
  };

  /* Sección: ac acordes · mel [[instrumento, melodía, volumen, octavas]] · bajo (lista que se alterna) · perc · golpes = pasos de los acordes
     cierre: percusión del último compás de cada 8 · tr = transporte · lim [desde, hasta] compases de la melodía */
  var CONTRA = [4, 12], PUNTEO = [2, 6, 10, 14], TRES = [0, 3, 6], CORTADO = [4, 7, 12];
  var CANCION = {
    sala: { bpm: 94, vol: 0.68, suelto: 0.10, vueltas: [0, 2, 0, -2], partes: [
      { ac: ACO.salaA, mel: [['cuerda', MEL.salaA, 1, 0]], bajo: ['cumbia'], perc: 'cumbiaSuave', golpes: CONTRA, cierre: REMATITO },
      { ac: ACO.salaA, mel: [['fuelle', MEL.salaA, 0.9, 0], ['cuerda', MEL.salaAr, 0.8, 0]], bajo: ['cumbia', 'cumbia2'], perc: 'cumbia', golpes: CONTRA, cierre: REMATITO },
      { ac: ACO.salaB, mel: [['fuelle', MEL.salaB, 0.9, 0]], bajo: ['cumbia2'], perc: 'candombito', golpes: PUNTEO, cierre: REMATITO },
      { ac: ACO.salaA, mel: [['fuelle', MEL.salaA, 0.75, 0], ['cuerda', MEL.salaA, 0.6, 1], ['cuerda', MEL.salaAr, 0.8, 0]], bajo: ['cumbia', 'cumbia2'], perc: 'cumbia', golpes: CONTRA, cierre: REMATITO },
      { ac: ACO.salaC, mel: [['cuerda', MEL.salaC, 1, 0], ['fuelle', MEL.salaCr, 0.7, 0]], bajo: ['vamp'], perc: 'candombito', golpes: [], cierre: REMATITO },
      { ac: ACO.salaB, mel: [['cuerda', MEL.salaB, 1, 0], ['fuelle', MEL.salaB, 0.45, 0]], bajo: ['cumbia2', 'cumbia'], perc: 'cumbia', golpes: CONTRA, cierre: REMATITO }
    ] },
    juego: { bpm: 118, vol: 0.82, suelto: 0.07, vueltas: [0, 2, 1, 3], partes: [
      { ac: ACO.juegoA, mel: [['teclado', MEL.juegoA, 1, 0]], bajo: ['acecho1', 'acecho2'], perc: 'acecho', golpes: [], cierre: REMATE },
      { ac: ACO.juegoA, mel: [['teclado', MEL.juegoA, 1, 0], ['cuerda', MEL.juegoAr, 1, 0]], bajo: ['acecho1', 'acecho2'], perc: 'candombe', golpes: CORTADO, cierre: REMATE },
      { ac: ACO.juegoB, mel: [['fuelle', MEL.juegoB, 1, 0], ['cuerda', MEL.juegoBr, 0.8, 0]], bajo: ['corrido'], perc: 'candombe', golpes: PUNTEO, cierre: REMATE },
      { ac: ACO.juegoC, mel: [['bronce', MEL.leon, 1, 0], ['teclado', MEL.cucasC, 0.85, 0]], bajo: ['pedal', 'pedal'], perc: 'murga', golpes: [], cierre: REMATE },
      { ac: ACO.juegoD, mel: [['fuelle', MEL.juegoD, 0.9, 0], ['cuerda', MEL.juegoDr, 0.85, 0]], bajo: ['corrido', 'marcado'], perc: 'candombe', golpes: CORTADO, cierre: REMATE },
      { ac: ACO.juegoA, mel: [['cuerda', MEL.juegoA, 1.1, 0], ['bronce', MEL.juegoA, 0.55, -2]], bajo: ['pedal'], perc: 'corte', golpes: [], cierre: REMATE },
      { ac: ACO.juegoB, mel: [['teclado', MEL.juegoB, 0.85, 0], ['cuerda', MEL.juegoB, 0.7, 0], ['fuelle', MEL.juegoBr, 0.6, 0]], bajo: ['marcado', 'corrido'], perc: 'murga', golpes: CORTADO, cierre: REMATE }
    ] },
    apuro: { bpm: 152, vol: 0.86, suelto: 0.03, vueltas: [0, 1, 2], partes: [
      { ac: ACO.juegoA, tr: 4, mel: [['teclado', MEL.juegoA, 1, 0], ['cuerda', MEL.juegoA, 0.8, 1], ['cuerda', MEL.juegoAr, 0.9, 0]], bajo: ['marcado'], perc: 'apuro', golpes: TRES, cierre: REMATE },
      { ac: ACO.juegoB, tr: 5, mel: [['fuelle', MEL.juegoB, 0.9, 0], ['teclado', MEL.juegoB, 0.45, 0], ['cuerda', MEL.juegoBr, 0.8, 0]], bajo: ['marcado', 'corrido'], perc: 'apuro', golpes: PUNTEO, cierre: REMATE }
    ] }
  };
  Object.keys(CANCION).forEach(function (k) {
    var c = CANCION[k]; c.compases = 0;
    c.partes.forEach(function (p) { p.desde = c.compases; c.compases += p.ac.length; });
  });

  // Mezcla de la música: volumen por canal y lado (-1 izquierda, 0 centro, 1 derecha).
  var MEZCLA = { bajo: [0.50, 0], cuerda: [1.05, 1], fuelle: [0.62, 0], teclado: [0.72, 0], bronce: [0.80, -1], bombo: [0.50, 0], platillo: [1.0, 1],
    choque: [0.8, 0], piano: [0.55, -1], repique: [0.70, 1], chico: [0.85, -1], madera: [0.95, 1], guiro: [1.7, -1], guirito: [1.8, -1],
    redoblante: [0.85, 1], cencerro: [1.0, 1], pito: [0.4, 0], golpes: [0.72, -1] };

  /** Compás n (desde 0, infinito) → [[paso, instrumento, midi, duración en pasos, fuerza, canal]] en orden. */
  function compas(cancion, n) {
    var vuelta = Math.floor(n / cancion.compases), k = n % cancion.compases, p = cancion.partes[0], ev = [], rnd = semilla(n * 7919 + 13);
    cancion.partes.forEach(function (q) { if (k >= q.desde) p = q; });
    var c = k - p.desde, tr = cancion.vueltas[vuelta % cancion.vueltas.length] + (p.tr || 0), ac = p.ac[c];
    var ultimo = c % 8 === 7, i;
    // Percusión
    var kit = ultimo && p.cierre ? p.cierre : PERC[p.perc];
    Object.keys(kit).forEach(function (ins, q) {
      var vs = kit[ins], s = vs[vs.length === 1 ? 0 : (c % 4 === 3 ? vs.length - 1 : Math.floor(rnd() * vs.length))];
      for (var i = 0; i < 16; i++) if (s.charCodeAt(i) !== 46) ev.push([i, ins, 60 + (ins === 'repique' && i % 4 === 3 ? 2 : 0), 0, (+s.charAt(i)) / 9 * (0.9 + rnd() * 0.2)]);
    });
    if (c === 0 && n > 0) ev.push([0, 'choque', 60, 0, 0.7]);
    // Bajo y acordes
    var medios = ac.length === 2;
    ac.forEach(function (a, h) {
      var raiz = 40 + ((a.r - 4 + 12) % 12), linea = BAJO[medios ? 'medio' : p.bajo[c % p.bajo.length]];
      linea.forEach(function (b) {
        var g = b[1] === 't' ? a.ter : b[1] === 'q' ? a.qui : (b[1] === 6 && a.ter === 4 ? 5 : b[1]);
        ev.push([b[0] + h * 8, 'bajo', raiz + g + tr, b[2], b[3]]);
      });
    });
    for (i = 0; i < p.golpes.length; i++) {
      var g = p.golpes[i], a = ac[medios && g >= 8 ? 1 : 0], base = 60 + ((a.r + a.ter) % 12), otra = 60 + ((a.r + (a.tope === 10 ? 10 : a.qui)) % 12);
      if (base < 62) base += 12; if (otra < 62) otra += 12;
      ev.push([g, 'cuerda', base + tr, 1.2, 0.8, 'golpes'], [g, 'cuerda', otra + tr, 1.2, 0.8, 'golpes']);
    }
    // Melodías; en las vueltas pares canta otro instrumento
    p.mel.forEach(function (m) {
      var ins = m[0];
      if (vuelta % 2 && cancion === CANCION.juego) ins = ins === 'teclado' ? 'fuelle' : (ins === 'fuelle' ? 'teclado' : ins);
      m[1][c].forEach(function (t) { ev.push([t[0], ins, t[1] + 12 * m[3] + tr, t[2] * 0.92, m[2] * (t[0] % 4 ? 0.88 : 1) * (0.94 + rnd() * 0.1)]); });
    });
    ev.sort(function (a, b) { return a[0] - b[0]; });
    return ev;
  }

  // ====================================================================
  // BANCO: timbres y efectos ya calculados (sin AudioContext: también corre en el Worker)
  // ====================================================================
  function Banco(sr) { this.sr = sr; this.T = Taller(sr); this.muestras = {}; }

  // Muestra más cercana a la altura pedida; se calcula la primera vez.
  Banco.prototype.muestra = function (ins, midi) {
    var alts = INSTR[ins].alturas, alt = 60, i;
    if (alts) for (alt = alts[0], i = 1; i < alts.length; i++) if (Math.abs(alts[i] - midi) < Math.abs(alt - midi)) alt = alts[i];
    var k = ins + alt, m = this.muestras[k];
    if (!m) { m = this.muestras[k] = INSTR[ins].hacer(this.T, alt); this.T.nivelar(m.d, INSTR[ins].nivel, 0.98); }
    return m;
  };
  Banco.prototype.efecto = function (nombre) {
    var def = SFX[nombre], T = this.T, self = this, b = T.lienzo(def.dur);
    if (def.partitura) {
      var paso = 60 / def.partitura.bpm / 4;
      def.partitura.notas.forEach(function (n) { self.hornear(b, n[0], n[2], n[1] * paso, n[3] * paso, n[4]); });
      T.nivelar(b, 0.3, 1);
    }
    if (def.hacer) def.hacer(T, b);
    for (var i = 0, k = Math.floor((def.cola || 0.02) * T.sr); i < k; i++) b[b.length - 1 - i] *= i / k;
    if (def.aprieta) T.apretar(b, def.aprieta);
    return T.nivelar(b, def.nivel, 0.92);
  };
  // Mezcla una nota de instrumento adentro de b (las fanfarrias quedan en un solo buffer).
  Banco.prototype.hornear = function (b, ins, midi, t, dur, vol) {
    var m = this.muestra(ins, midi), d = m.d, sr = this.sr, inc = Math.pow(2, (midi - m.base) / 12), i0 = Math.floor(t * sr), pos = 0;
    var l0 = m.lazo ? m.lazo[0] * sr : 0, l1 = m.lazo ? m.lazo[1] * sr : 0, D = dur * sr, cola = 0.06 * sr, at = m.lazo ? 0.014 * sr : 1;
    vol *= (MEZCLA[ins] || [1])[0];
    for (var i = i0, n = 0; i < b.length; i++, n++) {
      if (m.lazo) { while (pos >= l1 - 1) pos -= l1 - l0; } else if (pos >= d.length - 1) break;
      var j = pos | 0, v = d[j] + (d[j + 1] - d[j]) * (pos - j), e = n < at ? n / at : 1;
      if (dur && n > D) { e *= 1 - (n - D) / cola; if (e <= 0) break; }
      b[i] += v * e * vol; pos += inc;
    }
  };
  // Todo lo que conviene tener listo, en orden de urgencia: ['e', efecto] o ['m', instrumento, altura].
  function pendientes(conMusica) {
    var l = [], k;
    for (k in SFX) if (!SFX[k].partitura) l.push(['e', k]);
    if (conMusica) for (k in INSTR) (INSTR[k].alturas || [60]).forEach(function (a) { l.push(['m', k, a]); });
    ['entra', 'ya', 'premio', 'ganan-cucas', 'ganan-leones'].forEach(function (k) { l.push(['e', k]); });
    return l;
  }

  if (!root.document) {                     // somos el Worker: calcular, mandar y chau
    root.onmessage = function (e) {
      var banco = new Banco(e.data.sr);
      pendientes(true).forEach(function (p) {
        if (p[0] === 'e') { var d = banco.efecto(p[1]); root.postMessage({ e: p[1], d: d }, [d.buffer]); }
        else { var m = banco.muestra(p[1], p[2]); root.postMessage({ m: p[1] + p[2], d: m.d, base: m.base, lazo: m.lazo }); }
      });
      root.postMessage({ fin: true });
    };
    return;
  }

  // ====================================================================
  // MOTOR: todo lo que depende de un AudioContext (real u offline)
  // ====================================================================
  var ADELANTO = 0.75, MAX_SFX = 12;       // segundos de música ya agendada: aguanta trabones de la tele

  function Motor(ctx) {
    var sr = Math.min(48000, Math.max(22050, ctx.sampleRate || 44100));
    this.ctx = ctx; this.banco = new Banco(sr); this.efectos = {}; this.ultimo = {};
    this.voces = 0; this.vocesSfx = 0;
    this.vivas = [];                        // sin esta referencia, Chromium 68 recolecta el nodo sonando y se pierde la cuenta
    this.pista = null; this.reloj = null; this.solo = null; this.azar = Math.random;
    function g(v, dest) { var n = ctx.createGain(); n.gain.value = v; if (dest) n.connect(dest); return n; }
    this.nuevaG = g;
    // efectos + música → compresor → recorte suave → volumen → salida
    this.salida = g(1, ctx.destination);
    var techo = ctx.createWaveShaper(), cur = new Float32Array(2049), i;
    for (i = 0; i < 2049; i++) { var x = (i / 1024 - 1), a = Math.abs(x); cur[i] = (x < 0 ? -1 : 1) * (a < 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)); }
    techo.curve = cur; techo.connect(this.salida);
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 10; comp.attack.value = 0.003; comp.release.value = 0.16;
    comp.connect(g(0.95, techo));              // descuenta la ganancia que agrega solo el compresor
    this.entradaSfx = g(1, comp);
    this.agache = g(1, comp);              // la música se corre cuando pasa algo importante
    this.entradaMus = g(0.5, this.agache);
    // Eco corto para las melodías, compartido
    this.eco = null;
    if (ctx.createDelay) {
      this.eco = ctx.createDelay(1); this.eco.delayTime.value = 0.3;
      var re = g(0.28, this.eco); this.eco.connect(re); this.eco.connect(this.entradaMus);
    }
  }

  Motor.prototype.ahora = function () { return this.reloj === null ? this.ctx.currentTime : this.reloj; };

  Motor.prototype.aBuffer = function (d) {
    var b = this.ctx.createBuffer(1, d.length, this.banco.sr); b.getChannelData(0).set(d); return b;
  };
  Motor.prototype.muestra = function (ins, midi) {
    var m = this.banco.muestra(ins, midi);
    if (!m.buf) m.buf = this.aBuffer(m.d);
    return m;
  };
  Motor.prototype.efecto = function (nombre) {
    return this.efectos[nombre] || (this.efectos[nombre] = this.aBuffer(this.banco.efecto(nombre)));
  };

  function alTerminar() {                   // compartida: no crea una clausura por nota
    var v = this._m.vivas, i = v.indexOf(this); if (i >= 0) v.splice(i, 1);
    this.onended = null; this.disconnect(); this._g.disconnect(); if (this._p) this._p.disconnect();
    this._m.voces--; if (this._sfx) this._m.vocesSfx--;
  }

  Motor.prototype.nota = function (ins, midi, t, dur, vol, destino) {
    var m = this.muestra(ins, midi), s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = g.gain;
    var rate = Math.pow(2, (midi - m.base) / 12), fin;
    s.buffer = m.buf; s.playbackRate.value = rate;
    if (m.lazo) {
      s.loop = true; s.loopStart = m.lazo[0]; s.loopEnd = m.lazo[1];
      fin = t + Math.max(0.05, dur);
      p.setValueAtTime(0, t); p.linearRampToValueAtTime(vol, t + 0.014);
      p.setValueAtTime(vol, fin - 0.01); p.linearRampToValueAtTime(vol * 0.18, fin + 0.05); p.linearRampToValueAtTime(0, fin + 0.14);
      fin += 0.15;
    } else {
      p.setValueAtTime(vol, t); fin = t + m.d.length / this.banco.sr / rate;
      if (dur && t + dur + 0.05 < fin) { p.setValueAtTime(vol, t + dur); p.linearRampToValueAtTime(0, t + dur + 0.05); fin = t + dur + 0.06; }
    }
    s.connect(g); g.connect(destino); s._g = g; s._m = this; this.voces++; this.vivas.push(s);
    s.onended = alTerminar; s.start(t); s.stop(fin);
  };

  // ---------- Efectos ----------
  Motor.prototype.sfx = function (nombre, op) {
    var def = SFX[nombre], t = this.ahora(); op = op || {};
    if (!def) return false;
    var u = this.ultimo[nombre];
    if (u !== undefined && t - u < 0.045 && t >= u) return false;        // dos iguales en el mismo cuadro suenan a uno
    if (this.vocesSfx >= MAX_SFX && def.agacha === undefined) return false;     // los importantes pasan siempre
    var buf = this.efecto(nombre);
    if (this.reloj === null) t = this.ahora();                           // calcularlo pudo tardar
    this.ultimo[nombre] = t;
    var ctx = this.ctx, s = ctx.createBufferSource(), g = ctx.createGain(), fin = g;
    s.buffer = buf;
    s.playbackRate.value = Math.max(0.25, Math.min(4, (op.tono || 1) * (1 + (def.varia || 0) * (this.azar() * 2 - 1))));
    g.gain.value = Math.max(0, Math.min(2, op.vol === undefined ? 1 : op.vol));
    if (op.pan && ctx.createStereoPanner) { fin = ctx.createStereoPanner(); fin.pan.value = Math.max(-1, Math.min(1, op.pan)); g.connect(fin); s._p = fin; }
    s.connect(g); fin.connect(this.entradaSfx);
    s._g = g; s._m = this; s._sfx = true; this.voces++; this.vocesSfx++; this.vivas.push(s);
    s.onended = alTerminar; s.start(t);
    if (def.agacha !== undefined && g.gain.value > 0.3) {
      var a = this.agache.gain, dur = buf.duration;
      a.cancelScheduledValues(t); a.setTargetAtTime(def.agacha, t, 0.025); a.setTargetAtTime(1, t + dur * 0.75, 0.2);
    }
    return true;
  };

  // ---------- Música ----------
  Motor.prototype.musica = function (nombre) {
    var c = CANCION[nombre], v = this.pista, t = this.ahora(), ctx = this.ctx, corte = t + 0.03;
    if (v && v.nombre === nombre || !v && !c) return;
    if (v) {
      var fundido = 0.35;
      if (c && nombre === 'apuro' && v.nombre === 'juego') {             // entra justo en el próximo tiempo fuerte
        var negra = v.paso * 4, faltan = (t + 0.06 - v.t0) / negra;
        corte = v.t0 + Math.ceil(faltan) * negra; fundido = 0.03;
      }
      var g = v.bus.gain;
      if (corte - fundido > t) g.setValueAtTime(v.vol, corte - fundido); else { fundido = Math.max(0.03, fundido); g.setValueAtTime(v.vol, t); }
      var fin = Math.max(corte, t + fundido);
      g.linearRampToValueAtTime(0, fin);
      if (v.ecoG) { v.ecoG.gain.setValueAtTime(v.ecoG.gain.value, t); v.ecoG.gain.linearRampToValueAtTime(0, fin); }
      this.muriendo = this.muriendo || []; this.muriendo.push([fin + ADELANTO + 2, v]);   // recién cuando terminó todo lo agendado: desconectado antes, Chromium viejo no lo termina nunca
      if (c && nombre !== 'apuro') corte = fin;
    }
    this.pista = null;
    if (!c) return;
    var p = this.pista = { nombre: nombre, c: c, bus: this.nuevaG(c.vol, this.entradaMus), canales: {}, lados: {}, vol: c.vol, paso: 60 / c.bpm / 4, n: 0, i: 0, t0: corte + 0.02, ev: null, ecoG: null, nodos: [] };
    if (nombre === 'apuro') p.t0 = corte;
    if (this.eco) {
      this.eco.delayTime.setValueAtTime(p.paso * 3, corte);
      p.ecoG = this.nuevaG(0.22 * c.vol, this.eco);
    }
    [-1, 1].forEach(function (l) {
      if (!ctx.createStereoPanner) { p.lados[l] = p.bus; return; }
      var n = ctx.createStereoPanner(); n.pan.value = l * 0.38; n.connect(p.bus); p.lados[l] = n; p.nodos.push(n);
    });
    p.lados[0] = p.bus;
    this.tic();
  };

  Motor.prototype.canal = function (p, k) {
    var c = p.canales[k];
    if (!c) {
      var z = MEZCLA[k]; c = p.canales[k] = this.nuevaG(this.solo && this.solo !== k ? 0 : z[0], p.lados[z[1]]); p.nodos.push(c);
      if (p.ecoG && (k === 'cuerda' || k === 'fuelle' || k === 'teclado')) c.connect(p.ecoG);
    }
    return c;
  };

  // Agenda lo que cae dentro del adelanto. Si la tele se colgó, saltea lo perdido y sigue en la grilla.
  Motor.prototype.tic = function (hasta) {
    var p = this.pista, t = this.ahora(), lim = hasta === undefined ? t + ADELANTO : hasta, m = this.muriendo;
    if (m && this.reloj === null) for (var i = m.length - 1; i >= 0; i--) if (t > m[i][0]) {
      var v = m.splice(i, 1)[0][1]; v.bus.disconnect(); if (v.ecoG) v.ecoG.disconnect(); v.nodos.forEach(function (n) { n.disconnect(); });
    }
    if (!p) return;
    var largo = p.paso * 16;
    if (t - p.t0 > largo * 2) { var sal = Math.floor((t - p.t0) / largo); p.n += sal; p.t0 += sal * largo; p.ev = null; p.i = 0; }
    for (;;) {
      if (!p.ev) { p.ev = compas(p.c, p.n); p.i = 0; }
      while (p.i < p.ev.length) {
        var e = p.ev[p.i], te = p.t0 + (e[0] + (e[0] % 2 === 1 ? p.c.suelto : 0)) * p.paso;
        if (te > lim) return;
        p.i++;
        if (te < t - 0.02) continue;                                      // llegó tarde: mejor callar que correr
        this.nota(e[1], e[2], Math.max(te, t), e[3] * p.paso, Math.min(1.2, e[4]), this.canal(p, e[5] || e[1]));
      }
      if (p.t0 + largo > lim) return;
      p.t0 += largo; p.n++; p.ev = null;
    }
  };

  // ====================================================================
  // CL.Audio
  // ====================================================================
  // De dónde carga el Worker: este mismo archivo, o un blob si vino pegado dentro del HTML.
  function direccion() {
    var s = root.document.currentScript;
    if (!s) return '';
    if (s.src) return s.src;
    try { return root.URL.createObjectURL(new root.Blob([s.textContent], { type: 'text/javascript' })); } catch (e) { return ''; }
  }
  var AC = root.AudioContext || root.webkitAudioContext, ESTE = direccion();
  var motor = null, muerto = !AC, vol = 1, quiero = 'no', timer = null, cola = [], colaTimer = null, obrero = null, gestoEn = -1e9, visto = [0, 0];

  function crear() {
    if (motor || muerto) return motor;
    try {
      motor = new Motor(new AC());
      motor.salida.gain.value = vol;
      preparar();
      if (quiero !== 'no') empezar();
      var d = root.document;
      if (d && d.addEventListener) {
        ['touchend', 'click', 'keydown'].forEach(function (e) { d.addEventListener(e, function () { gesto(false); }, true); });
        d.addEventListener('visibilitychange', function () {
          if (d.hidden) { if (motor.ctx.suspend) seguro(motor.ctx.suspend()); } else reanudar();
        });
      }
    } catch (e) { motor = null; muerto = true; }                          // sin sonido, el juego sigue
    return motor;
  }
  function seguro(p) { if (p && p['catch']) p['catch'](function () {}); }
  function reanudar() { try { if (motor.ctx.state !== 'running' && motor.ctx.resume) seguro(motor.ctx.resume()); } catch (e) { /* nada */ } }

  // Cada gesto revive el contexto si iOS lo dejó 'interrupted' o "andando" con el reloj clavado.
  function gesto(primero) {
    var c = motor.ctx, ya = Date.now();
    gestoEn = ya;
    if (c.state === 'running') {
      if (ya - visto[1] > 700) {
        if (visto[1] && c.currentTime === visto[0] && c.suspend) { var p = c.suspend(); if (p && p.then) p.then(reanudar, reanudar); }
        visto = [c.currentTime, ya];
      }
      return;
    }
    reanudar();
    if (primero) try { var s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); } catch (e) { /* nada */ }
  }
  function preparar() {
    try {
      obrero = new root.Worker(ESTE);
      obrero.onmessage = function (e) {
        var x = e.data;
        if (x.fin) { listoObrero(); return; }
        if (x.e) { if (!motor.efectos[x.e]) motor.efectos[x.e] = motor.aBuffer(x.d); return; }
        if (!motor.banco.muestras[x.m]) motor.banco.muestras[x.m] = { d: x.d, base: x.base, lazo: x.lazo, buf: motor.aBuffer(x.d) };
      };
      obrero.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); listoObrero(); };
      obrero.postMessage({ sr: motor.banco.sr });
      setTimeout(listoObrero, 20000);
    } catch (e) { obrero = null; hornearDeAPoco(); }
  }
  // Lo que el Worker no haya mandado se calcula acá, de a poco.
  function listoObrero() {
    if (!obrero) return;
    obrero.terminate(); obrero = null; hornearDeAPoco();
    if (quiero !== 'no') empezar();
  }
  function hornearDeAPoco() {
    if (colaTimer) return;
    if (!cola.length) cola = pendientes(true);
    colaTimer = setTimeout(function () {
      colaTimer = null;
      var t0 = Date.now(), p;
      while (cola.length && Date.now() - t0 < 8) { p = cola.shift(); if (p[0] === 'e') motor.efecto(p[1]); else motor.muestra(p[1], p[2]); }
      if (cola.length) hornearDeAPoco();
    }, 30);
  }
  function empezar() {
    if (obrero && quiero !== 'no' && !motor.pista) return;              // arranca cuando estén los timbres (ver listoObrero)
    motor.musica(quiero);
    if (!timer) timer = setInterval(function () {
      motor.tic();
      if (!motor.pista && !(motor.muriendo && motor.muriendo.length)) { clearInterval(timer); timer = null; }
    }, 90);
  }

  CL.Audio = {
    /** Llamar desde un gesto (y también al cargar: hay teles que dejan sonar sin tocar nada). true = ya está sonando. */
    desbloquear: function () { if (!crear()) return false; gesto(true); return motor.ctx.state === 'running'; },
    listo: function () { return !!motor && motor.ctx.state === 'running'; },
    /** op: {vol: 1, tono: 1 (velocidad), pan: -1..1} */
    sfx: function (nombre, op) {
      if (!motor) return;
      // Dormido no se encola (sonaría todo junto al despertar), salvo que el gesto que lo despierta sea recién.
      if (motor.ctx.state !== 'running' && Date.now() - gestoEn > 300) return;
      try { motor.sfx(nombre, op); } catch (e) { /* nada */ }
    },
    /** 'sala' | 'juego' | 'apuro' | 'no'. Se puede pedir antes de desbloquear. */
    musica: function (nombre) {
      if (nombre !== 'no' && !CANCION[nombre] || nombre === quiero) return;
      quiero = nombre;
      if (motor) try { empezar(); } catch (e) { /* nada */ }
    },
    volumen: function (v) {
      vol = Math.max(0, Math.min(1, +v || 0));
      if (motor) motor.salida.gain.setTargetAtTime(vol, motor.ctx.currentTime, 0.03);
    },
    /** Solo para pruebas: motor sobre cualquier contexto (OfflineAudioContext) con reloj manual. */
    _prueba: { Motor: Motor, Banco: Banco, SFX: SFX, CANCION: CANCION, compas: compas, motor: function () { return motor; } }
  };
})(typeof window !== 'undefined' ? window : self);
