import { normalizeRoomCode } from './math';

export interface LobbyPlayer {
  id: string;
  name: string;
  team: number;
  isHost: boolean;
}

export interface PublicRoomInfo {
  code: string;
  hostName: string;
  mode: number;
  coop: boolean;
  count: number;
  max: number;
}

export interface RoomSnapshot {
  connected: boolean;
  myId: string;
  code: string;
  mode: number;
  coop: boolean;
  isPublic: boolean;
  isHost: boolean;
  started: boolean;
  players: LobbyPlayer[];
  publicRooms: PublicRoomInfo[];
  pingMs: number | null;
  status: string;
  error: string;
}

export type NetEventHandler = {
  onRoomUpdate?: (snap: RoomSnapshot) => void;
  onMatchStart?: (payload: {
    code: string;
    mode: number;
    coop: boolean;
    seed: number;
    hostId: string;
    players: LobbyPlayer[];
  }) => void;
  onPeerState?: (from: string, data: Record<string, unknown>) => void;
  onPeerLeft?: (id: string) => void;
  onShot?: (from: string, data: Record<string, unknown>) => void;
  onHit?: (from: string, data: Record<string, unknown>) => void;
  onKill?: (from: string, data: Record<string, unknown>) => void;
  onLoot?: (id: number) => void;
  onVeh?: (from: string, data: Record<string, unknown>) => void;
  onVehSync?: (from: string, data: Record<string, unknown>) => void;
  onBots?: (from: string, data: Record<string, unknown>) => void;
  onZone?: (data: Record<string, unknown>) => void;
  onPlane?: (data: Record<string, unknown>) => void;
  onAirdrop?: (data: Record<string, unknown>) => void;
  onBomb?: (data: Record<string, unknown>) => void;
  onRound?: (data: Record<string, unknown>) => void;
};

export class NetClient {
  ws: WebSocket | null = null;
  myId = '';
  code = '';
  mode = 1;
  coop = true;
  isPublic = true;
  isHost = false;
  active = false;
  isClient = false;
  started = false;
  players: LobbyPlayer[] = [];
  publicRooms: PublicRoomInfo[] = [];
  pingMs: number | null = null;
  status = 'Offline · Tap Create or Quick Match';
  error = '';
  handlers: NetEventHandler = {};

  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private disposed = false;
  private lastJoinName = 'Soldier';
  private intentionalClose = false;

  private wsUrl(): string {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  private snap(): RoomSnapshot {
    return {
      connected: !!this.ws && this.ws.readyState === WebSocket.OPEN,
      myId: this.myId,
      code: this.code,
      mode: this.mode,
      coop: this.coop,
      isPublic: this.isPublic,
      isHost: this.isHost,
      started: this.started,
      players: [...this.players],
      publicRooms: [...this.publicRooms],
      pingMs: this.pingMs,
      status: this.status,
      error: this.error,
    };
  }

  private emitSnap(): void {
    this.handlers.onRoomUpdate?.(this.snap());
  }

  private startPing(): void {
    this.stopPing();
    const doPing = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.send({ type: 'ping', t: performance.now() });
      }
    };
    doPing();
    this.pingTimer = window.setInterval(doPing, 5000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    if (this.ws) {
      this.intentionalClose = true;
      try { this.ws.close(); } catch { /* ignore */ }
    }
    this.intentionalClose = false;
    this.clearReconnect();
    this.status = 'Connecting to game server...';
    this.error = '';
    this.emitSnap();

    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.wsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.status = 'Connected online.';
        this.error = '';
        this.startPing();
        this.send({ type: 'room:list' });
        this.emitSnap();
        if (!settled) { settled = true; resolve(); }
      };

      ws.onerror = () => {
        this.error = 'Unable to reach online server.';
        this.status = 'Connection failed';
        this.emitSnap();
        if (!settled) { settled = true; reject(new Error('ws_error')); }
      };

