// ---------------------------------------------------------------- game: how the car feels
// Runs from the game's update hook, after its own physics and placeCar, and only adds visual offsets: the body sways on
// springs (dive under braking, squat under throttle, roll in corners), brake and head lights come on, a damaged car
// smokes and burns and the engine dies at 0 (the car coasts to a crawl), hard braking leaves smoke at the rear wheels, and
// at speed the chase camera pulls back a little and shakes. placeCar resets the car groups every frame, so nothing piles
// up; on leave the smoke is hidden and the camera is left to the game's own restore.
(() => {
  if (typeof GX === 'undefined') return;
  const POOL_N = 72;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dmp = (k, dt) => 1 - Math.exp(-k * dt);
  const V = new THREE.Vector3();
  let pool = null, pi = 0, glow = null, brakeMat = null, headMat = null, warned = false;

  // one soft round sprite texture, shared by the smoke puffs and the lamps
  function build() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    glow = new THREE.CanvasTexture(c);
    brakeMat = new THREE.SpriteMaterial({ map: glow, color: 0xff2a1a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    headMat = new THREE.SpriteMaterial({ map: glow, color: 0xfff0c0, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    pool = [];
    for (let i = 0; i < POOL_N; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x6a6a6a, transparent: true, opacity: 0, depthWrite: false, fog: false }));
      s.visible = false; s.userData = { life: 0, max: 1, vx: 0, vy: 0, vz: 0, sz: 1, op: 0.5, kind: 0 };
      GX.api.group().add(s); pool.push(s);
    }
  }
  function newFeel() {
    return {
      init: false, pvx: 0, pvz: 0, prevSp: 0, ax: 0, ay: 0,           // motion, in the car's own frame
      dp: 0, pv: 0, dr: 0, rv: 0, db: 0, bv: 0, air: false,           // suspension offsets and their velocities
      hp: 100, hs: false, inCar: false, deadT: false,                   // damage
      brakeOn: null, headOn: null, lamps: null,                         // lamps (null = not decided yet)
      smokeT: 0, fireT: 0, skidT: 0,
    };
  }
  // a puff from the pool: the oldest one is taken when all are in use
  function puff(x, y, z, vx, vy, vz, life, sz, kind) {
    const s = pool[pi]; pi = (pi + 1) % POOL_N; const u = s.userData;
    s.visible = true; s.position.set(x, y, z);
    u.life = u.max = life; u.vx = vx; u.vy = vy; u.vz = vz; u.sz = sz; u.kind = kind;
    u.op = kind === 1 ? 0.9 : kind === 2 ? 0.35 : 0.55;
    s.material.color.setHex(kind === 1 ? 0xffa040 : kind === 2 ? 0xd6d6d6 : 0x6a6a6a);
  }
  function updPool(dt) {
    const dr = Math.exp(-1.2 * dt);
    for (let i = 0; i < POOL_N; i++) {
      const s = pool[i], u = s.userData; if (u.life <= 0) continue;
      u.life -= dt; if (u.life <= 0) { s.visible = false; continue; }
      const k = 1 - u.life / u.max;
      u.vx *= dr; u.vz *= dr; u.vy *= dr;
      s.position.x += u.vx * dt; s.position.y += u.vy * dt; s.position.z += u.vz * dt;
      s.scale.setScalar(u.kind === 1 ? u.sz * (1.2 - 0.7 * k) : u.sz * (1 + k * 2.6));
      s.material.opacity = u.op * (1 - k) * (k < 0.08 ? k / 0.08 : 1);
    }
  }
  // the car's lamps: its own setBrake / setLights when the model has them, otherwise glow sprites on the car group
  function makeLamps(c) {
    const T = c.T, out = { brake: [], head: [] };
    const mk = (mat, x, z, s) => { const sp = new THREE.Sprite(mat); sp.position.set(x, 0.85, z); sp.scale.setScalar(s); sp.visible = false; c.grp.add(sp); return sp; };
    for (const sx of [-1, 1]) { out.brake.push(mk(brakeMat, sx * T.W * 0.36, -T.L / 2 - 0.12, 0.9)); out.head.push(mk(headMat, sx * T.W * 0.33, T.L / 2 + 0.1, 1.1)); }
    return out;
  }
  function lamp(c, f, which, on) {
    const ud = c.grp.userData, fn = which === 'brake' ? 'setBrake' : 'setLights';
    if (typeof ud[fn] === 'function') { try { ud[fn](on); } catch (e) { /* a model's own lamp hook may not take this */ } return; }
    if (!f.lamps) f.lamps = makeLamps(c);
    for (const s of f.lamps[which]) s.visible = on;
  }
  // impact from the crash flag the physics already sets; the damage is the speed the car lost in that frame
  function impact(c, f, sp) {
    if (c.hitT > 0.33) {
      if (!f.hs) { f.hs = true; const dv = f.prevSp - sp; if (dv > 3) f.hp = Math.max(0, f.hp - (dv - 3) * 2.4); }
    } else f.hs = false;
  }
  // smoke from the bonnet (grey below 40 %, fire below 15 %)
  function bonnetPuff(c, kind) {
    const sn = Math.sin(c.th), cs = Math.cos(c.th), lz = c.T.L * 0.3, lx = (Math.random() - 0.5) * 0.7;
    puff(c.x + sn * lz - cs * lx, c.y + 1.0, c.z + cs * lz + sn * lx, c.vx * 0.3 + (Math.random() - 0.5) * 0.6, kind === 1 ? 2.2 : 1.1 + Math.random() * 0.5, c.vz * 0.3 + (Math.random() - 0.5) * 0.6,
      kind === 1 ? 0.5 : 1.4 + Math.random() * 0.5, kind === 1 ? 0.45 : 0.7 + Math.random() * 0.3, kind);
  }
  // skid smoke from the two rear wheels, same wheel positions as the tyre marks
  function rearPuffs(c) {
    const sn = Math.sin(c.th), cs = Math.cos(c.th), a = -c.T.L * 0.32, hw = c.T.W * 0.4;
    for (const b of [hw, -hw]) {
      puff(c.x + sn * a - cs * b, c.y + 0.15, c.z + cs * a + sn * b, c.vx * 0.1 + (Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.4, c.vz * 0.1 + (Math.random() - 0.5) * 0.8, 0.9, 0.5, 2);
    }
  }

  function carFrame(c, dt, isMe, S, night) {
    const f = c.feel || (c.feel = newFeel());
    const sn = Math.sin(c.th), cs = Math.cos(c.th), fs = c.fs || 0, sp = Math.hypot(c.vx, c.vz);
    if (!f.init) { f.init = true; f.pvx = c.vx; f.pvz = c.vz; f.prevSp = sp; f.air = !!c.air; }
    // acceleration of the car, split into forward (ax) and right (ay) parts, smoothed
    const wx = clamp((c.vx - f.pvx) / dt, -40, 40), wz = clamp((c.vz - f.pvz) / dt, -40, 40);
    f.pvx = c.vx; f.pvz = c.vz;
    f.ax += (wx * sn + wz * cs - f.ax) * dmp(12, dt);
    f.ay += (-wx * cs + wz * sn - f.ay) * dmp(12, dt);
    // a new car starts repaired and with its springs at rest
    if (isMe && !f.inCar) { f.hp = 100; f.dp = f.pv = f.dr = f.rv = f.db = f.bv = 0; }
    f.inCar = isMe;
    impact(c, f, sp);

    // brake lights: braking, reversing, or the S key
    const keyBrake = isMe && (GX.api.K.has('KeyS') || GX.api.K.has('ArrowDown'));
    const brake = keyBrake || (fs > 0.5 && f.ax < -2.5) || (fs < -0.5 && f.ax > 2.5);
    if (brake !== f.brakeOn) { f.brakeOn = brake; lamp(c, f, 'brake', brake); }
    const head = night > 0.3;
    if (head !== f.headOn) { f.headOn = head; lamp(c, f, 'head', head); }

    // engine: smoke, fire and a dead engine
    const near = Math.abs(c.x - S.pos.x) + Math.abs(c.z - S.pos.z) < 160;
    const pot = typeof PERF !== 'undefined' && PERF.potato;
    if (f.hp <= 0) {
      if (!f.deadT) { f.deadT = true; if (isMe) GX.api.toast('ENGINE DEAD', 2200); }
      const k = Math.exp(-2.5 * dt); c.vx *= k; c.vz *= k;   // the car coasts to a crawl, throttle or not
    } else f.deadT = false;
    if (f.hp < 40 && near && !pot) {
      f.smokeT -= dt;
      if (f.smokeT <= 0) { f.smokeT = f.hp < 15 ? 0.12 : 0.24; bonnetPuff(c, 0); }
      if (f.hp < 15) { f.fireT -= dt; if (f.fireT <= 0) { f.fireT = f.hp > 0 ? 0.1 : 0.07; bonnetPuff(c, 1); } }
    }

    if (isMe) {
      // suspension: dive under braking, squat under throttle, roll outwards in corners, a bob on the springs
      const tp = clamp(-f.ax * 0.0028, -0.05, 0.05), tr = clamp(-f.ay * 0.0016, -0.06, 0.06), tb = -clamp(Math.abs(f.ax) * 0.0035, 0, 0.045);
      f.pv += ((tp - f.dp) * 60 - f.pv * 5.5) * dt; f.dp += f.pv * dt;
      f.rv += ((tr - f.dr) * 60 - f.rv * 5.5) * dt; f.dr += f.rv * dt;
      f.bv += ((tb - f.db) * 40 - f.bv * 7) * dt; f.db += f.bv * dt;
      if (f.air && !c.air) f.bv -= 0.8;   // landing compresses the springs
      f.air = !!c.air;
      f.dp = clamp(f.dp, -0.1, 0.1); f.dr = clamp(f.dr, -0.12, 0.12); f.db = clamp(f.db, -0.1, 0.05);
      c.grp.rotation.x += f.dp; c.grp.rotation.z += f.dr; c.grp.position.y += f.db;   // on top of what placeCar set

      // hard braking from speed leaves skid smoke at the rear wheels
      if (!pot && !c.air && fs > 15 && f.ax < -8) { f.skidT -= dt; if (f.skidT <= 0) { f.skidT = 0.06; rearPuffs(c); } }
      else f.skidT = 0;

      // camera: pull back a little and shake at speed
      if (S.mode === 'car') {
        const k = clamp((Math.abs(fs) - 12) / 28, 0, 1);
        if (k > 0.001) {
          camera.getWorldDirection(V);
          camera.position.addScaledVector(V, -k * 1.2);
          const a = k * 0.02;
          camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a;
        }
      }
    }
    f.prevSp = sp;
  }

  function frame(dt) {
    const api = GX.api; if (!api || !pool || dt <= 0) return;
    const S = api.S, me = S.car, night = typeof REAL !== 'undefined' ? (REAL.night || 0) : 0;
    for (const c of api.cars) carFrame(c, dt, c === me, S, night);
    updPool(dt);
  }

  GX.on('enter', () => { if (!pool) { try { build(); } catch (e) { warnOnce(e); } } pi = 0; });
  GX.on('update', dt => { try { frame(dt); } catch (e) { warnOnce(e); } });
  GX.on('leave', () => {
    if (pool) for (const s of pool) { s.visible = false; s.userData.life = 0; }   // the puffs go; the cars themselves are removed by the game
    pi = 0;
  });
  function warnOnce(e) { if (!warned) { warned = true; console.warn('car feel failed', e); } }
})();
