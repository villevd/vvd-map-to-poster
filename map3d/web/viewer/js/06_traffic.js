// ---------------------------------------------------------------- traffic: cars that obey the real signals and stop signs
const trafficRoot = new THREE.Group();
root.add(trafficRoot);
let trafficUpdate = null, trafficLights = null;
if (CFG.traffic && CFG.traffic.edges.length) {
  const tc = CFG.traffic, sim = TrafficSim.createSim(tc, { seed: tc.seed });
  const L = tc.car_len, LANE = Math.min(1.7, L * 0.34);   // cars keep to the right-hand lane
  const SPEC = TrafficSim.TYPES;
  // Vehicle models in units of L (x = length, y = height, front at +x), extruded across the width.
  // Each side silhouette is smooth (rounded bonnet, boot and roof) with a wheel arch over every axle; the bodies are
  // bevelled, the greenhouse tapers in towards the roof, and the bumpers are a separate dark part.
  const toShape = pts => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => i ? sh.lineTo(x * L, y * L) : sh.moveTo(x * L, y * L)); return sh; };
  const extrude = (shapes, depth, bevel, taper) => {
    const bs = bevel ? L * 0.012 : 0, d = depth - 2 * bs;     // a small bevel keeps the overall width
    const g = new THREE.ExtrudeGeometry(shapes.map(toShape), { depth: d, bevelEnabled: bevel, bevelSize: bs, bevelOffset: -bs, bevelThickness: bs, bevelSegments: 1 });
    g.translate(0, 0, -d / 2);
    if (taper) {                                              // narrower towards the roof: scale z above the beltline
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const t = Math.min(1, Math.max(0, (p.getY(i) / L - taper.belt) / (taper.roof - taper.belt)));
        p.setZ(i, p.getZ(i) * (1 - taper.k * t));
      }
      g.computeVertexNormals();
    }
    return g;
  };
  // Outline: the smooth top from rear floor over the roof to front floor, then the underside with a wheel arch per axle
  const outline = (top, axles, wheel, smooth) => {
    const yb = top[0][1], R = wheel + 0.03, th = Math.asin(Math.min(1, (yb - wheel) / R));
    const pts = smooth ? new THREE.SplineCurve(top.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(top.length * 4).map(v => [v.x, v.y]) : top.slice();
    axles.slice().sort((a, b) => b - a).forEach(a => {
      for (let i = 0; i <= 8; i++) { const f = th + (Math.PI - 2 * th) * i / 8; pts.push([a + R * Math.cos(f), wheel + R * Math.sin(f)]); }
    });
    return pts;
  };
  // Dark bumper blocks at both ends of the body
  const bumperShapes = top => {
    const yb = top[0][1], xr = top[0][0], xf = top[top.length - 1][0];
    return [[[xf - .03, yb - .02], [xf + .015, yb - .02], [xf + .015, yb + .07], [xf - .03, yb + .07]],
            [[xr - .015, yb - .02], [xr + .03, yb - .02], [xr + .03, yb + .07], [xr - .015, yb + .07]]];
  };
  const scaled = (pts, xs, ys) => pts.map(([x, y]) => [x * xs, y * ys]);
  const HATCH = [[-.5, .10], [-.5, .25], [-.47, .28], [-.36, .32], [-.29, .34], [-.2, .43], [-.1, .44], [.06, .44], [.14, .42], [.28, .31], [.42, .27], [.48, .24], [.5, .19], [.5, .10]];
  const HATCH_GLASS = [[.26, .30], [.15, .405], [.06, .425], [-.19, .425], [-.29, .325], [-.28, .30]];
  const SALOON = [[-.5, .10], [-.5, .22], [-.46, .27], [-.36, .285], [-.28, .335], [-.17, .415], [-.07, .44], [.07, .44], [.14, .415], [.27, .315], [.40, .28], [.47, .26], [.5, .22], [.5, .10]];
  const SALOON_GLASS = [[.26, .305], [.15, .40], [.07, .425], [-.08, .425], [-.17, .40], [-.28, .32], [-.27, .30]];
  const PICKUP = [[-.65, .12], [-.65, .44], [-.22, .44], [-.2, .48], [-.17, .555], [.10, .57], [.19, .535], [.23, .44], [.36, .39], [.55, .33], [.63, .30], [.66, .25], [.66, .12]];
  const PICKUP_GLASS = [[.22, .37], [.12, .545], [-.10, .545], [-.165, .45]];
  // lorry: sharp-edged cargo box and a cab with a sloped windscreen, no taper
  const LORRY = [[-1.15, .14], [-1.15, .86], [.44, .86], [.46, .80], [.62, .78], [.80, .70], [.90, .56], [1.02, .47], [1.12, .41], [1.15, .32], [1.15, .14]];
  const LORRY_GLASS = [[.49, .74], [.62, .745], [.76, .665], [.84, .58], [.49, .58]];
  const MODELS = [
    { top: scaled(HATCH, 0.82, 0.92), glass: scaled(HATCH_GLASS, 0.82, 0.92), axles: [0.255, -0.255], wheel: 0.08, smooth: true,
      taper: { belt: 0.276, roof: 0.405, k: 0.14 },
      colors: [0xe9ecef, 0xb8bec6, 0x8a2527, 0x1f3350, 0xc9b99a, 0xf1f1ee, 0x2f4a3a, 0xd9a21b, 0xd9572b, 0x3f7f8c] },   // small hatch
    { top: SALOON, glass: SALOON_GLASS, axles: [0.31, -0.31], wheel: 0.082, smooth: true,
      taper: { belt: 0.30, roof: 0.44, k: 0.14 },
      colors: [0xe9ecef, 0xb8bec6, 0x6b7178, 0x23262b, 0x1f3350, 0x8a2527, 0x2f4a3a, 0xc9b99a, 0xf1f1ee, 0x3d4650, 0x4b6e8c, 0x7d2e3b] },   // car
    { top: PICKUP, glass: PICKUP_GLASS, axles: [0.42, -0.42], wheel: 0.095, smooth: true,
      taper: { belt: 0.44, roof: 0.57, k: 0.10 },
      colors: [0x23262b, 0x8a2527, 0xe9ecef, 0x2f4a3a, 0x6b7178, 0x1f3350, 0xb8bec6, 0xd35400] },                       // pickup truck
    { top: LORRY, glass: LORRY_GLASS, axles: [0.78, -0.55, -0.9], wheel: 0.1, smooth: false, taper: null,
      colors: [0xf1f1ee, 0xe9ecef, 0xb8bec6, 0x1f3350, 0x8a2527, 0x2f4a3a, 0xd9a21b, 0x3d7a4f] },                         // lorry
  ];
  const LIGHT = { g: new THREE.Color(0x2ecc71), a: new THREE.Color(0xffb300), r: new THREE.Color(0xe53935) };
  const count = SPEC.map(() => 0), loc = [];
  sim.cars.forEach(c => { loc.push(count[c.type]++); });
  const col = new THREE.Color(), parts = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.05 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x141a22, roughness: 0.15, metalness: 0.3 });
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.7, metalness: 0.1 });   // fixed dark trim, not per car
  [bodyMat, glassMat, wheelMat, bumperMat].forEach(cutMaterial);   // cars must not float over a cut-away piece of the city
  const kinds = MODELS.map((m, t) => {
    const W = L * 0.4 * SPEC[t].w, n = Math.max(1, count[t]);
    const wheelGeo = new THREE.CylinderGeometry(L * m.wheel, L * m.wheel, W * 1.02, 8).rotateX(Math.PI / 2);
    const bodies = new THREE.InstancedMesh(extrude([outline(m.top, m.axles, m.wheel, m.smooth)], W, true, m.taper), bodyMat, n);
    const glass = new THREE.InstancedMesh(extrude([m.glass], W * 1.03, false, m.taper), glassMat, n);
    const bumpers = new THREE.InstancedMesh(extrude(bumperShapes(m.top), W * 1.03, false, null), bumperMat, n);
    const wheels = new THREE.InstancedMesh(wheelGeo, wheelMat, n * m.axles.length);
    bodies.count = glass.count = bumpers.count = count[t]; wheels.count = count[t] * m.axles.length;
    bodies.castShadow = glass.castShadow = bumpers.castShadow = true;
    bodies.frustumCulled = glass.frustumCulled = bumpers.frustumCulled = wheels.frustumCulled = false;
    parts.push(bodies, glass, bumpers, wheels);
    return { m, W, bodies, glass, bumpers, wheels, half: SPEC[t].len * L / 2 };
  });
  sim.cars.forEach((c, i) => {
    const k = kinds[c.type], pal = k.m.colors;
    k.bodies.setColorAt(loc[i], col.setHex(pal[(i * 7 + c.type) % pal.length]));
  });
  kinds.forEach(k => { if (k.bodies.instanceColor) k.bodies.instanceColor.needsUpdate = true; });
  // head / tail lights, lit at night in the realistic view
  const carLightPos = new Float32Array(tc.cars * 12), carLightCol = new Float32Array(tc.cars * 12);
  for (let i = 0; i < tc.cars; i++) for (let j = 0; j < 4; j++) carLightCol.set(j < 2 ? [1, 0.93, 0.75] : [1, 0.1, 0.05], i * 12 + j * 3);
  const carLightGeo = new THREE.BufferGeometry();
  carLightGeo.setAttribute('position', new THREE.BufferAttribute(carLightPos, 3));
  carLightGeo.setAttribute('color', new THREE.BufferAttribute(carLightCol, 3));
  trafficLights = new THREE.Points(carLightGeo, new THREE.PointsMaterial({ size: L * 0.22, sizeAttenuation: true, vertexColors: true,
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  trafficLights.frustumCulled = false;
  const ap = sim.approaches;
  const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(L * 0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, ap.length));
  lights.frustumCulled = false;
  const lightShown = new Array(ap.length).fill('');
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qp = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const carScale = new THREE.Vector3(1, 1, 1);   // per car, set each frame from the terrain exaggeration
  const noCarScale = new THREE.Vector3(0, 0, 0); // a culled car is drawn at no size
  const up = new THREE.Vector3(0, 1, 0), zAxis = new THREE.Vector3(0, 0, 1), off = new THREE.Vector3();
  ap.forEach((a, i) => { m4.compose(p.set(a.x, a.y + L * 1.3, a.z), q.identity(), one); lights.setMatrixAt(i, m4); });
  lights.instanceMatrix.needsUpdate = true;
  trafficRoot.add(...parts, lights, trafficLights);
  // Rendered pose per car: low-pass filtered so corners, junction hand-overs and stop-and-go never make a car twitch
  const view = [];
  for (let i = 0; i < tc.cars; i++) view.push(null);
  const rearCar = { e: 0, dir: 0, s: 0 };
  trafficUpdate = (dt, real) => {
    sim.step(dt);
    // The root is stretched vertically by the terrain exaggeration. Cars keep their normal height: their own
    // vertical scale is the inverse, so the stretch cancels out while their positions still follow the ground.
    carScale.set(1, 1 / root.scale.y, 1);
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 12);
    const carCut = PERF.cuts.car, camX = camera.position.x, camZ = camera.position.z;   // dynamic culling: far cars shrink to nothing
    sim.cars.forEach((car, i) => {
      const kind = kinds[car.type], len = car.len, W = kind.W;
      const f = sim.pose(car);                                   // the sim tracks the front bumper
      rearCar.e = car.e; rearCar.dir = car.dir; rearCar.s = Math.max(0, car.s - len * 0.8);
      const r = sim.pose(rearCar);
      let hx = f.x - r.x, hz = f.z - r.z, hl = Math.hypot(hx, hz);
      if (hl < len * 0.3) { hx = f.dx; hz = f.dz; hl = 1; }      // too close to the start of a road: use its direction
      hx /= hl; hz /= hl;
      const rx = -hz, rz = hx;                                   // right of travel
      const lane = tc.edges[car.e].o ? 0 : LANE;                 // one-way roundabout ring: drive its centre line, not the inner lane
      const tx = (f.x + r.x) / 2 + rx * lane, tz = (f.z + r.z) / 2 + rz * lane, ty = (f.y + r.y) / 2;
      let v = view[i];
      const ang = Math.atan2(hz, hx);
      if (!v || Math.hypot(tx - v.x, tz - v.z) > len * 3) v = view[i] = { x: tx, y: ty, z: tz, ang, pitch: 0 };
      else {
        const kp = 1 - Math.exp(-Math.min(dt, 0.1) * 30);       // position tracks closely, heading is damped
        v.x += (tx - v.x) * kp; v.y += (ty - v.y) * kp; v.z += (tz - v.z) * kp;
        let da = ang - v.ang; da -= Math.PI * 2 * Math.round(da / (Math.PI * 2));
        const maxTurn = 2.2 * Math.min(dt, 0.1);                 // rad/s: a car cannot spin on the spot
        v.ang += Math.max(-maxTurn, Math.min(maxTurn, da * (1 - Math.exp(-Math.min(dt, 0.1) * 8))));
      }
      v.hx = Math.cos(v.ang); v.hz = Math.sin(v.ang);
      const pitchT = Math.atan2(f.y - r.y, Math.max(hl, 0.001)); v.pitch += (pitchT - v.pitch) * k;
      q.setFromAxisAngle(up, -v.ang).multiply(qp.setFromAxisAngle(zAxis, v.pitch));
      const far = Math.hypot(v.x - camX, v.z - camZ) > carCut;
      const sc = far ? noCarScale : carScale;
      m4.compose(p.set(v.x, v.y + 0.03, v.z), q, sc);
      kind.bodies.setMatrixAt(loc[i], m4); kind.glass.setMatrixAt(loc[i], m4); kind.bumpers.setMatrixAt(loc[i], m4);
      const axles = kind.m.axles;
      for (let w = 0; w < axles.length; w++) {                   // one cylinder across each axle
        off.set(axles[w] * L, L * kind.m.wheel, 0).applyQuaternion(q);
        m4.compose(p.set(v.x + off.x, v.y + 0.03 + off.y, v.z + off.z), q, sc); kind.wheels.setMatrixAt(loc[i] * axles.length + w, m4);
      }
      if (real) {
        const P = carLightPos, o = i * 12, sx = -v.hz * W * 0.35, sz = v.hx * W * 0.35, hy = far ? -1e6 : v.y + L * 0.2;
        const fx = v.hx * kind.half, fz = v.hz * kind.half;
        P[o] = v.x + fx + sx; P[o + 1] = hy; P[o + 2] = v.z + fz + sz;
        P[o + 3] = v.x + fx - sx; P[o + 4] = hy; P[o + 5] = v.z + fz - sz;
        P[o + 6] = v.x - fx + sx; P[o + 7] = hy; P[o + 8] = v.z - fz + sz;
        P[o + 9] = v.x - fx - sx; P[o + 10] = hy; P[o + 11] = v.z - fz - sz;
      }
    });
    kinds.forEach(k => { k.bodies.instanceMatrix.needsUpdate = k.glass.instanceMatrix.needsUpdate = k.bumpers.instanceMatrix.needsUpdate = k.wheels.instanceMatrix.needsUpdate = true; });
    if (real) carLightGeo.attributes.position.needsUpdate = true;
    carLightGeo.setDrawRange(0, real ? tc.cars * 4 : 0);
    let changed = false;
    ap.forEach((a, i) => {
      const st = sim.lightAt(a);
      if (st !== lightShown[i]) { lightShown[i] = st; lights.setColorAt(i, LIGHT[st]); changed = true; }
    });
    if (changed) lights.instanceColor.needsUpdate = true;
    // Following a car: shift camera and orbit target by however far the car moved, so orbit/zoom still work around it
    if (followId >= 0) {
      const v = view[followId];
      if (!v) return;
      followW.set(v.x, v.y, v.z); root.localToWorld(followW);
      if (followHave) { followD.copy(followW).sub(followLast); camera.position.add(followD); controls.target.add(followD); }
      followLast.copy(followW); followHave = true;
    }
  };

  // Click a car to follow it. A left click that did not drag picks the car nearest the cursor (in screen space, so
  // small far-away cars are still easy to hit); a left drag (pan), Escape or a click on nothing stops following.
  const followW = new THREE.Vector3(), followLast = new THREE.Vector3(), followD = new THREE.Vector3(), pickV = new THREE.Vector3();
  let followId = -1, followHave = false, downX = 0, downY = 0;
  const badge = document.createElement('div');
  badge.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);padding:6px 12px;border-radius:14px;' +
    'background:rgba(20,24,30,.85);color:#fff;font:13px system-ui,sans-serif;z-index:20;display:none;cursor:pointer';
  badge.textContent = 'Following a car — click here or press Esc to stop';
  document.body.appendChild(badge);
  const stopFollow = () => { followId = -1; followHave = false; badge.style.display = 'none'; };
  badge.onclick = stopFollow;
  addEventListener('keydown', e => { if (e.key === 'Escape') stopFollow(); });
  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', e => { if (e.button === 0) { downX = e.clientX; downY = e.clientY; } });
  dom.addEventListener('pointerup', e => {
    if (e.button !== 0) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) { stopFollow(); return; }   // it was a pan
    const r = dom.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = -1, bd = 20;
    for (let i = 0; i < view.length; i++) {
      const v = view[i]; if (!v) continue;
      pickV.set(v.x, v.y + L * 0.2, v.z); root.localToWorld(pickV);
      if (Math.hypot(pickV.x - camera.position.x, pickV.z - camera.position.z) > PERF.cuts.car) continue;   // culled cars are invisible
      pickV.project(camera);
      if (pickV.z > 1) continue;
      const d = Math.hypot((pickV.x * 0.5 + 0.5) * r.width - mx, (-pickV.y * 0.5 + 0.5) * r.height - my);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) { stopFollow(); return; }
    followId = best; followHave = false; badge.style.display = 'block';
  });
} else {
  $('trafficRow').style.display = 'none';
  $('trafficSpeedRow').style.display = 'none';
  $('tspeed').style.display = 'none';
  $('tspeedO').style.display = 'none';
}

