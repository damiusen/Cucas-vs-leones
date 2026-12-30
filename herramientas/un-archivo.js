/* Junta todo en un solo HTML (para subir el juego desde el celular de una vez).
   Uso: node herramientas/un-archivo.js salida.html — el repo anda igual sin esto. */
'use strict';
var fs = require('fs'), path = require('path'), raiz = path.join(__dirname, '..');
function leer(f) { return fs.readFileSync(path.join(raiz, f), 'utf8'); }
var html = leer('index.html');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, function (_, f) {
  var css = leer(f).replace(/url\((['"]?)([^'")]+\.woff2)\1\)/g, function (_, q, u) {
    return 'url(data:font/woff2;base64,' + fs.readFileSync(path.join(raiz, path.dirname(f), u)).toString('base64') + ')';
  });
  return '<style>\n' + css + '\n</style>';
});
html = html.replace(/<script src="([^"]+)"><\/script>/g, function (_, f) {
  return '<script>\n' + leer(f).replace(/<\/script/gi, '<\\/script') + '\n</script>';
});
if (/(src|href)="(js|css|vendor)\//.test(html)) { console.error('quedó algo sin incluir'); process.exit(1); }
fs.writeFileSync(process.argv[2] || 'cucas.html', html);
console.log('listo: ' + (process.argv[2] || 'cucas.html') + ' (' + Math.round(html.length / 1024) + ' KB)');
