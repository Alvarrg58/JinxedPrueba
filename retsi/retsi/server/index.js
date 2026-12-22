// Punto de entrada: sirve la web (carpeta public/) y el WebSocket del juego en /ws.
import http from 'node:http';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import zlib, { brotliCompressSync, gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { Bank } from './bank.js';
import { Lobby } from './game.js';
import { loadBlocklist } from './moderation.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(RAIZ, 'public');
const PORT = Number(process.env.PORT) || 3000;

const bank = Bank.load(path.join(RAIZ, 'data', 'bank.json'));
const lobby = new Lobby(bank, loadBlocklist(path.join(RAIZ, 'server', 'blocklist.txt')));

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.webmanifest': 'application/manifest+json',
};

// Todos los archivos de public/ se leen y comprimen una vez al arrancar (son pocos y pequeños).
// Así cada petición se sirve desde memoria, ya comprimida, y el navegador puede revalidar con ETag
// (respuesta 304 sin cuerpo) en lugar de descargarlo todo otra vez.
const COMPRIMIBLES = new Set(['.html', '.css', '.js', '.svg', '.glb', '.webmanifest']);
const archivos = new Map();
function cargarPublic(dir = PUBLIC) {
  for (const nombre of readdirSync(dir)) {
    const completo = path.join(dir, nombre);
    if (statSync(completo).isDirectory()) { cargarPublic(completo); continue; }
    const ext = path.extname(nombre);
    const datos = readFileSync(completo);
    const ruta = '/' + path.relative(PUBLIC, completo).split(path.sep).join('/');
    const entrada = {
      tipo: TIPOS[ext] || 'application/octet-stream',
      etag: `"${createHash('sha1').update(datos).digest('base64url').slice(0, 16)}"`,
      datos,
    };
    if (COMPRIMIBLES.has(ext) && datos.length > 1024) {
      entrada.br = brotliCompressSync(datos, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: datos.length > 100000 ? 7 : 11 } });
      entrada.gzip = gzipSync(datos, { level: 9 });
    }
    archivos.set(ruta, entrada);
  }
}
cargarPublic();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end(`ok · ${lobby.rooms.size} salas`);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end();
  }
  let ruta;
  try { ruta = decodeURIComponent(url.pathname); } catch { ruta = '/'; }
  if (ruta === '/' || !path.extname(ruta)) ruta = '/index.html'; // /sala/ABCDE también abre la app
  const a = archivos.get(ruta); // solo existe lo que hay en public/: nada de rutas raras
  if (!a) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('No encontrado');
  }
  const cabeceras = {
    'content-type': a.tipo,
    etag: a.etag,
    // Siempre se revalida (barato gracias al ETag), así un despliegue nuevo se ve al momento.
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
    vary: 'accept-encoding',
  };
  if (req.headers['if-none-match'] === a.etag) {
    res.writeHead(304, cabeceras);
    return res.end();
  }
  const acepta = req.headers['accept-encoding'] || '';
  let cuerpo = a.datos;
  if (a.br && /\bbr\b/.test(acepta)) { cuerpo = a.br; cabeceras['content-encoding'] = 'br'; }
  else if (a.gzip && /\bgzip\b/.test(acepta)) { cuerpo = a.gzip; cabeceras['content-encoding'] = 'gzip'; }
  cabeceras['content-length'] = cuerpo.length;
  res.writeHead(200, cabeceras);
  res.end(req.method === 'HEAD' ? undefined : cuerpo);
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
wss.on('connection', ws => lobby.connect(ws));

// Latido: cierra conexiones muertas (móvil que pierde cobertura, pestaña congelada…).
const latido = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);
wss.on('close', () => clearInterval(latido));

server.listen(PORT, () => {
  console.log(`Retsi escuchando en http://localhost:${PORT}`);
  console.log(`Banco: ${bank.categories.length} categorías · ${bank.total} respuestas`);
});
