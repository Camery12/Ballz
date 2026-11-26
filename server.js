// BALLZ – Online-Server (statische Dateien + WebSocket-Spielräume)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const { Match, C } = require('./public/shared/game.js');

const PORT = +process.env.PORT || 3000;
const TICK = 1 / 60;
const SEND_EVERY = 3; // 20 Snapshots pro Sekunde

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2',
};

const server = http.createServer((req, res) => {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/') url = '/index.html';
  if (url === '/health') { res.writeHead(200); res.end('ok'); return; }
  const base = path.join(__dirname, 'public');
  const file = path.normalize(path.join(base, url));
  if (!file.startsWith(base)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Nicht gefunden'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
const rooms = new Map();
let nextClient = 1;

function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c;
  do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (rooms.has(c));
  return c;
}

function createRoom(isPrivate) {
  const code = makeCode();
  const room = { code, private: isPrivate, match: new Match({ manual: isPrivate }), clients: new Map(), tick: 0 };
  rooms.set(code, room);
  return room;
}

function findPublicRoom() {
  // Ein wartender öffentlicher Raum mit genau einem Spieler -> Duell
  for (const r of rooms.values()) {
    if (!r.private && r.clients.size === 1 && r.match.phase === 'waiting') return r;
  }
  return createRoom(false);
}

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function leave(ws) {
  const room = ws.room;
  if (!room) return;
  room.clients.delete(ws.id);
  room.match.removePlayer(ws.id);
  ws.room = null;
  if (room.clients.size === 0) rooms.delete(room.code);
}

wss.on('connection', (ws) => {
  ws.id = 'p' + nextClient++;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'join') {
      leave(ws);
      let room;
      if (msg.create) room = createRoom(true);
      else if (msg.room) {
        room = rooms.get(String(msg.room).toUpperCase().trim());
        if (!room) return send(ws, { type: 'error', msg: 'Raum nicht gefunden.' });
        if (room.clients.size >= C.MAX_PLAYERS) return send(ws, { type: 'error', msg: 'Der Raum ist voll.' });
        if (room.match.phase !== 'waiting') return send(ws, { type: 'error', msg: 'In diesem Raum läuft schon ein Duell.' });
      } else room = findPublicRoom();
      ws.room = room;
      room.clients.set(ws.id, ws);
      const name = String(msg.name || 'Spieler').replace(/[<>]/g, '').slice(0, 16) || 'Spieler';
      room.match.addPlayer(ws.id, name, msg.owned);
      send(ws, { type: 'joined', id: ws.id, room: room.code, private: room.private });
      return;
    }
    if (msg.type === 'leave') { leave(ws); return; }
    if (msg.type === 'chat' && ws.room) {
      const p = ws.room.match.players.get(ws.id);
      const text = String(msg.text || '').slice(0, 24);
      if (p && text) ws.room.match.events.push({ t: 'emote', id: ws.id, text });
      return;
    }
    if (ws.room) ws.room.match.input(ws.id, msg);
  });

  ws.on('close', () => leave(ws));
  ws.on('error', () => leave(ws));
});

// Verbindungen prüfen
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 15000);

// Spielschleife mit fester Schrittweite
let last = process.hrtime.bigint();
let acc = 0;
setInterval(() => {
  const now = process.hrtime.bigint();
  acc += Number(now - last) / 1e9;
  last = now;
  if (acc > 0.25) acc = 0.25;
  while (acc >= TICK) {
    acc -= TICK;
    for (const room of rooms.values()) {
      room.match.update(TICK);
      room.tick++;
      if (room.tick % SEND_EVERY === 0) {
        const snap = room.match.snapshot();
        snap.type = 's';
        snap.room = room.code;
        for (const ws of room.clients.values()) {
          snap.you = room.match.youInfo(ws.id);
          send(ws, snap);
        }
        room.match.events = [];
      }
    }
  }
}, 1000 / 120);

function start(port = PORT) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      console.log(`BALLZ läuft auf http://localhost:${port}`);
      resolve(port);
    });
  });
}

if (require.main === module) start();
module.exports = { start };
