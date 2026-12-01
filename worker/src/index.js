// villevd.ca/carte multiplayer relay for the Ctrl+G easter egg.
// Only /carte/ws is handled here (wrangler.toml: run_worker_first); every other request is served from the static assets.
// One Durable Object per room (a map) relays each player's pose to the others. Nothing is stored.

export const MAX_PLAYERS = 24;
export const MAX_MSG = 512;          // bytes: a pose packet is about 150
export const MIN_GAP_MS = 40;        // at most ~25 poses per second per player
export const MSG_PER_SEC = 60;       // any messages per second from one socket; more are dropped
export const BAD_SECONDS = 5;        // this many over-limit seconds in a row and the socket is closed (1008)
export const IDLE_MS = 45000;        // no message for this long and the player is dropped (clients send ~12 poses/s)
export const REAP_MS = 15000;        // how often the idle check runs while the room has players

const POS_LIMIT = 200000, Y_MIN = -2000, Y_MAX = 5000, SPEED_MAX = 500, ANGLE_MAX = 100;

// clamp a number from the client; anything that is not a finite number becomes d
export function num(v, lo, hi, d = 0) {
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
}
export function int(v, lo, hi, d = 0) {
  return Math.round(num(v, lo, hi, d));
}
// a display name: text only, no control characters, at most 20 characters
export function cleanName(v) {
  if (typeof v !== 'string') return 'Player';
  const s = v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20);
  return s || 'Player';
}
// a packet from a client, rebuilt from known fields only (so a client cannot inject anything else)
export function poseOf(m, id, name) {
  return {
    t: 's', id,
    x: num(m.x, -POS_LIMIT, POS_LIMIT), y: num(m.y, Y_MIN, Y_MAX), z: num(m.z, -POS_LIMIT, POS_LIMIT),
    a: num(m.a, -ANGLE_MAX, ANGLE_MAX), m: int(m.m, 0, 4), s: num(m.s, 0, SPEED_MAX),
    k: int(m.k, 0, 4), cc: int(m.cc, 0, 0xffffff), c: int(m.c, 0, 0xffffff), n: name,
  };
}

export class Room {
  constructor() {
    this.players = new Map(); // id -> { ws, last, seen, name, color, win, count, bad }
    this.timer = null;
    this.clock = () => Date.now();   // replaced in the tests
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (this.players.size >= MAX_PLAYERS) return new Response('Room full', { status: 503 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    const id = crypto.randomUUID().slice(0, 8);
    const now = this.clock();
    this.players.set(id, { ws: server, last: 0, seen: now, name: 'Player', color: 0xcccccc, win: now, count: 0, bad: 0 });
    this.ensureReaper();
    server.send(JSON.stringify({ t: 'w', id, n: this.players.size }));
    this.broadcast({ t: 'c', n: this.players.size }, null);

    server.addEventListener('message', (ev) => this.onMessage(id, ev.data));
    server.addEventListener('close', () => this.drop(id));
    server.addEventListener('error', () => this.drop(id));
    return new Response(null, { status: 101, webSocket: client });
  }

  onMessage(id, data) {
    const p = this.players.get(id);
    if (!p) return;
    const now = this.clock();
    p.seen = now;
    // rate limit: a window of one second; a socket that stays over the limit for several seconds is closed
    if (now - p.win >= 1000) {
      p.bad = p.count > MSG_PER_SEC ? p.bad + 1 : 0;
      p.win = now; p.count = 0;
      if (p.bad >= BAD_SECONDS) { this.close(id, 1008, 'rate'); return; }
    }
    if (++p.count > MSG_PER_SEC) return;
    if (typeof data !== 'string' || data.length > MAX_MSG) return;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hi') { p.name = cleanName(m.n); p.color = int(m.c, 0, 0xffffff, 0xcccccc); return; }
    if (m.t === 'p') { try { p.ws.send('{"t":"p"}'); } catch { /* gone */ } return; }
    if (m.t === 's') {
      if (now - p.last < MIN_GAP_MS) return;
      p.last = now;
      this.broadcast(poseOf(m, id, p.name), id);
    }
  }

  // remove a player and tell the others; safe to call twice
  drop(id) {
    if (!this.players.delete(id)) return;
    this.broadcast({ t: 'l', id }, null);
    this.broadcast({ t: 'c', n: this.players.size }, null);
    if (!this.players.size) this.stopReaper();
  }

  close(id, code, reason) {
    const p = this.players.get(id);
    if (p) { try { p.ws.close(code, reason); } catch { /* already closed */ } }
    this.drop(id);
  }

  ensureReaper() {
    if (!this.timer) this.timer = setInterval(() => this.reap(), REAP_MS);
  }

  stopReaper() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  // drop players whose socket has gone quiet (a closed tab can leave a socket half-open)
  reap() {
    const now = this.clock();
    for (const [id, p] of [...this.players]) if (now - p.seen > IDLE_MS) this.close(id, 1001, 'idle');
  }

  broadcast(msg, except) {
    const data = JSON.stringify(msg);
    for (const [pid, p] of [...this.players]) {
      if (pid === except) continue;
      try { p.ws.send(data); } catch { this.drop(pid); }
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/carte/ws') {
      const room = (url.searchParams.get('room') || 'main').replace(/[^\w.-]/g, '').slice(0, 64) || 'main';
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
