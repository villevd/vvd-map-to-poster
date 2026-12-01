// ---------------------------------------------------------------- game: the cars seen in the aerial pictures, as 3-D cars
// map3d/detect_cars.py finds cars in the zoom-19 satellite tiles (YOLOv8-OBB) and the static export ships them as cars.json
// (CFG.carsUrl): [east, z, heading, length, width, r, g, b, confidence] per car, in scene metres. Around the player they are
// drawn as small instanced cars sized and coloured like the ones in the picture, standing on flat ground only (a hit on a
// roof or beside a wall is dropped). Four InstancedMeshes (underbody, body, cabin, glass) share the same matrices.
(() => {
  if (typeof GX === 'undefined') return;
  const B = 60, RAD = 170, MAXN = 450, MOVE = 25;
  let api = null, data = null, loading = false, inst = null, group = null, lastX = 1e9, lastZ = 1e9, tick = 0;
  const buckets = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };

  async function load() {
    if (data !== null || loading || !CFG.carsUrl) return;
    loading = true;
    try {
      const j = await (await fetch(CFG.carsUrl)).json();
      data = Array.isArray(j.cars) ? j.cars : [];
      for (const c of data) { const k = Math.floor(c[0] / B) + ',' + Math.floor(c[1] / B); let a = buckets.get(k); if (!a) buckets.set(k, a = []); a.push(c); }
    } catch (e) { data = []; console.warn('cars.json not available', e); }
    loading = false;
  }
  function build() {
    group = new THREE.Group(); group.name = 'aerialCars';
    const box = (w, h, d, y, z = 0) => new THREE.BoxGeometry(w, h, d).translate(0, y, z);
    const std = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.35 });
    const parts = [
      [box(0.9, 0.22, 0.92, 0.24), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 }), false],   // underbody and wheels
      [box(1, 0.5, 1, 0.55), std(0xffffff), true],                                                                 // body in the roof colour
      [box(0.84, 0.44, 0.52, 1.02, -0.05), std(0xffffff), true],                                                   // cabin
      [box(0.865, 0.28, 0.54, 1.05, -0.05), new THREE.MeshStandardMaterial({ color: 0x0c1118, roughness: 0.1, metalness: 0.6 }), false],   // glass band
    ];
    inst = parts.map(([g, m, coloured]) => {
      const im = new THREE.InstancedMesh(g, m, MAXN); im.count = 0; im.frustumCulled = false; im.userData.coloured = coloured; group.add(im); return im;
    });
    api.group().add(group);
  }
  function refresh(px, pz) {
    lastX = px; lastZ = pz;
    const i0 = Math.floor((px - RAD) / B), i1 = Math.floor((px + RAD) / B), j0 = Math.floor((pz - RAD) / B), j1 = Math.floor((pz + RAD) / B);
    const list = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const a = buckets.get(i + ',' + j); if (!a) continue;
      for (const c of a) { const d = Math.hypot(c[0] - px, c[1] - pz); if (d < RAD) list.push([d, c]); }
    }
    list.sort((a, b) => a[0] - b[0]);
    let n = 0;
    for (const [, c] of list) {
      if (n >= MAXN) break;
      const x = c[0], z = c[1], y = api.surf(x, z); if (y === null) continue;
      // flat ground only: no roof, wall or kerb corner under or beside the car
      const e = 3, ys = [api.surf(x + e, z), api.surf(x - e, z), api.surf(x, z + e), api.surf(x, z - e)];
      if (ys.some(v => v === null || Math.abs(v - y) > 0.55)) continue;
      const sy = Math.min(1.3, Math.max(0.9, c[3] / 4.5));
      q.setFromAxisAngle(up, c[2]); m4.compose(p.set(x, y + 0.02, z), q, sc.set(c[4], sy, c[3]));
      col.setRGB(c[5] / 255, c[6] / 255, c[7] / 255, THREE.SRGBColorSpace); col.getHSL(hsl);   // aerial colours are washed out: a little more punch
      col.setHSL(hsl.h, Math.min(1, hsl.s * 1.35), Math.min(0.85, Math.max(0.12, hsl.l * 1.05)));
      for (const im of inst) { im.setMatrixAt(n, m4); if (im.userData.coloured) im.setColorAt(n, col); }
      n++;
    }
    for (const im of inst) { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
  function dispose() {
    if (!group) return;
    for (const im of inst || []) { im.geometry.dispose(); im.material.dispose(); im.dispose(); }
    api.group().remove(group); group = null; inst = null; lastX = lastZ = 1e9;
  }
  GX.on('enter', () => { api = GX.api; if (CFG.carsUrl) load(); });
  GX.on('leave', () => dispose());
  GX.on('update', dt => {
    if (!api || !data || !data.length) return;
    const S = api.S, m = S.mode;
    if (m === 'plane') return;
    if (!group) build();
    if ((tick -= dt) > 0) return; tick = 0.5;
    if (Math.hypot(S.pos.x - lastX, S.pos.z - lastZ) < MOVE && inst[0].count) return;
    if (!api.tileReady(S.pos.x, S.pos.z)) return;
    refresh(S.pos.x, S.pos.z);
  });
})();