const tsp = $('tspeed'), tspO = $('tspeedO');
const showTsp = () => { tspO.textContent = (+tsp.value).toFixed(2) + '×'; };
tsp.oninput = showTsp; showTsp();

// load queue: coarsest level of every tile first (instant whole-model coverage), then what the camera needs, nearest first
const wanted = new Map();
let activeLoads = 0;
const LOAD_PARALLEL = Math.max(2, WORK.size);   // as many tiles in flight as there are workers: downloads and unpacking overlap
function want(tile, lod, prio) {
  const lv = tile.levels[lod]; if (!lv || lv.state !== 'idle') return;
  const k = tile.key + '/' + lod; const cur = wanted.get(k);
  if (!cur || prio < cur.prio) wanted.set(k, { tile, lod, prio });
  pump();
}
function pump() {
  while (activeLoads < LOAD_PARALLEL && wanted.size) {
    let next = null;
    for (const w of wanted.values()) if (!next || w.prio < next.prio) next = w;
    wanted.delete(next.tile.key + '/' + next.lod);
    activeLoads++;
    runLoad(next).finally(() => { activeLoads--; setTimeout(pump, 0); });
  }
}
async function runLoad(next) {
  try { await loadGroup(next.tile, next.lod); }
  catch (e) {                                // one bad chunk must not stall the whole queue
    console.error('chunk failed', next.tile.key, next.lod, e);
    const lv = next.tile.levels[next.lod];
    LOAD.errors.push(`tile ${next.tile.key}, detail ${next.lod}: ${e && e.message ? e.message : e}`);
    if (lv) {
      if (lv.actId) actEnd(lv.actId, false);
      lv.attempts = (lv.attempts || 0) + 1;
      if (lv.attempts < 3) {                 // try again a little later: a dropped connection is common
        lv.state = 'idle'; LOAD.retries++;
        setTimeout(() => want(next.tile, next.lod, 0), 1000 * lv.attempts);
      } else lv.state = 'failed';            // given up: the loading screen says so
    }
  }
}
