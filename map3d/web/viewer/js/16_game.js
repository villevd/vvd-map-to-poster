// ---------------------------------------------------------------- Ctrl+G: a small open-world game on the map (easter egg)
// Start in a plane, press Space to jump, skydive, land, then walk and drive. Everything is procedural (no assets, the sound
// effects are synthesised with Web Audio). Collisions use a per-tile height map rasterised from the tile meshes (ground,
// roads and the roofs of buildings), so walls block you, roofs can be landed on, and the world streams with the tiles.
// Multiplayer talks to a small Cloudflare Durable Object (worker/src/index.js); without it the game simply runs solo.
// GX is the game's extension surface: later parts (17_*.js, 18_*.js ... share this module scope) register hooks and model builders here.
//   GX.on('enter' | 'leave' | 'update', fn)   update gets (dt); enter/leave run when the game starts / quits
//   GX.models.human(color) | .car(type, color) | .kart(color) | .plane() | .canopy()   replace the built-in procedural models
//   GX.api (filled once the game module has run) exposes the internals: state S, keys K, cars, surf(), spawnCar(), ...
const GX = { models: {}, hooks: { enter: [], leave: [], update: [] }, api: null, on(ev, fn) { this.hooks[ev].push(fn); } };
(() => {
  if (EMBED) return;
  const fire = (ev, ...a) => { for (const f of GX.hooks[ev]) { try { f(...a); } catch (e) { console.warn('game hook failed:', ev, e); } } };
  const V3 = THREE.Vector3, rnd = Math.random, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const wrapA = a => a - TAU * Math.round(a / TAU);
  const damp = (k, dt) => 1 - Math.exp(-k * dt);
  const K = new Set();                       // keys held (KeyboardEvent.code)
  const S = {                                // player state
    mode: 'off',                             // off | plane | air | chute | foot | car
    pos: new V3(), vel: new V3(), yaw: 0, camYaw: 0, camPitch: -0.15, grounded: true, health: 100, armor: 40,
    car: null, t: 0, dead: 0, mouseIdle: 9, stepT: 0, speedH: 0, loading: false,
  };
  let gameGroup = null, human = null, canopy = null, planeObj = null, hud = null, saved = null;
  const cars = [];                           // cars driven by us or standing about
  const remotes = new Map();
  let netInfo = { ws: null, id: null, tries: 0, sendT: 0, nextTry: 0, online: 0 };
  const myName = 'Guest ' + Math.floor(100 + rnd() * 900);
  const myColor = [0xd9482f, 0x2f7dd9, 0xe0b020, 0x3ba55c, 0xb44fd6, 0xeeeeee][Math.floor(rnd() * 6)];
  const FLOOR_Y = CFG.zrange[0] - 5;

  // ---------------------------------------------------------------- height map under the world (collisions)
  const HF = new Map(), HFB = new Map(), hfQueue = [];
  let hfJob = null, hfDeadline = 0, lastTile = null;
  const CELL_MIN = 1.5, NMAX = 1400;
  const hfRole = r => r === 'ground' || r === 'park' || r === 'forest' || r === 'water' || r === 'building' || (r && r.startsWith('road'));
  // reusable typed arrays: height maps that leave the cache are recycled, and the pinhole pass works in one scratch copy
  const hfPool = [];
  let hfTmp = null;
  const hfAlloc = n => { for (let i = hfPool.length - 1; i >= 0; i--) if (hfPool[i].length === n * n) return hfPool.splice(i, 1)[0].fill(-Infinity); return new Float32Array(n * n).fill(-Infinity); };
  const hfScratch = len => (hfTmp && hfTmp.length === len) ? hfTmp : (hfTmp = new Float32Array(len));
  function tileAt(x, z) {
    const h = T / 2 + 0.01;
    if (lastTile && Math.abs(x - lastTile.center.x) <= h && Math.abs(z - lastTile.center.z) <= h) return lastTile;
    for (const t of tileList) if (Math.abs(x - t.center.x) <= h && Math.abs(z - t.center.z) <= h) return (lastTile = t);
    return null;
  }
  function levelFor(t) {
    for (let l = 0; l <= maxLod; l++) { const lv = t.levels[l]; if (lv && lv.state === 'ready' && lv.obj) return l; }
    return -1;
  }
  function hfWant(t) {
    const l = levelFor(t); if (l < 0) return;
    const have = HF.get(t.key), busy = HFB.get(t.key);
    if (busy || (have && have.lod <= l)) return;
    const n = Math.min(NMAX, Math.ceil(T / CELL_MIN));
    const hf = { t, lod: l, n, cell: T / n, x0: t.center.x - T / 2, z0: t.center.z - T / 2, h: hfAlloc(n), ready: false };
    HFB.set(t.key, hf); hfQueue.push(hf);
  }
  function* rasterGen(hf) {
    const obj = hf.t.levels[hf.lod].obj; obj.updateMatrixWorld(true);
    const meshes = []; obj.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position && hfRole(o.userData.role)) meshes.push(o); });
    const h = hf.h, n = hf.n, inv = 1 / hf.cell, x0 = hf.x0, z0 = hf.z0;
    let cnt = 0;
    for (const m of meshes) {
      const g = m.geometry, pos = g.attributes.position, ix = g.index, e = m.matrixWorld.elements;
      const nT = ix ? ix.count / 3 : pos.count / 3, P = new Float32Array(pos.count * 3);
      const pa = pos.isInterleavedBufferAttribute ? null : pos.array, is = pos.itemSize, ia = ix ? ix.array : null;   // raw arrays when we can
      for (let i = 0; i < pos.count; i++) {
        const x = pa ? pa[i * is] : pos.getX(i), y = pa ? pa[i * is + 1] : pos.getY(i), z = pa ? pa[i * is + 2] : pos.getZ(i);
        P[3 * i] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[3 * i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[3 * i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        if ((++cnt & 16383) === 0 && performance.now() > hfDeadline) yield;
      }
      for (let t = 0; t < nT; t++) {
        if ((++cnt & 255) === 0 && performance.now() > hfDeadline) yield;
        const a = (ia ? ia[3 * t] : 3 * t) * 3, b = (ia ? ia[3 * t + 1] : 3 * t + 1) * 3, c = (ia ? ia[3 * t + 2] : 3 * t + 2) * 3;
        const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2], cx = P[c], cy = P[c + 1], cz = P[c + 2];
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz);
        if (nl < 1e-9 || Math.abs(ny) / nl < 0.3) continue;      // walls are not rasterised: they show up as a jump in height
        const au = (ax - x0) * inv, av = (az - z0) * inv, bu = (bx - x0) * inv, bv = (bz - z0) * inv, cu = (cx - x0) * inv, cv = (cz - z0) * inv;
        const minU = Math.min(au, bu, cu), maxU = Math.max(au, bu, cu), minV = Math.min(av, bv, cv), maxV = Math.max(av, bv, cv);
        if (maxU < 0 || maxV < 0 || minU >= n || minV >= n) continue;
        let i0 = Math.ceil(minU - 0.5), i1 = Math.floor(maxU - 0.5), j0 = Math.ceil(minV - 0.5), j1 = Math.floor(maxV - 0.5);
        if (i1 < i0 || j1 < j0) {   // smaller than a cell: write its centre
          const ci = Math.floor((minU + maxU) / 2), cj = Math.floor((minV + maxV) / 2);
          if (ci >= 0 && cj >= 0 && ci < n && cj < n) { const y = (ay + by + cy) / 3; if (y > h[cj * n + ci]) h[cj * n + ci] = y; }
          continue;
        }
        i0 = Math.max(i0, 0); j0 = Math.max(j0, 0); i1 = Math.min(i1, n - 1); j1 = Math.min(j1, n - 1);
        const d = (bv - cv) * (au - cu) + (cu - bu) * (av - cv); if (Math.abs(d) < 1e-12) continue;
        const id = 1 / d, A1 = (bv - cv) * id, B1 = (cu - bu) * id, A2 = (cv - av) * id, B2 = (au - cu) * id;   // barycentric weights: two multiply-adds per pixel
        for (let j = j0; j <= j1; j++) {
          const dv = j + 0.5 - cv, row = j * n;
          for (let i = i0; i <= i1; i++) {
            const du = i + 0.5 - cu;
            const l1 = A1 * du + B1 * dv, l2 = A2 * du + B2 * dv, l3 = 1 - l1 - l2;
            if (l1 < -0.002 || l2 < -0.002 || l3 < -0.002) continue;
            const y = l1 * ay + l2 * by + l3 * cy, k = row + i;
            if (y > h[k]) h[k] = y;
          }
        }
      }
    }
    // close pinholes: a cell with no value takes the mean of its neighbours (a few passes)
    const src = hfScratch(h.length);
    for (let pass = 0; pass < 3; pass++) {
      src.set(h);
      for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
        const k = j * n + i; if (src[k] > -1e8) continue;
        let s = 0, c = 0, v = src[k - 1];
        if (v > -1e8) { s += v; c++; }
        v = src[k + 1]; if (v > -1e8) { s += v; c++; }
        v = src[k - n]; if (v > -1e8) { s += v; c++; }
        v = src[k + n]; if (v > -1e8) { s += v; c++; }
        if (c >= 2) h[k] = s / c;
      }
      yield;
    }
    hf.ready = true; HF.set(hf.t.key, hf); HFB.delete(hf.t.key);
  }
  function hfStep(ms) {
    hfDeadline = performance.now() + ms;
    while (performance.now() < hfDeadline) {
      if (!hfJob) {
        if (!hfQueue.length) return;
        let bi = 0, bd = Infinity;
        hfQueue.forEach((hf, i) => { const d = Math.hypot(hf.t.center.x - S.pos.x, hf.t.center.z - S.pos.z); if (d < bd) { bd = d; bi = i; } });
        const hf = hfQueue.splice(bi, 1)[0]; hfJob = { hf, gen: rasterGen(hf) };
      }
      let r; try { r = hfJob.gen.next(); } catch (e) { console.warn('game: height map failed', e); HFB.delete(hfJob.hf.t.key); hfJob = null; continue; }
      if (r.done) hfJob = null;
    }
  }
  function hfManage() {
    const t0 = tileAt(S.pos.x, S.pos.z); if (t0) hfWant(t0);
    for (const t of tileList) if (t !== t0 && Math.abs(t.center.x - S.pos.x) < T / 2 + 160 && Math.abs(t.center.z - S.pos.z) < T / 2 + 160) hfWant(t);
    if (HF.size > 6) {   // drop the farthest tiles
      const far = [...HF.values()].sort((a, b) => Math.hypot(b.t.center.x - S.pos.x, b.t.center.z - S.pos.z) - Math.hypot(a.t.center.x - S.pos.x, a.t.center.z - S.pos.z));
      while (HF.size > 6) { const k = far.shift().t.key, old = HF.get(k); HF.delete(k); if (old && hfPool.length < 4) hfPool.push(old.h); }
    }
  }
  // height of the top surface (ground, road or roof) at x, z; null when that part of the map has no height map yet
  const nearH = (h, n, u, v) => { const i = clamp(Math.round(u), 0, n - 1), j = clamp(Math.round(v), 0, n - 1), y = h[j * n + i]; return y > -1e8 ? y : null; };
  function surf(x, z) {
    const t = tileAt(x, z); if (!t) return null;
    const hf = HF.get(t.key); if (!hf) return null;
    const n = hf.n, h = hf.h, u = (x - hf.x0) / hf.cell - 0.5, v = (z - hf.z0) / hf.cell - 0.5;
    const i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return nearH(h, n, u, v);
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    if (!(a > -1e8 && b > -1e8 && c > -1e8 && d > -1e8)) return nearH(h, n, u, v);
    if (Math.max(a, b, c, d) - Math.min(a, b, c, d) > 0.9) return nearH(h, n, u, v);   // an edge (wall): do not smear it
    const fu = u - i, fv = v - j;
    return a * (1 - fu) * (1 - fv) + b * fu * (1 - fv) + c * (1 - fu) * fv + d * fu * fv;
  }
  const tileReady = (x, z) => { const t = tileAt(x, z); return !t || !!HF.get(t.key); };
  const inBounds = (x, z) => Math.abs(x) < H - 2 && Math.abs(z) < H - 2;

  // ---------------------------------------------------------------- audio (all synthesised)
  // Pink/brown noise instead of harsh white noise, a compressor and soft low-pass on the master, and a small reverb send,
  // so wind, engines and impacts sound like places rather than test tones.
  const A = { ctx: null, muted: false };
  const MASTER_VOL = 0.8;
  function makeNoise(ctx, kind) {
    const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    if (kind === 'white') for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    else if (kind === 'brown') { let l = 0; for (let i = 0; i < len; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } }
    else {   // pink (Paul Kellet's filter)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    }
    return buf;
  }
  function audioStart() {
    if (A.ctx) { A.ctx.resume(); return; }
    try {
      const ctx = A.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.22;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = 0.5;
      comp.connect(lp); lp.connect(ctx.destination);
      const master = A.master = ctx.createGain(); master.gain.value = A.muted ? 0 : MASTER_VOL; master.connect(comp);
      // a short room/air reverb made from decaying noise
      const ir = ctx.createBuffer(2, ctx.sampleRate * 1.8, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6); }
      const conv = ctx.createConvolver(); conv.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.4; conv.connect(wet); wet.connect(comp);
      A.rev = ctx.createGain(); A.rev.gain.value = 1; A.rev.connect(conv);
      A.white = makeNoise(ctx, 'white'); A.pink = makeNoise(ctx, 'pink'); A.brown = makeNoise(ctx, 'brown');
      const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
      const filt = (type, f, q = 0.7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
      const loop = buf => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 2); return s; };
      const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
      const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
      // wind: a soft lowpassed body with slow gusts, plus an airy rush that only the fast fall brings
      A.windLp = filt('lowpass', 700, 0.3); A.windG = gain(0); chain(loop(A.pink), A.windLp, A.windG, master);
      const gust = osc('sine', 0.23), gg = gain(0.06); chain(gust, gg, A.windG.gain);
      A.rushG = gain(0); chain(loop(A.pink), filt('highpass', 1400, 0.4), A.rushG, master);
      A.cityG = gain(0); chain(loop(A.brown), filt('lowpass', 240, 0.4), A.cityG, master);
      // plane: brown rumble, two low detuned triangles beating, a blade-pass pulse and some turbine hiss
      A.planeG = gain(0); const pl = filt('lowpass', 260, 0.7), pulse = gain(0.7);
      chain(loop(A.brown), filt('lowpass', 170, 0.5), A.planeG, master);
      for (const f of [47, 47.9, 94.5]) chain(osc('triangle', f), pl);
      chain(pl, pulse, A.planeG); const lfo = osc('sine', 17), lg = gain(0.3); chain(lfo, lg, pulse.gain);
      A.hissG = gain(0); chain(loop(A.pink), filt('bandpass', 1100, 0.6), A.hissG, master);
      // car engine: detuned saws + a sub triangle through a soft clipper and a moving low-pass; idle lope on the gain
      const curve = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.2); }
      const shaper = ctx.createWaveShaper(); shaper.curve = curve;
      A.engLp = filt('lowpass', 500, 1.2); A.engG = gain(0);
      A.e1 = osc('sawtooth', 50); A.e2 = osc('sawtooth', 100.4); A.e3 = osc('triangle', 25);
      const eg = gain(0.5); chain(A.e1, eg); A.e2.connect(eg); const sg = gain(0.9); chain(A.e3, sg); chain(eg, shaper, A.engLp, A.engG, master); sg.connect(shaper);
      const lope = osc('sine', 7), lopeG = gain(0.04); chain(lope, lopeG, A.engG.gain);
      A.roadG = gain(0); chain(loop(A.pink), filt('bandpass', 260, 0.8), A.roadG, master);
      A.sqF = filt('bandpass', 1900, 6); A.sqG = gain(0); chain(loop(A.pink), A.sqF, A.sqG, master); const wob = osc('sine', 9), wg = gain(160); chain(wob, wg, A.sqF.frequency);
      // horn
      A.hornG = gain(0); const hlp = filt('lowpass', 1800, 0.5); chain(hlp, A.hornG, master); A.hornG.connect(A.rev);
      for (const f of [415, 330]) { const o = osc('triangle', f), g = gain(0.22); chain(o, g, hlp); }
    } catch (e) { A.ctx = null; console.warn('game audio unavailable', e); }
  }
  const aSet = (p, v, tc = 0.12) => { if (A.ctx) p.setTargetAtTime(v, A.ctx.currentTime, tc); };
  function noiseHit(o) {   // { dur, f0, f1, vol, type, q, att, send, buf }
    if (!A.ctx) return; const c = A.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = o.buf || A.pink;
    const f = c.createBiquadFilter(); f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.7; f.frequency.setValueAtTime(o.f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1 || o.f0), t + o.dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.vol, t + (o.att || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    s.connect(f); f.connect(g); g.connect(A.master);
    if (o.send) { const sd = c.createGain(); sd.gain.value = o.send; g.connect(sd); sd.connect(A.rev); }
    s.start(t, Math.random() * 2); s.stop(t + o.dur + 0.05);
  }
  function toneHit(o) {   // { f0, f1, dur, vol, type, lp, att, send }
    if (!A.ctx) return; const c = A.ctx, t = c.currentTime;
    const os = c.createOscillator(); os.type = o.type || 'sine'; os.frequency.setValueAtTime(o.f0, t); os.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1 || o.f0), t + o.dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.vol, t + (o.att || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let out = os; if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; os.connect(f); out = f; }
    out.connect(g); g.connect(A.master);
    if (o.send) { const sd = c.createGain(); sd.gain.value = o.send; g.connect(sd); sd.connect(A.rev); }
    os.start(t); os.stop(t + o.dur + 0.05);
  }
  const SFX = {
    jump: () => { noiseHit({ dur: 1.8, f0: 300, f1: 3500, vol: 0.55, att: 0.4 }); toneHit({ f0: 110, f1: 45, dur: 0.35, vol: 0.25 }); SFX.door(); },
    chute: () => {
      noiseHit({ dur: 0.12, f0: 2500, f1: 800, type: 'highpass', vol: 0.45, att: 0.002 }); toneHit({ f0: 85, f1: 35, dur: 0.5, vol: 0.6 });
      noiseHit({ dur: 1.0, f0: 1200, f1: 250, vol: 0.35, att: 0.08, send: 0.25 });
    },
    land: v => { toneHit({ f0: 90, f1: 38, dur: 0.28, vol: clamp(v / 10, 0.2, 0.9) }); noiseHit({ dur: 0.22, f0: 500, f1: 120, vol: clamp(v / 14, 0.1, 0.5) }); },
    step: () => { toneHit({ f0: 105 + rnd() * 35, f1: 55, dur: 0.07, vol: 0.16 }); noiseHit({ dur: 0.05, f0: 1400 + rnd() * 600, f1: 600, type: 'bandpass', q: 0.8, vol: 0.05, att: 0.002 }); },
    crash: v => {
      const k = clamp(v / 14, 0.3, 1);
      noiseHit({ dur: 0.6, f0: 2200, f1: 180, vol: 0.8 * k, att: 0.003, send: 0.3 }); toneHit({ f0: 90, f1: 34, dur: 0.45, vol: 0.8 * k });
      for (const f of [310, 487, 733]) toneHit({ f0: f * (0.97 + rnd() * 0.06), f1: f * 0.98, dur: 0.4, vol: 0.07 * k, send: 0.3 });
      noiseHit({ dur: 0.25, f0: 5000, f1: 1500, type: 'highpass', vol: 0.25 * k, att: 0.002 });
    },
    door: () => { toneHit({ f0: 160, f1: 80, dur: 0.1, vol: 0.3, type: 'triangle' }); noiseHit({ dur: 0.06, f0: 1800, f1: 700, type: 'bandpass', vol: 0.12, att: 0.002 }); },
    ding: () => { toneHit({ f0: 880, dur: 0.4, vol: 0.1, send: 0.4 }); toneHit({ f0: 1320, dur: 0.4, vol: 0.06, send: 0.4 }); },
    hurt: () => toneHit({ f0: 190, f1: 95, dur: 0.22, vol: 0.3, type: 'sawtooth', lp: 900 }),
    wasted: () => { toneHit({ f0: 300, f1: 40, dur: 1.8, vol: 0.4, type: 'sawtooth', lp: 500, send: 0.5 }); noiseHit({ dur: 1.6, f0: 900, f1: 100, vol: 0.3, att: 0.1, send: 0.4 }); },
  };
  function audioUpdate(dt) {
    if (!A.ctx) return;
    const m = S.mode, sp = S.vel.length(), car = m === 'car' && S.car ? S.car : null;
    let plane = 0, hiss = 0, wind = 0, windF = 600, rush = 0, city = 0, eng = 0, road = 0, sq = 0;
    if (m === 'plane') { plane = 0.5; hiss = 0.05; wind = 0.05; }
    else if (m === 'air') { plane = S.t < 6 ? 0.35 * (1 - S.t / 6) : 0; wind = 0.12 + clamp(sp / 60, 0, 1) * 0.5; windF = 500 + sp * 28; rush = clamp((sp - 20) / 40, 0, 1) * 0.5; }
    else if (m === 'chute') { wind = 0.1; windF = 700; city = 0.04; }
    else if (m === 'foot') { city = 0.07; wind = 0.03; }
    else if (car) {
      const fs = Math.abs(car.fs), kart = car.T.name === 'kart', mul = kart ? 2.1 : 1, gs = kart ? 7 : 10;
      const gear = Math.min(4, Math.floor(fs / gs)), r = clamp((fs - gear * gs) / gs, 0, 1), th = (K.has('KeyW') || K.has('ArrowUp')) ? 1 : 0;
      const base = (36 + (0.15 + r * 0.85) * 72 + th * 8) * mul;
      aSet(A.e1.frequency, base, 0.05); aSet(A.e2.frequency, base * 2.008, 0.05); aSet(A.e3.frequency, base * 0.5, 0.05);
      aSet(A.engLp.frequency, (320 + th * 600 + fs * 14) * (kart ? 1.5 : 1), 0.1);
      eng = 0.14 + th * 0.1; road = clamp(fs / 35, 0, 1) * 0.14; wind = clamp(fs / 40, 0, 1) * 0.12; city = 0.03; sq = clamp((Math.abs(car.lat) - 3) / 6, 0, 1) * 0.3;
    }
    aSet(A.planeG.gain, plane); aSet(A.hissG.gain, hiss); aSet(A.windG.gain, wind); aSet(A.windLp.frequency, windF, 0.25); aSet(A.rushG.gain, rush);
    aSet(A.cityG.gain, city); aSet(A.engG.gain, eng); aSet(A.roadG.gain, road); aSet(A.sqG.gain, sq);
    aSet(A.hornG.gain, (car && K.has('KeyH')) ? 0.5 : 0, 0.02);
  }

  // ---------------------------------------------------------------- models
  const matCache = new Map();
  const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.1 }, o))); return matCache.get(k); };
  const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o; };
  // free the GPU buffers and textures of a group that is being thrown away; cached mat() materials are shared and kept
  function disposeTree(o) {
    if (!o) return;
    o.traverse(c => {
      if (c.geometry) c.geometry.dispose();
      for (const m of (Array.isArray(c.material) ? c.material : [c.material])) {
        if (!m || [...matCache.values()].includes(m)) continue;
        if (m.map) m.map.dispose();
        m.dispose();
      }
    });
  }
  function makeHuman(color) {
    if (GX.models.human) return GX.models.human(color);
    const g = new THREE.Group(), skin = mat(0xd9a584), cloth = mat(color), pants = mat(0x222d44), shoe = mat(0x161616), hair = mat(0x2a1d14);
    const limb = (w, h, d, m, x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); const o = box(w, h, d, m, 0, -h / 2, 0); p.add(o); g.add(p); return p; };
    const torso = box(0.46, 0.62, 0.26, cloth, 0, 1.2, 0); g.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), skin); head.position.set(0, 1.64, 0); head.castShadow = true; g.add(head);
    const cap = box(0.3, 0.1, 0.3, hair, 0, 1.74, -0.01); g.add(cap);
    const armL = limb(0.12, 0.6, 0.12, cloth, 0.3, 1.48), armR = limb(0.12, 0.6, 0.12, cloth, -0.3, 1.48);
    const legL = limb(0.17, 0.9, 0.17, pants, 0.12, 0.9), legR = limb(0.17, 0.9, 0.17, pants, -0.12, 0.9);
    legL.add(box(0.19, 0.1, 0.27, shoe, 0, -0.9, 0.05)); legR.add(box(0.19, 0.1, 0.27, shoe, 0, -0.9, 0.05));
    g.userData = { armL, armR, legL, legR, torso, head };
    return g;
  }
  function animHuman(g, phase, amp, pose) {
    const u = g.userData;
    if (pose === 'fall') {   // spread eagle
      u.armL.rotation.set(0.3, 0, 1.2); u.armR.rotation.set(0.3, 0, -1.2); u.legL.rotation.set(0.2, 0, 0.45); u.legR.rotation.set(0.2, 0, -0.45);
    } else if (pose === 'chute') {
      u.armL.rotation.set(Math.PI - 0.4, 0, -0.2); u.armR.rotation.set(Math.PI - 0.4, 0, 0.2); u.legL.rotation.set(0.15, 0, 0); u.legR.rotation.set(-0.1, 0, 0);
    } else if (pose === 'sit') {
      u.armL.rotation.set(-1.1, 0, 0); u.armR.rotation.set(-1.1, 0, 0); u.legL.rotation.set(-1.5, 0, 0); u.legR.rotation.set(-1.5, 0, 0);
    } else {
      const s = Math.sin(phase) * amp;
      u.legL.rotation.set(s, 0, 0); u.legR.rotation.set(-s, 0, 0); u.armL.rotation.set(-s * 0.9, 0, 0); u.armR.rotation.set(s * 0.9, 0, 0);
    }
  }
  function makeCanopy() {
    if (GX.models.canopy) return GX.models.canopy();
    const g = new THREE.Group();
    const sg = new THREE.SphereGeometry(4.6, 24, 8, 0, TAU, 0, Math.PI / 2), pos = sg.attributes.position, col = new Float32Array(pos.count * 3);
    const c1 = new THREE.Color(0xf3f3f3), c2 = new THREE.Color(0xd9402f);
    for (let i = 0; i < pos.count; i++) { const a = Math.atan2(pos.getZ(i), pos.getX(i)), c = Math.floor((a + Math.PI) / TAU * 12) % 2 ? c1 : c2; col.set([c.r, c.g, c.b], i * 3); }
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3)); sg.scale(1, 0.55, 1);
    const dome = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); dome.castShadow = true; dome.position.y = 6.3; g.add(dome);
    const pts = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; pts.push(new V3(Math.cos(a) * 4.5, 6.3, Math.sin(a) * 4.5), new V3(Math.cos(a) * 0.2, 1.5, Math.sin(a) * 0.1)); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x222222 })));
    return g;
  }
  const CAR_TYPES = [
    { name: 'sedan', L: 4.5, W: 1.85, hb: 0.62, hc: 0.5, lc: 0.5, cz: -0.15, top: 40, acc: 9 },
    { name: 'sport', L: 4.3, W: 1.95, hb: 0.5, hc: 0.42, lc: 0.42, cz: -0.1, top: 52, acc: 13 },
    { name: 'pickup', L: 5.3, W: 2.0, hb: 0.85, hc: 0.62, lc: 0.34, cz: 0.2, top: 34, acc: 8 },
    { name: 'van', L: 5.0, W: 2.0, hb: 0.9, hc: 0.95, lc: 0.8, cz: -0.05, top: 32, acc: 7 },
    { name: 'kart', L: 2.2, W: 1.3, hb: 0.2, hc: 0.1, lc: 0.1, cz: 0, top: 30, acc: 15, r: 0.2 },   // spawned with C
  ];
  function makeKart(color) {
    if (GX.models.kart) return GX.models.kart(color);
    const g = new THREE.Group(), body = mat(color, { metalness: 0.3, roughness: 0.4 }), dark = mat(0x161616), tyre = mat(0x0d0d0d, { roughness: 0.9 }), rim = mat(0xc4c8ce, { metalness: 0.8, roughness: 0.3 }), steel = mat(0x8a8f96, { metalness: 0.8, roughness: 0.35 });
    g.add(box(0.95, 0.08, 1.9, dark, 0, 0.24, 0)); g.add(box(0.7, 0.18, 0.55, body, 0, 0.34, 0.85));
    for (const s of [-1, 1]) g.add(box(0.2, 0.22, 0.95, body, s * 0.42, 0.34, -0.05));
    g.add(box(0.5, 0.08, 0.5, dark, 0, 0.34, -0.25)); g.add(box(0.5, 0.4, 0.09, dark, 0, 0.56, -0.5));
    g.add(box(0.4, 0.3, 0.4, steel, 0, 0.42, -0.85)); g.add(box(1.2, 0.07, 0.07, steel, 0, 0.32, -1.08)); g.add(box(1.25, 0.07, 0.07, steel, 0, 0.2, 1.08));
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12).rotateX(Math.PI / 2), dark); wheel.position.set(0, 0.68, 0.33); wheel.rotation.x = -0.9; g.add(wheel);
    g.add(box(0.05, 0.35, 0.05, steel, 0, 0.5, 0.36).rotateX(-0.9));
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 16).rotateX(Math.PI / 2), mat(0xffffff)); disc.position.set(0, 0.4, 1.12); g.add(disc);
    const wheels = [];
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const p = new THREE.Group(); p.position.set(sx * 0.58, 0.2, sz * 0.72);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 14).rotateZ(Math.PI / 2), tyre); w.castShadow = true; p.add(w);
      p.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 8).rotateZ(Math.PI / 2), rim)); g.add(p); wheels.push(p);
    }
    g.userData = { wheels, T: CAR_TYPES[4], seat: new V3(0, 0.3, -0.2) };
    return g;
  }
  function spawnKart() {
    if (S.dead || (S.mode !== 'foot' && S.mode !== 'car')) return;
    const from = S.car ? new V3(S.car.x, S.car.y, S.car.z) : S.pos.clone();
    if (S.car) exitCar();
    for (const k of cars.slice()) if (k.type === 4 && !k.driver) removeCar(k);   // only one kart at a time
    // the first clear spot (no wall under any corner of the kart) ahead of us, then to the sides and behind
    const f = [Math.sin(S.camYaw), Math.cos(S.camYaw)], r = [-f[1] * -1 * -1, f[0]];   // r = (-cos, sin) is the right-hand side
    const right = [-Math.cos(S.camYaw), Math.sin(S.camYaw)]; void r;
    let spot = null;
    for (const [a, b] of [[3.2, 0], [5, 0], [3.2, 2.6], [3.2, -2.6], [0, 3], [0, -3], [-3.2, 0], [8, 0]]) {
      const x = from.x + f[0] * a + right[0] * b, z = from.z + f[1] * a + right[1] * b;
      if (!inBounds(x, z)) continue;
      const probe = { x, z, th: S.camYaw, T: CAR_TYPES[4] }, ok = carPts(probe).every(([px, pz]) => { const s = surf(px, pz); return s !== null && s < from.y + 0.45; });
      if (ok) { spot = [x, z]; break; }
    }
    if (!spot) { toast('NO ROOM FOR A KART HERE', 1500); return; }
    const [x, z] = spot;
    const k = spawnCar(x, z, S.camYaw, 4, [0xe03a1e, 0x1f6fe0, 0xf0c020, 0x2fb34a][Math.floor(rnd() * 4)]);
    SFX.ding(); enterCar(k); toast('GO-KART', 1500);
  }
  const CAR_COLORS = [0xd9d9d9, 0x1a1a1a, 0xc23a2a, 0x2a56a8, 0xe0b020, 0x2f7a4a, 0x6d6f73, 0xf4f4f0, 0xb06a2a, 0x7a2aa8];
  function makeCar(type, color) {
    if (GX.models.car) return GX.models.car(type, color);
    if (type === 4) return makeKart(color);
    const T0 = CAR_TYPES[type], g = new THREE.Group(), r = 0.36, body = mat(color, { metalness: 0.5, roughness: 0.35 }), glass = mat(0x0c1118, { roughness: 0.1, metalness: 0.6 });
    const dark = mat(0x151515), wheelM = mat(0x0d0d0d, { roughness: 0.9 }), rim = mat(0xb8bcc2, { metalness: 0.8, roughness: 0.3 });
    const bodyY = r + T0.hb / 2 - 0.05, W = T0.W, L = T0.L;
    g.add(box(W, T0.hb, L, body, 0, bodyY, 0));
    const cabL = L * T0.lc, cabY = r + T0.hb - 0.05 + T0.hc / 2;
    g.add(box(W * 0.9, T0.hc, cabL, body, 0, cabY, L * T0.cz * 0.5));
    g.add(box(W * 0.915, T0.hc * 0.55, cabL * 0.9, glass, 0, cabY + 0.02, L * T0.cz * 0.5));
    g.add(box(W * 0.93, T0.hc * 0.12, cabL * 1.02, body, 0, cabY + T0.hc * 0.5, L * T0.cz * 0.5));
    if (type === 2) g.add(box(W * 0.94, 0.3, L * 0.34, body, 0, r + T0.hb - 0.12, -L * 0.3));
    g.add(box(W + 0.04, 0.2, 0.2, dark, 0, r + 0.1, L / 2)); g.add(box(W + 0.04, 0.2, 0.2, dark, 0, r + 0.1, -L / 2));
    const hl = mat(0xfff2c0, { emissive: 0xfff2c0, emissiveIntensity: 0.9 }), tl = mat(0xff2018, { emissive: 0xff2018, emissiveIntensity: 0.7 });
    for (const sx of [-1, 1]) { g.add(box(0.4, 0.14, 0.06, hl, sx * W * 0.35, bodyY + 0.08, L / 2 + 0.01)); g.add(box(0.4, 0.14, 0.06, tl, sx * W * 0.35, bodyY + 0.08, -L / 2 - 0.01)); }
    const wheels = [];
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const p = new THREE.Group(); p.position.set(sx * (W / 2 - 0.1), r, sz * L * 0.32);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.28, 14).rotateZ(Math.PI / 2), wheelM); w.castShadow = true; p.add(w);
      p.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.3, 8).rotateZ(Math.PI / 2), rim)); g.add(p); wheels.push(p);
    }
    g.userData = { wheels, T: T0, seat: new V3(0.0, cabY - 0.3, L * T0.cz * 0.3) };
    return g;
  }
  function makePlane() {
    if (GX.models.plane) return GX.models.plane();
    const g = new THREE.Group(), metal = mat(0xdfe3e8, { metalness: 0.4 }), inner = new THREE.MeshStandardMaterial({ color: 0x59606b, roughness: 0.8, side: THREE.DoubleSide });
    const dark = mat(0x23262b);
    // cabin shell: 4.2 wide, 3.0 tall, 16 long; the left wall (+x) has a door gap
    const Wc = 4.2, Hc = 3.0, Lc = 16, door = 2.6, dz = -1.0;
    const add = (w, h, d, x, y, z, m = inner) => { const o = box(w, h, d, m, x, y, z); o.castShadow = false; g.add(o); return o; };
    add(Wc, 0.15, Lc, 0, 0, 0); add(Wc, 0.15, Lc, 0, Hc, 0); add(0.12, Hc, Lc, -Wc / 2, Hc / 2, 0);
    add(Wc, Hc, 0.12, 0, Hc / 2, Lc / 2); add(Wc, Hc, 0.12, 0, Hc / 2, -Lc / 2);
    const frontLen = Lc / 2 - (dz + door / 2), backLen = (dz - door / 2) + Lc / 2;
    add(0.12, Hc, frontLen, Wc / 2, Hc / 2, Lc / 2 - frontLen / 2); add(0.12, Hc, backLen, Wc / 2, Hc / 2, -Lc / 2 + backLen / 2);
    add(0.12, 0.5, door, Wc / 2, Hc - 0.25, dz);
    for (const x of [-1.7]) for (const z of [-5, -2.5, 0, 2.5, 5]) add(0.5, 0.5, 1.2, x, 0.4, z, mat(0x2a3f66));   // benches along the wall
    const jl = box(0.3, 0.3, 0.1, mat(0x00aa00, { emissive: 0x00ff30, emissiveIntensity: 1.2 }), Wc / 2 - 0.2, Hc - 0.7, dz + door / 2 + 0.3); g.add(jl); g.userData.light = jl;
    // outside: nose, tail, wings, props (seen from the ground when it flies away)
    const nose = new THREE.Mesh(new THREE.ConeGeometry(2.1, 5, 16).rotateX(Math.PI / 2), metal); nose.position.set(0, Hc / 2, Lc / 2 + 2.5); nose.castShadow = true; g.add(nose);
    g.add(box(0.3, 3.5, 3, metal, 0, Hc + 1.3, -Lc / 2 - 1)); g.add(box(8, 0.2, 2, metal, 0, Hc + 0.5, -Lc / 2 - 0.5));
    g.add(box(26, 0.35, 3.4, metal, 0, Hc + 0.3, 1.5));
    for (const s of [-1, 1]) { g.add(box(0.9, 0.9, 3.2, dark, s * 6, Hc - 0.3, 3)); const pr = box(0.1, 3.4, 0.25, dark, s * 6, Hc - 0.3, 4.7); g.add(pr); (g.userData.props = g.userData.props || []).push(pr); }
    g.userData.door = new V3(Wc / 2 + 0.2, 0.9, dz);
    return g;
  }
  function nameSprite(txt) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.font = 'bold 34px Arial'; x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.8)'; x.strokeText(txt, 128, 44); x.fillStyle = '#fff'; x.fillText(txt, 128, 44);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    s.scale.set(3, 0.75, 1); return s;
  }

  // ---------------------------------------------------------------- roads: minimap and where parked cars go
  let ROADS = null;
  const RB = 200;
  function buildRoads() {
    ROADS = { seg: new Map(), spawn: new Map() };
    const put = (map, x, z, v) => { const k = Math.floor(x / RB) + ',' + Math.floor(z / RB); let a = map.get(k); if (!a) map.set(k, a = []); a.push(v); };
    for (const r of (CFG.roads || [])) {
      let px = null, pz = 0;
      for (let i = 0; i + 2 < r.length; i += 3) {
        const x = r[i], z = r[i + 2];
        if (px === null) { px = x; pz = z; continue; }
        const d = Math.hypot(x - px, z - pz); if (d < 6 && i + 5 < r.length) continue;
        const s = [px, pz, x, z, 0]; const n = Math.max(1, Math.ceil(d / 90));   // [4] is a draw stamp for the minimap
        for (let q = 0; q <= n; q++) put(ROADS.seg, lerp(px, x, q / n), lerp(pz, z, q / n), s);
        const th = Math.atan2(x - px, z - pz), steps = Math.floor(d / 28);
        for (let q = 0; q < steps; q++) { const f = (q + 0.5) / steps, cx = lerp(px, x, f), cz = lerp(pz, z, f); put(ROADS.spawn, cx, cz, [cx, cz, th]); }
        px = x; pz = z;
      }
    }
  }
  function nearbyRoads(map, x, z, rad) {
    const out = [], c = Math.ceil(rad / RB), i0 = Math.floor(x / RB), j0 = Math.floor(z / RB);
    for (let j = j0 - c; j <= j0 + c; j++) for (let i = i0 - c; i <= i0 + c; i++) { const a = map.get(i + ',' + j); if (a) for (const v of a) out.push(v); }
    return out;
  }

  // ---------------------------------------------------------------- cars
  function spawnCar(x, z, th, type, color) {
    type = type ?? (rnd() < 0.5 ? 0 : [1, 2, 3][Math.floor(rnd() * 3)]); color = color ?? CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)];
    const grp = makeCar(type, color); gameGroup.add(grp);
    const y = surf(x, z) ?? S.pos.y;
    const c = { grp, type, T: CAR_TYPES[type], x, y, z, th, fs: 0, lat: 0, vx: 0, vz: 0, steer: 0, pitch: 0, roll: 0, wheelRot: 0, driver: null, color, hitT: 0 };
    cars.push(c); return c;
  }
  function removeCar(c) { gameGroup.remove(c.grp); disposeTree(c.grp); const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); }
  const carPts = c => {   // the four corners and two side points, in world space
    const sn = Math.sin(c.th), cs = Math.cos(c.th), hl = c.T.L / 2 - 0.1, hw = c.T.W / 2 - 0.05, out = [];
    for (const [a, b] of [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw], [0, hw], [0, -hw], [hl, 0], [-hl, 0]]) out.push([c.x + sn * a - cs * b, c.z + cs * a + sn * b]);
    return out;
  };
  // the same points as carPts, written into a reusable array (no allocation per call)
  const cpF = new Float64Array(16), CPA = [1, 1, -1, -1, 0, 0, 1, -1], CPB = [1, -1, 1, -1, 1, -1, 0, 0];
  function carPtsF(x, z, th, T0) {
    const sn = Math.sin(th), cs = Math.cos(th), hl = T0.L / 2 - 0.1, hw = T0.W / 2 - 0.05;
    for (let i = 0; i < 8; i++) { const a = CPA[i] * hl, b = CPB[i] * hw; cpF[2 * i] = x + sn * a - cs * b; cpF[2 * i + 1] = z + cs * a + sn * b; }
  }
  function updateCar(c, dt, inp) {
    const T0 = c.T, sn = Math.sin(c.th), cs = Math.cos(c.th);
    let fs = c.vx * sn + c.vz * cs, lat = c.vx * -cs + c.vz * sn;
    const th = inp.throttle, br = inp.brake;
    if (th > 0) fs += (fs < 0 ? 22 : T0.acc * (1 - clamp(fs / T0.top, 0, 1))) * th * dt;
    else if (th < 0) fs += (fs > 0.5 ? -24 : -7 * (1 - clamp(-fs / 12, 0, 1))) * (-th) * dt;
    if (br) fs -= Math.sign(fs) * Math.min(Math.abs(fs), 20 * dt);
    if (!th) fs -= Math.sign(fs) * Math.min(Math.abs(fs), (0.9 + fs * fs * 0.004) * dt * 3);
    const grip = inp.hand ? 1.4 : inp.drift ? 3.2 : 8; lat *= Math.exp(-grip * dt);   // Shift: the tail lets go and the car slides (X: handbrake)
    const steerMax = 0.62 / (1 + Math.abs(fs) / 11) + (inp.hand ? 0.12 : 0);
    c.steer = lerp(c.steer, inp.steer * steerMax, damp(inp.drift ? 5 : 9, dt));
    // the yaw rate is capped (less in a drift) so the car cannot spin round, and while drifting the nose is eased back
    // toward the direction of travel, which is what keeps a slide controllable
    const yawCap = inp.drift ? 1.25 : 2.2;
    c.th -= clamp((fs / (T0.L * 0.62)) * Math.tan(c.steer) * (inp.hand ? 1.2 : 1), -yawCap, yawCap) * dt * (c.air ? 0.25 : 1);
    if (inp.drift && fs > 2) c.th -= clamp(Math.atan2(lat, fs), -1.2, 1.2) * 1.6 * dt;
    const sn2 = Math.sin(c.th), cs2 = Math.cos(c.th);
    c.vx = fs * sn2 + lat * -cs2; c.vz = fs * cs2 + lat * sn2; c.fs = fs; c.lat = lat;
    if (Math.abs(fs) < 0.05 && Math.abs(lat) < 0.05 && !th) { c.vx = c.vz = 0; }
    // move, blocked by walls (a corner whose surface is much higher than the car)
    const nx = c.x + c.vx * dt, nz = c.z + c.vz * dt;
    let blocked = false, bx = 0, bz = 0;
    if (!inBounds(nx, nz)) blocked = true;
    else {
      carPtsF(nx, nz, c.th, T0);
      for (let q = 0; q < 16; q += 2) {
        const px = cpF[q], pz = cpF[q + 1], s = surf(px, pz);
        if (s === null) { if (tileReady(px, pz)) continue; blocked = true; break; }
        if (s > c.y + 0.6) { blocked = true; bx = px; bz = pz; break; }
      }
    }
    if (blocked) {
      const imp = Math.hypot(c.vx, c.vz);
      // wall normal from the height gradient
      const e = 1.2; let gx = (surf(bx + e, bz) ?? 0) - (surf(bx - e, bz) ?? 0), gz = (surf(bx, bz + e) ?? 0) - (surf(bx, bz - e) ?? 0), gl = Math.hypot(gx, gz);
      let nxw = -sn2, nzw = -cs2; if (gl > 0.2) { nxw = -gx / gl; nzw = -gz / gl; }
      const vn = c.vx * nxw + c.vz * nzw;
      if (vn < 0) { c.vx -= 1.35 * vn * nxw; c.vz -= 1.35 * vn * nzw; }
      c.vx *= 0.7; c.vz *= 0.7;
      if (imp > 3 && c.hitT <= 0) { SFX.crash(imp); c.hitT = 0.4; if (c === S.car) { shake(imp / 25); if (imp > 13) hurt((imp - 12) * 4); } }
      c.x += nxw * 0.12; c.z += nzw * 0.12;   // step back out of the wall
    } else { c.x = nx; c.z = nz; }
    c.hitT -= dt;
    // ride height and tilt from the surface under the wheels
    const wa = T0.L * 0.32, wb = T0.W * 0.4;   // four wheel contacts: front-left, front-right, rear-left, rear-right
    const w0 = surf(c.x + sn2 * wa - cs2 * wb, c.z + cs2 * wa + sn2 * wb) ?? c.y, w1 = surf(c.x + sn2 * wa + cs2 * wb, c.z + cs2 * wa - sn2 * wb) ?? c.y;
    const w2 = surf(c.x - sn2 * wa - cs2 * wb, c.z - cs2 * wa + sn2 * wb) ?? c.y, w3 = surf(c.x - sn2 * wa + cs2 * wb, c.z - cs2 * wa - sn2 * wb) ?? c.y;
    const hMin = Math.min(w0, w1, w2, w3) + 0.5;   // a wheel against a wall must not stand the car on end
    const h0 = Math.min(w0, hMin), h1 = Math.min(w1, hMin), h2 = Math.min(w2, hMin), h3 = Math.min(w3, hMin);
    const hAvg = (h0 + h1 + h2 + h3) / 4, pitchT = Math.atan2((h0 + h1) / 2 - (h2 + h3) / 2, T0.L * 0.64), rollT = Math.atan2((h0 + h2) / 2 - (h1 + h3) / 2, T0.W * 0.8);
    if (inp.jump && !c.air) { c.air = true; c.vy = 6.5; SFX.door(); }   // Space: the car hops
    if (!c.air && c.y - hAvg > 0.6) { c.air = true; c.vy = 0; }   // drove off a ledge
    if (c.air) {
      c.vy -= 24 * dt; c.y += c.vy * dt;
      if (c.y <= hAvg && c.vy <= 0) { const v = -c.vy; c.y = hAvg; c.air = false; c.vy = 0; if (v > 3) { SFX.land(v); if (c === S.car) shake(v / 25); } }
    } else { c.y = lerp(c.y, Math.min(hAvg, c.y + 3), damp(14, dt)); if (Math.abs(c.y - hAvg) > 1.5) c.y = hAvg; }
    c.pitch = lerp(c.pitch, pitchT - clamp(fs * 0.0012, -0.04, 0.04) * Math.sign(th || 0), damp(8, dt)); c.roll = lerp(c.roll, clamp(rollT - lat * 0.004, -0.4, 0.4), damp(8, dt));
    c.wheelRot += fs * dt / (T0.r || 0.36);
    if (Math.abs(fs) > 3 && (Math.abs(lat) > 2.2 || ((inp.hand || inp.drift) && Math.abs(fs) > 5))) emitSkid(c, dt);
  }
  // ---------------------------------------------------------------- tyre marks and dirt/dust kicked up while sliding
  const FX = { marks: null, n: 0, max: 500, dust: [], di: 0 };
  const fxM = new THREE.Matrix4(), fxQ = new THREE.Quaternion(), fxP = new V3(), fxS = new V3(), Y_AXIS = new V3(0, 1, 0);
  function initFx() {
    const geo = new THREE.PlaneGeometry(0.3, 1).rotateX(-Math.PI / 2);   // lies flat, its length along z
    FX.marks = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0x0b0b0b, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), FX.max);
    FX.marks.count = 0; FX.marks.frustumCulled = false; gameGroup.add(FX.marks);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < 60; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xb9a07a, transparent: true, depthWrite: false, opacity: 0, fog: false })); s.visible = false; s.userData = { life: 0, vx: 0, vy: 0, vz: 0 };
      gameGroup.add(s); FX.dust.push(s);
    }
  }
  function emitSkid(c, dt) {
    if (!FX.marks) return;
    const sp = Math.hypot(c.vx, c.vz); c.skidD = (c.skidD || 0) + sp * dt;
    if (c.skidD < 0.45) return; c.skidD = 0;
    const sn = Math.sin(c.th), cs = Math.cos(c.th), a = -c.T.L * 0.32, ang = Math.atan2(c.vx, c.vz), hw = c.T.W * 0.4;
    for (const b of [hw, -hw]) {
      const x = c.x + sn * a - cs * b, z = c.z + cs * a + sn * b, y = (surf(x, z) ?? c.y) + 0.04;
      fxQ.setFromAxisAngle(Y_AXIS, ang); fxM.compose(fxP.set(x, y, z), fxQ, fxS.set(1, 1, clamp(sp * 0.09, 0.6, 1.6)));
      FX.marks.setMatrixAt(FX.n % FX.max, fxM); FX.n++;
      if (!PERF.potato && rnd() < 1 - 0.5 * PERF.aggr) {   // dust puffs thin out under load (none on Potato)
        const d = FX.dust[FX.di++ % FX.dust.length], u = d.userData;
        d.position.set(x, y + 0.2, z); d.visible = true; u.life = u.max = 0.9 + rnd() * 0.5; u.sz = 0.8 + rnd() * 0.6;
        u.vx = (rnd() - 0.5) * 1.6 - c.vx * 0.08; u.vz = (rnd() - 0.5) * 1.6 - c.vz * 0.08; u.vy = 0.6 + rnd() * 1.0;
      }
    }
    FX.marks.count = Math.min(FX.n, FX.max); FX.marks.instanceMatrix.needsUpdate = true;
  }
  function updateFx(dt) {
    for (const d of FX.dust) {
      const u = d.userData; if (u.life <= 0) { if (d.visible) d.visible = false; continue; }
      u.life -= dt; const k = 1 - u.life / u.max;
      d.position.x += u.vx * dt; d.position.y += u.vy * dt; d.position.z += u.vz * dt; u.vy *= Math.exp(-1.2 * dt);
      d.scale.setScalar(u.sz * (1 + k * 3.2)); d.material.opacity = 0.5 * (1 - k) * (k < 0.1 ? k * 10 : 1);
    }
  }
  function placeCar(c) {
    c.grp.position.set(c.x, c.y, c.z); c.grp.rotation.set(-c.pitch, c.th, c.roll, 'YXZ');
    const wl = c.grp.userData.wheels; for (let i = 0; i < 4; i++) { wl[i].children[0].rotation.x = c.wheelRot; wl[i].children[1].rotation.x = c.wheelRot; wl[i].rotation.y = i < 2 ? -c.steer : 0; }
  }
  function carCollisions() {
    const circ = c => { const sn = Math.sin(c.th), cs = Math.cos(c.th), o = c.T.L * 0.26; return [[c.x + sn * o, c.z + cs * o], [c.x - sn * o, c.z - cs * o]]; };
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j]; if (Math.hypot(a.x - b.x, a.z - b.z) > 6) continue;
      const ra = a.T.W * 0.55, rb = b.T.W * 0.55;
      for (const [ax, az] of circ(a)) for (const [bx, bz] of circ(b)) {
        let dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz); const min = ra + rb; if (d >= min) continue;
        if (d < 1e-4) { dx = 1; dz = 0; d = 1; } dx /= d; dz /= d;
        const pen = min - d, rel = (b.vx - a.vx) * dx + (b.vz - a.vz) * dz;
        a.x -= dx * pen * 0.5; a.z -= dz * pen * 0.5; b.x += dx * pen * 0.5; b.z += dz * pen * 0.5;
        if (rel < 0) {
          const jn = -(1 + 0.3) * rel / 2; a.vx -= jn * dx; a.vz -= jn * dz; b.vx += jn * dx; b.vz += jn * dz;
          if (-rel > 3 && Math.max(a.hitT, b.hitT) <= 0) { a.hitT = b.hitT = 0.4; SFX.crash(-rel * 1.2); if (a === S.car || b === S.car) { shake(-rel / 20); if (-rel > 12) hurt((-rel - 11) * 4); } }
        }
      }
    }
  }
  function nearestCar(maxD) {
    let best = null, bd = maxD;
    for (const c of cars) { if (c.driver) continue; const d = Math.hypot(c.x - S.pos.x, c.z - S.pos.z) - c.T.L * 0.2; if (d < bd && Math.abs(c.y - S.pos.y) < 3) { bd = d; best = c; } }
    return best;
  }
  function manageCars(dt) {
    if (!ROADS) return;
    S.carT = (S.carT || 0) - dt; if (S.carT > 0) return; S.carT = 0.4;
    for (const c of cars.slice()) if ((!c.driver || c.driver === 'ai') && Math.hypot(c.x - S.pos.x, c.z - S.pos.z) > 380 && c !== S.lastCar) removeCar(c);   // AI cars are recycled too
    const want = PERF.potato ? 6 : PERF.aggr > 0.5 ? 10 : 16; if (cars.length >= want || S.mode === 'plane' || S.mode === 'air' || S.mode === 'chute') return;
    const cand = nearbyRoads(ROADS.spawn, S.pos.x, S.pos.z, 260); if (!cand.length) return;
    for (let tries = 0; tries < 6; tries++) {
      const p = cand[Math.floor(rnd() * cand.length)], d = Math.hypot(p[0] - S.pos.x, p[1] - S.pos.z);
      if (d < 25 || d > 270 || !inBounds(p[0], p[1]) || !tileReady(p[0], p[1])) continue;
      if (cars.some(c => Math.hypot(c.x - p[0], c.z - p[1]) < 7)) continue;
      const flip = rnd() < 0.5, th = p[2] + (flip ? Math.PI : 0), off = flip ? -2.3 : 2.3;
      if (surf(p[0], p[1]) === null) continue;
      spawnCar(p[0] - Math.cos(p[2]) * off, p[1] + Math.sin(p[2]) * off, th); break;
    }
  }

  // ---------------------------------------------------------------- HUD
  function buildHud() {
    const st = document.createElement('style');
    st.textContent = `
body.game-on > *:not(canvas):not(#gta) { visibility: hidden !important; }
body.game-on > canvas { filter: contrast(1.1) saturate(1.22) brightness(1.02); cursor: none; }
#gta { position: fixed; inset: 0; pointer-events: none; z-index: 99999; font-family: Impact, 'Arial Narrow Bold', Arial, sans-serif; color: #fff; user-select: none; }
#gta .vig { position: absolute; inset: 0; background: radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.45) 100%); }
#gta .fade { position: absolute; inset: 0; background: #000; opacity: 1; transition: opacity .8s; }
#gta .map { position: absolute; left: 22px; bottom: 22px; width: 180px; height: 180px; border-radius: 50%; border: 3px solid rgba(255,255,255,.85); box-shadow: 0 0 14px rgba(0,0,0,.6); overflow: hidden; }
#gta .bars { position: absolute; left: 22px; bottom: 6px; width: 180px; height: 9px; display: flex; gap: 4px; }
#gta .bars i { display: block; height: 7px; border-radius: 2px; background: rgba(0,0,0,.55); position: relative; flex: 1; overflow: hidden; }
#gta .bars i b { position: absolute; inset: 0; width: 100%; transition: width .2s; }
#gta .bars .hp b { background: #5fb35f; } #gta .bars .ar b { background: #4d8fd6; }
#gta .prompt { position: absolute; left: 50%; bottom: 14%; transform: translateX(-50%); font-size: 28px; letter-spacing: 1px; text-shadow: 0 2px 8px #000, 0 0 2px #000; text-align: center; white-space: nowrap; }
#gta .prompt kbd { display: inline-block; background: #fff; color: #111; border-radius: 5px; padding: 0 9px; margin-right: 8px; font-family: inherit; box-shadow: 0 2px 0 #888; }
#gta .speed { position: absolute; right: 30px; bottom: 26px; font-size: 54px; text-shadow: 0 3px 10px #000; text-align: right; }
#gta .speed small { font-size: 18px; margin-left: 6px; opacity: .85; }
#gta .alt { position: absolute; right: 30px; bottom: 26px; font-size: 38px; text-shadow: 0 3px 10px #000; text-align: right; }
#gta .help { position: absolute; right: 20px; top: 16px; font: 12px/1.7 Arial, sans-serif; text-align: right; text-shadow: 0 1px 4px #000; opacity: .85; }
#gta .net { position: absolute; left: 22px; top: 16px; font: 13px Arial, sans-serif; text-shadow: 0 1px 4px #000; }
#gta .toast { position: absolute; left: 50%; top: 11%; transform: translateX(-50%); font-size: 34px; letter-spacing: 2px; text-shadow: 0 3px 12px #000; opacity: 0; transition: opacity .4s; white-space: nowrap; }
#gta .wasted { position: absolute; inset: 0; background: rgba(0,0,0,.45); display: flex; align-items: center; justify-content: center; font-size: 150px; color: #c8201a; letter-spacing: 6px; text-shadow: 0 6px 20px #000; opacity: 0; transition: opacity 1.2s; }
#gta .road { position: absolute; left: 50%; top: 4%; transform: translateX(-50%) translateY(-8px); font-size: 30px; letter-spacing: 4px; text-transform: uppercase; text-shadow: 0 2px 10px #000, 0 0 3px #000; opacity: 0; transition: opacity .5s, transform .5s; white-space: nowrap; }
#gta .count { position: absolute; left: 50%; top: 38%; transform: translateX(-50%); font-size: 120px; text-shadow: 0 6px 20px #000; opacity: 0; }
`;
    document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'gta';
    el.innerHTML = '<div class="vig"></div><canvas class="map" width="360" height="360"></canvas><div class="bars"><i class="hp"><b></b></i><i class="ar"><b></b></i></div>' +
      '<div class="prompt"></div><div class="speed"></div><div class="alt"></div><div class="help"></div><div class="net"></div><div class="toast"></div><div class="road"></div><div class="count"></div><div class="wasted">WASTED</div><div class="fade"></div>';
    el.style.display = 'none'; document.body.appendChild(el);
    const q = s => el.querySelector(s);
    return { el, map: q('.map'), hp: q('.hp b'), ar: q('.ar b'), prompt: q('.prompt'), speed: q('.speed'), alt: q('.alt'), help: q('.help'), net: q('.net'), toast: q('.toast'), road: q('.road'), count: q('.count'), wasted: q('.wasted'), fade: q('.fade'), mx: q('.map').getContext('2d'), t: 0 };
  }
  let toastT = 0;
  function toast(msg, ms = 2500) { hud.toast.textContent = msg; hud.toast.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => { hud.toast.style.opacity = 0; }, ms); }
  const kbd = (k, t) => `<kbd>${k}</kbd>${t}`;
  // minimap point: written to mpx / mpy (no array per point). Forward = (sn, cs), right = (-cs, sn), north is -z
  let mpx = 0, mpy = 0, mmStamp = 0;
  function drawMap() {
    const c = hud.mx, W = 360, R = 220, sc = W / 2 / R, sn = Math.sin(S.camYaw), cs = Math.cos(S.camYaw);
    const P = (x, z) => { const dx = x - S.pos.x, dz = z - S.pos.z; mpx = W / 2 + (dx * -cs + dz * sn) * sc; mpy = W / 2 - (dx * sn + dz * cs) * sc; };
    c.clearRect(0, 0, W, W); c.fillStyle = 'rgba(30,38,46,.88)'; c.fillRect(0, 0, W, W);
    if (ROADS) {
      c.strokeStyle = 'rgba(205,210,215,.8)'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath();
      // the road cells around us; a segment sits in several cells, so it is drawn once per frame (stamp in s[4])
      const st = ++mmStamp, cc = Math.ceil(R / RB), i0 = Math.floor(S.pos.x / RB), j0 = Math.floor(S.pos.z / RB);
      for (let j = j0 - cc; j <= j0 + cc; j++) for (let i = i0 - cc; i <= i0 + cc; i++) {
        const list = ROADS.seg.get(i + ',' + j); if (!list) continue;
        for (const s of list) {
          if (s[4] === st) continue; s[4] = st;
          P(s[0], s[1]); c.moveTo(mpx, mpy); P(s[2], s[3]); c.lineTo(mpx, mpy);
        }
      }
      c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,.35)'; for (const k of cars) { P(k.x, k.z); c.fillRect(mpx - 3, mpy - 3, 6, 6); }
    c.fillStyle = '#e8453c'; for (const rp of remotes.values()) { P(rp.x, rp.z); c.beginPath(); c.arc(mpx, mpy, 7, 0, TAU); c.fill(); }
    c.save(); c.translate(W / 2, W / 2); c.rotate(wrapA(S.camYaw - S.yaw)); c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -14); c.lineTo(10, 10); c.lineTo(0, 5); c.lineTo(-10, 10); c.closePath(); c.fill(); c.stroke(); c.restore();
    // north is -z in the scene: draw an N on the rim in that direction
    c.fillStyle = '#ff5a4d'; c.font = 'bold 30px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('N', W / 2 - sn * 158, W / 2 + cs * 158);
  }
  function hurt(d) {
    if (S.dead || S.mode === 'plane') return;
    d = d * (1 - 0.0); S.health -= d; SFX.hurt(); shake(0.4);
    if (S.health <= 0) die();
  }
  function die() {
    S.health = 0; S.dead = 0.001; hud.wasted.style.opacity = 1; hud.prompt.innerHTML = '';
    if (S.car) { S.car.grp.remove(human); gameGroup.add(human); human.scale.setScalar(1); S.car.driver = null; S.car = null; }   // get out of the wreck
    SFX.wasted();
  }
  function respawn() {
    hud.wasted.style.opacity = 0; S.dead = 0; S.health = 100; S.armor = 40; S.mode = 'foot';
    let best = null, bd = Infinity;
    if (ROADS) for (const p of nearbyRoads(ROADS.spawn, S.pos.x, S.pos.z, 400)) { const d = Math.hypot(p[0] - S.pos.x, p[1] - S.pos.z); if (d < bd && d > 4 && tileReady(p[0], p[1]) && surf(p[0], p[1]) !== null) { bd = d; best = p; } }
    if (best) { S.pos.set(best[0], surf(best[0], best[1]) + 0.1, best[1]); }
    S.vel.set(0, 0, 0); S.grounded = true; canopy.visible = false; human.visible = true; toast('BACK ON YOUR FEET');
  }

  // ---------------------------------------------------------------- camera
  const camPos = new V3(), camTgt = new V3(), look = new V3(), tmp = new V3(), camWant = new V3(), shk = { a: 0 };
  function shake(a) { shk.a = Math.min(1, Math.max(shk.a, a)); }
  function chaseCamera(dt, tgtY, dist, hSide) {
    const cp = Math.cos(S.camPitch); look.set(Math.sin(S.camYaw) * cp, Math.sin(S.camPitch), Math.cos(S.camYaw) * cp);
    const rx = -Math.cos(S.camYaw), rz = Math.sin(S.camYaw);
    camTgt.set(S.pos.x + rx * hSide, S.pos.y + tgtY, S.pos.z + rz * hSide);
    const want = camWant.copy(camTgt).addScaledVector(look, -dist);
    for (let f = 0.12; f <= 1; f += 0.11) {   // keep the camera out of the ground and walls
      const px = lerp(camTgt.x, want.x, f), py = lerp(camTgt.y, want.y, f), pz = lerp(camTgt.z, want.z, f), s = surf(px, pz);
      if (s !== null && s + 0.4 > py) { const ff = Math.max(0.1, f - 0.12); want.set(lerp(camTgt.x, want.x, ff), lerp(camTgt.y, want.y, ff), lerp(camTgt.z, want.z, ff)); break; }
    }
    const sg = surf(want.x, want.z); if (sg !== null && want.y < sg + 0.6) want.y = sg + 0.6;
    if (S.camSnap) { camPos.copy(want); S.camSnap = false; } else camPos.lerp(want, damp(14, dt));
    camera.position.copy(camPos);
    if (shk.a > 0.001) { camera.position.x += (rnd() - 0.5) * shk.a * 0.6; camera.position.y += (rnd() - 0.5) * shk.a * 0.6; shk.a *= Math.exp(-6 * dt); }
    camera.up.set(0, 1, 0); camera.lookAt(camTgt);
  }

  // ---------------------------------------------------------------- game modes
  const move = () => {   // movement keys as a world direction relative to the camera
    const kx = ((K.has('KeyD') || K.has('ArrowRight')) ? 1 : 0) - ((K.has('KeyA') || K.has('ArrowLeft')) ? 1 : 0);
    const kz = ((K.has('KeyW') || K.has('ArrowUp')) ? 1 : 0) - ((K.has('KeyS') || K.has('ArrowDown')) ? 1 : 0);
    const sy = Math.sin(S.camYaw), cy = Math.cos(S.camYaw);   // forward = (sy, cy), right = (-cy, sy)
    return { x: sy * kz - cy * kx, z: cy * kz + sy * kx, mag: Math.min(1, Math.hypot(kx, kz)), kx, kz };
  };
  const planeS = { x: 0, z: 0, th: 0, y: 0, R: 650, spd: 70, phi: 0, yawOff: 0, pitchOff: -0.25, gone: 0 };
  function startPlane() {
    planeS.spd = 70;   // the fall-away speed up (gameUpdate) must not carry over to the next plane
    const cx = clamp(controls.target.x, -H + 700, H - 700), cz = clamp(controls.target.z, -H + 700, H - 700);
    planeS.cx = cx; planeS.cz = cz; planeS.phi = rnd() * TAU; planeS.R = Math.min(650, Math.max(250, H * 0.35)); planeS.y = CFG.zrange[1] + 520; planeS.gone = 0; planeS.yawOff = 0; planeS.pitchOff = -0.3;
    planeObj.visible = true; planeObj.userData.light.material.emissiveIntensity = 0.1; planeObj.userData.light.material.color.set(0x330000);
    S.mode = 'plane'; S.t = 0; S.pos.set(cx, planeS.y, cz); S.vel.set(0, 0, 0); human.visible = false; canopy.visible = false;
    planeStep(0);
  }
  function planeStep(dt) {
    const p = planeS; p.phi += dt * p.spd / p.R;
    p.x = p.cx + Math.cos(p.phi) * p.R; p.z = p.cz + Math.sin(p.phi) * p.R;
    // counter-clockwise on screen = left turn: heading is tangent
    p.th = Math.atan2(-Math.sin(p.phi), Math.cos(p.phi)) ;
    planeObj.position.set(p.x, p.y, p.z); planeObj.rotation.set(0, p.th, -0.2, 'YXZ');
    for (const pr of (planeObj.userData.props || [])) pr.rotation.z += dt * 40;
  }
  function planeVel() { return new V3(Math.sin(planeS.th) * planeS.spd, 0, Math.cos(planeS.th) * planeS.spd); }
  function updatePlane(dt) {
    S.t += dt; planeStep(dt); S.pos.set(planeS.x, planeS.y, planeS.z);
    const ready = S.t > 2.0, lm = planeObj.userData.light.material;
    lm.emissiveIntensity = ready ? 1.4 : 0.1; lm.color.set(ready ? 0x00aa00 : 0x330000);
    if (!(S.t > 0.5)) hud.fade.style.opacity = 1; else hud.fade.style.opacity = 0;
    hud.prompt.innerHTML = ready ? kbd('SPACE', 'JUMP') : 'GET READY...';
    // third-person view of the plane, orbiting it a little with the mouse
    const a = planeS.th + Math.PI + 0.5 + planeS.yawOff, e = clamp(-planeS.pitchOff, -0.3, 1.2), cd = Math.cos(e);
    camera.position.set(planeS.x + Math.sin(a) * cd * 36, planeS.y + Math.sin(e) * 36 + 2, planeS.z + Math.cos(a) * cd * 36);
    camera.up.set(0, 1, 0); camera.lookAt(planeS.x, planeS.y + 1.5, planeS.z);
    if (K.has('Space') && ready) { K.delete('Space'); jumpOut(); }
  }
  function jumpOut() {
    const d = planeObj.localToWorld(planeObj.userData.door.clone()), v = planeVel();
    S.pos.copy(d); S.vel.copy(v).multiplyScalar(0.55); S.vel.x += Math.cos(planeS.th) * 7; S.vel.z -= Math.sin(planeS.th) * 7; S.vel.y = 1;
    S.mode = 'air'; S.t = 0; S.yaw = planeS.th; S.camYaw = wrapA(planeS.th + Math.PI / 2); S.camPitch = -0.3; S.camSnap = false; S.chute = false;
    camPos.copy(camera.position); human.visible = true; human.position.copy(S.pos); SFX.jump(); SFX.door();
    toast('SKYDIVE', 2000); S.openAt = 0;
    S.canopyT = 0; planeS.gone = 1;
  }
  // wind streaks: short additive lines that stay fixed in the air while the skydiver falls through them
  const TR = { n: 90, lines: null, pos: null, p: [] };
  function makeTrails() {
    TR.pos = new Float32Array(TR.n * 6); const col = new Float32Array(TR.n * 6);
    for (let i = 0; i < TR.n; i++) { col.set([0.05, 0.06, 0.07, 0.95, 0.97, 1], i * 6); TR.p.push(new V3(1e6, 0, 0)); }   // dark tail, bright head
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(TR.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    TR.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    TR.lines.frustumCulled = false; TR.lines.visible = false; gameGroup.add(TR.lines);
  }
  const trD = new V3(), trU = new V3(), trV = new V3();
  function updateTrails(on, inten) {
    if (!TR.lines) makeTrails();
    TR.lines.visible = on && inten > 0.02; if (!TR.lines.visible) return;
    const sp = S.vel.length(); if (sp < 1) return; trD.copy(S.vel).divideScalar(sp);
    const ux = trU.set(-trD.z, 0, trD.x); if (ux.lengthSq() < 1e-4) ux.set(1, 0, 0); ux.normalize(); const uy = trV.crossVectors(trD, ux);
    const len = clamp(sp * 0.05, 0.5, 3.2);
    for (let i = 0; i < TR.n; i++) {
      const p = TR.p[i], rx = p.x - S.pos.x, ry = p.y - S.pos.y, rz = p.z - S.pos.z, along = rx * trD.x + ry * trD.y + rz * trD.z;
      if (along < -12 || Math.abs(along) > 90) {   // passed behind the skydiver: put it ahead again
        const ang = rnd() * TAU, rad = 1.8 + rnd() * 11, ahead = 8 + rnd() * 40;
        p.set(S.pos.x + trD.x * ahead + (ux.x * Math.cos(ang) + uy.x * Math.sin(ang)) * rad, S.pos.y + trD.y * ahead + (ux.y * Math.cos(ang) + uy.y * Math.sin(ang)) * rad,
          S.pos.z + trD.z * ahead + (ux.z * Math.cos(ang) + uy.z * Math.sin(ang)) * rad);
      }
      const o = i * 6, tp = TR.pos;   // tail behind the head, along the way we travel
      tp[o] = p.x - trD.x * len; tp[o + 1] = p.y - trD.y * len; tp[o + 2] = p.z - trD.z * len; tp[o + 3] = p.x; tp[o + 4] = p.y; tp[o + 5] = p.z;
    }
    TR.lines.geometry.attributes.position.needsUpdate = true; TR.lines.material.opacity = inten;
  }
  function updateAir(dt) {
    S.t += dt;
    const m = move(), g = surf(S.pos.x, S.pos.z), agl = S.pos.y - (g ?? FLOOR_Y);
    if (S.mode === 'air') {
      S.vel.y += (-9.8 + 0.00324 * S.vel.y * S.vel.y) * dt;
      const hs = Math.hypot(S.vel.x, S.vel.z), ax = m.x * 14, az = m.z * 14;
      S.vel.x += ax * dt; S.vel.z += az * dt; const hs2 = Math.hypot(S.vel.x, S.vel.z); if (hs2 > 38) { S.vel.x *= 38 / hs2; S.vel.z *= 38 / hs2; }
      S.vel.x *= Math.exp(-0.25 * dt); S.vel.z *= Math.exp(-0.25 * dt); void hs;
      const openIt = (K.has('Space') && agl < 700 && S.t > 1.2) || agl < 160;
      if (openIt) { K.delete('Space'); S.mode = 'chute'; S.t = 0; canopy.visible = true; SFX.chute(); toast(agl < 95 && !K.has('x') ? 'PARACHUTE OPENED' : 'PARACHUTE', 1800); }
      else hud.prompt.innerHTML = S.t > 1.2 ? kbd('SPACE', 'OPEN PARACHUTE') : '';
    } else {
      S.vel.y = lerp(S.vel.y, agl < 14 ? -4.5 : -11.5, damp(agl < 14 ? 3 : 1.6, dt));   // a fast canopy, with a flare just above the ground
      const tx = m.x * 16, tz = m.z * 16; S.vel.x = lerp(S.vel.x, tx, damp(0.9, dt)); S.vel.z = lerp(S.vel.z, tz, damp(0.9, dt));
      hud.prompt.innerHTML = '';
    }
    S.pos.addScaledVector(S.vel, dt);
    if (!inBounds(S.pos.x, S.pos.z)) { S.pos.x = clamp(S.pos.x, -H + 3, H - 3); S.pos.z = clamp(S.pos.z, -H + 3, H - 3); }
    const hs = Math.hypot(S.vel.x, S.vel.z); if (hs > 0.5) S.yaw = lerp(S.yaw, S.yaw + wrapA(Math.atan2(S.vel.x, S.vel.z) - S.yaw), damp(4, dt));
    const gnd = surf(S.pos.x, S.pos.z);
    if (gnd !== null && S.pos.y <= gnd) {
      const v = -S.vel.y; S.pos.y = gnd; S.grounded = true;
      if (v > 20) { hurt(200); SFX.land(v); }
      else { if (v > 12) hurt((v - 12) * 9); SFX.land(v * 1.6); S.mode = 'foot'; canopy.visible = false; S.vel.set(0, 0, 0); toast('TOUCHDOWN', 1800); S.stepT = 0; }
    } else if (gnd === null && S.pos.y < FLOOR_Y + 3 && tileAt(S.pos.x, S.pos.z) === null) { S.pos.y = FLOOR_Y + 3; S.vel.y = 0; }
    else if (gnd === null) { const t = tileAt(S.pos.x, S.pos.z); if (t && agl < 40) { S.vel.y = Math.max(S.vel.y, -2); S.loading = true; } }
    // pose
    human.position.copy(S.pos); human.rotation.set(S.mode === 'air' ? 1.25 : 0, S.yaw, 0, 'YXZ');
    animHuman(human, 0, 0, S.mode === 'air' ? 'fall' : 'chute');
    if (canopy.visible) { canopy.position.copy(S.pos); canopy.rotation.set(clamp(-m.kz * 0.15, -0.2, 0.2), S.yaw, clamp(m.kx * 0.15, -0.2, 0.2), 'YXZ'); }
    if (S.mode === 'air') chaseCamera(dt, 0.6, 7 + Math.min(8, Math.abs(S.vel.y) * 0.1), 0);
    else chaseCamera(dt, 3, 11, 0);
    hud.alt.innerHTML = Math.max(0, Math.round(agl)) + '<small>m</small>';
    updateTrails(S.mode === 'air' || (S.mode === 'chute' && S.t < 3), S.mode === 'air' ? clamp((S.vel.length() - 12) / 40, 0, 0.9) : clamp(0.5 - S.t * 0.2, 0, 0.5));
  }
  function updateFoot(dt) {
    const m = move(), sprint = K.has('ShiftLeft') || K.has('ShiftRight');
    const want = (m.mag > 0 ? (sprint ? 7.6 : 4.6) : 0) * m.mag;
    const hs = Math.hypot(S.vel.x, S.vel.z), dirx = m.mag ? m.x / Math.hypot(m.x, m.z) : 0, dirz = m.mag ? m.z / Math.hypot(m.x, m.z) : 0;
    const k = damp(S.grounded ? 12 : 2.5, dt);
    S.vel.x = lerp(S.vel.x, dirx * want, k); S.vel.z = lerp(S.vel.z, dirz * want, k); void hs;
    if (m.mag > 0.1) S.yaw += wrapA(Math.atan2(dirx, dirz) - S.yaw) * damp(14, dt);
    // vertical
    const g0 = surf(S.pos.x, S.pos.z);
    if (S.grounded && K.has('Space')) { S.vel.y = 6.4; S.grounded = false; K.delete('Space'); }
    if (!S.grounded) S.vel.y -= 17 * dt;
    // horizontal move with sliding against walls
    const tryMove = (nx, nz) => {
      if (!inBounds(nx, nz)) return false;
      const s = surf(nx, nz); if (s === null) return false;
      return s <= S.pos.y + (S.grounded ? 0.75 : 0.45);
    };
    const nx = S.pos.x + S.vel.x * dt, nz = S.pos.z + S.vel.z * dt;
    if (tryMove(nx, nz)) { S.pos.x = nx; S.pos.z = nz; }
    else if (tryMove(nx, S.pos.z)) { S.pos.x = nx; S.vel.z = 0; }
    else if (tryMove(S.pos.x, nz)) { S.pos.z = nz; S.vel.x = 0; }
    else { S.vel.x = S.vel.z = 0; }
    // keep out of parked cars
    for (const c of cars) {
      const sn = Math.sin(c.th), cs = Math.cos(c.th), o = c.T.L * 0.26;
      for (let q = 0; q < 2; q++) { const sg = q ? -1 : 1;
        const cx = c.x + sn * o * sg, cz = c.z + cs * o * sg, dx = S.pos.x - cx, dz = S.pos.z - cz, d = Math.hypot(dx, dz), min = c.T.W * 0.55 + 0.4;
        if (d < min && Math.abs(c.y - S.pos.y) < 2) {
          const sp = Math.hypot(c.vx, c.vz); S.pos.x = cx + dx / (d || 1) * min; S.pos.z = cz + dz / (d || 1) * min;
          if (sp > 6) { hurt(sp * 2.5); S.vel.x += c.vx * 0.5; S.vel.z += c.vz * 0.5; }
        }
      }
    }
    if (GX.footBlock) GX.footBlock(S);   // 19_car_collision.js: keep out of the parked cars from the aerial pictures
    const g = surf(S.pos.x, S.pos.z);
    if (g === null) { S.loading = true; S.vel.y = 0; }
    else {
      S.loading = false;
      S.pos.y += S.vel.y * dt;
      if (S.grounded) {
        if (g > S.pos.y) S.pos.y = lerp(S.pos.y, g, damp(20, dt)) < g - 0.02 ? lerp(S.pos.y, g, damp(20, dt)) : g;
        else if (S.pos.y - g > 0.6) { S.grounded = false; S.vel.y = 0; }
        else S.pos.y = lerp(S.pos.y, g, damp(25, dt));
      } else if (S.pos.y <= g && S.vel.y <= 0) {
        const v = -S.vel.y; if (v > 15) hurt((v - 14) * 8); if (v > 3) SFX.land(v); S.pos.y = g; S.grounded = true; S.vel.y = 0;
      }
    }
    void g0;
    S.speedH = Math.hypot(S.vel.x, S.vel.z);
    if (S.grounded && S.speedH > 1) { S.stepT += dt * S.speedH * 0.55; if (S.stepT > 1) { S.stepT = 0; SFX.step(); } }
    human.position.copy(S.pos); human.rotation.set(0, S.yaw, 0);
    S.walkPh = (S.walkPh || 0) + dt * (1.5 + S.speedH * 0.7);   // a calm stride: about 5 rad/s at a jog, 7 at a sprint
    animHuman(human, S.walkPh, clamp(S.speedH * 0.12, 0, 0.9), S.grounded ? 'walk' : 'fall');
    if (!S.grounded) animHuman(human, 0, 0, 'fall');
    chaseCamera(dt, 1.55, 4.3, 0.55);
    const c = nearestCar(3.4);
    hud.prompt.innerHTML = S.loading ? 'LOADING THE MAP...' : (c ? kbd('F', 'ENTER VEHICLE') : '');
    if (K.has('KeyF') && c && !S.loading) { K.delete('KeyF'); enterCar(c); }
  }
  function enterCar(c) {
    SFX.door(); c.driver = 'me'; S.car = c; S.lastCar = c; S.mode = 'car'; human.visible = false; S.grounded = true;
    c.grp.add(human); human.visible = true; human.position.copy(c.grp.userData.seat); human.rotation.set(0, 0, 0); human.scale.setScalar(0.92); animHuman(human, 0, 0, 'sit');
    S.camYaw = c.th; S.camSnap = false; S.mouseIdle = 9;
  }
  function exitCar() {
    const c = S.car; if (!c) return; SFX.door();
    c.grp.remove(human); gameGroup.add(human); human.scale.setScalar(1);
    const cs = Math.cos(c.th), sn = Math.sin(c.th), side = c.T.W / 2 + 0.9;
    let spot = null;
    for (const sd of [1, -1]) { const x = c.x + cs * side * sd, z = c.z - sn * side * sd, s = surf(x, z); if (s !== null && s < c.y + 0.7) { spot = [x, z, s]; break; } }
    if (!spot) spot = [c.x, c.z, c.y + 2];
    S.pos.set(spot[0], spot[2], spot[1]); S.vel.set(c.vx, 0, c.vz).multiplyScalar(0.3); S.mode = 'foot'; S.grounded = true; S.yaw = c.th; c.driver = null; S.car = null;
  }
  function updateCarMode(dt) {
    const c = S.car, up = K.has('KeyW') || K.has('ArrowUp'), dn = K.has('KeyS') || K.has('ArrowDown'), l = K.has('KeyA') || K.has('ArrowLeft'), r = K.has('KeyD') || K.has('ArrowRight');
    const jump = K.has('Space'); if (jump) K.delete('Space');
    updateCar(c, dt, { throttle: (up ? 1 : 0) - (dn ? 1 : 0), steer: (r ? 1 : 0) - (l ? 1 : 0), brake: false, hand: K.has('KeyX'), drift: K.has('ShiftLeft') || K.has('ShiftRight'), jump });
    S.pos.set(c.x, c.y, c.z); S.yaw = c.th; S.speedH = Math.hypot(c.vx, c.vz);
    // chase camera drifts behind the car when the mouse has been idle
    S.mouseIdle += dt;
    if (S.mouseIdle > 1.2 && S.speedH > 2) { const tgt = c.th + (c.fs < -1 ? Math.PI : 0); S.camYaw += wrapA(tgt - S.camYaw) * damp(2.2, dt); S.camPitch = lerp(S.camPitch, -0.17, damp(1.5, dt)); }
    camera.fov = lerp(camera.fov, 62 + clamp(S.speedH * 0.55, 0, 22), damp(3, dt)); camera.updateProjectionMatrix();
    chaseCamera(dt, 1.4, 7.8 + S.speedH * 0.04, 0);
    hud.speed.innerHTML = Math.round(S.speedH * 3.6) + '<small>KM/H</small>';
    hud.prompt.innerHTML = S.speedH < 3 ? kbd('F', 'EXIT VEHICLE') : '';
    if (K.has('KeyF') && S.speedH < 6) { K.delete('KeyF'); exitCar(); camera.fov = 65; camera.updateProjectionMatrix(); }
  }

  // ---------------------------------------------------------------- multiplayer
  function netUrl() {
    const o = QS.get('mp'); if (o) return o;
    const u = new URL('ws', location.href); u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    u.search = 'room=' + encodeURIComponent((CFG.geo ? CFG.geo.lat.toFixed(3) + '_' + CFG.geo.lon.toFixed(3) : 'main')); return u.toString();
  }
  function netConnect() {
    if (netInfo.ws || netInfo.tries >= 4) return;
    netInfo.tries++;
    try {
      const ws = netInfo.ws = new WebSocket(netUrl());
      ws.onopen = () => { netInfo.tries = 0; ws.send(JSON.stringify({ t: 'hi', n: myName, c: myColor })); };
      // a socket we already left (or replaced by a quicker re-enter) must not touch the current connection
      ws.onmessage = ev => { if (netInfo.ws !== ws) return; try { netRecv(JSON.parse(ev.data)); } catch (e) { /* ignore a bad packet */ } };
      ws.onclose = () => { if (netInfo.ws !== ws) return; netInfo.ws = null; netInfo.id = null; netInfo.online = 0; netInfo.nextTry = performance.now() + 2000 * netInfo.tries; for (const id of [...remotes.keys()]) dropRemote(id); };
      ws.onerror = () => { try { ws.close(); } catch (e) { /* ignore */ } };
    } catch (e) { netInfo.ws = null; }
  }
  function netRecv(m) {
    if (m.t === 'w') { netInfo.id = m.id; netInfo.online = (m.n || 1); }
    else if (m.t === 'c') netInfo.online = m.n;
    else if (m.t === 'l') dropRemote(m.id);
    else if (m.t === 's') {
      if (m.id === netInfo.id) return;
      let r = remotes.get(m.id);
      if (!r) { r = { id: m.id, grp: new THREE.Group(), x: m.x, y: m.y, z: m.z, th: m.a, mode: -1, last: 0, name: m.n || 'Player', sp: 0, color: m.c || 0xcccccc, label: nameSprite(m.n || 'Player') }; r.grp.add(r.label); r.label.position.y = 2.6; gameGroup.add(r.grp); remotes.set(m.id, r); }
      r.last = performance.now(); r.tx = m.x; r.ty = m.y; r.tz = m.z; r.ta = m.a; r.sp = m.s || 0;
      if (m.m !== r.mode) setRemoteMode(r, m.m, m.k, m.cc);
    }
  }
  function setRemoteMode(r, mode, ctype, ccolor) {
    for (const k of ['body', 'canopy']) if (r[k]) { r.grp.remove(r[k]); disposeTree(r[k]); r[k] = null; }
    r.mode = mode;
    if (mode === 4) { r.body = makeCar(ctype || 0, ccolor || 0xaaaaaa); r.label.position.y = 2.8; }
    else if (mode === 0) { r.body = null; }
    else { r.body = makeHuman(r.color); r.label.position.y = 2.3; if (mode === 3) { r.canopy = makeCanopy(); r.grp.add(r.canopy); } }
    if (r.body) r.grp.add(r.body); r.label.visible = mode !== 0; r.grp.visible = mode !== 0;
  }
  function dropRemote(id) { const r = remotes.get(id); if (r) { gameGroup.remove(r.grp); disposeTree(r.grp); remotes.delete(id); } }
  function netTick(dt) {
    const now = performance.now();
    if (!netInfo.ws && now > netInfo.nextTry && netInfo.tries < 4) netConnect();
    for (const r of remotes.values()) {
      if (now - r.last > 12000) { dropRemote(r.id); continue; }
      if (r.tx === undefined) continue;
      const k = damp(10, dt); r.x = lerp(r.x, r.tx, k); r.y = lerp(r.y, r.ty, k); r.z = lerp(r.z, r.tz, k); r.th += wrapA(r.ta - r.th) * k;
      r.grp.position.set(r.x, r.y, r.z);
      if (r.body) {
        r.body.rotation.set(r.mode === 2 ? 1.25 : 0, r.th, 0, 'YXZ');
        if (r.mode === 4) { const w = r.body.userData.wheels; r.wr = (r.wr || 0) + r.sp * dt / 0.36; w.forEach(p => { p.children[0].rotation.x = r.wr; }); }
        else { r.ph = (r.ph || 0) + dt * (1.5 + r.sp * 0.7); animHuman(r.body, r.ph, clamp(r.sp * 0.12, 0, 0.9), r.mode === 2 ? 'fall' : r.mode === 3 ? 'chute' : 'walk'); }
      }
      if (r.canopy) { r.canopy.position.set(0, 0, 0); r.canopy.rotation.y = r.th; }
    }
    netInfo.sendT -= dt;
    if (netInfo.ws && netInfo.ws.readyState === 1 && netInfo.sendT <= 0) {
      netInfo.sendT = 0.08;
      const mode = { plane: 0, foot: 1, air: 2, chute: 3, car: 4 }[S.mode] ?? 0, c = S.car;
      netInfo.ws.send(JSON.stringify({ t: 's', x: +S.pos.x.toFixed(2), y: +S.pos.y.toFixed(2), z: +S.pos.z.toFixed(2), a: +(c ? c.th : S.yaw).toFixed(3), m: mode, s: +S.speedH.toFixed(1), k: c ? c.type : 0, cc: c ? c.color : 0, n: myName, c: myColor }));
    }
    const nst = netInfo.ws && netInfo.ws.readyState === 1 ? `ONLINE · ${netInfo.online || remotes.size + 1} PLAYER${(netInfo.online || remotes.size + 1) > 1 ? 'S' : ''} · ${myName}` : (netInfo.tries >= 4 ? 'SOLO (no multiplayer server)' : 'CONNECTING...');
    if (nst !== netInfo.hudS) { netInfo.hudS = nst; hud.net.textContent = nst; }
  }

  // ---------------------------------------------------------------- clouds: soft sprite clouds above the city, on capable hardware only
  const CL = { group: null, list: [], chk: 0 };
  const highEnd = () => (navigator.hardwareConcurrency || 4) >= 8 && !PERF.potato && PERF.gfx < 0.3 && PERF.aggr < 0.3 && quality.value !== 'low' && quality.value !== 'potato';
  function cloudTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    for (let i = 0; i < 16; i++) {
      const px = 128 + (rnd() - 0.5) * 120, py = 124 + (rnd() - 0.5) * 56, r = 38 + rnd() * 46, g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
    }
    x.globalCompositeOperation = 'source-atop';   // a flatter, bluish-grey underside
    const u = x.createLinearGradient(0, 90, 0, 190); u.addColorStop(0, 'rgba(160,172,190,0)'); u.addColorStop(1, 'rgba(150,162,182,.6)'); x.fillStyle = u; x.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function buildClouds() {
    CL.group = new THREE.Group(); gameGroup.add(CL.group);
    const tex = [cloudTexture(), cloudTexture(), cloudTexture()], top = CFG.zrange[1];
    for (let i = 0; i < 26; i++) {
      const g = new THREE.Group(), m = new THREE.SpriteMaterial({ map: tex[i % 3], transparent: true, depthWrite: false, opacity: 0.9, fog: false });
      const cl = { g, m, x: (rnd() * 2 - 1) * H * 1.3, z: (rnd() * 2 - 1) * H * 1.3, y: top + 160 + rnd() * 560 };
      const n = 5 + Math.floor(rnd() * 4);
      for (let j = 0; j < n; j++) { const s = new THREE.Sprite(m), sc = 240 + rnd() * 320; s.scale.set(sc, sc * 0.55, 1); s.position.set((rnd() - 0.5) * 420, (rnd() - 0.5) * 50, (rnd() - 0.5) * 420); g.add(s); }
      CL.group.add(g); CL.list.push(cl);
    }
  }
  function updateClouds(dt) {
    CL.chk -= dt; if (CL.chk <= 0) { CL.chk = 1; const on = highEnd(); if (on && !CL.group) buildClouds(); if (CL.group) CL.group.visible = on; }
    if (!CL.group || !CL.group.visible) return;
    for (const c of CL.list) {
      c.x += 6 * dt; if (c.x > H * 1.4) c.x = -H * 1.4;
      c.g.position.set(c.x, c.y, c.z);
      c.m.opacity = clamp((camera.position.distanceTo(c.g.position) - 150) / 450, 0, 1) * 0.9;   // fade out as we fly through one
    }
  }

  // ---------------------------------------------------------------- the name of the road we are on (reverse geocoded, shown when it changes)
  const ROAD = { name: '', t: 0, x: 1e9, z: 1e9, busy: false, cache: new Map(), timer: 0, fail: 0 };
  function showRoad(name) {
    hud.road.textContent = name; hud.road.style.opacity = 1; hud.road.style.transform = 'translateX(-50%)';
    clearTimeout(ROAD.timer); ROAD.timer = setTimeout(() => { hud.road.style.opacity = 0; hud.road.style.transform = 'translateX(-50%) translateY(-8px)'; }, 4200);
  }
  function applyRoad(name) { if (name && name !== ROAD.name) { ROAD.name = name; showRoad(name); } }
  function updateRoadName(dt) {
    if ((S.mode !== 'foot' && S.mode !== 'car') || ROAD.fail >= 5) return;
    ROAD.t -= dt; if (ROAD.t > 0 || ROAD.busy) return;
    if (Math.hypot(S.pos.x - ROAD.x, S.pos.z - ROAD.z) < 30) return;
    ROAD.t = 1.3; ROAD.x = S.pos.x; ROAD.z = S.pos.z;   // at most one lookup a second, as Nominatim asks
    const [lon, lat] = metresToLonLat(S.pos.x, -S.pos.z), key = lat.toFixed(4) + ',' + lon.toFixed(4);
    if (ROAD.cache.has(key)) { applyRoad(ROAD.cache.get(key)); return; }
    ROAD.busy = true;
    fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=fr,en&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`)
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(j => { const a = j.address || {}, name = a.road || a.pedestrian || a.footway || a.path || ''; ROAD.cache.set(key, name); ROAD.fail = 0; if (GAME.on) applyRoad(name); })
      .catch(() => { ROAD.fail++; }).finally(() => { ROAD.busy = false; });
  }

  // ---------------------------------------------------------------- the game loop and enter / leave
  function gameUpdate(dt) {
    dt = Math.min(dt, 0.05);
    // the height map of the tile below is built in slices: gently while we are still up in the air, fast once it is needed
    hfStep(!tileReady(S.pos.x, S.pos.z) && S.mode !== 'plane' && S.mode !== 'air' ? 30 : (S.mode === 'plane' ? 6 : (S.mode === 'air' || S.mode === 'chute' ? 8 : 4))); S.hfT = (S.hfT || 0) - dt; if (S.hfT <= 0) { S.hfT = 0.3; hfManage(); }
    if (S.dead) {
      S.dead += dt; if (S.dead > 3.6) respawn();
      chaseCamera(dt, 1, 5, 0); human.position.copy(S.pos);
    } else if (S.mode === 'plane') updatePlane(dt);
    else if (S.mode === 'air' || S.mode === 'chute') updateAir(dt);
    else if (S.mode === 'foot') updateFoot(dt);
    else if (S.mode === 'car') updateCarMode(dt);
    if (K.has('KeyC')) { K.delete('KeyC'); spawnKart(); }
    if (planeS.gone && S.mode !== 'plane') { planeS.gone += dt; planeStep(dt); planeS.y += dt * 8; planeS.spd += dt * 6; if (planeS.gone > 45) { planeObj.visible = false; planeS.gone = 0; } }
    if (TR.lines && S.mode !== 'air' && S.mode !== 'chute') TR.lines.visible = false;
    if (S.mode !== 'car' && hud.speed.textContent) hud.speed.textContent = '';   // only touch the DOM when there is something to clear
    if (S.mode !== 'air' && S.mode !== 'chute' && hud.alt.textContent) hud.alt.textContent = '';
    // cars: every car runs its own physics (the driven one is updated in its mode)
    for (const c of cars) { if (c !== S.car && c.driver !== 'ai' && (Math.abs(c.vx) + Math.abs(c.vz) > 0.05)) updateCar(c, dt, { throttle: 0, steer: 0, brake: true, hand: false }); placeCar(c); }
    if (cars.length > 1) carCollisions();
    manageCars(dt); updateClouds(dt); updateRoadName(dt); updateFx(dt); fire('update', dt);
    // the viewer follows the player so tiles stream and shadows stay sharp
    controls.target.copy(S.pos);
    S.sunT = (S.sunT || 0) - dt; if (S.sunT <= 0) { S.sunT = 0.4; placeSun(); }
    netTick(dt); audioUpdate(dt);
    hud.t -= dt; if (hud.t <= 0) {
      hud.t = 0.05; hud.hp.style.width = clamp(S.health, 0, 100) + '%'; hud.ar.style.width = clamp(S.armor, 0, 100) + '%';
    }
    // the minimap is redrawn at about 15 Hz (8 Hz on Potato or low resolution); its rotation still follows smoothly enough
    hud.mapT = (hud.mapT || 0) - dt; if (hud.mapT <= 0) { hud.mapT = PERF.potato || PERF.gfx > 0.5 ? 0.125 : 0.066; drawMap(); }
  }
  const GAME_HELP = 'WASD / ARROWS  move<br>SHIFT  sprint / drift &middot; SPACE  jump &middot; X  handbrake<br>F  enter / exit car &middot; C  go-kart &middot; H  horn<br>MOUSE  look &middot; M  mute<br>CTRL+G  quit';
  function enterGame() {
    if (GAME.on) return;
    try {
      if (!hud) hud = buildHud();
      if (!gameGroup) {   // separate from the HUD, so a failed build is retried on the next Ctrl+G
        gameGroup = new THREE.Group(); gameGroup.name = 'game'; scene.add(gameGroup);
        human = makeHuman(myColor); gameGroup.add(human); canopy = makeCanopy(); canopy.visible = false; gameGroup.add(canopy);
        planeObj = makePlane(); planeObj.visible = false; gameGroup.add(planeObj);
        buildRoads(); initFx();
      }
      saved = {
        pos: camera.position.clone(), quat: camera.quaternion.clone(), up: camera.up.clone(), target: controls.target.clone(), enabled: controls.enabled,
        fov: camera.fov, near: camera.near, far: camera.far, skyDir, fow: fowOn.checked, ex: [$('exag').value, $('bexag').value, $('texag').value],
        sh: ['left', 'right', 'top', 'bottom', 'near', 'far'].map(k => sun.shadow.camera[k]), nb: sun.shadow.normalBias, autoRotate: controls.autoRotate,
      };
      document.body.classList.add('game-on'); hud.el.style.display = ''; hud.fade.style.opacity = 1;
      hud.help.innerHTML = GAME_HELP;
      skyDir = null; controls.enabled = false; controls.autoRotate = false; held.clear(); K.clear();
      fowOn.checked = false;
      $('exag').value = EX.t; $('bexag').value = EX.b; $('texag').value = EX.r; applyExaggeration();   // world metres: heights are not stretched
      camera.fov = 65; camera.near = 0.3; camera.far = Math.min(14000, H * 6); camera.updateProjectionMatrix();
      const sc = sun.shadow.camera; Object.assign(sc, { left: -220, right: 220, top: 220, bottom: -220, near: 1, far: H * 12 }); sc.updateProjectionMatrix(); sun.shadow.normalBias = 0.08;
      gameGroup.visible = true; ROAD.name = ''; ROAD.x = ROAD.z = 1e9; ROAD.fail = 0; ROAD.busy = false; hud.road.style.opacity = 0;
      // every per-run field starts clean, so a second play does not inherit the first one's state
      GAME.on = true; GAME.update = gameUpdate; fire('enter');
      Object.assign(S, { dead: 0, health: 100, armor: 40, carT: 0, car: null, lastCar: null, loading: false, grounded: true, stepT: 0, mouseIdle: 9, camSnap: false, speedH: 0 });
      S.vel.set(0, 0, 0);
      startPlane(); audioStart(); netInfo.tries = 0; netInfo.nextTry = 0; netConnect();
      saved.img = setImagery([true, true]);   // satellite ground and real building textures are on while playing
      saved.elev = elevScale.group ? elevScale.group.visible : null; if (elevScale.group) elevScale.show(false);   // the corner poles are not part of the game
      lockPointer();
    } catch (e) { console.warn('game failed to start', e); leaveGame(); }
  }
  function leaveGame() {
    if (!GAME.on && !saved) return;
    GAME.on = false; GAME.update = null; fire('leave');
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ }
    if (S.car) { S.car.grp.remove(human); gameGroup && gameGroup.add(human); human.scale.setScalar(1); S.car.driver = null; S.car = null; }
    for (const c of cars.slice()) removeCar(c);
    for (const id of [...remotes.keys()]) dropRemote(id);
    const ws = netInfo.ws; netInfo.ws = null; netInfo.id = null; netInfo.online = 0;   // detach first: its close event is then ignored
    if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
    if (A.ctx) { try { A.ctx.close(); } catch (e) { /* ignore */ } A.ctx = null; A.master = null; A.rev = null; }   // nodes of a closed context are gone too
    if (planeObj) planeObj.visible = false;
    if (gameGroup) gameGroup.visible = false;   // the player, clouds and everything else leave the scene
    document.body.classList.remove('game-on'); if (hud) hud.el.style.display = 'none';
    if (saved) {
      camera.position.copy(saved.pos); camera.quaternion.copy(saved.quat); camera.up.copy(saved.up);
      controls.target.copy(saved.target); controls.enabled = saved.enabled; controls.autoRotate = saved.autoRotate; skyDir = saved.skyDir;
      camera.fov = saved.fov; camera.near = saved.near; camera.far = saved.far; camera.updateProjectionMatrix(); clipDist = 0;
      fowOn.checked = saved.fow; [$('exag').value, $('bexag').value, $('texag').value] = saved.ex; applyExaggeration();
      const sc = sun.shadow.camera; ['left', 'right', 'top', 'bottom', 'near', 'far'].forEach((k, i) => { sc[k] = saved.sh[i]; }); sc.updateProjectionMatrix(); sun.shadow.normalBias = saved.nb;
      if (saved.img) setImagery(saved.img);
      if (saved.elev !== null && saved.elev !== undefined) elevScale.show(saved.elev);
      if (skyDir === null) controls.update(); placeSun(); saved = null;
    }
    S.mode = 'off'; K.clear();
  }
  GAME.toggle = () => (GAME.on ? leaveGame() : enterGame());
  // set the "Satellite ground" and "Real building textures" checkboxes the way the viewer's own change handlers expect; returns the old values
  function setImagery(want) {
    const old = [];
    ['satOn', 'texOn'].forEach((id, i) => {
      const el = $(id); if (!el) { old.push(null); return; }
      old.push(el.checked);
      if (el.checked !== want[i]) { el.checked = want[i]; el.dispatchEvent(new Event('change')); }
    });
    return old.map((v, i) => (v === null ? want[i] : v));
  }
  function lockPointer() {   // mouse look; where the browser refuses (iframes, previews) dragging still looks around
    try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
  }

  // ---------------------------------------------------------------- input
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyG') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) GAME.toggle(); return; }   // holding it must not flicker the game on and off
    if (!GAME.on) return;
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code)) return;   // browser shortcuts keep working
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat && e.code !== 'KeyF') { K.add(e.code); return; }
    K.add(e.code);
    if (e.code === 'KeyM' && A.master) { A.muted = !A.muted; A.master.gain.value = A.muted ? 0 : MASTER_VOL; toast(A.muted ? 'SOUND OFF' : 'SOUND ON', 1200); }
    if (e.code === 'Escape' && !document.pointerLockElement) leaveGame();
  }, true);
  addEventListener('keyup', e => { if (!GAME.on) return; K.delete(e.code); e.stopImmediatePropagation(); }, true);
  addEventListener('blur', () => K.clear());
  addEventListener('mousemove', e => {
    if (!GAME.on) return;
    if (document.pointerLockElement || (e.buttons & 3)) {
      const sx = 0.0024;
      if (S.mode === 'plane') { planeS.yawOff = clamp(planeS.yawOff - e.movementX * sx, -1.1, 1.1); planeS.pitchOff = clamp(planeS.pitchOff - e.movementY * sx, -1.2, 0.5); }
      else { S.camYaw -= e.movementX * sx; S.camPitch = clamp(S.camPitch - e.movementY * sx, -1.25, 0.7); S.mouseIdle = 0; }
    }
  });
  addEventListener('mousedown', e => {
    if (!GAME.on) return;
    if (!document.pointerLockElement) lockPointer();
    if (A.ctx) A.ctx.resume(); e.preventDefault();
  }, true);
  addEventListener('wheel', e => { if (GAME.on) { e.stopImmediatePropagation(); e.preventDefault(); } }, { capture: true, passive: false });   // no smooth-zoom while playing
  document.addEventListener('contextmenu', e => { if (GAME.on) e.preventDefault(); }, true);
  addEventListener('resize', () => { if (GAME.on) { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); } });
  GX.api = {
    S, K, cars, remotes, HF, surf, inBounds, tileReady, tileAt, hud: () => hud, group: () => gameGroup, spawnCar, removeCar, makeHuman, animHuman, makeCar, makeKart, makePlane, makeCanopy,
    CAR_TYPES, CAR_COLORS, carPts, updateCar, placeCar, carCollisions, enterCar, exitCar, toast, SFX, shake, hurt, mat, box, clamp, lerp, damp, wrapA, TAU, rnd, V3,
    roads: () => ROADS, nearbyRoads, RB, highEnd, emitSkid, A, noiseHit, toneHit, nameSprite, makeNoise, human: () => human,
  };
  window.__game = { GX, S, toggle: GAME.toggle, surf, hfStep, hfManage, cars, HF, remotes, planeS, K, info: () => ({ H, T, z: CFG.zrange, tiles: tileList.length, shown: tileList.filter(t => t.shown >= 0).length, cam: camera.position.toArray(), far: camera.far }) };   // handy for debugging in the console
})();
