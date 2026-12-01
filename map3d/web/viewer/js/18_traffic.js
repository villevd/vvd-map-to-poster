// ---------------------------------------------------------------- Ctrl+G game: AI traffic. About half of the ambient cars drive along the roads near the player.
// A car that rolls "drive" is attached to the road polyline it stands on (segments [x1,z1,x2,z2] from GX.api.roads().seg) and is then
// steered through GX.api.updateCar() like the player's own car, so walls and collisions stay consistent. It keeps to the right-hand lane
// (LANE metres off the centre line), joins the next connected segment at junctions (endpoints within JOIN metres), slows for cars and people
// ahead, stops behind an obstacle, honks now and then, and stops and honks after it hits the player's car. F beside a moving AI car pulls its
// driver out and the player takes the wheel. Cars that are far from the player are released and left parked, and manageCars removes them.
(() => {
  if (EMBED || !GX.api) return;
  const API = GX.api, S = API.S, K = API.K, cars = API.cars;
  const clamp = API.clamp, wrapA = API.wrapA, rnd = API.rnd;
  const LANE = 2.3, JOIN = 3, ACT_MIN = 25, ACT_MAX = 200, RELEASE = 300, TICK = 0.3, LOOK_MIN = 4, LOOK_MAX = 12, STUCK = 10;
  const obj = () => ({ x: 0, z: 0, l: 0, x1: 0, z1: 0 });
  const DA = obj(), LP = { x: 0, z: 0 };
  let aiList = [], tickT = 0, hornCool = 0;

  // direction of a segment (rev = travelled from its end to its start); fills o with unit dir, length and start point
  function dirOf(seg, rev, o) {
    const x1 = rev ? seg[2] : seg[0], z1 = rev ? seg[3] : seg[1], dx = (rev ? seg[0] : seg[2]) - x1, dz = (rev ? seg[1] : seg[3]) - z1;
    const l = Math.hypot(dx, dz) || 1e-6;
    o.x = dx / l; o.z = dz / l; o.l = Math.hypot(dx, dz); o.x1 = x1; o.z1 = z1; return o;
  }
  // the lane point (right-hand side of the travel direction) at distance s along a segment; written into o
  function lanePoint(seg, rev, s, o) {
    const d = dirOf(seg, rev, obj()), t = clamp(s, 0, d.l);
    o.x = d.x1 + d.x * t - d.z * LANE; o.z = d.z1 + d.z * t + d.x * LANE; return o;   // right of heading (fx, fz) is (-fz, fx)
  }
  function distToSeg(seg, x, z) {
    const ax = seg[0], az = seg[1], dx = seg[2] - ax, dz = seg[3] - az, l2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
    return Math.hypot(ax + dx * t - x, az + dz * t - z);
  }
  // the next segment at the end of (seg, rev): a segment whose start (or end, driven backwards) lies on that point; no U-turns
  function pickNext(seg, rev) {
    const R = API.roads(); if (!R) return null;
    const ex = rev ? seg[0] : seg[2], ez = rev ? seg[1] : seg[3], cur = dirOf(seg, rev, obj()), pool = [];
    for (const s of API.nearbyRoads(R.seg, ex, ez, 4)) {
      if (s === seg || pool.some(p => p.s === s)) continue;
      if (Math.hypot(s[2] - s[0], s[3] - s[1]) < 1) continue;
      let r = null;
      if (Math.hypot(s[0] - ex, s[1] - ez) < JOIN) r = false;
      else if (Math.hypot(s[2] - ex, s[3] - ez) < JOIN) r = true;
      if (r === null) continue;
      const d = dirOf(s, r, obj());
      if (cur.x * d.x + cur.z * d.z < -0.5) continue;
      pool.push({ s, r });
    }
    return pool.length ? pool[Math.floor(rnd() * pool.length)] : null;
  }
  function setSeg(a, seg, rev) {
    a.seg = seg; a.rev = rev;
    const n = pickNext(seg, rev); a.nx = n ? n.s : null; a.nrev = n ? n.r : false;
  }
  // attach a parked car to the road it stands on, facing the way it points; false if no road is right under it
  function attach(c, R) {
    let best = null, bd = 5;
    for (const s of API.nearbyRoads(R.seg, c.x, c.z, 14)) {
      if (Math.hypot(s[2] - s[0], s[3] - s[1]) < 1) continue;
      const d = distToSeg(s, c.x, c.z); if (d < bd) { bd = d; best = s; }
    }
    if (!best) return false;
    const dd = dirOf(best, false, obj()), fx = Math.sin(c.th), fz = Math.cos(c.th);
    const rev = dd.x * fx + dd.z * fz < 0;
    c.ai = { seg: best, rev, nx: null, nrev: false, v: 8 + rnd() * 6, honk: 10 + rnd() * 25, react: 0, wait: 0, honked: false };
    setSeg(c.ai, best, rev);
    c.driver = 'ai'; return true;
  }
  function release(c) { c.driver = null; c.ai = null; c.aiRoll = false; }
  // speed allowed by an obstacle at (x, z) that is ahead and in our lane (half width hw, half length len); Infinity when it does not matter
  function aheadSpeed(c, fx, fz, x, z, hw, len) {
    const dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz, l = dx * -fz + dz * fx;
    if (f < 0 || f > 16 || Math.abs(l) > 1.1 + hw) return Infinity;
    return Math.sqrt(Math.max(0, 12 * (f - c.T.L / 2 - len - 2.5)));   // can stop 2.5 m short of it
  }
  function limitAhead(c) {
    const fx = Math.sin(c.th), fz = Math.cos(c.th);
    let lim = Infinity;
    for (const o of cars) {
      if (o === c || !o.T) continue;
      if (Math.hypot(o.x - c.x, o.z - c.z) > 20) continue;
      lim = Math.min(lim, aheadSpeed(c, fx, fz, o.x, o.z, o.T.W / 2, o.T.L / 2));
    }
    if (S.mode === 'foot' && !S.dead) lim = Math.min(lim, aheadSpeed(c, fx, fz, S.pos.x, S.pos.z, 0.4, 0.4));   // a pedestrian: us
    for (const r of API.remotes.values()) if (r.mode === 1 && r.x !== undefined) lim = Math.min(lim, aheadSpeed(c, fx, fz, r.x, r.z, 0.4, 0.4));
    return lim;
  }
  function horn(c, force) {
    if (hornCool > 0 && !force) return;
    if (Math.hypot(c.x - S.pos.x, c.z - S.pos.z) > 90) return;
    hornCool = 0.8;
    API.toneHit({ f0: 415, f1: 415, dur: 0.55, vol: 0.09, type: 'triangle', lp: 1800, att: 0.01, send: 0.15 });
    API.toneHit({ f0: 330, f1: 330, dur: 0.55, vol: 0.09, type: 'triangle', lp: 1800, att: 0.01, send: 0.15 });
  }
  // one car's frame: follow the route, pick a speed, steer, and let updateCar move it
  function drive(c, dt) {
    const a = c.ai;
    let d = dirOf(a.seg, a.rev, DA), along = (c.x - d.x1) * d.x + (c.z - d.z1) * d.z;
    if (along > d.l - 0.3) {   // reached the end of this piece: go on to the connected one, or turn round at a dead end
      setSeg(a, a.nx || a.seg, a.nx ? a.nrev : !a.rev);
      d = dirOf(a.seg, a.rev, DA); along = (c.x - d.x1) * d.x + (c.z - d.z1) * d.z;
    }
    along = clamp(along, 0, d.l);
    // steer at a point a little way ahead on the lane
    const La = clamp(3 + Math.abs(c.fs) * 0.7, LOOK_MIN, LOOK_MAX), rem = d.l - along;
    if (La <= rem || !a.nx) lanePoint(a.seg, a.rev, along + La, LP); else lanePoint(a.nx, a.nrev, La - rem, LP);
    const err = wrapA(Math.atan2(LP.x - c.x, LP.z - c.z) - c.th);
    let v = a.v * clamp(1 - Math.abs(err) * 0.6, 0.45, 1);   // slow for bends
    v = Math.min(v, limitAhead(c));
    // crashed into the player's car: stop, honk, and go on afterwards
    if (S.car && S.car !== c && c.hitT > 0.3 && Math.hypot(c.x - S.car.x, c.z - S.car.z) < (c.T.L + S.car.T.L) / 2 + 1.5) { a.react = 2.5; horn(c, true); }
    if (a.react > 0) { a.react -= dt; v = 0; }
    const e = v - c.fs;
    let th = 0, br = false;
    if (e > 0.4) th = clamp(e * 0.5, 0.25, 1); else if (e < -1) br = true;
    updateCar(c, dt, { throttle: th, steer: clamp(-err * 2.2, -1, 1), brake: br, hand: false, drift: false });
    placeCar(c);
    // honks: now and then, and once when stuck behind something
    a.honk -= dt;
    if (a.honk <= 0) { a.honk = 12 + rnd() * 25; if (rnd() < 0.5) horn(c); }
    if (v < 1 && Math.abs(c.fs) < 0.5 && a.react <= 0) {
      a.wait += dt;
      if (!a.honked && a.wait > 2.5) { a.honked = true; horn(c); }
      if (a.wait > STUCK) release(c);   // a jam (or a parked car in the lane): park it, which clears the way
    } else { a.wait = 0; a.honked = false; }
  }
  // parked cars near the player: about half of them start to drive
  function activate(R, maxAI) {
    for (const c of cars) {
      if (aiList.length >= maxAI) break;
      if (c.driver || c.ai || c === S.car) continue;
      if (c.aiRoll === undefined) c.aiRoll = rnd() < 0.5;
      if (!c.aiRoll) continue;
      const d = Math.hypot(c.x - S.pos.x, c.z - S.pos.z);
      if (d < ACT_MIN || d > ACT_MAX) continue;
      if (attach(c, R)) aiList.push(c); else c.aiRoll = false;
    }
  }
  // F beside a moving AI car: the driver is pulled out and the player takes the wheel
  function takeover(c) {
    const i = aiList.indexOf(c); if (i >= 0) aiList.splice(i, 1);
    release(c); c.aiRoll = false;
    API.toast('DRIVER PULLED OUT', 1800);
    API.enterCar(c);
  }

  GX.on('enter', () => { aiList = []; tickT = 0; hornCool = 0; });
  GX.on('leave', () => {
    for (const c of cars) if (c.ai || c.driver === 'ai') { c.driver = null; c.ai = null; }
    aiList = [];
  });
  GX.on('update', dt => {
    try {
      const R = API.roads(); if (!R) return;
      hornCool -= dt;
      tickT -= dt;
      if (tickT <= 0) {
        tickT = TICK;
        const maxAI = PERF.potato ? 0 : Math.round(8 - 6 * clamp(PERF.aggr, 0, 1));   // fewer simulated cars under load
        if ((S.mode === 'foot' || S.mode === 'car') && !S.dead && aiList.length < maxAI) activate(R, maxAI);
      }
      for (let i = aiList.length - 1; i >= 0; i--) {
        const c = aiList[i];
        if (c.driver !== 'ai' || !c.ai || cars.indexOf(c) < 0 || Math.hypot(c.x - S.pos.x, c.z - S.pos.z) > RELEASE) {
          if (c.driver === 'ai' && c.ai) release(c);
          aiList.splice(i, 1); continue;
        }
        try { drive(c, dt); } catch (err) { release(c); aiList.splice(i, 1); }
      }
      if (S.mode === 'foot' && !S.loading && !S.dead && aiList.length) {
        let best = null, bd = 3.4;
        for (const c of aiList) {
          const d = Math.hypot(c.x - S.pos.x, c.z - S.pos.z) - c.T.L * 0.2;
          if (d < bd && Math.abs(c.y - S.pos.y) < 3) { bd = d; best = c; }
        }
        if (best) {
          const hud = API.hud();
          if (hud && hud.prompt && !hud.prompt.innerHTML) hud.prompt.innerHTML = '<kbd>F</kbd>TAKE THE WHEEL';
          if (K.has('KeyF')) { K.delete('KeyF'); takeover(best); }
        }
      }
    } catch (err) { console.warn('traffic: AI failed', err); }
  });
})();
