/* Cucas vs. El León — TODAS las constantes de balance viven acá.
   Unidades: distancias en casillas, tiempos en segundos. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};

  CL.CFG = {
    VERSION: 1,

    // ---- Partida ----
    MIN_JUGADORES: 3,
    MAX_JUGADORES: 12,
    DURACION: 300,            // 5 minutos
    ULTIMO_TRAMO: 30,         // la música se acelera
    LEONES: [[3, 1], [6, 2], [9, 3]],   // [desde N jugadores, cantidad de leones]
    // Meta sugerida por cantidad de jugadores. Lo que pesa es cuántas cucas hay por león,
    // por eso baja cuando entra otro león (6 y 9). Medida con tests/balance.js.
    METAS: { 3: 16, 4: 38, 5: 44, 6: 28, 7: 42, 8: 50, 9: 32, 10: 42, 11: 50, 12: 54 },
    META_MIN: 4,
    META_MAX: 60,

    // ---- Velocidad (la proporción 5:4 no se toca) ----
    VEL_CUCA: 5,
    VEL_LEON: 4,
    RADIO_CUCA: 0.28,         // choque contra paredes
    RADIO_LEON: 0.38,
    RADIO_CAPTURA: 0.72,      // distancia entre centros para atrapar por contacto

    // ---- Objetos ----
    PUNTOS_PLAN: 1,
    PUNTOS_CAJA: 2,
    OBJETOS_POCOS: 3,         // hasta 4 cucas
    OBJETOS_MUCHOS: 4,        // 5 cucas o más
    REAPARICION: 10,          // demora para que aparezca el siguiente
    RADIO_CAJA: 6,            // las cajas solo aparecen a esta distancia del centro
    PROB_CAJA: 0.2,
    MAX_CAJAS: 1,
    CONCENTRACION: 4,         // sigma: más chico = más pegado al centro
    RADIO_JUNTAR: 0.75,
    DIST_ENTRE_OBJETOS: 3,
    DIST_OBJETO_CUCA: 6,

    // ---- Comodoro Py ----
    TIEMPO_LIBERAR: 1.5,
    CONDENA_MAX: 40,          // si nadie la saca, sale sola: nadie mira toda la partida (0 = nunca)
    INMUNIDAD_LIBERADO: 2,
    INMUNIDAD_INICIO: 1.5,

    // ---- Zarpazo ----
    ZARPAZO_ALCANCE: 2.5,
    ZARPAZO_ANCHO: 0.45,      // radio de la mano
    ZARPAZO_AVISO: 0.2,
    ZARPAZO_ESTIRAR: 0.12,
    ZARPAZO_VOLVER: 0.18,
    ZARPAZO_CLAVADO: 0.5,
    ZARPAZO_COOLDOWN: 6,
    ZARPAZO_AYUDA: 0.45,      // radianes de ayuda de puntería
    ZARPAZO_EN_CANO: 1,       // cuánto entra la mano en una cañería

    // ---- Cañerías y alcantarillas ----
    GAS_MAX: 3,               // segundos adentro antes de la fumigación
    GAS_MAREO: 0.6,           // queda mareada al salir expulsada
    TUNEL_REINGRESO: 1.2,     // hay que alejarse esto antes de volver a entrar

    // ---- Sensación ----
    HITSTOP: 0.08,

    // ---- Red ----
    INPUT_HZ: 30,
    ESTADO_HZ: 5,
    ZONA_MUERTA: 0.18,
    BOT_POR_DESCONEXION: 4    // segundos sin señal hasta que un bot toma el personaje
  };

  CL.SIGLAS = ['PJ', 'CGT', 'UOM', 'UOCRA', 'SMATA', 'ATE', 'UPCN', 'CTA', 'FR', 'UxP', 'La Cámpora'];

  // Un color por jugador; ninguno se confunde con el dorado del león.
  CL.COLORES = ['#e6394a', '#2f7df6', '#28a745', '#ff7a1a', '#9b4de0', '#12b5b0',
                '#ff5fa8', '#8a5a34', '#5b6b7f', '#a4c400', '#1f3fa8', '#c2185b'];

  CL.cuantosLeones = function (jugadores) {
    var n = 1, t = CL.CFG.LEONES;
    for (var i = 0; i < t.length; i++) if (jugadores >= t[i][0]) n = t[i][1];
    return n;
  };
  CL.metaSugerida = function (jugadores) {
    return CL.CFG.METAS[Math.max(CL.CFG.MIN_JUGADORES, Math.min(CL.CFG.MAX_JUGADORES, jugadores))];
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CL;
})(typeof window !== 'undefined' ? window : global);
