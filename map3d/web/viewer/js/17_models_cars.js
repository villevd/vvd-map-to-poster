// 17_models_cars.js: nicer procedural cars for the Ctrl+G game. Registers GX.models.car(type, color).
// Each type is a side profile extruded across the width (wheel arches cut in, bevelled edges), with a tapered
// dark glass greenhouse, body-coloured roof and pillars, mirrors, lights, grille, bumpers, plates and trims.
// Geometry is built once per type and cached; materials are cached per colour; each car is a handful of merged
// meshes plus four wheels (shared tyre and rim geometry). Cars face +z, origin at ground centre.
(() => {
  const R = 0.36;   // wheel radius, same as the built-in cars
  const FALLBACK_T = [
    { name: 'sedan', L: 4.5, W: 1.85 }, { name: 'sport', L: 4.3, W: 1.95 },
    { name: 'pickup', L: 5.3, W: 2.0 }, { name: 'van', L: 5.0, W: 2.0 }
  ];
  // side profiles (z forward, y up, ground at y = 0); zGF/zRF = glass base/roof front, zRR/zGR = roof/base rear,
  // Hb/Ht = glass half width at the belt/roof, seatY = driver's seat height
  const PROF = [
    { y0: 0.22, yBelt: 0.95, yHood: 0.9, yNose: 0.64, yDeck: 0.98, roof: 1.42, zHood: 1.6, zGF: 0.75, zRF: 0.2, zRR: -1.3, zGR: -1.75, Hb: 0.74, Ht: 0.61, seatY: 0.92 },
    { y0: 0.2, yBelt: 0.9, yHood: 0.8, yNose: 0.5, yDeck: 0.9, roof: 1.24, zHood: 1.5, zGF: 0.5, zRF: -0.45, zRR: -1.0, zGR: -1.6, Hb: 0.78, Ht: 0.66, seatY: 0.74 },
    { y0: 0.26, yBelt: 1.0, yHood: 1.0, yNose: 0.7, yDeck: 0.92, roof: 1.62, zHood: 2.0, zGF: 1.45, zRF: 1.1, zRR: -0.15, zGR: -0.45, Hb: 0.78, Ht: 0.76, seatY: 1.12 },
    { y0: 0.28, yBelt: 1.12, yHood: 1.1, yNose: 0.8, yDeck: 1.12, roof: 2.12, zHood: 2.4, zGF: 2.35, zRF: 1.9, zRR: -2.1, zGR: -2.3, Hb: 0.92, Ht: 0.88, seatY: 1.45 }
  ];

  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const dimsOf = type => (GX.api && GX.api.CAR_TYPES && GX.api.CAR_TYPES[type]) || FALLBACK_T[type];
  const colorOf = c => (typeof c === 'number' ? c : 0xaaaaaa);

  // ---- materials (cached) ----
  const SM = {}, CM = new Map();
  const sm = (k, o) => SM[k] || (SM[k] = new THREE.MeshStandardMaterial(o));
  const paintM = c => { let m = CM.get(c); if (!m) CM.set(c, m = new THREE.MeshStandardMaterial({ color: c, metalness: 0.45, roughness: 0.3 })); return m; };
  const M = {
    glass: () => sm('glass', { color: 0x0b1219, roughness: 0.05, metalness: 0.55 }),
    trim: () => sm('trim', { color: 0x141414, roughness: 0.7, metalness: 0.1 }),
    chrome: () => sm('chrome', { color: 0xc9ced6, roughness: 0.18, metalness: 0.9 }),
    tyre: () => sm('tyre', { color: 0x0c0c0c, roughness: 0.95, metalness: 0 }),
    rim: () => sm('rim', { color: 0xb4bac3, roughness: 0.3, metalness: 0.8 }),
    head: () => sm('head', { color: 0xfff2c0, emissive: 0xfff2c0, emissiveIntensity: 0.9, roughness: 0.3 }),
    tail: () => sm('tail', { color: 0xff2018, emissive: 0xff2018, emissiveIntensity: 0.7, roughness: 0.3 }),
    plate: () => sm('plate', { color: 0xf1f1ea, roughness: 0.6 })
  };

  // ---- geometry helpers ----
  const UP = new THREE.Vector3(0, 1, 0), VP = new THREE.Vector3(), VS = new THREE.Vector3(), QE = new THREE.Euler(), QQ = new THREE.Quaternion();
  let UBOX = null;
  const unitBox = () => UBOX || (UBOX = new THREE.BoxGeometry(1, 1, 1));
  // a matrix from translation, scale and x/y/z rotation (no mirroring: winding stays correct)
  const xf = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(VP.set(x, y, z), QQ.setFromEuler(QE.set(rx, ry, rz)), VS.set(sx, sy, sz));
  const bx = (w, h, d, x, y, z) => [unitBox(), xf(x, y, z, w, h, d)];
  // a thin box from a to b
  const strut = (a, b, th) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length() || 1e-3;
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(len));
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    return [unitBox(), new THREE.Matrix4().compose(mid, q, new THREE.Vector3(th, len, th))];
  };
  // merges [geometry, matrix] pairs into one non-indexed geometry with positions and normals (inputs are not changed)
  const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
  function mergeParts(parts) {
    const pos = [], nor = [];
    for (const [g0, m] of parts) {
      const g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, N = g.attributes.normal;
      _nm.getNormalMatrix(m);
      for (let i = 0; i < P.count; i++) {
        _v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(_v.x, _v.y, _v.z);
        if (N) { _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); nor.push(_n.x, _n.y, _n.z); } else nor.push(0, 1, 0);
      }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return out;
  }
  // narrows the vertices above y0 towards the roof (x scales from 1 at y0 to k at y1)
  function taper(geo, y0, y1, k) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0))); p.setX(i, p.getX(i) * (1 + (k - 1) * t)); }
    p.needsUpdate = true; geo.computeVertexNormals();
    return geo;
  }

  // ---- shared wheel geometry: rounded tyre (axis along x) and a rim with a disc and five spokes per side ----
  let WHEEL = null;
  function wheelGeo() {
    if (WHEEL) return WHEEL;
    const prof = [[R - 0.1, -0.1], [R - 0.03, -0.11], [R - 0.005, -0.1], [R, -0.05], [R, 0.05], [R - 0.005, 0.1], [R - 0.03, 0.11], [R - 0.1, 0.1], [R - 0.1, -0.1]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const tyre = new THREE.LatheGeometry(prof, 12).rotateZ(Math.PI / 2);
    const rp = [];
    for (const s of [-1, 1]) {
      rp.push([new THREE.CylinderGeometry(0.2, 0.2, 0.012, 8), xf(s * 0.112, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2)]);
      for (let k = 0; k < 5; k++) {   // five spokes, each a thin box along a radius in the wheel plane
        const th = k / 5 * Math.PI * 2;
        rp.push([unitBox(), xf(s * 0.116, 0.12 * Math.cos(th), 0.12 * Math.sin(th), 0.02, 0.2, 0.05, th, 0, 0)]);
      }
    }
    WHEEL = { tyre, rim: mergeParts(rp) };
    return WHEEL;
  }

  // ---- per-type static geometry (built on first use) ----
  const GEO = [];
  function typeGeo(type) {
    if (GEO[type]) return GEO[type];
    const T = dimsOf(type), P = PROF[type], L = T.L, W = T.W, h = L / 2, zr = -h, yB = P.yBelt, y0 = P.y0, yD = P.yDeck;
    const hb = P.Hb, ht = P.Ht, zb = (P.zGF + P.zGR) / 2;

    // body: side profile with a wheel arch over each wheel, extruded across the width
    const ra = R + 0.08, zWf = L * 0.32, zWr = -zWf, dz = Math.sqrt(ra * ra - (y0 - R) * (y0 - R));
    const a0 = Math.atan2(y0 - R, dz), a1 = Math.PI - a0;
    const arch = (sh, zc) => { for (let k = 1; k <= 8; k++) { const a = a0 + (a1 - a0) * k / 8; sh.lineTo(zc + ra * Math.cos(a), R + ra * Math.sin(a)); } };
    const sh = new THREE.Shape();
    sh.moveTo(zr, y0 + 0.1);
    sh.lineTo(zr, yD - 0.12);
    sh.quadraticCurveTo(zr, yD, zr + 0.12, yD);
    sh.lineTo(P.zGR, yD);
    sh.lineTo(P.zGR, yB);
    sh.lineTo(P.zGF, yB);
    sh.lineTo(P.zHood, P.yHood);
    sh.quadraticCurveTo(h, P.yHood, h, P.yNose);
    sh.lineTo(h, y0 + 0.1);
    sh.quadraticCurveTo(h, y0, h - 0.1, y0);
    sh.lineTo(zWf + dz, y0); arch(sh, zWf);
    sh.lineTo(zWr + dz, y0); arch(sh, zWr);
    sh.lineTo(zr + 0.12, y0);
    sh.quadraticCurveTo(zr, y0, zr, y0 + 0.1);
    sh.closePath();
    const bt = 0.06;
    const gBody = new THREE.ExtrudeGeometry(sh, { depth: W - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: 0.05, bevelSegments: 2, curveSegments: 6, steps: 1 });
    gBody.translate(0, 0, -(W - 2 * bt) / 2).rotateY(-Math.PI / 2);

    // greenhouse: dark glass, extruded across the base width and narrowed towards the roof
    const gs = new THREE.Shape();
    gs.moveTo(P.zGR, yB - 0.02); gs.lineTo(P.zGF, yB - 0.02); gs.lineTo(P.zRF, P.roof - 0.04);
    gs.quadraticCurveTo(P.zRF, P.roof, P.zRF - 0.08, P.roof); gs.lineTo(P.zRR + 0.08, P.roof);
    gs.quadraticCurveTo(P.zRR, P.roof, P.zRR, P.roof - 0.04); gs.closePath();
    const gGlass = new THREE.ExtrudeGeometry(gs, { depth: 2 * hb, bevelEnabled: false, curveSegments: 4, steps: 1 });
    gGlass.translate(0, 0, -hb).rotateY(-Math.PI / 2);
    taper(gGlass, yB, P.roof, ht / hb);

    // body-coloured parts: roof panel, pillars, mirrors (and the pickup bed)
    const paint = [];
    paint.push(bx(2 * ht + 0.02, 0.05, P.zRF - P.zRR - 0.02, 0, P.roof - 0.02, (P.zRF + P.zRR) / 2));
    for (const s of [-1, 1]) {
      const bx0 = s * (hb + 0.012), tx0 = s * (ht + 0.012), by0 = yB - 0.02;
      paint.push(strut(V3(bx0, by0, P.zGF), V3(tx0, P.roof, P.zRF), 0.06));                              // A pillar
      paint.push(strut(V3(bx0, by0, zb), V3(tx0, P.roof, (P.zRF + P.zRR) / 2), 0.06));                    // B pillar
      paint.push(strut(V3(bx0, by0, P.zGR), V3(tx0, P.roof, P.zRR), 0.06));                              // C pillar
      paint.push(bx(0.12, 0.1, 0.2, s * (W / 2 + 0.06), yB - 0.02, P.zGF - 0.15));                       // mirror
    }
    const trim = [], chrome = [], head = [], tail = [], plate = [];
    if (type === 2) {   // pickup bed: side walls, tailgate and a dark liner
      const bedMid = (P.zGR + zr) / 2, bedLen = P.zGR - zr;
      for (const s of [-1, 1]) paint.push(bx(0.07, 0.3, bedLen, s * (W / 2 - 0.07), yD + 0.14, bedMid));
      paint.push(bx(W - 0.14, 0.3, 0.07, 0, yD + 0.14, zr + 0.035));
      trim.push(bx(W - 0.2, 0.02, bedLen - 0.1, 0, yD + 0.012, bedMid));
    }

    // trims: bumpers, grille, door shuts, sill, exhausts (and the sport spoiler)
    trim.push(bx(W * 0.98, 0.14, 0.12, 0, y0 + 0.06, h));
    trim.push(bx(W * 0.98, 0.14, 0.12, 0, y0 + 0.06, -h));
    const gh = Math.max(0.06, P.yNose - y0 - 0.3), gy = y0 + 0.2 + gh / 2;
    trim.push(bx(W * 0.5, gh, 0.04, 0, gy, h + 0.07));
    chrome.push(bx(W * 0.5, 0.015, 0.03, 0, gy + gh / 2 - 0.01, h + 0.09));
    for (const s of [-1, 1]) {
      trim.push(bx(0.012, yB - y0 - 0.16, 0.012, s * (W / 2 + 0.004), (yB + y0 + 0.16) / 2, zb));
      trim.push(bx(0.012, 0.012, L * 0.7, s * (W / 2 + 0.004), y0 + 0.1, 0));
      chrome.push(bx(0.02, 0.025, 0.12, s * (W / 2 + 0.012), yB - 0.14, zb + 0.35));
      head.push(bx(0.34, 0.1, 0.05, s * W * 0.32, P.yNose - 0.08, h + 0.06));
      tail.push(bx(0.34, 0.1, 0.05, s * W * 0.32, yD - 0.18, -h - 0.06));
      const cy = new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8);
      trim.push([cy, xf(s * 0.25, y0 + 0.05, -h - 0.04, 1, 1, 1, Math.PI / 2, 0, 0)]);
    }
    plate.push(bx(0.5, 0.12, 0.01, 0, y0 + 0.06, h + 0.08));
    plate.push(bx(0.5, 0.12, 0.01, 0, y0 + 0.2, -h - 0.08));
    if (type === 1) {   // sport spoiler
      trim.push(bx(W * 0.8, 0.04, 0.2, 0, yD + 0.18, -h + 0.2));
      for (const s of [-1, 1]) trim.push(bx(0.03, 0.18, 0.04, s * W * 0.3, yD + 0.08, -h + 0.2));
    }

    GEO[type] = {
      T, paint: mergeParts([[gBody, new THREE.Matrix4()], ...paint]), glass: gGlass,
      trim: mergeParts(trim), chrome: mergeParts(chrome), head: mergeParts(head), tail: mergeParts(tail), plate: mergeParts(plate),
      seat: V3(0, P.seatY, zb / 2)
    };
    return GEO[type];
  }

  // ---- car assembly: a few merged meshes plus four wheels ----
  function buildCar(type, color) {
    const G = typeGeo(type), WG = wheelGeo(), T = G.T, W = T.W, L = T.L, c = colorOf(color);
    const g = new THREE.Group();
    const addM = (geo, m, shadow) => { const o = new THREE.Mesh(geo, m); o.castShadow = !!shadow; g.add(o); return o; };
    addM(G.paint, paintM(c), true);
    addM(G.glass, M.glass());
    addM(G.trim, M.trim());
    addM(G.chrome, M.chrome());
    addM(G.head, M.head());
    addM(G.tail, M.tail());
    addM(G.plate, M.plate());
    const wheels = [];
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {   // the first two are the front wheels
      const p = new THREE.Group();
      p.position.set(sx * (W / 2 - 0.1), R, sz * L * 0.32);
      const tyre = new THREE.Mesh(WG.tyre, M.tyre()); tyre.castShadow = true;
      const rim = new THREE.Mesh(WG.rim, M.rim());
      p.add(tyre, rim); g.add(p); wheels.push(p);
    }
    g.userData = { wheels, T, seat: G.seat.clone() };
    return g;
  }

  // a plain box car with the same contract, used only if the detailed build throws
  function plainCar(type, color) {
    const T = dimsOf(type), W = T.W, L = T.L, g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, 0.6, L), paintM(colorOf(color)));
    body.position.y = 0.66; g.add(body);
    const wheels = [];
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const p = new THREE.Group(); p.position.set(sx * (W / 2 - 0.1), R, sz * L * 0.32);
      p.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.24, 10).rotateZ(Math.PI / 2), M.tyre()));
      p.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 8).rotateZ(Math.PI / 2), M.rim()));
      g.add(p); wheels.push(p);
    }
    g.userData = { wheels, T, seat: V3(0, 0.9, 0) };
    return g;
  }

  GX.models.car = (type, color) => {
    try {
      if (type === 4) return GX.models.kart ? GX.models.kart(color) : GX.api.makeKart(color);   // the kart has its own model
      if (!PROF[type]) return plainCar(type, color);
      return buildCar(type, color);
    } catch (e) {
      console.warn('car model failed:', e);
      return plainCar(type, color);
    }
  };
})();
