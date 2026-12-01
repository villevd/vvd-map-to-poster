// ---------------------------------------------------------------- world visuals for the Ctrl+G game
// While playing, the realistic sky machinery (11_realistic.js, 12_weather.js) runs from an in-game clock: one in-game day
// per 20 minutes, starting at 09:30. T cycles the presets (advancing, noon, dusk, night, real clock). The sun, sky, fog,
// lit windows, street lamps and traffic lights all come from applyRealistic(). On top of that: headlights for the player's
// car at night (glow sprites and a light pool on the road), a little ground-level haze, speed lines (CSS) at speed in a car
// or kart, a soft sun glare (CSS), and a sun shadow window that follows the player. Everything is restored on leave.
(() => {
  if (EMBED) return;
  const wClamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DAY_SECONDS = 1200;                              // one in-game day takes 20 minutes
  const PRESETS = [
    { name: 'ADVANCING', hour: null }, { name: 'NOON', hour: 13 }, { name: 'DUSK', hour: 18.6 },
    { name: 'NIGHT', hour: 23.2 }, { name: 'REAL CLOCK', hour: 'real' },
  ];
  const HAZE_FAR_TILES = 2.6, HAZE_NEAR = 0.5;           // ground haze: full fog by 2.6 tiles, starts at half that
  const W = {
    on: false, preset: 0, hour: 9.5, sinceApply: 99, prevT: false,
    savedReal: false, savedOverride: null, saveAz: 0, saveEl: 0,
    sunDir: new THREE.Vector3(0, 1, 0), fogRef: null, base: 0, hazeK: -1,
    hud: null, spd: null, glare: null, speedO: -1, glareL: NaN, glareT: NaN, glareO: -1,
    head: null, headOf: null, glowMat: null, poolMat: null, poolMesh: null, lampSprites: null, texR: null, texP: null,
    tmpF: new THREE.Vector3(), tmpP: new THREE.Vector3(),
  };

  // ---------------------------------------------------------------- clock
  function clockText() {
    const h = W.preset === 4 ? (() => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; })() : W.hour;
    const hh = Math.floor(h) % 24, mm = Math.floor((h - Math.floor(h)) * 60);
    return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }
  // REAL.override is the hour that applyRealistic uses; null means the real clock
  function applyWorld() {
    if (!W.on) return;
    try {
      REAL.on = true;
      ensureRealistic();
      REAL.override = W.preset === 4 ? null : W.hour;
      applyRealistic();
      W.sinceApply = 0;
      sunDirInto();
      W.fogRef = null;            // applyRealistic made a new fog: haze is re-applied in the update
    } catch (e) { console.warn('world: sky update failed', e); }
  }
  function cyclePreset() {
    W.preset = (W.preset + 1) % PRESETS.length;
    const p = PRESETS[W.preset];
    if (typeof p.hour === 'number') W.hour = p.hour;
    applyWorld();
    if (GX.api) GX.api.toast('TIME ' + clockText() + ' · ' + p.name, 1800);
  }

  // direction towards the sun (same maths as dirFromCompass, without allocating)
  function sunDirInto() {
    const b = sunAz * Math.PI / 180, e = sunEl * Math.PI / 180;
    W.sunDir.set(Math.sin(b) * Math.cos(e), Math.sin(e), -Math.cos(b) * Math.cos(e));
  }

  // ---------------------------------------------------------------- ground haze: pull the fog in while on foot or in a car
  function applyHaze() {
    const f = scene.fog;
    if (!f || !f.isFog) return;
    if (W.fogRef !== f) { W.fogRef = f; W.base = f.far; W.hazeK = -1; }   // a new fog from applyRealistic: start from its far
    const m = GX.api.S.mode, k = (m === 'foot' || m === 'car') ? 1 : (m === 'chute' || m === 'air') ? 0.4 : 0;
    if (k === W.hazeK) return;
    W.hazeK = k;
    const hazeFar = Math.min(W.base, T * HAZE_FAR_TILES), nearBase = W.base * 0.55;
    f.far = W.base + (hazeFar - W.base) * k;
    f.near = nearBase + (hazeFar * HAZE_NEAR - nearBase) * k;
  }

  // ---------------------------------------------------------------- headlights and speed lines (CSS)
  function radialTex() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  // a light pool on the road: bright at the car end (top of the canvas maps to the -z end of the plane), soft at the sides
  function poolTex() {
    const c = document.createElement('canvas'); c.width = 32; c.height = 128; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.5, 'rgba(255,240,200,.45)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    x.fillStyle = g; x.fillRect(0, 0, 32, 128);
    x.globalCompositeOperation = 'destination-in';
    const h = x.createLinearGradient(0, 0, 32, 0);
    h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = h; x.fillRect(0, 0, 32, 128);
    return new THREE.CanvasTexture(c);
  }
  function buildLayers() {
    const hud = W.hud;
    if (!hud || !hud.el) return;
    if (!hud.el.querySelector('.gx-spd')) {
      const st = document.createElement('style');
      st.textContent = `
#gta .gx-spd { position: absolute; inset: -12%; opacity: 0; pointer-events: none;
  background: repeating-conic-gradient(from 3deg at 50% 50%, rgba(255,255,255,0) 0deg 4deg, rgba(255,255,255,.55) 4deg 4.7deg, rgba(255,255,255,0) 4.7deg 9deg, rgba(255,255,255,.35) 9deg 9.5deg, rgba(255,255,255,0) 9.5deg 15deg);
  -webkit-mask-image: radial-gradient(ellipse at 50% 50%, transparent 34%, #000 80%); mask-image: radial-gradient(ellipse at 50% 50%, transparent 34%, #000 80%); }
#gta .gx-glare { position: absolute; left: 50%; top: 50%; width: 70vmin; height: 70vmin; margin: -35vmin 0 0 -35vmin; border-radius: 50%; opacity: 0;
  pointer-events: none; mix-blend-mode: screen;
  background: radial-gradient(circle, rgba(255,250,230,.95) 0%, rgba(255,236,190,.42) 9%, rgba(255,220,160,.12) 28%, rgba(255,220,160,0) 50%); }`;
      hud.el.insertBefore(st, hud.el.firstChild);
      const spd = document.createElement('div'); spd.className = 'gx-spd';
      const glare = document.createElement('div'); glare.className = 'gx-glare';
      hud.el.insertBefore(glare, hud.el.firstChild); hud.el.insertBefore(spd, hud.el.firstChild);
      W.spd = spd; W.glare = glare;
    }
    W.spd = hud.el.querySelector('.gx-spd'); W.glare = hud.el.querySelector('.gx-glare');
    if (!W.head) {
      W.texR = W.texR || radialTex(); W.texP = W.texP || poolTex();
      W.glowMat = new THREE.SpriteMaterial({ map: W.texR, color: 0xfff2c0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 1 });
      W.lampSprites = [new THREE.Sprite(W.glowMat), new THREE.Sprite(W.glowMat)];
      W.poolMat = new THREE.MeshBasicMaterial({ map: W.texP, color: 0xfff0c8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      W.poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), W.poolMat);   // plane lying on the road; its -z end is the car
      W.head = new THREE.Group();
      W.head.add(W.lampSprites[0], W.lampSprites[1], W.poolMesh);
      W.head.visible = false;
    }
  }
  // place the lamps and the pool for a car type (its front is +z, as in makeCar)
  function layoutHead(T0) {
    const kart = T0.name === 'kart', half = T0.W * 0.33, front = T0.L / 2 + 0.1, y = kart ? 0.4 : 0.55;
    W.lampSprites[0].position.set(-half, y, front); W.lampSprites[1].position.set(half, y, front);
    for (const s of W.lampSprites) s.scale.set(kart ? 0.9 : 1.3, kart ? 0.9 : 1.3, 1);
    W.poolMesh.position.set(0, 0.06, front + 0.2);
    W.poolMesh.scale.set(T0.W * 1.5, 1, 9);
  }

  // ---------------------------------------------------------------- per-frame work (cheap: a few writes, no allocation)
  function step(dt) {
    const api = GX.api, S = api.S, car = S.mode === 'car' && S.car ? S.car : null;
    const tDown = api.K.has('KeyT');
    if (tDown && !W.prevT) cyclePreset();
    W.prevT = tDown;
    if (W.preset === 0) W.hour = (W.hour + dt * 24 / DAY_SECONDS) % 24;
    W.sinceApply += dt;
    if (W.preset === 0 && W.sinceApply > 2) applyWorld();

    // the sun shadow window follows the player (the orbit target is not used while playing)
    sun.target.position.copy(S.pos);
    sun.position.copy(S.pos).addScaledVector(W.sunDir, H * 5);
    applyHaze();

    // headlights: attached to the car we are driving, lit at night only
    if (car) {
      if (W.headOf !== car) { W.headOf = car; if (W.head) { if (car.T) layoutHead(car.T); } }
      if (W.head && W.head.parent !== car.grp) car.grp.add(W.head);
    } else if (W.head && W.head.parent) { W.head.parent.remove(W.head); W.headOf = null; }
    if (W.head) {
      const lit = car && !PERF.potato ? wClamp((REAL.night - 0.05) * 1.4, 0, 1) : 0;
      W.head.visible = lit > 0.01;
      if (lit > 0.01) { W.glowMat.opacity = lit; W.poolMat.opacity = 0.6 * lit; }
    }

    // speed lines: cars and karts above about 50 km/h
    const want = car ? wClamp((S.speedH - 14) / 14, 0, 1) * 0.75 : 0;
    if (W.spd && Math.abs(want - W.speedO) > 0.02) { W.speedO = want; W.spd.style.opacity = want.toFixed(2); }

    // sun glare: where the sun is on screen while it is in front of the camera and above the horizon
    let g = 0, px = 50, py = 50;
    if (W.glare && sun.visible && REAL.elev > 0) {
      camera.getWorldDirection(W.tmpF);
      const face = W.tmpF.dot(W.sunDir);
      g = wClamp((face - 0.6) / 0.3, 0, 1) * wClamp(REAL.elev / 6, 0, 1) * (1 - 0.8 * REAL.cloud) * (1 - REAL.night);
      if (g > 0.01) {
        W.tmpP.copy(camera.position).addScaledVector(W.sunDir, 10000).project(camera);
        px = (W.tmpP.x * 0.5 + 0.5) * 100; py = (0.5 - W.tmpP.y * 0.5) * 100;
      }
    }
    if (W.glare) {
      if (g > 0.01) {
        if (Math.abs(px - W.glareL) > 0.15) { W.glareL = px; W.glare.style.left = px.toFixed(2) + '%'; }
        if (Math.abs(py - W.glareT) > 0.15) { W.glareT = py; W.glare.style.top = py.toFixed(2) + '%'; }
      }
      const og = g * 0.9;
      if (Math.abs(og - W.glareO) > 0.02) { W.glareO = og; W.glare.style.opacity = og.toFixed(2); }
    }
  }

  // ---------------------------------------------------------------- game hooks
  GX.on('enter', () => {
    try {
      W.on = true; W.preset = 0; W.hour = 9.5; W.sinceApply = 99; W.prevT = false; W.hazeK = -1; W.fogRef = null;
      W.savedReal = REAL.on; W.savedOverride = REAL.override; W.saveAz = sunAz; W.saveEl = sunEl;
      W.hud = GX.api.hud();
      buildLayers();
      if (W.hud && W.hud.help) W.hud.help.innerHTML += '<br>T  time of day';
      W.speedO = -1; W.glareO = -1; W.glareL = NaN; W.glareT = NaN; W.headOf = null;
      applyWorld();
      sunDirInto();
    } catch (e) { console.warn('world: enter failed', e); }
  });

  GX.on('update', dt => {
    if (!W.on) return;
    try { step(dt); } catch (e) { console.warn('world: update failed', e); }
  });

  GX.on('leave', () => {
    try {
      W.on = false;
      if (W.head && W.head.parent) W.head.parent.remove(W.head);
      W.headOf = null;
      if (W.spd) { W.spd.style.opacity = '0'; W.speedO = 0; }
      if (W.glare) { W.glare.style.opacity = '0'; W.glareO = 0; }
      W.fogRef = null;
      REAL.on = W.savedReal;
      REAL.override = W.savedOverride;
      if (W.savedReal) {
        applyRealistic();                                    // back to the viewer's own real-time sky
      } else {
        setRealistic(false);                                 // the viewer's normal lighting and fog
        if (trafficLights) trafficLights.material.opacity = 0;
        if (REAL.cars && REAL.cars.lights) REAL.cars.lights.material.opacity = 0;
        sunAz = W.saveAz; sunEl = W.saveEl;
        $('az').value = ((sunAz % 360) + 360) % 360; $('el').value = sunEl;
        placeSun();
      }
    } catch (e) { console.warn('world: leave failed', e); }
  });
})();
