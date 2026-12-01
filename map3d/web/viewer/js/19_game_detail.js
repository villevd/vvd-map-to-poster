// ---------------------------------------------------------------- game: sharp aerial picture around the player
// The ground picture of a tile covers 3 km in one canvas, so it is soft at walking height. While playing, a 256 m patch
// around the player is draped over the ground (and over flat roofs) using the finest picture tiles available (zoom 19 when the
// map can serve it), and re-centred as the player moves. The patch follows the height map of the game (GX.api.surf), skips
// quads that cross a wall, and fades out at its rim so it blends into the base picture.
(() => {
  if (typeof GX === 'undefined') return;
  const PATCH = 256, GRID = 96, STEP = 64, MAXZ = 19, SIZE = 1536, CAP = 110;
  let api = null, mesh = null, group = null, cx = 1e9, cz = 1e9, building = false, tick = 0, gen = 0;
  const merc = (lon, lat, z) => [(lon + 180) / 360 * 2 ** z, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z];
  const tile2lon = (x, z) => x / 2 ** z * 360 - 180;
  const tile2lat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;

  function pickZoom() {
    let z = MAXZ;
    if (CFG.satZooms && CFG.satZooms.length) { const have = CFG.satZooms.filter(v => v <= MAXZ); z = have.length ? Math.max(...have) : Math.min(...CFG.satZooms); }
    return z;
  }
  async function buildCanvas(px, pz) {
    const h = PATCH / 2, [w, s] = metresToLonLat(px - h, -(pz + h)), [e, n] = metresToLonLat(px + h, -(pz - h));
    let z = pickZoom(), x0, x1, y0, y1;
    for (;;) {
      const a = merc(w, n, z), b = merc(e, s, z);
      x0 = Math.floor(a[0]); x1 = Math.floor(b[0]); y0 = Math.floor(a[1]); y1 = Math.floor(b[1]);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) <= CAP || z <= 14) break;
      z--;
    }
    const metresPerPx = 156543.03 * Math.cos(GEO0.lat * Math.PI / 180) / 2 ** z;
    if (metresPerPx > 0.75) return null;   // the base picture is already as sharp as this: nothing to add
    const cells = []; for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) cells.push([tx, ty]);
    const bmps = await Promise.all(cells.map(([tx, ty]) => satBitmap(z, tx, ty)));
    if (!bmps.some(Boolean)) return null;
    const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d');
    const gx = lon => (lon - w) / (e - w) * SIZE, gy = lat => (n - lat) / (n - s) * SIZE;
    for (let i = 0; i < cells.length; i++) {
      const [tx, ty] = cells[i], b = bmps[i]; if (!b) continue;
      const l = gx(tile2lon(tx, z)), r = gx(tile2lon(tx + 1, z)), t = gy(tile2lat(ty, z)), bt = gy(tile2lat(ty + 1, z));
      g.drawImage(b, l, t, r - l + 0.6, bt - t + 0.6);   // a hair of overlap so no seams show
    }
    g.globalCompositeOperation = 'destination-in';   // fade to nothing at the rim
    const m = g.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.34, SIZE / 2, SIZE / 2, SIZE * 0.5);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, 0, SIZE, SIZE);
    return c;
  }
  function buildGeometry(px, pz) {
    const n = GRID + 1, h = PATCH / 2, step = PATCH / GRID, pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), hs = new Float32Array(n * n);
    let sum = 0, cnt = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = px - h + i * step, z = pz - h + j * step, y = api.surf(x, z), k = j * n + i;
      hs[k] = y === null ? NaN : y; if (y !== null) { sum += y; cnt++; }
      pos[k * 3] = x; pos[k * 3 + 2] = z; uv[k * 2] = i / GRID; uv[k * 2 + 1] = 1 - j / GRID;
    }
    if (!cnt) return null;
    const avg = sum / cnt;
    for (let k = 0; k < n * n; k++) pos[k * 3 + 1] = (Number.isNaN(hs[k]) ? avg : hs[k]) + 0.07;
    const idx = [];
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1, q = [hs[a], hs[b], hs[c], hs[d]];
      if (q.some(Number.isNaN)) continue;
      if (Math.max(...q) - Math.min(...q) > 1.0) continue;   // a wall or a roof edge: leave the base picture there
      idx.push(a, c, b, b, c, d);
    }
    if (!idx.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    for (let k = 0; k < n * n; k++) { /* normals of skipped areas point up: good enough for lighting */ }
    return geo;
  }
  async function rebuild(px, pz) {
    building = true; const my = ++gen;
    try {
      const canvas = await buildCanvas(px, pz); if (my !== gen || !GAME.on) return;
      const geo = canvas ? buildGeometry(px, pz) : null;
      if (!canvas || !geo) { if (canvas) canvas.width = 1; cx = px; cz = pz; return; }
      const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const old = mesh; mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 1; mesh.receiveShadow = true; mesh.frustumCulled = false;
      group.add(mesh);
      if (old) { group.remove(old); old.geometry.dispose(); if (old.material.map) old.material.map.dispose(); old.material.dispose(); }
      cx = px; cz = pz;
    } catch (e) { console.warn('game detail patch failed', e); cx = px; cz = pz; }
    finally { building = false; }
  }
  function clear() {
    gen++; building = false; cx = cz = 1e9;
    if (mesh) { group.remove(mesh); mesh.geometry.dispose(); if (mesh.material.map) mesh.material.map.dispose(); mesh.material.dispose(); mesh = null; }
  }
  GX.on('enter', () => { api = GX.api; group = group || new THREE.Group(); group.name = 'detail'; if (!group.parent) api.group().add(group); group.visible = true; clear(); });
  GX.on('leave', () => { clear(); if (group) group.visible = false; });
  GX.on('update', dt => {
    if (!api || !group) return;
    const S = api.S, m = S.mode;
    if (m !== 'foot' && m !== 'car' && m !== 'chute') { if (mesh) mesh.visible = false; return; }
    if (mesh) mesh.visible = true;
    if (PERF.potato || PERF.texScale === 0 || PERF.gfx > 0.6 || !imgOn.sat) { if (mesh) mesh.visible = false; return; }
    if ((tick -= dt) > 0 || building) return; tick = 0.5;
    const sx = Math.round(S.pos.x / STEP) * STEP, sz = Math.round(S.pos.z / STEP) * STEP;
    if (Math.hypot(S.pos.x - cx, S.pos.z - cz) < STEP && mesh) return;
    if (sx === cx && sz === cz) return;
    if (!api.tileReady(S.pos.x, S.pos.z)) return;
    rebuild(sx, sz);
  });
})();
