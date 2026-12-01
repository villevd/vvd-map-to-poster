// Unit tests for the Ctrl+G multiplayer relay (worker/src/index.js). Run with: node --test worker/test
// The Workers runtime is faked: WebSocketPair gives two plain objects that record what is sent, and Response
// keeps the status and webSocket it was given, so the Room logic runs in plain Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room, MAX_PLAYERS, MAX_MSG, MSG_PER_SEC, IDLE_MS, MIN_GAP_MS, poseOf, cleanName, num, int } from '../src/index.js';

class FakeSocket {
  constructor() { this.sent = []; this.listeners = {}; this.closed = null; this.accepted = false; }
  accept() { this.accepted = true; }
  send(data) { if (this.closed) throw new Error('socket closed'); this.sent.push(JSON.parse(data)); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  emit(type, ev = {}) { for (const fn of this.listeners[type] || []) fn(ev); }
  close(code, reason) { if (!this.closed) this.closed = { code, reason }; }   // like the Workers runtime: no close event on our own close
}

const RealPair = globalThis.WebSocketPair, RealResponse = globalThis.Response;
let pairs = [];
test.before(() => {
  globalThis.WebSocketPair = function WebSocketPair() { this[0] = new FakeSocket(); this[1] = new FakeSocket(); pairs.push([this[0], this[1]]); };
  globalThis.Response = class FakeResponse {
    constructor(body, init = {}) { this.body = body; this.status = init.status ?? 200; this.webSocket = init.webSocket; }
  };
});
test.after(() => { globalThis.WebSocketPair = RealPair; globalThis.Response = RealResponse; });
test.beforeEach(() => { pairs = []; });

const upgrade = { headers: { get: k => (k === 'Upgrade' ? 'websocket' : null) } };

function newRoom() {
  const room = new Room();
  let now = 1_000_000;
  room.clock = () => now;
  room.advance = ms => { now += ms; };
  return room;
}

// stop the reaper timer so the test process can exit
function track(room) { test.after(() => room.stopReaper()); return room; }

// a player joins: returns its server-side socket (what the Room sends to and listens on) and its id
async function join(room) {
  const res = await room.fetch(upgrade);
  const [client, server] = pairs[pairs.length - 1];
  assert.equal(res.status, 101, 'upgrade accepted');
  assert.ok(res.webSocket === client, 'the client end is handed back');
  const id = server.sent[0].id;
  return { server, id };
}

const pose = (extra = {}) => JSON.stringify({ t: 's', x: 1, y: 2, z: 3, a: 0.5, m: 1, s: 4, k: 0, cc: 0, c: 0xff0000, n: 'Ann', ...extra });

test('a request without a WebSocket upgrade gets 426', async () => {
  const room = newRoom();
  const res = await room.fetch({ headers: { get: () => null } });
  assert.equal(res.status, 426);
  assert.equal(room.players.size, 0);
});

test('join: welcome with an id, and the others hear the new count', async () => {
  const room = track(newRoom());
  const a = await join(room);
  assert.deepEqual(a.server.sent[0], { t: 'w', id: a.id, n: 1 });
  const b = await join(room);
  assert.deepEqual(a.server.sent.at(-1), { t: 'c', n: 2 });
  assert.equal(b.server.sent[0].n, 2);
  assert.equal(room.players.size, 2);
});

test('poses are relayed to the others, never back to the sender, with only known fields', async () => {
  const room = track(newRoom());
  const a = await join(room), b = await join(room);
  a.server.emit('message', { data: JSON.stringify({ t: 'hi', n: 'Ann\u0007<b>', c: 1 }) });
  a.server.emit('message', { data: pose({ evil: 'x', n: 'spoofed' }) });
  const got = b.server.sent.find(m => m.t === 's');
  assert.ok(got, 'b receives the pose');
  assert.equal(got.id, a.id);
  assert.equal('evil' in got, false);
  assert.equal(got.n, 'Ann<b>', 'control characters are stripped from names');
  assert.equal(a.server.sent.some(m => m.t === 's'), false, 'the sender gets no echo');
});

test('numbers are clamped to their ranges and bad values fall back to 0', () => {
  const p = poseOf({ x: 'abc', y: 1e9, z: -1e9, a: 9999, m: 99, s: -5, k: -3, cc: 1e12, c: NaN }, 'id1', 'N');
  assert.equal(p.x, 0);
  assert.equal(p.y, 5000);
  assert.equal(p.z, -200000);
  assert.equal(p.a, 100);
  assert.equal(p.m, 4);
  assert.equal(p.s, 0);
  assert.equal(p.k, 0);
  assert.equal(p.cc, 0xffffff);
  assert.equal(p.c, 0);
  assert.equal(num(5, 0, 3), 3);
  assert.equal(int(2.6, 0, 10), 3);
  assert.equal(int(undefined, 0, 10, 7), 7);
});

test('names: text only, at most 20 characters, default Player', () => {
  assert.equal(cleanName(42), 'Player');
  assert.equal(cleanName('   '), 'Player');
  assert.equal(cleanName('x'.repeat(50)).length, 20);
  assert.equal(cleanName('a\u0000b\u001fc'), 'abc');
});

test('hi sets the name used in later poses', async () => {
  const room = track(newRoom());
  const a = await join(room), b = await join(room);
  a.server.emit('message', { data: JSON.stringify({ t: 'hi', n: 'Zoe', c: 0x123456 }) });
  a.server.emit('message', { data: pose({ n: 'ignored' }) });
  assert.equal(b.server.sent.find(m => m.t === 's').n, 'Zoe');
});

test('bad packets are ignored without throwing: too long, not JSON, null, arrays, numbers', async () => {
  const room = track(newRoom());
  const a = await join(room), b = await join(room);
  const before = b.server.sent.length;
  a.server.emit('message', { data: 'x'.repeat(MAX_MSG + 1) });
  a.server.emit('message', { data: '{not json' });
  a.server.emit('message', { data: 'null' });
  a.server.emit('message', { data: '[1,2]' });
  a.server.emit('message', { data: '42' });
  a.server.emit('message', { data: new ArrayBuffer(4) });
  assert.equal(b.server.sent.length, before, 'nothing was relayed');
  assert.equal(room.players.size, 2);
});

test('pose spacing: packets closer than MIN_GAP_MS are dropped', async () => {
  const room = track(newRoom());
  const a = await join(room), b = await join(room);
  a.server.emit('message', { data: pose() });
  room.advance(MIN_GAP_MS - 1);
  a.server.emit('message', { data: pose() });
  room.advance(MIN_GAP_MS);
  a.server.emit('message', { data: pose() });
  assert.equal(b.server.sent.filter(m => m.t === 's').length, 2);
});

test('rate limit: more than MSG_PER_SEC messages in a second are dropped', async () => {
  const room = track(newRoom());
  const a = await join(room);
  const pings = () => a.server.sent.filter(m => m.t === 'p').length;
  for (let i = 0; i < MSG_PER_SEC + 10; i++) a.server.emit('message', { data: '{"t":"p"}' });
  assert.equal(pings(), MSG_PER_SEC, 'only the first MSG_PER_SEC get an answer');
  assert.equal(a.server.closed, null, 'one busy second does not close the socket');
});

test('rate limit: a socket that keeps flooding is closed with 1008 and removed', async () => {
  const room = track(newRoom());
  const a = await join(room), b = await join(room);
  for (let sec = 0; sec < 8 && !a.server.closed; sec++) {
    room.advance(1000);
    for (let i = 0; i < MSG_PER_SEC * 2; i++) a.server.emit('message', { data: '{"t":"p"}' });
  }
  assert.equal(a.server.closed && a.server.closed.code, 1008);
  assert.equal(room.players.has(a.id), false);
  assert.deepEqual(b.server.sent.at(-2), { t: 'l', id: a.id });
  assert.deepEqual(b.server.sent.at(-1), { t: 'c', n: 1 });
});

test('room is full at MAX_PLAYERS', async () => {
  const room = track(newRoom());
  for (let i = 0; i < MAX_PLAYERS; i++) await join(room);
  const res = await room.fetch(upgrade);
  assert.equal(res.status, 503);
  assert.equal(room.players.size, MAX_PLAYERS);
});

test('leaving: others get l and c, and the reaper stops when the room is empty', async () => {
  const room = newRoom();
  const a = await join(room), b = await join(room);
  assert.ok(room.timer, 'reaper runs while there are players');
  a.server.emit('close', {});
  assert.deepEqual(b.server.sent.at(-2), { t: 'l', id: a.id });
  assert.deepEqual(b.server.sent.at(-1), { t: 'c', n: 1 });
  a.server.emit('error', {});   // a second event for the same socket must not announce it twice
  assert.equal(b.server.sent.filter(m => m.t === 'l').length, 1);
  b.server.emit('close', {});
  assert.equal(room.players.size, 0);
  assert.equal(room.timer, null, 'no timer left behind in an empty room');
});

test('idle players are dropped by the reaper; active ones stay', async () => {
  const room = track(newRoom());
  const a = await join(room), b = await join(room);
  room.advance(IDLE_MS - 1000);
  b.server.emit('message', { data: '{"t":"p"}' });   // b stays active
  room.advance(2000);
  room.reap();
  assert.equal(room.players.has(a.id), false, 'a is idle');
  assert.equal(room.players.has(b.id), true, 'b is not');
  assert.deepEqual(b.server.sent.at(-2), { t: 'l', id: a.id });
});

test('a failed send removes the player and tells the rest', async () => {
  const room = track(newRoom());
  const a = await join(room), b = await join(room);
  a.server.send = () => { throw new Error('dead'); };
  b.server.emit('message', { data: pose() });
  assert.equal(room.players.has(a.id), false);
  assert.deepEqual(b.server.sent.at(-1), { t: 'c', n: 1 });
});
