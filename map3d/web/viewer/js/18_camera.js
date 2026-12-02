// ---------------------------------------------------------------- Ctrl+G: camera views while driving (V cycles them)
// In a car or go-kart, V cycles chase (the base camera in 16_game.js), hood, cockpit (the driver's eyes, driver model hidden,
// near plane pulled in) and far chase. The base chase camera still runs every frame; this part runs on the GX 'update' hook
// after it and overrides position, orientation and fov for the non-chase views. Mouse look (S.camYaw / S.camPitch) is the
// look direction in the cockpit and hood, so free look works there too. Hood and cockpit show a dashboard built as DOM
// inside the HUD: analogue speed and rpm (canvas, 30 Hz), a gear indicator and a steering wheel that turns with c.steer.
(() => {
  if (EMBED || !GX.api) return;
  const API = GX.api, S = API.S, K = API.K;
  const DEG = Math.PI / 180, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const VIEWS = [
    { id: 'chase', name: 'CHASE CAM' },
    { id: 'hood', name: 'HOOD CAM', fov: 70, near: 0.3 },
    { id: 'cockpit', name: 'COCKPIT', fov: 74, near: 0.08 },
    { id: 'far', name: 'FAR CHASE', fov: 60, near: 0.3 },
  ];
  // one set of reusable vectors and state; nothing is allocated per frame
  const tL = new THREE.Vector3(), tP = new THREE.Vector3(), tT = new THREE.Vector3(), tU = new THREE.Vector3(), tQ = new THREE.Quaternion();
  const V = {
    i: 0, held: false, car: null, yaw: 0, pitch: 0,
    hidHuman: false, fovTouched: false, nearTouched: false, nearPrev: 0.3, upTouched: false,
    hud: null, dash: null, dashOn: false, dacc: 1, cSpd: null, cRpm: null, faceSpd: null, faceRpm: null, gearEl: null, wheelEl: null,
    gearTxt: '', farInit: false, fp: new THREE.Vector3(), warned: false,
  };
  const warnOnce = (msg, e) => { if (!V.warned) { V.warned = true; console.warn(msg, e); } };

  // ---------------------------------------------------------------- dashboard
  const DASH_CSS = `
.cam-dash { position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); display: none; align-items: flex-end; gap: 10px; padding: 0 0 12px; pointer-events: none;
  background: radial-gradient(ellipse at bottom, rgba(0,0,0,.5) 0%, transparent 70%); }
.cam-dash canvas { width: 170px; height: 170px; display: block; }
.cam-dash .cd-mid { display: flex; flex-direction: column; align-items: center; gap: 4px; margin-bottom: 14px; }
.cam-dash .cd-gear { font: bold 40px Impact, 'Arial Narrow Bold', Arial, sans-serif; color: #fff; text-shadow: 0 2px 6px #000; min-width: 44px; text-align: center; line-height: 1; }
.cam-dash .cd-wheel { width: 132px; height: 132px; }
.cam-dash .cd-wheel svg { width: 100%; height: 100%; display: block; }
@media (max-width: 700px) {
  .cam-dash canvas { width: 118px; height: 118px; }
  .cam-dash .cd-wheel { width: 92px; height: 92px; }
}`;
  // a dial face drawn once: arc from -225 to +45 degrees, ticks, labels, optional red zone
  function makeFace(max, step, unit, redFrom) {
    const c = document.createElement('canvas'); c.width = c.height = 200;
    const x = c.getContext('2d'), cx = 100, cy = 100, R = 86;
    const ang = v => (-225 + 270 * v / max) * DEG;
    x.fillStyle = 'rgba(12,15,20,.88)'; x.beginPath(); x.arc(cx, cy, 97, 0, TAU); x.fill();
    x.lineWidth = 3; x.strokeStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.arc(cx, cy, R, ang(0), ang(max)); x.stroke();
    if (redFrom !== undefined) { x.strokeStyle = '#e0392e'; x.lineWidth = 6; x.beginPath(); x.arc(cx, cy, R - 4, ang(redFrom), ang(max)); x.stroke(); }
    x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const n = Math.round(max / step);
    for (let i = 0; i <= n; i++) {
      const v = i * step, a = ang(v), major = i % 2 === 0, c0 = Math.cos(a), s0 = Math.sin(a);
      x.lineWidth = major ? 2.5 : 1.2;
      x.beginPath(); x.moveTo(cx + c0 * R, cy + s0 * R); x.lineTo(cx + c0 * (R - (major ? 14 : 7)), cy + s0 * (R - (major ? 14 : 7))); x.stroke();
      if (major) { x.font = 'bold 13px Arial'; x.fillText(String(v), cx + c0 * (R - 28), cy + s0 * (R - 28)); }
    }
    x.font = 'bold 12px Arial'; x.fillText(unit, cx, cy + 50);
    return c;
  }
  // needle, cap and an optional digital readout, drawn over the face each update
  function drawDial(ctx, face, value, max, readout) {
    ctx.clearRect(0, 0, 200, 200); ctx.drawImage(face, 0, 0);
    const a = (-225 + 270 * clamp(value, 0, max) / max) * DEG, cs = Math.cos(a), sn = Math.sin(a);
    ctx.strokeStyle = '#ff4a2e'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(100 - cs * 12, 100 - sn * 12); ctx.lineTo(100 + cs * 80, 100 + sn * 80); ctx.stroke();
    ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.arc(100, 100, 6, 0, TAU); ctx.fill();
    if (readout !== undefined) { ctx.fillStyle = '#fff'; ctx.font = 'bold 24px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(readout, 100, 140); }
  }
  function buildDash(hud) {
    if (!document.getElementById('cam-dash-style')) {
      const st = document.createElement('style'); st.id = 'cam-dash-style'; st.textContent = DASH_CSS; document.head.appendChild(st);
    }
    const old = hud.el.querySelector('.cam-dash'); if (old) old.remove();
    const d = document.createElement('div'); d.className = 'cam-dash';
    d.innerHTML = '<canvas class="cd-rpm" width="200" height="200"></canvas>' +
      '<div class="cd-mid"><div class="cd-gear">N</div><div class="cd-wheel">' +
      '<svg viewBox="-50 -50 100 100"><g fill="none" stroke="#1b1b1b" stroke-linecap="round">' +
      '<circle r="41" stroke-width="10"/><line x1="-41" y1="0" x2="-14" y2="0" stroke-width="7"/><line x1="41" y1="0" x2="14" y2="0" stroke-width="7"/>' +
      '<line x1="0" y1="14" x2="0" y2="41" stroke-width="7"/></g>' +
      '<circle r="15" fill="#2a2a2a"/><rect x="-3" y="-41" width="6" height="12" fill="#e0392e"/><circle r="5" fill="#ddd"/></svg>' +
      '</div></div>' +
      '<canvas class="cd-spd" width="200" height="200"></canvas>';
    hud.el.appendChild(d);
    V.dash = d;
    V.cRpm = d.querySelector('.cd-rpm').getContext('2d');
    V.cSpd = d.querySelector('.cd-spd').getContext('2d');
    V.gearEl = d.querySelector('.cd-gear'); V.wheelEl = d.querySelector('.cd-wheel');
    V.faceSpd = makeFace(200, 20, 'KM/H', undefined);
    V.faceRpm = makeFace(8, 1, 'RPM X1000', 7);
    V.gearTxt = 'N';
  }
  function setDash(on) {
    if (!V.dash || V.dashOn === on) return;
    V.dashOn = on; V.dash.style.display = on ? 'flex' : 'none'; V.dacc = 1;   // draw straight away when it appears
  }
  // gear model as in audioUpdate (16_game.js): gears of 10 m/s (the kart's 7 m/s), at most five
  function drawDash(c) {
    const fs = c.fs, a = Math.abs(fs), kart = c.T.name === 'kart', gs = kart ? 7 : 10;
    const gear = Math.min(4, Math.floor(a / gs)), r = clamp((a - gear * gs) / gs, 0, 1);
    const th = (K.has('KeyW') || K.has('ArrowUp')) ? 1 : 0;
    const rpm = clamp(0.15 + r * 0.85 + th * 0.1, 0, 1.1) * 8;
    const kmh = a * 3.6;
    drawDial(V.cSpd, V.faceSpd, kmh, 200, String(Math.round(kmh)));
    drawDial(V.cRpm, V.faceRpm, rpm, 8, undefined);
    const g = fs < -0.5 ? 'R' : a < 0.3 ? 'N' : String(gear + 1);
    if (g !== V.gearTxt) { V.gearTxt = g; V.gearEl.textContent = g; }
    V.wheelEl.style.transform = 'rotate(' + (c.steer * 57.3 * 2.5).toFixed(1) + 'deg)';   // the wheel turns about 2.5 times the road wheel
  }

  // ---------------------------------------------------------------- views
  function setFov(f) { if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } V.fovTouched = true; }
  function setNear(n) {
    if (camera.near === n) return;
    if (!V.nearTouched) { V.nearPrev = camera.near; V.nearTouched = true; }
    camera.near = n; camera.updateProjectionMatrix();
  }
  // back to what the base game does: chase camera, its fov and near, the driver model and the speed readout
  function resetCamera() {
    if (V.fovTouched) { V.fovTouched = false; camera.fov = 65; camera.updateProjectionMatrix(); }
    if (V.nearTouched) { V.nearTouched = false; camera.near = V.nearPrev; camera.updateProjectionMatrix(); }
    if (V.upTouched) { V.upTouched = false; camera.up.set(0, 1, 0); }
    if (V.hidHuman) { V.hidHuman = false; const h = API.human(); if (h) h.visible = true; }
    if (V.hud && V.hud.speed.style.display === 'none') V.hud.speed.style.display = '';
    setDash(false);
  }
  // the look direction is the mouse look: S.camYaw is world yaw, S.camPitch the pitch
  function place(view, c, dt) {
    const yaw = S.camYaw, pitch = S.camPitch, cp = Math.cos(pitch);
    const dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp;
    if (view === 'far') {
      const dist = 15 + Math.abs(c.fs) * 0.12;
      tT.set(c.x, c.y + 1.5, c.z);
      tP.set(tT.x - dx * dist, tT.y - dy * dist, tT.z - dz * dist);
      const s = API.surf(tP.x, tP.z); if (s !== null && tP.y < s + 0.8) tP.y = s + 0.8;   // keep above the ground
      if (!V.farInit) { V.fp.copy(tP); V.farInit = true; } else V.fp.lerp(tP, API.damp(6, dt));
      if (V.upTouched) { V.upTouched = false; camera.up.set(0, 1, 0); }
      camera.position.copy(V.fp); camera.lookAt(tT);
      setFov(VIEWS[3].fov); setNear(VIEWS[3].near);
      return;
    }
    V.farInit = false;
    // a point on the car in its own frame: the cockpit is the seat's eyes, the hood a low point just behind the bumper
    c.grp.updateWorldMatrix(true, false);
    const se = c.grp.userData.seat || { x: 0, y: 0.9, z: 0 };
    if (view === 'cockpit') tL.set(se.x, se.y + 0.28, se.z + 0.1);
    else tL.set(0, 0.36 + c.T.hb + 0.15, Math.max(0, c.T.L / 2 - 0.9));
    tP.copy(tL); c.grp.localToWorld(tP);
    // the car's own up (its pitch and roll) becomes the camera's up, so the horizon tilts with the car
    tU.set(0, 1, 0).applyQuaternion(c.grp.getWorldQuaternion(tQ)); camera.up.copy(tU); V.upTouched = true;
    tT.set(tP.x + dx, tP.y + dy, tP.z + dz);
    camera.position.copy(tP); camera.lookAt(tT);
    const vw = VIEWS[view === 'cockpit' ? 2 : 1];
    setFov(vw.fov); setNear(vw.near);
    const h = API.human(); if (h) {
      if (view === 'cockpit') { if (h.visible) h.visible = false; V.hidHuman = true; }
      else if (V.hidHuman) { V.hidHuman = false; h.visible = true; }
    }
  }

  // ---------------------------------------------------------------- per frame
  function update(dt) {
    // V: one press, one step (the auto-repeat of a held key re-adds it to K, so the press is remembered until the key comes up)
    if (K.has('KeyV')) {
      K.delete('KeyV');
      if (!V.held && S.mode === 'car' && S.car) { V.i = (V.i + 1) % VIEWS.length; API.toast(VIEWS[V.i].name, 1400); }
      V.held = true;
    } else V.held = false;
    const c = S.mode === 'car' && S.car ? S.car : null;
    if (!c) {
      if (V.i !== 0) V.i = 0;
      V.car = null; resetCamera();
      return;
    }
    if (c !== V.car) { V.car = c; }
    const view = VIEWS[V.i].id;
    if (view === 'chase') {
      resetCamera();
      if (V.hud && V.hud.speed.style.display === 'none') V.hud.speed.style.display = '';
    } else {
      // the base chase camera drifts the look back behind the car when the mouse is idle: keep the free look here instead
      if (S.mouseIdle > 1.2) { S.camYaw = V.yaw; S.camPitch = V.pitch; }
      place(view, c, dt);
      if (V.hud) V.hud.speed.style.display = 'none';   // the dashboard shows the speed instead
      const dashOn = view === 'hood' || view === 'cockpit';
      setDash(dashOn);
      if (dashOn && V.dash) {
        V.dacc += dt;
        if (V.dacc >= 1 / 30) { V.dacc = 0; drawDash(c); }
      }
    }
    V.yaw = S.camYaw; V.pitch = S.camPitch;
  }

  GX.on('enter', () => {
    try {
      V.hud = API.hud();
      if (V.hud && (!V.dash || !V.dash.isConnected)) buildDash(V.hud);
      V.i = 0; V.held = false; V.car = null; V.farInit = false; V.dashOn = false;
      if (V.dash) V.dash.style.display = 'none';
    } catch (e) { warnOnce('camera views: dashboard failed', e); }
  });
  GX.on('leave', () => {
    try {
      resetCamera();
      V.i = 0; V.held = false; V.car = null; V.farInit = false;
    } catch (e) { /* ignore: the base game restores the camera itself */ }
  });
  GX.on('update', dt => { try { update(dt); } catch (e) { warnOnce('camera views failed', e); } });
})();