      ws.onclose = () => {
        this.stopPing();
        this.pingMs = null;
        if (!this.intentionalClose && !this.disposed && this.active && this.code) {
          const savedCode = this.code;
          this.status = 'Connection lost — reconnecting...';
          this.emitSnap();
          this.reconnectTimer = window.setTimeout(() => {
            if (this.disposed || this.intentionalClose) return;
            this.connect()
              .then(() => {
                if (savedCode) this.send({ type: 'room:join', name: this.lastJoinName, code: savedCode });
              })
              .catch(() => { /* retry on next user action */ });
          }, 1800);
        } else {
          this.active = false;
          this.status = 'Disconnected';
          this.emitSnap();
        }
      };

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');
        if (type === 'pong') {
          const sent = Number(msg.t);
          if (Number.isFinite(sent)) this.pingMs = Math.max(1, Math.round(performance.now() - sent));
          this.emitSnap();
        } else if (type === 'hello') {
          this.myId = String(msg.id || '');
          if (Array.isArray(msg.rooms)) this.publicRooms = msg.rooms as PublicRoomInfo[];
          this.emitSnap();
        } else if (type === 'room:list') {
          this.publicRooms = Array.isArray(msg.rooms) ? (msg.rooms as PublicRoomInfo[]) : [];
          this.emitSnap();
        } else if (type === 'room:update') {
          this.code = String(msg.code || '');
          this.mode = msg.mode === 0 ? 0 : 1;
          this.coop = msg.coop !== false;
          this.isPublic = msg.isPublic !== false;
          this.started = !!msg.started;
          this.players = Array.isArray(msg.players) ? (msg.players as LobbyPlayer[]) : [];
          this.isHost = msg.hostId === this.myId;
          this.isClient = !this.isHost;
          this.active = true;
          this.error = '';
          this.status = `Room ${this.code} · ${this.players.length}/8 player${this.players.length === 1 ? '' : 's'}`;
          this.emitSnap();
        } else if (type === 'room:error') {
          this.error = String(msg.message || 'Room error');
          this.emitSnap();
        } else if (type === 'match:start') {
          this.code = String(msg.code || '');
          this.mode = msg.mode === 0 ? 0 : 1;
          this.coop = msg.coop !== false;
          this.started = true;
          this.players = Array.isArray(msg.players) ? (msg.players as LobbyPlayer[]) : [];
          this.isHost = msg.hostId === this.myId;
          this.isClient = !this.isHost;
          this.active = true;
          this.emitSnap();
          this.handlers.onMatchStart?.({
            code: this.code,
            mode: this.mode,
            coop: this.coop,
            seed: Number(msg.seed) || 2026,
            hostId: String(msg.hostId || ''),
            players: this.players,
          });
        } else if (type === 'state') {
          this.handlers.onPeerState?.(String(msg.from || ''), msg);
        } else if (type === 'peer:left') {
          this.handlers.onPeerLeft?.(String(msg.id || ''));
        } else if (type === 'shot') {
          this.handlers.onShot?.(String(msg.from || ''), msg);
        } else if (type === 'hit') {
          this.handlers.onHit?.(String(msg.from || ''), msg);
        } else if (type === 'kill') {
          this.handlers.onKill?.(String(msg.from || ''), msg);
        } else if (type === 'loot') {
          this.handlers.onLoot?.(Number(msg.id));
        } else if (type === 'veh') {
          this.handlers.onVeh?.(String(msg.from || ''), msg);
        } else if (type === 'vehSync') {
          this.handlers.onVehSync?.(String(msg.from || ''), msg);
        } else if (type === 'bots') {
          this.handlers.onBots?.(String(msg.from || ''), msg);
        } else if (type === 'zone') {
          this.handlers.onZone?.(msg);
        } else if (type === 'plane') {
          this.handlers.onPlane?.(msg);
        } else if (type === 'airdrop') {
          this.handlers.onAirdrop?.(msg);
        } else if (type === 'bomb') {
          this.handlers.onBomb?.(msg);
        } else if (type === 'round') {
          this.handlers.onRound?.(msg);
        }
      };
    });
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  async refreshRooms(): Promise<void> {
    try {
      await this.connect();
      this.send({ type: 'room:list' });
    } catch {
      // handled by connect error state
    }
  }

  async createRoom(name: string, mode: number, coop: boolean, isPublic = true): Promise<void> {
    this.lastJoinName = name || 'Soldier';
    await this.connect();
    this.send({ type: 'room:create', name: this.lastJoinName, mode, coop, isPublic });
  }

  async quickMatch(name: string, mode: number, coop = true): Promise<void> {
    this.lastJoinName = name || 'Soldier';
    await this.connect();
    this.send({ type: 'room:quick', name: this.lastJoinName, mode, coop });
  }

  async joinRoom(name: string, code: string): Promise<void> {
    const clean = normalizeRoomCode(code);
    if (clean.length < 4) {
      this.error = 'Enter a 4-digit room code.';
      this.emitSnap();
      return;
    }
    this.lastJoinName = name || 'Soldier';
    await this.connect();
    this.send({ type: 'room:join', name: this.lastJoinName, code: clean });
  }

  setConfig(mode: number, coop: boolean, isPublic?: boolean): void {
    if (!this.isHost) return;
    this.send({ type: 'room:config', mode, coop, isPublic });
  }

  startMatch(): void {
    if (!this.isHost) return;
    this.send({ type: 'room:start' });
  }

  leaveRoom(): void {
    this.clearReconnect();
    this.send({ type: 'room:leave' });
    this.code = '';
    this.active = false;
    this.started = false;
    this.players = [];
    this.status = 'Connected. Create or join a room.';
    this.error = '';
    this.emitSnap();
  }

  sendState(data: Record<string, unknown>): void {
    if (!this.active) return;
    this.send({ type: 'state', ...data });
  }

  sendShot(sx: number, sy: number, sz: number, dx: number, dy: number, dz: number, wk: string, dist: number): void {
    if (!this.active) return;
    this.send({ type: 'shot', sx, sy, sz, dx, dy, dz, wk, dist });
  }

  sendHit(targetId: string, dmg: number, zone: string, wk: string, dist: number): void {
    if (!this.active) return;
    this.send({ type: 'hit', targetId, dmg, zone, wk, dist });
  }

  sendKill(attId: string, victimId: string, victimName: string, victimTeam: number, wk: string, head: boolean, dist: number): void {
    if (!this.active) return;
    this.send({ type: 'kill', targetId: attId, victimId, victimName, victimTeam, wk, head, dist });
  }

  sendLoot(id: number): void {
    if (!this.active) return;
    this.send({ type: 'loot', id });
  }

  sendVeh(id: number, enter: boolean): void {
    if (!this.active) return;
    this.send({ type: 'veh', id, enter });
  }

  sendVehSync(id: number, x: number, y: number, z: number, yaw: number, hp: number): void {
    if (!this.active) return;
    this.send({ type: 'vehSync', id, x, y, z, yaw, hp });
  }

  sendBots(list: unknown[]): void {
    if (!this.active || !this.isHost) return;
    this.send({ type: 'bots', list });
  }

  sendZone(z: Record<string, unknown>): void {
    if (!this.active || !this.isHost) return;
    this.send({ type: 'zone', ...z });
  }

  sendPlane(p: Record<string, unknown>): void {
    if (!this.active || !this.isHost) return;
    this.send({ type: 'plane', ...p });
  }

  sendAirdrop(a: Record<string, unknown>): void {
    if (!this.active || !this.isHost) return;
    this.send({ type: 'airdrop', ...a });
  }

  sendBomb(b: Record<string, unknown>): void {
    if (!this.active) return;
    this.send({ type: 'bomb', ...b });
  }

  sendRound(r: Record<string, unknown>): void {
    if (!this.active || !this.isHost) return;
    this.send({ type: 'round', ...r });
  }

  dispose(): void {
    this.disposed = true;
    this.intentionalClose = true;
    this.stopPing();
    this.clearReconnect();
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
    this.active = false;
  }
}
