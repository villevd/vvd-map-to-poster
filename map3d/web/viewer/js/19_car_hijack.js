// ---------------------------------------------------------------- game: drive the cars seen in the aerial pictures
// On foot, walk up to a detected car (19_game_cars.js draws them and owns GX.parked) and press F: the drawn car is hidden and
// a real car with the same place, heading and colour takes its place, and you drive it. 15% of the cars are locked (a horn
// blip and LOCKED), 10% have an alarm that honks for about 3 s while you stand near them. A car cannot be taken twice.
(() => {
  if (typeof GX === 'undefined') return;
  const RANGE = 3, ORDINARY = 3.4, ALARM_OFF = 8, ALARM_T = 3, SCAN = 0.12, LOCK_P = 0.15, ALARM_P = 0.1;
  const GAME_TYPE = [0, 0, 2, 2, 3, 3];   // detected 0 sedan, 1 hatch, 2 SUV, 3 pickup, 4 van, 5 truck -> CAR_TYPES 0 sedan, 2 pickup, 3 van
  const taken = new Set();               // ids hidden by us this run: never entered twice
  const info = new Map();                // id -> { locked, alarm, alarmFired }, rolled the first time the car is near
  const kbd = (k, t) => `<kbd>${k}</kbd>${t}`;
  let api = null, scanT = 0, cand = null, alarmCar = null, alarmT = 0, alarmTick = 0;

  const colourOf = v => typeof v === 'string' ? parseInt(v.replace('#', ''), 16) : v;
  const dist = (c, p) => Math.hypot(c.x - p.x, c.z - p.z);
  function horn(dur, vol) {   // the two-note horn of the game, shortened for a blip or an alarm pulse
    api.toneHit({ f0: 415, f1: 405, dur, vol, type: 'triangle', lp: 1800, send: 0.2 });
    api.toneHit({ f0: 330, f1: 322, dur, vol: vol * 0.85, type: 'triangle', lp: 1800, send: 0.2 });
  }
  function roll() { return { locked: Math.random() < LOCK_P, alarm: Math.random() < ALARM_P, alarmFired: false }; }
  // the nearest detected car within reach that has not been taken yet
  function scan(p) {
    const list = GX.parked.query(p.x, p.z, RANGE + 0.5);
    let best = null, bd = RANGE;
    for (const c of list) {
      if (taken.has(c.id) || Math.abs(c.y - p.y) > 2.5) continue;
      const d = dist(c, p);
      if (d < bd) { bd = d; best = c; }
    }
    if (best && !info.has(best.id)) info.set(best.id, roll());
    cand = best;
  }
  // an ordinary game car this close takes the F key (updateFoot handles it), so the detected car stays out of its way
  function ordinaryNear(p) {
    for (const c of api.cars) {
      if (c.driver) continue;
      if (Math.hypot(c.x - p.x, c.z - p.z) - c.T.L * 0.2 < ORDINARY && Math.abs(c.y - p.y) < 3) return true;
    }
    return false;
  }
  function hijack(c) {
    const st = info.get(c.id) || roll();
    if (st.locked) { api.toast('LOCKED', 1500); horn(0.22, 0.22); return; }
    GX.parked.hide(c.id); taken.add(c.id);
    if (alarmCar && alarmCar.id === c.id) alarmCar = null;
    const car = api.spawnCar(c.x, c.z, c.th, GAME_TYPE[c.type] ?? 0, colourOf(c.color));
    car.y = c.y; car.fromParked = c.id;
    cand = null;
    api.enterCar(car); api.toast('ENGINE ON', 1400);
  }

  GX.on('enter', () => { api = GX.api; taken.clear(); info.clear(); cand = null; alarmCar = null; alarmT = 0; scanT = 0; });
  GX.on('leave', () => {
    try { if (GX.parked) GX.parked.restore(); } catch (e) { console.warn('parked cars: restore failed', e); }
    taken.clear(); info.clear(); cand = null; alarmCar = null;
  });
  GX.on('update', dt => {
    if (!api || !GX.parked) return;
    const S = api.S, p = S.pos;
    if (S.mode !== 'foot') cand = null;
    if (S.mode === 'foot' && (scanT -= dt) <= 0) { scanT = SCAN; scan(p); }
    if (cand && dist(cand, p) > RANGE + 0.3) cand = null;
    // the prompt and the key: only when no ordinary car is in reach (updateFoot has already run this frame)
    if (cand && S.mode === 'foot' && !S.loading && !ordinaryNear(p)) {
      api.hud().prompt.innerHTML = kbd('F', 'ENTER VEHICLE');
      if (api.K.has('KeyF')) { api.K.delete('KeyF'); hijack(cand); return; }
    }
    // alarms: start on approach, honk for ALARM_T seconds, and re-arm once the player has walked ALARM_OFF metres away
    if (cand && !alarmCar) {
      const st = info.get(cand.id);
      if (st && st.alarm && !st.alarmFired) { st.alarmFired = true; alarmCar = cand; alarmT = ALARM_T; alarmTick = 0; }
    }
    if (alarmCar) {
      if (S.mode === 'plane' || S.mode === 'air' || S.mode === 'chute' || dist(alarmCar, p) > ALARM_OFF) {
        const st = info.get(alarmCar.id); if (st) st.alarmFired = false;
        alarmCar = null;
      } else if (alarmT > 0) {
        alarmT -= dt; alarmTick -= dt;
        if (alarmTick <= 0) { alarmTick = 0.5; horn(0.3, 0.2); }
      }
    }
  });
})();
