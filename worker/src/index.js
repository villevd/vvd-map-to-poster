// villevd.ca/carte multiplayer relay for the Ctrl+G easter egg.
// Only /carte/ws is handled here (wrangler.toml: run_worker_first); every other request is served from the static assets.
// One Durable Object per room (a map) relays each player's pose to the others. Nothing is stored.

const MAX_PLAYERS = 24;
const MAX_MSG = 512;          // bytes: a pose packet is about 150
const MIN_GAP_MS = 40;        // at most ~25 poses per second per player

export class Room {
  constructor() {
    this.players = new Map(); // id -> { ws, last }
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (this.players.size >= MAX_PLAYERS) return new Response('Room full', { status: 503 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    const id = crypto.randomUUID().slice(0, 8);
    this.players.set(id, { ws: server, last: 0 });
    server.send(JSON.stringify({ t: 'w', id, n: this.players.size }));
    this.broadcast({ t: 'c', n: this.players.size }, null);

    server.addEventListener('message', (ev) => {
      const p = this.players.get(id);
      if (!p || typeof ev.data !== 'string' || ev.data.length > MAX_MSG) return;
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 's') {
        const now = Date.now();
        if (now - p.last < MIN_GAP_MS) return;
        p.last = now;
        const num = (v) => (Number.isFinite(v) ? v : 0);
        // rebuild the packet from known fields only, so a client cannot inject anything else
        this.broadcast({
          t: 's', id, x: num(m.x), y: num(m.y), z: num(m.z), a: num(m.a), m: num(m.m) | 0, s: num(m.s),
          k: num(m.k) | 0, cc: num(m.cc) | 0, c: num(m.c) | 0, n: String(m.n || 'Player').slice(0, 20),
        }, id);
      }
    });
    const drop = () => {
      if (!this.players.delete(id)) return;
      this.broadcast({ t: 'l', id }, null);
      this.broadcast({ t: 'c', n: this.players.size }, null);
    };
    server.addEventListener('close', drop);
    server.addEventListener('error', drop);
    return new Response(null, { status: 101, webSocket: client });
  }

  broadcast(msg, except) {
    const data = JSON.stringify(msg);
    for (const [pid, p] of this.players) {
      if (pid === except) continue;
      try { p.ws.send(data); } catch { this.players.delete(pid); }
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
