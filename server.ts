import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json());

interface ClientMeta {
  id: string;
  name: string;
  roomCode: string | null;
  ws: WebSocket;
  team: number;
  isHost: boolean;
  alive: boolean;
}

interface RoomState {
  code: string;
  hostId: string;
  mode: number;
  coop: boolean;
  isPublic: boolean;
  seed: number;
  started: boolean;
  clients: Map<string, ClientMeta>;
  createdAt: number;
}

const rooms = new Map<string, RoomState>();

const RELAY_TYPES = new Set([
  'state',
  'bots',
  'shot',
  'hit',
  'kill',
  'dmg',
  'loot',
  'veh',
  'vehSync',
  'zone',
  'plane',
  'airdrop',
  'bomb',
  'round',
]);

function generateCode(): string {
  for (let i = 0; i < 60; i++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(100000 + Math.floor(Math.random() * 899999));
}

function safeSend(ws: WebSocket, msg: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: RoomState, msg: unknown, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const c of room.clients.values()) {
    if (c.id !== excludeId && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

function roomPlayerList(room: RoomState) {
  return Array.from(room.clients.values()).map((c) => ({
    id: c.id,
    name: c.name,
    team: c.team,
    isHost: c.isHost,
  }));
}

function publicRoomList() {
  return Array.from(rooms.values())
    .filter((r) => r.isPublic && !r.started && r.clients.size > 0 && r.clients.size < 8)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 12)
    .map((r) => {
      const host = r.clients.get(r.hostId);
      return {
        code: r.code,
        hostName: host?.name || 'Host',
        mode: r.mode,
        coop: r.coop,
        count: r.clients.size,
        max: 8,
      };
    });
}

function sendRoomUpdate(room: RoomState): void {
  broadcastRoom(room, {
    type: 'room:update',
    code: room.code,
    mode: room.mode,
    coop: room.coop,
    isPublic: room.isPublic,
    started: room.started,
    hostId: room.hostId,
    players: roomPlayerList(room),
  });
}

function leaveCurrentRoom(client: ClientMeta): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;
  room.clients.delete(client.id);
  if (room.clients.size === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === client.id) {
    const next = room.clients.values().next().value as ClientMeta;
    room.hostId = next.id;
    next.isHost = true;
  }
  sendRoomUpdate(room);
  broadcastRoom(room, { type: 'peer:left', id: client.id });
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

app.get('/api/rooms', (_req, res) => {
  res.json({ rooms: publicRoomList() });
});

app.get('/api/download-html', (_req, res) => {
  const candidates = [
    path.join(__dirname, 'public', 'strike-zone.html'),
    path.join(__dirname, 'dist', 'strike-zone.html'),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) {
    res.status(404).send('Single-file HTML not found.');
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="strike-zone.html"');
  res.sendFile(filePath);
});

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  let nextClientId = 1;
  const clients = new Set<ClientMeta>();

  // Heartbeat keeps mobile WebSocket connections alive & prunes dead sockets
  const heartbeat = setInterval(() => {
    for (const c of clients) {
      if (!c.alive) {
        leaveCurrentRoom(c);
        clients.delete(c);
        try { c.ws.terminate(); } catch { /* ignore */ }
        continue;
      }
      c.alive = false;
      try { c.ws.ping(); } catch { /* ignore */ }
    }
  }, 25000);

  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (ws) => {
    const client: ClientMeta = {
      id: `p${nextClientId++}`,
      name: 'Soldier',
      roomCode: null,
      ws,
      team: 0,
      isHost: false,
      alive: true,
    };
    clients.add(client);

    ws.on('pong', () => {
      client.alive = true;
    });

    safeSend(ws, { type: 'hello', id: client.id, rooms: publicRoomList() });

    const joinRoom = (room: RoomState, rawName: unknown) => {
      leaveCurrentRoom(client);
      const name = String(rawName || 'Soldier').trim().slice(0, 14) || 'Soldier';
      client.name = name;
      client.isHost = false;
      client.roomCode = room.code;
      client.team = room.coop ? 0 : room.clients.size % 2;
      room.clients.set(client.id, client);
      sendRoomUpdate(room);
    };

    const createRoom = (rawName: unknown, rawMode: unknown, rawCoop: unknown, rawPublic: unknown) => {
      leaveCurrentRoom(client);
      const code = generateCode();
      const name = String(rawName || 'Host').trim().slice(0, 14) || 'Host';
      const mode = rawMode === 0 ? 0 : 1;
      const coop = rawCoop !== false;
      const isPublic = rawPublic !== false;
      client.name = name;
      client.isHost = true;
      client.team = 0;
      client.roomCode = code;
      const room: RoomState = {
        code,
        hostId: client.id,
        mode,
        coop,
        isPublic,
        seed: Math.floor(Math.random() * 999999) + 1,
        started: false,
        clients: new Map([[client.id, client]]),
        createdAt: Date.now(),
      };
      rooms.set(code, room);
      sendRoomUpdate(room);
    };

    ws.on('message', (raw) => {
      client.alive = true;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        safeSend(ws, { type: 'pong', t: msg.t });
        return;
      }

      if (type === 'room:list') {
        safeSend(ws, { type: 'room:list', rooms: publicRoomList() });
        return;
      }

      if (type === 'room:create') {
        createRoom(msg.name, msg.mode, msg.coop, msg.isPublic);
        return;
      }

      if (type === 'room:quick') {
        const mode = msg.mode === 0 ? 0 : 1;
        const open = Array.from(rooms.values()).find(
          (r) => r.isPublic && !r.started && r.mode === mode && r.clients.size > 0 && r.clients.size < 8,
        );
        if (open) joinRoom(open, msg.name);
        else createRoom(msg.name, mode, msg.coop, true);
        return;
      }

      if (type === 'room:join') {
        const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        const room = rooms.get(code);
        if (!room) {
          safeSend(ws, { type: 'room:error', message: `Room ${code || '?'} not found.` });
          return;
        }
        if (room.clients.size >= 8) {
          safeSend(ws, { type: 'room:error', message: 'Room is full (max 8 players).' });
          return;
        }
        joinRoom(room, msg.name);
        // Late joiner receives immediate start signal if match is already live
        if (room.started) {
          safeSend(ws, {
            type: 'match:start',
            code: room.code,
            mode: room.mode,
            coop: room.coop,
            seed: room.seed,
            hostId: room.hostId,
            players: roomPlayerList(room),
          });
        }
        return;
      }

      if (type === 'room:config') {
        const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
        if (!room || room.hostId !== client.id) return;
        if (typeof msg.coop === 'boolean') {
          room.coop = msg.coop;
          let i = 0;
          for (const c of room.clients.values()) {
            c.team = room.coop ? 0 : i % 2;
            i++;
          }
        }
        if (typeof msg.isPublic === 'boolean') room.isPublic = msg.isPublic;
        if (msg.mode === 0 || msg.mode === 1) room.mode = msg.mode;
        sendRoomUpdate(room);
        return;
      }

      if (type === 'room:start') {
        const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
        if (!room || room.hostId !== client.id) return;
        room.started = true;
        room.seed = Math.floor(Math.random() * 999999) + 1;
        broadcastRoom(room, {
          type: 'match:start',
          code: room.code,
          mode: room.mode,
          coop: room.coop,
          seed: room.seed,
          hostId: room.hostId,
          players: roomPlayerList(room),
        });
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(client);
        return;
      }

      // Forward gameplay relay messages inside the room
      if (!RELAY_TYPES.has(type)) return;
      const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
      if (!room) return;
      if (msg.targetId) {
        const target = room.clients.get(String(msg.targetId));
        if (target) safeSend(target.ws, { ...msg, from: client.id });
      } else {
        broadcastRoom(room, { ...msg, from: client.id }, client.id);
      }
    });

    const onDisconnect = () => {
      clients.delete(client);
      leaveCurrentRoom(client);
    };

    ws.on('close', onDisconnect);
    ws.on('error', onDisconnect);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Strike Zone server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
