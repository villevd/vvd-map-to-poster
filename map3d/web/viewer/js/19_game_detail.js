// ---------------------------------------------------------------- game: sharp aerial picture around the player
// The ground picture of a tile covers 3 km in one canvas, so it is soft at walking height. While playing, two rings of
// aerial picture are draped over the ground (and over flat roofs) around the player:
//   inner: 256 m at zoom 19, rebuilt every 64 m of travel;
//   outer: 768 m at zoom 18, rebuilt every 192 m, under the inner ring, so the sharp patch fades into a wider soft one.
// Each rebuild is a new layer that fades in over FADE seconds while the previous layer fades out (no popping). Canvas assembly
// is spread over frames, the next patch's picture tiles are prefetched in the direction of travel, and the height follows
// GX.api.surf: quads that cross a wall or roof edge are skipped (plus one quad of margin), and at a wall the vertex takes the
// ground under the overhang. Nothing runs under PERF.potato, PERF.aggr > 0.5 or the low graphics settings.
// Leak check: with the game running, renderer.info.memory.geometries and .textures (in the console) should return to the
// count from before playing once the game is left; each layer disposes its geometry, texture, material and canvas.
(() => {
  if (typeof GX === 'undefined') return;
  const STEP_FADE = 0.4, CAP = 110, SIZE = 1536, SHARP = 'contrast(1.06) saturate(1.1)', AHEAD = 128;
  const HAS_FILTER = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;
  const RINGS = [
    { size: 256, grid: 96, maxZ: 19, move: 64, y: 0.07, order: 1, off: -3, prefetch: true },
    { size: 768, grid: 64, maxZ: 18, move: 192, y: 0.05, order: 0, off: -1, prefetch: false },
  ];
  let api = null, group = null, tick = 0;
  const rings = RINGS.map(def => ({ def, layers: [], cx: 1e9, cz: 1e9, building: false, gen: 0 }));
  const merc = (lon, lat, z) => [(lon + 180) / 360 * 2 ** z, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z];
  const tile2lon = (x, z) => x / 2 ** z * 360 - 180;
  const tile2lat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

  function pickZoom(maxZ) {
    let z = maxZ;
    if (CFG.satZooms && CFG.satZooms.length) { const have = CFG.satZooms.filter(v => v <= maxZ); z = have.length ? Math.max(...have) : Math.min(...CFG.satZooms); }
    return z;
  }
  // which picture tiles cover a square of ``def.size`` metres centred at (px, pz); null when the base picture is already sharp enough
  function ringPlan(def, px, pz) {
    const h = def.size / 2, [w, s] = metresToLonLat(px - h, -(pz + h)), [e, n] = metresToLonLat(px + h, -(pz - h));
    let z = pickZoom(def.maxZ), x0, x1, y0, y1;
    for (;;) {
      const a = merc(w, n, z), b = merc(e, s, z);
      x0 = Math.floor(a[0]); x1 = Math.floor(b[0]); y0 = Math.floor(a[1]); y1 = Math.floor(b[1]);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) <= CAP || z <= 14) break;
      z--;
    }
    const metresPerPx = 156543.03 * Math.cos(GEO0.lat * Math.PI / 180) / 2 ** z;
    if (metresPerPx > 0.75) return null;
    const cells = []; for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) cells.push([tx, ty]);
    return { z, w, s, e, n, cells };
  }
  const releaseCanvas = c => { c.width = c.height = 1; };
  // draws the picture; yields to the next frame every 12 tiles so the game keeps its frame rate. Returns null when superseded.
  async function buildCanvas(R, px, pz, my) {
    const plan = ringPlan(R.def, px, pz); if (!plan) return null;
    const { z, w, s, e, n, cells } = plan;
    const bmps = await Promise.all(cells.map(([tx, ty]) => satBitmap(z, tx, ty)));
    if (my !== R.gen || !GAME.on) return null;
    if (!bmps.some(Boolean)) return null;
    const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d');
    if (HAS_FILTER) g.filter = SHARP;   // a slight sharpen: the close-up picture looks crisper
    const gx = lon => (lon - w) / (e - w) * SIZE, gy = lat => (n - lat) / (n - s) * SIZE;
    for (let i = 0; i < cells.length; i++) {
      const [tx, ty] = cells[i], b = bmps[i]; if (!b) continue;
      const l = gx(tile2lon(tx, z)), r = gx(tile2lon(tx + 1, z)), t = gy(tile2lat(ty, z)), bt = gy(tile2lat(ty + 1, z));
      g.drawImage(b, l, t, r - l + 0.6, bt - t + 0.6);   // a hair of overlap so no seams show
      if (i % 12 === 11) { await nextFrame(); if (my !== R.gen || !GAME.on) { releaseCanvas(c); return null; } }
    }
    if (HAS_FILTER) g.filter = 'none';
    g.globalCompositeOperation = 'destination-in';   // fade to nothing at the rim
    const m = g.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.34, SIZE / 2, SIZE / 2, SIZE * 0.5);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, 0, SIZE, SIZE);
    return c;
  }
  // grid over the square. Vertices take the ground under an overhang (minimum of the 3x3 neighbourhood) when they sit
  // more than 0.6 m above a neighbour that is more than 0.9 m lower; quads with a wall or roof edge (raw range > 1 m)
  // are skipped, and so is every quad touching one, so the cut-out is one cell wide and the base picture shows there.
  function buildGeometry(R, px, pz) {
    const { size, grid, y } = R.def, n = grid + 1, m = n + 2, step = size / grid, h = size / 2;
    const raw = new Float32Array(m * m);   // surf at the grid nodes plus a one-node margin for the 3x3 test
    let sum = 0, cnt = 0;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const v = api.surf(px - h + (i - 1) * step, pz - h + (j - 1) * step);
      raw[j * m + i] = v === null ? NaN : v;
      if (v !== null && i >= 1 && j >= 1 && i <= n && j <= n) { sum += v; cnt++; }
    }
    if (!cnt) return null;
    const avg = sum / cnt;
    const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const rc = raw[(j + 1) * m + i + 1];
      let lo = Infinity, hi = -Infinity;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const v = raw[(j + 1 + dj) * m + i + 1 + di];
        if (!Number.isNaN(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
      }
      let g = Number.isNaN(rc) ? (lo === Infinity ? avg : lo) : rc;
      if (lo !== Infinity && hi - lo > 0.9 && g - lo > 0.6) g = lo;   // at a wall or an overhang: the ground under it
      const k = j * n + i;
      pos[k * 3] = px - h + i * step; pos[k * 3 + 1] = g + y; pos[k * 3 + 2] = pz - h + j * step;
      uv[k * 2] = i / grid; uv[k * 2 + 1] = 1 - j / grid;
    }
    const bad = new Uint8Array(grid * grid);
    for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) {
      const a = raw[(j + 1) * m + i + 1], b = raw[(j + 1) * m + i + 2], c = raw[(j + 2) * m + i + 1], d = raw[(j + 2) * m + i + 2];
      let mn = a, mx = a;
      if (Number.isNaN(a) || Number.isNaN(b) || Number.isNaN(c) || Number.isNaN(d)) { bad[j * grid + i] = 1; continue; }
      if (b < mn) mn = b; if (c < mn) mn = c; if (d < mn) mn = d;
      if (b > mx) mx = b; if (c > mx) mx = c; if (d > mx) mx = d;
      if (mx - mn > 1.0) bad[j * grid + i] = 1;
    }
    const idx = [];
    for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) {
      let skip = false;
      for (let dj = -1; dj <= 1 && !skip; dj++) for (let di = -1; di <= 1; di++) {
        const qi = i + di, qj = j + dj;
        if (qi >= 0 && qj >= 0 && qi < grid && qj < grid && bad[qj * grid + qi]) { skip = true; break; }
      }
      if (skip) continue;
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    if (!idx.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }
  // the next patch's picture tiles, fetched ahead of the player (satBitmap keeps them in its cache)
  function prefetch(def, px, pz, dx, dz) {
    const len = Math.hypot(dx, dz); if (len < 4) return;
    const plan = ringPlan(def, px + dx / len * AHEAD, pz + dz / len * AHEAD);
    if (plan) for (const [tx, ty] of plan.cells) satBitmap(plan.z, tx, ty);
  }
  function disposeLayer(l) {
    if (group) group.remove(l.mesh);
    l.geo.dispose(); l.tex.dispose(); l.mat.dispose(); releaseCanvas(l.canvas);
  }
  function fadeOutAll(R) { for (const l of R.layers) l.to = 0; }
  async function rebuild(R, px, pz, dx, dz) {
    R.building = true; const my = ++R.gen;
    try {
      if (R.def.prefetch && dx !== undefined) prefetch(R.def, px, pz, dx, dz);
      const canvas = await buildCanvas(R, px, pz, my); if (my !== R.gen || !GAME.on) return;
      const geo = canvas ? buildGeometry(R, px, pz) : null;
      R.cx = px; R.cz = pz;
      if (!canvas || !geo) { if (canvas) releaseCanvas(canvas); fadeOutAll(R); return; }   // nothing sharper here: the old patch fades out
      const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: R.def.off, polygonOffsetUnits: R.def.off });
      const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = R.def.order; mesh.receiveShadow = true; mesh.frustumCulled = false;
      group.add(mesh);
      fadeOutAll(R);
      R.layers.push({ mesh, mat, tex, geo, canvas, a: 0, to: 1 });   // fades in while the old layers fade out
    } catch (e) { console.warn('game detail patch failed', e); R.cx = px; R.cz = pz; }
    finally { if (R.gen === my) R.building = false; }
  }
  function fadeLayers(R, dt) {
    const L = R.layers, d = dt / STEP_FADE;
    for (let i = L.length - 1; i >= 0; i--) {
      const l = L[i];
      l.a = l.to > l.a ? Math.min(l.to, l.a + d) : Math.max(l.to, l.a - d);
      l.mat.opacity = l.a;
      if (l.to === 0 && l.a === 0) { disposeLayer(l); L.splice(i, 1); }
    }
  }
  function clear() {
    for (const R of rings) {
      R.gen++; R.building = false; R.cx = R.cz = 1e9;
      for (const l of R.layers) disposeLayer(l);
      R.layers.length = 0;
    }
  }
  GX.on('enter', () => { api = GX.api; group = group || new THREE.Group(); group.name = 'detail'; if (!group.parent) api.group().add(group); group.visible = true; clear(); });
  GX.on('leave', () => { clear(); if (group) group.visible = false; });
  GX.on('update', dt => {
    if (!api || !group) return;
    const S = api.S, m = S.mode;
    const live = m === 'foot' || m === 'car' || m === 'chute';
    const on = live && !PERF.potato && PERF.aggr <= 0.5 && PERF.texScale !== 0 && PERF.gfx <= 0.6 && imgOn.sat;
    group.visible = on;
    if (!on) return;   // no work at all under load or in the wrong mode
    for (const R of rings) fadeLayers(R, dt);
    if ((tick -= dt) > 0) return; tick = 0.5;
    for (const R of rings) {
      if (R.building) continue;
      const def = R.def, sx = Math.round(S.pos.x / def.move) * def.move, sz = Math.round(S.pos.z / def.move) * def.move;
      if (R.layers.length && Math.hypot(S.pos.x - R.cx, S.pos.z - R.cz) < def.move) continue;
      if (sx === R.cx && sz === R.cz) continue;
      if (!api.tileReady(S.pos.x, S.pos.z)) continue;
      const dx = R.cx < 1e8 ? S.pos.x - R.cx : undefined, dz = R.cx < 1e8 ? S.pos.z - R.cz : undefined;
      rebuild(R, sx, sz, dx, dz);
      break;   // one ring per tick keeps the work per frame small
    }
  });
})();
