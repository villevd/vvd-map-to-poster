// ---------------------------------------------------------------- Ctrl+G game: pedestrians on the pavements (easter egg)
// Up to 60 people walk along the road edges around the player, 4-6 m from the centre line, between the road samples
// (GX.api.roads().spawn), turning at the ends. Each person is six parts (torso, head, two legs, two arms) drawn as
// InstancedMesh, one matrix per part per person, so the whole crowd is six draw calls and there is no Group per person.
// They stop at walls (a jump in surf()), step aside for the player on foot, run from cars doing over 6 m/s that are
// coming their way, and fall over when such a car hits them, then get up or fade out. Nothing here edits 16_game.js.
(() => {
  if (EMBED || !GX.api) return;
  const api = GX.api, S = api.S, cars = api.cars;
  const TAU = Math.PI * 2, HALF_PI = Math.PI / 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const wrapA = a => a - TAU * Math.round(a / TAU);
  const damp = (k, dt) => 1 - Math.exp(-k * dt);
  const rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)];
  const MAXP = 60;                                   // slots: one per person at most

  const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, Co = THREE.Color;
  const AX = { x: new V(1, 0, 0), y: new V(0, 1, 0), z: new V(0, 0, 1) };
  const ONE = new V(1, 1, 1), P = new V(), SC = new V(), ROOT = new M(), PM = new M(), TM = new M(), ZERO = new M().makeScale(0, 0, 0);
  const Q1 = new Q(), Q2 = new Q(), Q3 = new Q();
  const WHITE = new Co(0xffffff);
  const PAL = {
    shirt: [0x2d4a7a, 0xb03a2e, 0xe0c040, 0x3c8c5a, 0x6b3fa0, 0xdedede, 0x2b2b2b, 0xd88a3a, 0x4aa3c2].map(h => new Co(h)),
    pants: [0x2b3140, 0x3a3a3a, 0x5a4a36, 0x1e2a44, 0x6b6e74].map(h => new Co(h)),
    skin: [0xd9a584, 0xb97f5b, 0x8d5a3c, 0xf0c9a8, 0x6e4530].map(h => new Co(h)),
  };
  // body parts in person space (feet at y = 0, facing +z). Legs and arms swing around their pivots.
  const geo = {
    torso: new THREE.BoxGeometry(0.42, 0.62, 0.24).translate(0, 1.16, 0),
    head: new THREE.SphereGeometry(0.13, 10, 8).translate(0, 1.63, 0),
    leg: new THREE.BoxGeometry(0.15, 0.85, 0.16).translate(0, -0.425, 0),
    arm: new THREE.BoxGeometry(0.1, 0.6, 0.1).translate(0, -0.3, 0),
  };
  const PART = [
    { key: 'torso', g: geo.torso, pal: 'shirt', at: null, sw: 0 },
    { key: 'head', g: geo.head, pal: 'skin', at: null, sw: 0 },
    { key: 'legL', g: geo.leg, pal: 'pants', at: [0.11, 0.85, 0], sw: 1 },
    { key: 'legR', g: geo.leg, pal: 'pants', at: [-0.11, 0.85, 0], sw: -1 },
    { key: 'armL', g: geo.arm, pal: 'shirt', at: [0.27, 1.45, 0], sw: -0.8 },
    { key: 'armR', g: geo.arm, pal: 'shirt', at: [-0.27, 1.45, 0], sw: 0.8 },
  ];

  let meshes = null, group = null, colorDirty = false;
  const peds = [], freeSlots = [], fast = [];
  let pool = [], poolT = 0, spawnT = 0, thudT = 0;
  for (let i = MAXP - 1; i >= 0; i--) freeSlots.push(i);

  function initMeshes() {
    meshes = PART.map(p => {
      const m = new THREE.InstancedMesh(p.g, new THREE.MeshLambertMaterial({ color: 0xffffff }), MAXP);
      m.frustumCulled = false; m.name = 'peds-' + p.key; m.visible = false;
      for (let i = 0; i < MAXP; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, WHITE); }   // setColorAt creates instanceColor
      return m;
    });
  }

  // how many people we want: none on potato, fewer when the viewer is culling hard
  function wantCount() {
    if (PERF.potato) return 0;
    return Math.round(MAXP * (1 - clamp(PERF.aggr || 0, 0, 1) * 0.7));
  }
  // road samples near the player (refreshed now and then) for spawning
  function buildPool() {
    const R = api.roads(); pool = R ? api.nearbyRoads(R.spawn, S.pos.x, S.pos.z, 200) : [];
  }
  const candBuf = [];
  // pick the next target on the pavement: a road sample ahead (or behind when turning round), offset to the person's side
  function pickTarget(p, back) {
    const R = api.roads(), hx = Math.sin(p.yaw), hz = Math.cos(p.yaw);
    if (R) {
      const all = api.nearbyRoads(R.spawn, p.x, p.z, 60); candBuf.length = 0;
      for (const q of all) {
        const dx = q[0] - p.x, dz = q[1] - p.z, d = Math.hypot(dx, dz), ahead = dx * hx + dz * hz > 0;
        if (d < 5 || d > 55 || ahead === !!back) continue;
        if (!api.inBounds(q[0], q[1]) || !api.tileReady(q[0], q[1])) continue;
        candBuf.push(q);
      }
      if (candBuf.length) {
        const q = candBuf[Math.floor(rnd() * candBuf.length)], nx = Math.cos(q[2]), nz = -Math.sin(q[2]);   // right-hand normal of the road
        p.tx = q[0] + nx * p.side * p.off; p.tz = q[1] + nz * p.side * p.off;
        return true;
      }
    }
    p.tx = p.x - hx * 10; p.tz = p.z - hz * 10;   // nothing to aim for: walk back a little
    return false;
  }
  function colourSlot(slot) {
    const sh = pick(PAL.shirt), pa = pick(PAL.pants), sk = pick(PAL.skin);
    for (const part of PART) {
      const k = PART.indexOf(part), c = part.pal === 'shirt' ? sh : part.pal === 'pants' ? pa : sk;
      meshes[k].setColorAt(slot, c);
    }
    colorDirty = true;
  }
  function addPed(x, z, y, side, off, th) {
    const slot = freeSlots.pop(); colourSlot(slot);
    const p = {
      slot, x, y, z, yaw: th + (rnd() < 0.5 ? 0 : Math.PI), tx: x, tz: z, v: 1.2 + rnd() * 0.4, ph: rnd() * TAU,
      state: 'walk', ft: 0, lieT: 0, tilt: 0, tsg: 1, scale: 1, side, off, fleeT: 0, fx: 0, fz: 0, fdx: 0, fdz: 0, bad: 0, blockT: 0,
    };
    pickTarget(p, false); peds.push(p);
    return p;
  }
  // a new person on a road edge in the ring 25-185 m away, standing on the same height as the road beside it
  function trySpawn() {
    const want = wantCount();
    if (!meshes || !pool.length) return;
    let n = 0;
    for (let tries = 0; tries < 12 && n < 3 && peds.length < want && freeSlots.length; tries++) {
      const q = pick(pool), dx = q[0] - S.pos.x, dz = q[1] - S.pos.z, d = Math.hypot(dx, dz);
      if (d < 25 || d > 185 || !api.inBounds(q[0], q[1]) || !api.tileReady(q[0], q[1])) continue;
      const side = rnd() < 0.5 ? -1 : 1, off = 4 + rnd() * 2, nx = Math.cos(q[2]), nz = -Math.sin(q[2]);
      const x = q[0] + nx * side * off, z = q[1] + nz * side * off;
      const sg = api.surf(x, z), sq = api.surf(q[0], q[1]);
      if (sg === null || sq === null || Math.abs(sg - sq) > 0.3) continue;
      if (peds.some(p => Math.hypot(p.x - x, p.z - z) < 3)) continue;
      if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 6)) continue;
      addPed(x, z, sg, side, off, q[2]); n++;
    }
  }
  function release(p) {
    if (meshes) for (let k = 0; k < meshes.length; k++) meshes[k].setMatrixAt(p.slot, ZERO);
    freeSlots.push(p.slot);
  }
  function clearAll() {
    if (meshes) for (const p of peds) release(p);
    peds.length = 0; freeSlots.length = 0;
    for (let i = MAXP - 1; i >= 0; i--) freeSlots.push(i);
  }

  // a fast car (over 6 m/s) that runs over a person knocks them down; one coming their way makes them step off its path
  function startFall(p, ux, uz) {
    p.state = 'fall'; p.ft = 0; p.fdx = ux; p.fdz = uz; p.fleeT = 0;
    p.tsg = (-ux * Math.cos(p.yaw) + uz * Math.sin(p.yaw)) >= 0 ? 1 : -1;   // lean the way the car pushes
    p.lieT = 2.5 + rnd() * 2;
    if (thudT <= 0 && Math.hypot(p.x - S.pos.x, p.z - S.pos.z) < 90) {
      thudT = 0.15;
      api.toneHit({ f0: 130, f1: 45, dur: 0.28, vol: 0.32, lp: 700 });
      api.noiseHit({ dur: 0.16, f0: 900, f1: 180, vol: 0.22, att: 0.003 });
    }
  }
  function checkCars(p) {
    for (const c of fast) {
      const sp = Math.hypot(c.vx, c.vz), ux = c.vx / sp, uz = c.vz / sp, rx = p.x - c.x, rz = p.z - c.z;
      const sn = Math.sin(c.th), cs = Math.cos(c.th);
      const along = rx * sn + rz * cs, lat = -rx * cs + rz * sn;   // in the car's own frame
      if (Math.abs(along) < c.T.L / 2 + 0.3 && Math.abs(lat) < c.T.W / 2 + 0.3) { startFall(p, ux, uz); return; }
      const ahead = rx * ux + rz * uz, side = -rx * uz + rz * ux;  // relative to the car's travel direction
      if (ahead > 0 && ahead < sp * 3 && Math.abs(side) < 4.5 && Math.hypot(rx, rz) < 40) {
        const s = side >= 0 ? 1 : -1;
        p.fx = -uz * s; p.fz = ux * s; p.fleeT = Math.max(p.fleeT, 1.0);   // run off to the side of the path
      }
    }
  }
  // one walking step; false when the person should be removed
  function walk(p, dt) {
    let dx, dz, sp;
    if (p.fleeT > 0) { p.fleeT -= dt; dx = p.fx; dz = p.fz; sp = 4.2; }
    else {
      dx = p.tx - p.x; dz = p.tz - p.z;
      if (Math.hypot(dx, dz) < 1.2) { pickTarget(p, false); dx = p.tx - p.x; dz = p.tz - p.z; }
      sp = p.v;
    }
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    p.yaw += wrapA(Math.atan2(dx, dz) - p.yaw) * damp(7, dt);
    const hx = Math.sin(p.yaw), hz = Math.cos(p.yaw), step = sp * dt;
    if (p.blockT > 0) p.blockT -= dt;
    // a wall is a jump in the height map just ahead (or no height map at all yet): stop and turn round
    const s = api.surf(p.x + hx * (step + 0.6), p.z + hz * (step + 0.6));
    if (s === null || s - p.y > 0.45 || p.y - s > 1.2) {
      if (++p.bad > 120) return false;
      if (!(p.blockT > 0)) { p.fleeT = 0; pickTarget(p, true); p.blockT = 1.2; }
      return true;
    }
    p.bad = 0;
    p.x += hx * step; p.z += hz * step;
    const g = api.surf(p.x, p.z); if (g !== null) p.y = lerp(p.y, g, damp(12, dt));
    p.ph += dt * sp * 3.1;
    return true;
  }
  function stepPed(p, dt) {
    const dx0 = p.x - S.pos.x, dz0 = p.z - S.pos.z, d = Math.hypot(dx0, dz0);
    if (d > 205) return false;
    if (p.state === 'walk') {
      if (S.mode === 'foot' && d < 2.4 && d > 1e-3) { p.fx = dx0 / d; p.fz = dz0 / d; p.fleeT = Math.max(p.fleeT, 0.7); }   // step aside for the player on foot
      if (fast.length) checkCars(p);
    }
    if (p.state === 'walk') return walk(p, dt);
    if (p.state === 'fall') {
      p.ft += dt; const k = Math.min(1, p.ft / 0.35), e = k * k * (3 - 2 * k);
      p.tilt = e * HALF_PI;
      const drift = 1.2 * (1 - k) * dt; p.x += p.fdx * drift; p.z += p.fdz * drift;
      const g = api.surf(p.x, p.z); if (g !== null) p.y = g;
      if (k >= 1) { p.state = 'lie'; p.ft = 0; }
    } else if (p.state === 'lie') {
      p.ft += dt; p.tilt = HALF_PI;
      const g = api.surf(p.x, p.z); if (g !== null) p.y = g;
      if (p.ft > p.lieT) { p.state = rnd() < 0.5 ? 'up' : 'gone'; p.ft = 0; }
    } else if (p.state === 'up') {
      p.ft += dt; const k = Math.min(1, p.ft / 1.0), e = k * k * (3 - 2 * k);
      p.tilt = (1 - e) * HALF_PI;
      if (k >= 1) { p.state = 'walk'; p.tilt = 0; p.ft = 0; p.fleeT = 0; pickTarget(p, false); }
    } else if (p.state === 'gone') {
      p.ft += dt; p.scale = Math.max(0, 1 - p.ft / 0.6);
      if (p.scale <= 0) return false;
    }
    return true;
  }
  // person -> instance matrices: root (position, yaw, tilt, shrink) times the part's own swing
  function writePed(p) {
    const moving = p.state === 'walk', amp = moving ? (p.fleeT > 0 ? 0.75 : 0.5) : 0, sw = moving ? Math.sin(p.ph) * amp : 0;
    const bob = moving ? Math.abs(Math.sin(p.ph)) * 0.035 : 0, lift = Math.sin(p.tilt) * 0.12;
    Q1.setFromAxisAngle(AX.y, p.yaw); Q2.setFromAxisAngle(AX.z, p.tilt * p.tsg); Q1.multiply(Q2);
    SC.setScalar(p.scale); ROOT.compose(P.set(p.x, p.y + bob + lift, p.z), Q1, SC);
    for (let k = 0; k < PART.length; k++) {
      const part = PART[k];
      if (!part.at) { meshes[k].setMatrixAt(p.slot, ROOT); continue; }
      Q3.setFromAxisAngle(AX.x, sw * part.sw);
      PM.compose(P.set(part.at[0], part.at[1], part.at[2]), Q3, ONE);
      TM.multiplyMatrices(ROOT, PM); meshes[k].setMatrixAt(p.slot, TM);
    }
  }

  function onUpdate(dt) {
    if (!meshes || !group || !S) return;
    dt = Math.min(dt, 0.05);
    poolT -= dt; if (poolT <= 0) { poolT = 1.5; buildPool(); }
    spawnT -= dt; if (spawnT <= 0) { spawnT = 0.25; trySpawn(); }
    thudT -= dt;
    fast.length = 0;
    for (const c of cars) if (Math.hypot(c.vx, c.vz) > 6) fast.push(c);
    for (let i = peds.length - 1; i >= 0; i--) {
      const p = peds[i];
      if (!stepPed(p, dt)) { release(p); peds.splice(i, 1); continue; }
      writePed(p);
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    if (colorDirty) { for (const m of meshes) if (m.instanceColor) m.instanceColor.needsUpdate = true; colorDirty = false; }
  }
  function onEnter() {
    try {
      const g = api.group(); if (!g) return;
      if (!meshes) initMeshes();
      group = g;
      for (const m of meshes) {
        m.castShadow = !PERF.potato && PERF.gfx < 0.5; m.receiveShadow = false;
        if (m.parent !== g) g.add(m);
        m.visible = true;
      }
      clearAll(); colorDirty = true; poolT = 0; spawnT = 0; thudT = 0;
    } catch (e) { console.warn('pedestrians failed to start', e); }
  }
  function onLeave() {
    try {
      clearAll();
      if (meshes) for (const m of meshes) { m.visible = false; if (group && m.parent === group) group.remove(m); }
    } catch (e) { console.warn('pedestrians failed to stop', e); }
  }
  GX.on('enter', onEnter);
  GX.on('leave', onLeave);
  GX.on('update', onUpdate);
})();
