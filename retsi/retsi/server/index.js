// Punto de entrada: sirve la web (carpeta public/) y el WebSocket del juego en /ws.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end(`ok · ${lobby.rooms.size} salas`);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end();
  }
  let ruta = decodeURIComponent(url.pathname);
  if (ruta === '/' || !path.extname(ruta)) ruta = '/index.html'; // /sala/ABCDE también abre la app
  const fichero = path.normalize(path.join(PUBLIC, ruta));
  if (!fichero.startsWith(PUBLIC + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  try {
    const datos = await readFile(fichero);
    res.writeHead(200, {
      'content-type': TIPOS[path.extname(fichero)] || 'application/octet-stream',
      'cache-control': ruta === '/index.html' ? 'no-cache' : 'public, max-age=300',
      'x-content-type-options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : datos);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
  }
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
