# Cucas vs. El León

Party game para la tele del living: cada celular es un joystick. De 3 a 12 jugadores (se completa con bots).

1. Abrí la página en el navegador de la tele.
2. Cada uno escanea el QR con la cámara, pone su nombre y elige sigla.
3. El primero que entró arranca la partida desde su celular.

Si la tele no lo soporta: abrí la página en un celular, tocá "Usar este dispositivo como pantalla" y duplicá la pantalla en la tele.
Si no conectan: todos en el mismo wifi, o compartí internet desde un celular.

Balance en `js/config.js`, mapas en `js/maps.js`. Pruebas: `node tests/mapas.js`, `node tests/sim.js`, `node tests/balance.js`.
Usa PeerJS (MIT), qrcode-generator (MIT) y la tipografía Lilita One (OFL).
