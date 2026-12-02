// ---------------------------------------------------------------- game: collisions with the cars seen in the aerial pictures
// GX.parked (19_game_cars.js) lists the parked cars near a point. Each car is two circles of radius W*0.55 along its axis
// (the same scheme as carCollisions in 16_game.js). On foot the player is pushed out of them (GX.footBlock, called from
// updateFoot). The driven car and AI cars bounce off them with a crash sound; the driven car also shakes and takes damage.
// Parked cars are immovable. The list is polled at 10 Hz around the player, so the per-frame work does not allocate.
(() => {
  if (EMBED || typeof GX === 'undefined') return;
  const POLL = 0.1, RANGE = 40, PLAYER_R = 0.4, RESTITUTION = 1.3;
  let api = null, near = [], pollT = 0, warned = false;
  const warnOnce = (msg, e) => { if (!warned) { warned = true; console.warn('car collision: ' + msg, e); } };

  function poll(x, z) {
    try { const r = GX.parked.query(x, z, RANGE); near = Array.isArray(r) ? r : []; }
    catch (e) { near = []; warnOnce('query failed', e); }
  }

  // the player on foot: push out of every nearby parked car, and kill the velocity that goes into it
  function footBlock(S) {
    try {
      if (!near.length || !S || !S.pos) return;
      for (const p of near) {
        if (!p || Math.abs(p.y - S.pos.y) > 2) continue;
        const sn = Math.sin(p.th), cs = Math.cos(p.th), rb = p.wid * 0.55, off = p.len * 0.26, min = rb + PLAYER_R;
        for (let k = 0; k < 2; k++) {
          const sg = k ? -1 : 1, cx = p.x + sn * off * sg, cz = p.z + cs * off * sg;
          const dx = S.pos.x - cx, dz = S.pos.z - cz, d = Math.hypot(dx, dz);
          if (d >= min) continue;
          const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0;
          S.pos.x = cx + ux * min; S.pos.z = cz + uz * min;
          const vn = S.vel.x * ux + S.vel.z * uz;
          if (vn < 0) { S.vel.x -= vn * ux; S.vel.z -= vn * uz; }
        }
      }
    } catch (e) { warnOnce('foot push failed', e); }
  }

  // a moving car against the parked cars; returns true when it was moved. mine: it is the car the player drives
  function bounce(a, mine) {
    const T = a.T; if (!T) return false;
    const ra = T.W * 0.55, oa = T.L * 0.26; let moved = false;
    for (const p of near) {
      if (!p || Math.abs(p.y - a.y) > 2) continue;
      if (Math.hypot(p.x - a.x, p.z - a.z) > T.L + p.len) continue;
      const sn = Math.sin(p.th), cs = Math.cos(p.th), rb = p.wid * 0.55, ob = p.len * 0.26, min = ra + rb;
      for (let i = 0; i < 2; i++) {
        const si = i ? -1 : 1, bx = p.x + sn * ob * si, bz = p.z + cs * ob * si;
        for (let j = 0; j < 2; j++) {
          const sj = j ? -1 : 1;
          // the car's centre is re-read for each circle: an earlier push may have moved it
          const ax = a.x + Math.sin(a.th) * oa * sj, az = a.z + Math.cos(a.th) * oa * sj;
          let dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz);
          if (d >= min) continue;
          if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
          dx /= d; dz /= d;
          const pen = min - d;
          a.x += dx * pen; a.z += dz * pen; moved = true;
          const vn = a.vx * dx + a.vz * dz;   // < 0: moving into the parked car
          if (vn < 0) {
            const imp = -vn;
            a.vx -= RESTITUTION * vn * dx; a.vz -= RESTITUTION * vn * dz;
            if (imp > 3 && a.hitT <= 0) {
              a.hitT = 0.4; api.SFX.crash(imp);
              if (mine) { api.shake(imp / 25); if (imp > 12) api.hurt((imp - 12) * 4); }
            }
          }
        }
      }
    }
    return moved;
  }

  GX.footBlock = footBlock;

  GX.on('enter', () => { api = GX.api; near = []; pollT = 0; });
  GX.on('leave', () => { near = []; });
  GX.on('update', dt => {
    try {
      if (!api || !GX.parked) return;
      const S = api.S;
      pollT -= dt; if (pollT <= 0) { pollT = POLL; poll(S.pos.x, S.pos.z); }
      if (!near.length) return;
      if (S.mode === 'car' && S.car && !S.dead) {
        const c = S.car;
        if (bounce(c, true)) { api.placeCar(c); S.pos.x = c.x; S.pos.z = c.z; }
      }
      for (const c of api.cars) {
        if (c === S.car || !c.T) continue;
        if (c.driver === 'ai' || Math.abs(c.vx) + Math.abs(c.vz) > 0.05) if (bounce(c, false)) api.placeCar(c);
      }
    } catch (e) { warnOnce('update failed', e); }
  });
})();
