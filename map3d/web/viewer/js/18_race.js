// ---------------------------------------------------------------- Ctrl+G: go-kart race (drive a go-kart and press R)
// A loop circuit (0.8-1.9 km) is traced over the road graph near the player: a cycle of road segments, found by a
// straight-first depth-first walk. An oval of waypoints on flat ground is the fallback. The track is a polyline sampled
// every ~6 m; each racer is projected onto it, so laps, checkpoints and positions come from one arc length.
// Three AI karts race the player. Each frame their velocity is written so the game's own car loop moves them; that loop
// brakes every car it does not drive, so the written speed is pre-compensated for the brake and drag. AI karts stay in
// GX.api.cars with driver 'ai', so manageCars keeps them.
(() => {
  if (EMBED || !GX.api) return;
  const A = GX.api, S = A.S, K = A.K, cars = A.cars;
  const clamp = A.clamp, wrapA = A.wrapA, V3 = A.V3;
  const LAPS = 3, NCP = 8, GRID_BACK = 8, OV_A = 230, OV_B = 110, RING_IN = 7.5, RING_OUT = 9.5, RING_Y = RING_OUT + 0.5;
  const AI_NAMES = ['ROSA', 'MAX', 'LENNY'], AI_COLORS = [0x2fb34a, 0xf0c020, 0xb44fd6], GRID_LAT = [0, 2.2, -2.2, 0];
  const BEST_KEY = 'gx-race-best-lap';
  const MOVE_KEYS = ['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'];
  const UPZ = new V3(0, 0, 1), vTmp = new V3(), pulseV = new V3(1, 1, 1), unitV = new V3(1, 1, 1);
  const qTmp = new THREE.Quaternion(), mTmp = new THREE.Matrix4();
  const colBase = new THREE.Color(0.25, 0.85, 1), colNext = new THREE.Color(1, 0.85, 0.2);
  const PJ = { s: 0, d: 0 }, PT = { x: 0, z: 0, tx: 0, tz: 0 };   // scratch results of project() and pointAt()
  const kbd = (k, t) => `<kbd>${k}</kbd>${t}`;
  const fmt = ms => { const cs = Math.max(0, Math.floor(ms / 10)), m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, c = cs % 100; return m + ':' + String(s).padStart(2, '0') + '.' + String(c).padStart(2, '0'); };
  const ordinal = n => n + (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH');
  let RC = null, hudR = null, warned = false, rHeld = false, idleT = 0, idleHint = '';
  let bestMs = (() => { try { const v = parseFloat(localStorage.getItem(BEST_KEY)); return v > 0 ? v : 0; } catch (e) { return 0; } })();
  const saveBest = ms => { try { localStorage.setItem(BEST_KEY, String(Math.round(ms))); } catch (e) { /* private mode: keep it for this session only */ } };

  // ---------------------------------------------------------------- HUD (own DOM inside the game's overlay)
  function buildRaceHud() {
    const st = document.createElement('style');
    st.textContent = `
#gta .rc { position: absolute; inset: 0; pointer-events: none; font-family: Impact, 'Arial Narrow Bold', Arial, sans-serif; color: #fff; }
#gta .rc .rc-info { position: absolute; left: 22px; top: 44px; font-size: 30px; line-height: 1.15; text-shadow: 0 2px 8px #000; white-space: nowrap; }
#gta .rc .rc-info small { font-size: 16px; opacity: .85; letter-spacing: 1px; }
#gta .rc .rc-board { position: absolute; right: 20px; top: 150px; font: 15px/1.6 Arial, sans-serif; text-align: right; text-shadow: 0 1px 4px #000; }
#gta .rc .rc-count { position: absolute; left: 50%; top: 30%; transform: translateX(-50%); font-size: 120px; text-shadow: 0 6px 20px #000; white-space: nowrap; }
#gta .rc .rc-end { display: none; position: absolute; left: 50%; top: 20%; transform: translateX(-50%); min-width: 340px; padding: 16px 26px; background: rgba(0,0,0,.62); border-radius: 10px; text-align: center; font: 16px/1.6 Arial, sans-serif; }
#gta .rc .rc-end h2 { margin: 0 0 6px; font: 40px Impact, Arial, sans-serif; letter-spacing: 3px; }
#gta .rc .rc-end .row { display: flex; justify-content: space-between; gap: 18px; text-align: left; }
#gta .rc .rc-hint { position: absolute; left: 50%; bottom: 20%; transform: translateX(-50%); font-size: 22px; letter-spacing: 1px; text-shadow: 0 2px 8px #000; white-space: nowrap; }
#gta .rc .rc-hint kbd { display: inline-block; background: #fff; color: #111; border-radius: 5px; padding: 0 9px; margin-right: 8px; font-family: inherit; box-shadow: 0 2px 0 #888; }
`;
    document.head.appendChild(st);
    const el = document.createElement('div'); el.className = 'rc';
    el.innerHTML = '<div class="rc-info"></div><div class="rc-board"></div><div class="rc-count"></div><div class="rc-end"></div><div class="rc-hint"></div>';
    A.hud().el.appendChild(el);
    const q = s => el.querySelector(s);
    return { el, info: q('.rc-info'), board: q('.rc-board'), count: q('.rc-count'), end: q('.rc-end'), hint: q('.rc-hint') };
  }

  // ---------------------------------------------------------------- track: a loop over the road graph, or an oval fallback
  function nodeKey(x, z) { return Math.round(x / 4) + ',' + Math.round(z / 4); }
  // a simple cycle of road nodes through the player's surroundings, 900 to 1700 m long, that goes forward and avoids U-turns
  function dfsLoop(nodes, start, fx, fz) {
    const MIN = 900, MAX = 1700;
    let budget = 9000;
    const path = [start], onPath = new Set([start.k]), lens = [0];
    const order = (n, prev) => {
      const hx = prev ? n.x - prev.x : fx, hz = prev ? n.z - prev.z : fz, hl = Math.hypot(hx, hz) || 1, c = [];
      for (const k of n.adj) {
        if (prev && k === prev.k) continue;
        const m = nodes.get(k), dx = m.x - n.x, dz = m.z - n.z, dl = Math.hypot(dx, dz) || 1;
        c.push([(dx * hx + dz * hz) / (dl * hl), m]);
      }
      c.sort((p, q) => q[0] - p[0]);
      return c.map(p => p[1]);
    };
    const frames = [{ cand: order(start, null), i: 0 }];
    while (frames.length && budget-- > 0) {
      const fr = frames[frames.length - 1];
      if (fr.i >= fr.cand.length) { frames.pop(); const popped = path.pop(); if (popped) onPath.delete(popped.k); lens.pop(); continue; }
      const cur = path[path.length - 1], nx = fr.cand[fr.i++];
      const len = lens[lens.length - 1] + Math.hypot(nx.x - cur.x, nx.z - cur.z);
      if (nx === start) { if (path.length >= 3 && len >= MIN) return path.slice(); continue; }
      if (onPath.has(nx.k) || len > MAX) continue;
      path.push(nx); onPath.add(nx.k); lens.push(len);
      frames.push({ cand: order(nx, cur), i: 0 });
    }
    return null;
  }
  function findLoop(sx, sz, fx, fz) {
    const roads = A.roads(); if (!roads || !roads.seg) return null;
    const nodes = new Map();
    const get = (x, z) => { const k = nodeKey(x, z); let n = nodes.get(k); if (!n) nodes.set(k, n = { k, x, z, adj: [] }); return n; };
    for (const s of new Set(A.nearbyRoads(roads.seg, sx, sz, 800))) {
      const a = get(s[0], s[1]), b = get(s[2], s[3]);
      if (a === b) continue;
      if (!a.adj.includes(b.k)) a.adj.push(b.k);
      if (!b.adj.includes(a.k)) b.adj.push(a.k);
    }
    const dist = n => Math.hypot(n.x - sx, n.z - sz);
    const starts = [...nodes.values()].filter(n => n.adj.length >= 2 && dist(n) < 120).sort((p, q) => dist(p) - dist(q)).slice(0, 4);
    for (const st of starts) { const path = dfsLoop(nodes, st, fx, fz); if (path) return path; }
    return null;
  }
  // polyline (closed) -> evenly spaced samples: px, pz every L/M metres, arc length L
  function buildSamples(pts) {
    const n = pts.length, cum = [0];
    let L = 0;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; L += Math.hypot(b.x - a.x, b.z - a.z); cum.push(L); }
    const M = Math.max(40, Math.round(L / 6)), ds = L / M, px = new Float64Array(M), pz = new Float64Array(M);
    let seg = 0;
    for (let k = 0; k < M; k++) {
      const d = k * ds;
      while (seg < n - 1 && cum[seg + 1] < d) seg++;
      const a = pts[seg], b = pts[(seg + 1) % n], sl = cum[seg + 1] - cum[seg] || 1, t = clamp((d - cum[seg]) / sl, 0, 1);
      px[k] = a.x + (b.x - a.x) * t; pz[k] = a.z + (b.z - a.z) * t;
    }
    return { M, L, ds, px, pz };
  }
  // every sample must stand on ground (no missing height map) and the height must not jump (walls)
  function trackOk(T) {
    let prev = null;
    for (let k = 0; k < T.M; k++) {
      const x = T.px[k], z = T.pz[k];
      if (!A.inBounds(x, z)) return false;
      const y = A.surf(x, z); if (y === null) return false;
      if (prev !== null && Math.abs(y - prev) > 2.5) return false;
      prev = y;
    }
    return true;
  }
  function ovalPts(cx, cz, fdx, fdz) {   // an ellipse: OV_A across the forward direction, OV_B along it
    const out = [], Rx = -fdz, Rz = fdx;
    for (let i = 0; i < 72; i++) {
      const t = i / 72 * Math.PI * 2, u = OV_A * Math.cos(t), v = OV_B * Math.sin(t);
      out.push({ x: cx + Rx * u + fdx * v, z: cz + Rz * u + fdz * v });
    }
    return out;
  }
  function rotateToPlayer(pts, px, pz) {   // start the lap at the point nearest the player
    let bi = 0, bd = Infinity;
    pts.forEach((p, i) => { const d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; bi = i; } });
    return pts.slice(bi).concat(pts.slice(0, bi));
  }
  function makeTrack() {
    const p = S.pos, fx = Math.sin(S.camYaw), fz = Math.cos(S.camYaw);
    let loop = null;
    try { loop = findLoop(p.x, p.z, fx, fz); } catch (e) { loop = null; }
    if (loop) {
      const T1 = buildSamples(loop.map(n => ({ x: n.x, z: n.z })));
      if (T1.L >= 800 && T1.L <= 1900 && trackOk(T1)) return T1;
    }
    for (const [dx, dz] of [[fx, fz], [-fz, fx], [-fx, -fz], [fz, -fx]]) {   // forward, then the other three directions
      const cx = p.x + dx * (OV_B + 30), cz = p.z + dz * (OV_B + 30);
      const T1 = buildSamples(rotateToPlayer(ovalPts(cx, cz, dx, dz), p.x, p.z));
      if (trackOk(T1)) return T1;
    }
    return null;
  }
  // nearest point of the track polyline: sets PJ.s (arc length) and PJ.d (distance)
  function project(T, x, z) {
    let best = Infinity, bs = 0;
    const px = T.px, pz = T.pz, M = T.M;
    for (let k = 0; k < M; k++) {
      const k1 = k + 1 === M ? 0 : k + 1, ax = px[k], az = pz[k], ex = px[k1] - ax, ez = pz[k1] - az;
      const l2 = ex * ex + ez * ez || 1;
      let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + ex * t - x, qz = az + ez * t - z, d2 = qx * qx + qz * qz;
      if (d2 < best) { best = d2; bs = (k + t) * T.ds; }
    }
    if (bs >= T.L) bs -= T.L;
    PJ.s = bs; PJ.d = Math.sqrt(best);
  }
  // the track point and unit direction at arc length s: sets PT
  function pointAt(T, s) {
    let u = s % T.L; if (u < 0) u += T.L;
    const f = u / T.ds, i = Math.floor(f), t = f - i, a = i % T.M, b = (a + 1) % T.M;
    const dx = T.px[b] - T.px[a], dz = T.pz[b] - T.pz[a], l = Math.hypot(dx, dz) || 1;
    PT.x = T.px[a] + dx * t; PT.z = T.pz[a] + dz * t; PT.tx = dx / l; PT.tz = dz / l;
  }

  // ---------------------------------------------------------------- race state
  function setNext(i) {
    const R = RC;
    if (!R || !R.ring || i === R.next) return;
    if (R.next >= 0) { const old = R.cp[R.next]; R.ring.setColorAt(R.next, colBase); R.ring.setMatrixAt(R.next, mTmp.compose(old.pos, old.q, unitV)); }
    R.ring.setColorAt(i, colNext);
    R.ring.instanceColor.needsUpdate = true; R.ring.instanceMatrix.needsUpdate = true;
    R.next = i;
  }
  function cleanupRace() {
    const R = RC; RC = null;
    if (hudR) { hudR.end.style.display = 'none'; hudR.count.textContent = ''; hudR.info.innerHTML = ''; hudR.board.innerHTML = ''; }
    if (!R) return;
    for (const r of R.racers) if (!r.isPlayer && cars.indexOf(r.c) >= 0) A.removeCar(r.c);
    if (R.ring) {
      const g = A.group(); if (g) g.remove(R.ring);
      R.ring.geometry.dispose(); R.ring.material.dispose();
    }
  }
  function addRacer(R, i, isPlayer, playerCar) {
    const T = R.T, off = GRID_BACK + 7 * i, lat = GRID_LAT[i];
    pointAt(T, T.L - off);
    const tx = PT.tx, tz = PT.tz, gx = PT.x - tz * lat, gz = PT.z + tx * lat, th = Math.atan2(tx, tz);
    let c;
    if (isPlayer) {
      c = playerCar;
      c.x = gx; c.z = gz; c.th = th; c.vx = c.vz = 0; c.fs = 0; c.lat = 0; c.y = A.surf(gx, gz) ?? c.y;
    } else {
      c = A.spawnCar(gx, gz, th, 4, AI_COLORS[i - 1]);
      c.driver = 'ai';
    }
    project(T, gx, gz);
    R.racers.push({ isPlayer, c, name: isPlayer ? 'YOU' : AI_NAMES[i - 1], A: -off, sPrev: PJ.s, s: PJ.s, dist: 0, v: 0,
      top: isPlayer ? c.T.top : 23 + A.rnd() * 3, done: false, finishT: 0, marks: [], zeroT: 0, lapK: -1, cpJ: null, stuck: 0, rev: 0, rank: i + 1 });
  }
  function buildRing(R) {
    const T = R.T, dl = T.L / NCP;
    const geo = new THREE.RingGeometry(RING_IN, RING_OUT, 40);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const ring = new THREE.InstancedMesh(geo, mat, NCP);
    ring.frustumCulled = false; ring.name = 'race-rings';
    for (let i = 0; i < NCP; i++) {
      pointAt(T, i * dl);
      const pos = new V3(PT.x, (A.surf(PT.x, PT.z) ?? S.pos.y) + RING_Y, PT.z);
      const q = new THREE.Quaternion().setFromUnitVectors(UPZ, vTmp.set(PT.tx, 0, PT.tz).normalize());   // the ring stands across the road
      R.cp.push({ pos, q });
      ring.setMatrixAt(i, mTmp.compose(pos, q, unitV));
      ring.setColorAt(i, colBase);
    }
    ring.instanceMatrix.needsUpdate = true; ring.instanceColor.needsUpdate = true;
    const g = A.group(); if (g) g.add(ring);
    R.ring = ring;
  }
  function startRace() {
    const c = S.car;
    if (!c || c.T.name !== 'kart' || S.dead) { A.toast('DRIVE A GO-KART TO RACE (C)', 2200); return; }
    cleanupRace();
    let T = null;
    try { T = makeTrack(); } catch (e) { console.warn('race: track failed', e); T = null; }
    if (!T) { A.toast('NO CLEAR TRACK HERE, TRY ANOTHER SPOT', 2600); return; }
    RC = { phase: 'countdown', t: 0, clock: 0, T, racers: [], ring: null, cp: [], next: -1, hudT: 0, endT: 0, lastCount: '', countDone: false,
      newBest: false, warnT: 0, leadA: 0 };
    addRacer(RC, 0, true, c);
    for (let i = 1; i <= 3; i++) addRacer(RC, i, false, null);
    buildRing(RC); setNext(0);
    S.pos.set(c.x, c.y, c.z); S.camYaw = c.th; S.camPitch = -0.17; S.camSnap = true; S.mouseIdle = 0;
    hudR.end.style.display = 'none';
    A.toast('RACE: 3 LAPS', 1600);
  }
  function onLap(R, r) {
    const k = r.marks.length, lapMs = r.marks[k - 1] - (k > 1 ? r.marks[k - 2] : r.zeroT);
    if (!bestMs || lapMs < bestMs) { bestMs = lapMs; saveBest(lapMs); R.newBest = true; A.toast('NEW BEST LAP ' + fmt(lapMs), 2200); }
    else if (k < LAPS) A.toast('LAP ' + k + '  ' + fmt(lapMs), 1800);
  }
  function rankRacers(R) {
    const order = R.racers.slice().sort((a, b) => {
      if (a.done !== b.done) return a.done ? -1 : 1;
      return a.done ? a.finishT - b.finishT : b.A - a.A;
    });
    order.forEach((r, i) => { r.rank = i + 1; });
  }
  const totalMs = r => (r.done ? r.marks[LAPS - 1] - r.zeroT : -1);
  function showEnd(R) {
    rankRacers(R);
    const pl = R.racers[0], end = hudR.end;
    let html;
    if (R.phase === 'finished') {
      html = `<h2>FINISHED</h2><div>${ordinal(pl.rank)} PLACE</div><div>Total ${fmt(totalMs(pl))}</div><div style="opacity:.8">Waiting for the others...</div>`;
    } else {
      const rows = R.racers.slice().sort((a, b) => a.rank - b.rank).map(r => `<div class="row"><span>${r.rank}. ${r.name}</span><span>${r.done ? fmt(totalMs(r)) : 'DNF'}</span></div>`).join('');
      const laps = [0, 1, 2].map(k => (pl.marks.length > k ? `<div class="row"><span>Lap ${k + 1}</span><span>${fmt(pl.marks[k] - (k ? pl.marks[k - 1] : pl.zeroT))}</span></div>` : '')).join('');
      html = `<h2>${pl.done ? ordinal(pl.rank) + ' PLACE' : 'RACE OVER'}</h2>${laps}${rows}<div style="margin-top:8px">Best lap ${bestMs ? fmt(bestMs) : '--:--.--'}${R.newBest ? ' (new!)' : ''}</div>`;
    }
    end.innerHTML = html; end.style.display = '';
  }
  // the AI kart: steer towards a point ahead on the track, speed with rubber-banding and corners, back out of walls
  function aiDrive(R, r, dt) {
    const c = r.c;
    if (R.phase === 'countdown') { c.vx = c.vz = 0; return; }
    const stop = r.done || R.phase === 'over';
    pointAt(R.T, r.s + 9 + clamp(r.v, 0, 30) * 0.45);
    const diff = wrapA(Math.atan2(PT.x - c.x, PT.z - c.z) - c.th);
    c.th += clamp(diff, -2.6 * dt, 2.6 * dt);
    const gap = R.leadA - r.A, rubber = clamp(1 + 0.1 * gap / 60, 0.9, 1.1), corner = clamp(1 - Math.abs(diff) * 0.8, 0.4, 1);
    let target = stop ? 0 : r.top * rubber * corner;
    if (r.rev > 0) { r.rev -= dt; target = stop ? 0 : -5; }
    else if (!stop && r.v > 3 && Math.abs(c.fs) < 1) { r.stuck += dt; if (r.stuck > 1.5) { r.rev = 1.2; r.stuck = 0; } }
    else r.stuck = 0;
    r.v += clamp(target - r.v, -14 * dt, 7 * dt);
    const sg = r.v > 0.01 ? 1 : r.v < -0.01 ? -1 : 0;
    const pre = sg ? r.v + sg * (20 * dt + 3 * dt * (0.9 + 0.004 * r.v * r.v)) : 0;   // the car loop brakes and drags by this much
    c.vx = Math.sin(c.th) * pre; c.vz = Math.cos(c.th) * pre;
  }
  function updateHud(R) {
    const pl = R.racers[0], lap = clamp(pl.lapK + 1, 1, LAPS), t = pl.done ? pl.finishT : R.clock;
    rankRacers(R);
    hudR.info.innerHTML = `LAP ${lap}<small> / ${LAPS}</small><br>${fmt(R.phase === 'countdown' ? 0 : t)}<br>POS ${pl.rank}<small> / ${R.racers.length}</small>` +
      `<br><span style="font-size:15px;opacity:.85;letter-spacing:1px">BEST LAP ${bestMs ? fmt(bestMs) : '--:--.--'}</span>`;
    hudR.board.innerHTML = R.racers.slice().sort((a, b) => a.rank - b.rank).map(r => `${r.rank} ${r.name}`).join('<br>');
    hudR.hint.innerHTML = R.phase === 'over' ? kbd('R', 'RACE AGAIN') : kbd('R', 'RESTART RACE');
    if (R.phase === 'finished') showEnd(R);   // the standings stay up to date while the others finish (5 Hz)
  }
  function raceFrame(dt) {
    const R = RC, pl = R.racers[0];
    const inKart = S.car === pl.c && S.car.T.name === 'kart' && !S.dead;
    if (!inKart) { if (R.phase !== 'over') A.toast('RACE ABANDONED', 1800); cleanupRace(); return; }
    if (R.phase === 'countdown') {
      R.t += dt;
      for (const k of MOVE_KEYS) K.delete(k);
      for (const r of R.racers) { r.c.vx = r.c.vz = 0; }
      const n = R.t < 1 ? '3' : R.t < 2 ? '2' : R.t < 3 ? '1' : 'GO!';
      if (n !== R.lastCount) { R.lastCount = n; hudR.count.textContent = n; A.toneHit({ f0: n === 'GO!' ? 990 : 660, dur: n === 'GO!' ? 0.45 : 0.14, vol: 0.18, type: 'triangle' }); }
      if (R.t >= 3) { R.phase = 'running'; R.clock = 0; }
      if (R.phase === 'countdown') { R.hudT -= dt; if (R.hudT <= 0) { R.hudT = 0.2; updateHud(R); } return; }
    }
    R.clock += dt;
    if (R.clock > 0.9 && R.countDone !== true) { R.countDone = true; hudR.count.textContent = ''; }
    // 1) where every racer is on the track; progress only counts while the player is on the track
    const L = R.T.L;
    R.leadA = -1e9;
    for (const r of R.racers) {
      project(R.T, r.c.x, r.c.z);
      let dd = PJ.s - r.sPrev;
      if (dd > L / 2) dd -= L; else if (dd < -L / 2) dd += L;
      r.sPrev = PJ.s; r.s = PJ.s; r.dist = PJ.d;
      if (!r.isPlayer || PJ.d < 40) r.A += dd;
      else { R.warnT -= dt; if (R.warnT <= 0) { R.warnT = 3; A.toast('BACK ON THE TRACK', 1500); } }
      if (r.A > R.leadA) R.leadA = r.A;
    }
    // 2) AI drivers
    for (const r of R.racers) if (!r.isPlayer) aiDrive(R, r, dt);
    // 3) laps, checkpoints and finish
    const dl = L / NCP;
    for (const r of R.racers) {
      const lk = Math.floor(r.A / L);
      while (r.lapK < lk) {
        r.lapK++;
        if (r.lapK === 0) r.zeroT = R.clock;
        else {
          r.marks.push(R.clock);
          if (r.isPlayer) onLap(R, r);
          if (r.marks.length === LAPS) { r.done = true; r.finishT = R.clock; }
        }
      }
      const cj = Math.floor(r.A / dl);
      if (r.cpJ === null) r.cpJ = cj;
      else if (cj !== r.cpJ) { if (r.isPlayer && cj > r.cpJ) A.SFX.ding(); r.cpJ = cj; }
    }
    setNext(((pl.cpJ + 1) % NCP + NCP) % NCP);
    // pulse the next checkpoint ring
    if (R.next >= 0 && R.ring) { const cp = R.cp[R.next], p = 1 + 0.07 * Math.sin(R.clock * 7); R.ring.setMatrixAt(R.next, mTmp.compose(cp.pos, cp.q, pulseV.set(p, p, p))); R.ring.instanceMatrix.needsUpdate = true; }
    if (R.phase === 'running' && pl.done) { R.phase = 'finished'; R.endT = R.clock; A.SFX.ding(); showEnd(R); }
    if (R.phase === 'finished' && (R.racers.every(r => r.done) || R.clock > R.endT + 35)) { R.phase = 'over'; showEnd(R); }
    // 4) HUD
    R.hudT -= dt;
    if (R.hudT <= 0) { R.hudT = 0.2; updateHud(R); }
  }
  function keyR() { startRace(); }
  function raceUpdate(dt) {
    const down = K.has('KeyR');
    if (down && !rHeld) keyR();   // once per press, not on key repeat
    rHeld = down;
    if (RC) { raceFrame(dt); return; }
    idleT -= dt;
    if (idleT <= 0 && hudR) {
      idleT = 0.25;
      const h = S.car && S.car.T.name === 'kart' && !S.dead ? kbd('R', 'GO-KART RACE') : '';
      if (h !== idleHint) { idleHint = h; hudR.hint.innerHTML = h; }
    }
  }

  GX.on('enter', () => { try { if (!hudR) hudR = buildRaceHud(); } catch (e) { console.warn('race: hud failed', e); } });
  GX.on('leave', () => { try { cleanupRace(); idleHint = ''; } catch (e) { /* ignore */ } });
  GX.on('update', dt => {
    if (!hudR) return;
    try { raceUpdate(dt); } catch (e) { if (!warned) { warned = true; console.warn('race: update failed', e); } }
  });
})();
