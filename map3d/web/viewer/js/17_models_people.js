// ---------------------------------------------------------------- Ctrl+G game: nicer people, kart, plane and parachute models
// Registers GX.models.human / kart / plane / canopy (the built-in boxes in 16_game.js are the fallback when these are not set).
// Procedural only. Geometries are shared and cached; materials go through a small cache. Contracts are listed in
// handoff/task-12-people-kart-models.md (animHuman, the kart wheel spin, the plane door/light/props, the canopy origin at the feet).
(() => {
  if (typeof GX === 'undefined' || !GX.models) return;
  const TAU = Math.PI * 2, V3 = THREE.Vector3;
  const GEO = new Map(), MAT = new Map();
  const geo = (key, make) => { let g = GEO.get(key); if (!g) GEO.set(key, g = make()); return g; };
  const mat = (c, o = {}) => {
    const k = c + '|' + JSON.stringify(o); let m = MAT.get(k);
    if (!m) MAT.set(k, m = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0.1 }, o)));
    return m;
  };
  const SPH = () => geo('sph', () => new THREE.SphereGeometry(1, 16, 12));
  const boxG = (w, h, d) => geo('box_' + w + '_' + h + '_' + d, () => new THREE.BoxGeometry(w, h, d));
  const cylG = (rt, rb, h, n = 14) => geo('cyl_' + rt + '_' + rb + '_' + h + '_' + n, () => new THREE.CylinderGeometry(rt, rb, h, n));
  const capG = (r, L) => geo('cap_' + r + '_' + L, () => new THREE.CapsuleGeometry(r, L, 6, 12));
  const torG = (R, t) => geo('tor_' + R + '_' + t, () => new THREE.TorusGeometry(R, t, 8, 20));
  const mesh = (gm, m, x = 0, y = 0, z = 0, sh = false) => {
    const o = new THREE.Mesh(gm, m); o.position.set(x, y, z); o.castShadow = sh; return o;
  };
  // unit sphere scaled to an ellipsoid
  const ell = (sx, sy, sz, m, x, y, z, sh = false) => { const o = mesh(SPH(), m, x, y, z, sh); o.scale.set(sx, sy, sz); return o; };
  // a capsule spanning from the origin down to -d (round ends, so consecutive segments join smoothly)
  const seg = (r, d, m, sh = false) => mesh(capG(r, Math.max(0.001, d - 2 * r)), m, 0, -d / 2, 0, sh);

  // ---------------------------------------------------------------- human (faces +z, feet at y = 0, about 1.8 m)
  const SKIN = 0xd9a584;
  const HAIR = [0x2a1d14, 0x5a3a1f, 0x141414, 0x8a6a3a, 0xa8742e];
  function makeHuman(color) {
    const g = new THREE.Group();
    const skin = mat(SKIN, { roughness: 0.65 }), skinD = mat(0xb9855f, { roughness: 0.7 });
    const cloth = mat(color, { roughness: 0.75 }), shirt = mat(0xe8e8e2, { roughness: 0.85 });
    const pants = mat(0x2b3550, { roughness: 0.85 }), belt = mat(0x2a211a, { roughness: 0.45 }), metal = mat(0xb0b4ba, { metalness: 0.7, roughness: 0.3 });
    const shoe = mat(0x1c1c1f, { roughness: 0.5 }), white = mat(0xf3f3f3, { roughness: 0.3 }), iris = mat(0x1d2a3a, { roughness: 0.3 });
    const hairM = mat(HAIR[(color >>> 4) % HAIR.length], { roughness: 0.9 }), lip = mat(0x8c4a3c, { roughness: 0.6 });

    // torso (jacket), pelvis, belt, collar and a shirt front
    const torso = mesh(capG(0.17, 0.36), cloth, 0, 1.2, 0, true); torso.scale.set(1.15, 1, 0.8); g.add(torso);
    g.add(ell(0.19, 0.13, 0.16, pants, 0, 0.92, 0, true));
    const beltM = mesh(cylG(0.2, 0.2, 0.05, 20), belt, 0, 0.99, 0); beltM.scale.set(1.05, 1, 0.78); g.add(beltM);
    g.add(mesh(boxG(0.05, 0.045, 0.02), metal, 0, 0.99, 0.158));
    const collar = mesh(torG(0.095, 0.022), shirt, 0, 1.52, 0); collar.rotation.x = Math.PI / 2; collar.scale.set(1.1, 0.8, 1); g.add(collar);
    g.add(mesh(boxG(0.2, 0.3, 0.03), shirt, 0, 1.3, 0.142));
    g.add(mesh(cylG(0.055, 0.06, 0.16, 12), skin, 0, 1.6, 0));                 // neck

    // head: skull, jaw, ears, eyes, brows, nose hint, mouth, hair (or a cap)
    const head = new THREE.Group(); head.position.set(0, 1.66, 0); g.add(head);
    head.add(ell(0.12, 0.13, 0.13, skin, 0, 0, 0, true));
    head.add(ell(0.095, 0.075, 0.1, skin, 0, -0.065, 0.012));
    for (const s of [-1, 1]) {
      head.add(ell(0.026, 0.03, 0.02, skin, s * 0.118, -0.005, 0));
      head.add(ell(0.024, 0.018, 0.012, white, s * 0.046, 0.014, 0.118));
      head.add(ell(0.011, 0.011, 0.008, iris, s * 0.046, 0.014, 0.13));
      head.add(ell(0.035, 0.009, 0.012, hairM, s * 0.047, 0.045, 0.117));
    }
    head.add(ell(0.018, 0.03, 0.025, skinD, 0, -0.022, 0.128));
    head.add(mesh(boxG(0.05, 0.008, 0.01), lip, 0, -0.06, 0.12));
    // upper half of an ellipsoid: a hair cap or a cap crown
    const dome = (sx, sy, sz, m, x, y, z) => { const o = mesh(geo('hemi', () => new THREE.SphereGeometry(1, 16, 10, 0, TAU, 0, Math.PI / 2)), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
    if ((color >>> 6) % 3 === 0) {          // a cap with a brim
      const capM = mat(color, { roughness: 0.7 });
      head.add(dome(0.134, 0.085, 0.142, capM, 0, 0.05, 0));
      head.add(ell(0.11, 0.006, 0.08, capM, 0, 0.052, 0.14));
    } else {
      head.add(dome(0.128, 0.078, 0.138, hairM, 0, 0.06, 0));
      head.add(ell(0.12, 0.075, 0.065, hairM, 0, -0.005, -0.085, true));
    }

    // arms: pivots at the shoulders (x = +/-0.3, y = 1.48); sleeves, forearms, cuffs and hands hang from them
    const arm = side => {
      const p = new THREE.Group(); p.position.set(side * 0.3, 1.48, 0); g.add(p);
      p.add(ell(0.085, 0.085, 0.09, cloth, 0, 0, 0));                         // shoulder joint
      p.add(seg(0.065, 0.3, cloth, true));
      const fore = new THREE.Group(); fore.position.set(0, -0.3, 0); p.add(fore);
      fore.add(seg(0.05, 0.26, skin));
      fore.add(mesh(cylG(0.056, 0.052, 0.04, 12), shirt, 0, -0.245, 0));
      const hand = new THREE.Group(); hand.position.set(0, -0.26, 0); fore.add(hand);
      hand.add(ell(0.045, 0.07, 0.03, skin, 0, -0.075, 0));
      hand.add(ell(0.015, 0.035, 0.018, skin, 0, -0.05, 0.035));
      return p;
    };
    const armL = arm(1), armR = arm(-1);

    // legs: pivots at the hips (x = +/-0.12, y = 0.9); thigh, knee, shin and shoe
    const leg = side => {
      const p = new THREE.Group(); p.position.set(side * 0.12, 0.9, 0); g.add(p);
      p.add(seg(0.085, 0.46, pants, true));
      const shin = new THREE.Group(); shin.position.set(0, -0.46, 0); p.add(shin);
      shin.add(seg(0.07, 0.42, pants));
      shin.add(ell(0.095, 0.065, 0.16, shoe, 0, -0.375, 0.05, true));
      return p;
    };
    const legL = leg(1), legR = leg(-1);

    g.userData = { armL, armR, legL, legR, torso, head };
    return g;
  }

  // ---------------------------------------------------------------- go-kart (faces +z, about 2.2 x 1.3 m, wheels at y = 0.2)
  const KART_FALLBACK = { name: 'kart', L: 2.2, W: 1.3, hb: 0.2, hc: 0.1, lc: 0.1, cz: 0, top: 30, acc: 15, r: 0.2 };
  const tyreG = () => geo('tyre', () => new THREE.CylinderGeometry(0.2, 0.2, 0.2, 18).rotateZ(Math.PI / 2));
  const rimDiscG = () => geo('rimdisc', () => new THREE.CylinderGeometry(0.12, 0.12, 0.18, 14).rotateZ(Math.PI / 2));
  const spokeG = () => geo('spoke', () => new THREE.BoxGeometry(0.05, 0.2, 0.03));
  const arcG = () => geo('arc', () => new THREE.TorusGeometry(0.36, 0.022, 8, 18, Math.PI));
  function makeKart(color) {
    const g = new THREE.Group();
    const body = mat(color, { metalness: 0.35, roughness: 0.35 }), dark = mat(0x171717, { roughness: 0.7 }), seatM = mat(0x1d1d1f, { roughness: 0.8 });
    const tyre = mat(0x0c0c0c, { roughness: 0.92 }), rimM = mat(0xc9cdd3, { metalness: 0.85, roughness: 0.28 }), steel = mat(0x8a8f96, { metalness: 0.8, roughness: 0.35 });
    const white = mat(0xf4f4f4, { roughness: 0.5 }), red = mat(0xd42a1e, { roughness: 0.5 }), exh = mat(0x5a4c44, { metalness: 0.6, roughness: 0.5 });

    g.add(mesh(boxG(0.9, 0.05, 1.9), dark, 0, 0.24, 0));                    // chassis tray
    g.add(ell(0.34, 0.13, 0.4, body, 0, 0.33, 0.72, true));                   // nose cowl
    for (const s of [-1, 1]) {                                                // side pods
      const pod = mesh(capG(0.1, 0.85), body, s * 0.36, 0.34, 0, true); pod.rotation.x = Math.PI / 2; g.add(pod);
    }
    g.add(mesh(boxG(0.42, 0.24, 0.44), dark, 0, 0.4, -0.75, true));           // engine block
    g.add(mesh(cylG(0.08, 0.08, 0.22, 10), steel, 0, 0.6, -0.7));             // air intake
    const pipe = mesh(cylG(0.035, 0.035, 0.42, 8), exh, 0.3, 0.4, -0.85); pipe.rotation.x = Math.PI / 2; g.add(pipe);
    g.add(mesh(arcG(), steel, 0, 0.26, -0.5));                                // roll arch
    // bucket seat: cushion, back, side bolsters
    g.add(mesh(boxG(0.44, 0.08, 0.44), seatM, 0, 0.4, -0.2, true));
    const back = mesh(boxG(0.44, 0.5, 0.07), seatM, 0, 0.66, -0.47, true); back.rotation.x = -0.15; g.add(back);
    for (const s of [-1, 1]) g.add(mesh(boxG(0.07, 0.22, 0.46), seatM, s * 0.25, 0.5, -0.2));
    // steering column and wheel (the wheel faces the driver)
    const column = mesh(cylG(0.02, 0.02, 0.36, 8), steel, 0, 0.6, 0.1); column.rotation.x = 0.85; g.add(column);
    const sw = new THREE.Group(); sw.position.set(0, 0.76, 0.3); sw.rotation.x = -0.6; g.add(sw);
    sw.add(mesh(torG(0.13, 0.018), dark, 0, 0, 0));
    sw.add(mesh(boxG(0.26, 0.02, 0.02), dark, 0, 0, 0));
    sw.add(mesh(boxG(0.02, 0.1, 0.02), dark, 0, -0.05, 0));
    // bumpers, number disc and its ring
    g.add(mesh(boxG(0.8, 0.05, 0.05), steel, 0, 0.22, 1.12));
    g.add(mesh(boxG(0.9, 0.06, 0.06), steel, 0, 0.26, -1.08));
    const disc = mesh(cylG(0.14, 0.14, 0.02, 20), white, 0, 0.36, 1.12); disc.rotation.x = Math.PI / 2; g.add(disc);
    const ring = mesh(torG(0.14, 0.014), red, 0, 0.36, 1.12); g.add(ring);
    // fenders over the wheels
    const wheels = [];
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      g.add(mesh(boxG(0.3, 0.03, 0.5), body, sx * 0.58, 0.44, sz * 0.7));
      const p = new THREE.Group(); p.position.set(sx * 0.58, 0.2, sz * 0.72); g.add(p);
      p.add(mesh(tyreG(), tyre, 0, 0, 0, true));                              // child 0: slick tyre (spins about x)
      const rim = new THREE.Group();                                          // child 1: rim with three spokes (spins about x)
      rim.add(mesh(rimDiscG(), rimM));
      for (let k = 0; k < 3; k++) { const sp = mesh(spokeG(), rimM); sp.rotation.x = k * Math.PI / 3; rim.add(sp); }
      p.add(rim);
      wheels.push(p);
    }
    const T = (GX.api && GX.api.CAR_TYPES && GX.api.CAR_TYPES[4]) || KART_FALLBACK;
    g.userData = { wheels, T, seat: new V3(0, -0.42, -0.2) };
    return g;
  }

  // ---------------------------------------------------------------- turboprop cargo plane (nose +z, cabin floor at y = 0)
  const coneNoseG = () => geo('cone_nose', () => new THREE.ConeGeometry(2.1, 5, 18).rotateX(Math.PI / 2));
  const coneTailG = () => geo('cone_tail', () => new THREE.ConeGeometry(1.6, 6, 16).rotateX(-Math.PI / 2));
  const spinnerG = () => geo('spinner', () => new THREE.ConeGeometry(0.42, 0.6, 14).rotateX(Math.PI / 2));
  const bladeG = () => geo('blade', () => new THREE.BoxGeometry(0.12, 1.6, 0.035));
  function makePlane() {
    const g = new THREE.Group();
    const metal = mat(0xdfe3e8, { metalness: 0.4, roughness: 0.45 }), inner = mat(0x59606b, { roughness: 0.8, side: THREE.DoubleSide });
    const dark = mat(0x23262b, { roughness: 0.6 }), red = mat(0xc8402a, { roughness: 0.5 }), bench = mat(0x2a3f66);
    // cabin shell: 4.2 wide, 3.0 tall, 16 long; the right wall (+x) has a door gap at z = dz +/- door / 2
    const Wc = 4.2, Hc = 3.0, Lc = 16, door = 2.6, dz = -1.0;
    const add = (w, h, d, x, y, z, m = inner) => { const o = mesh(boxG(w, h, d), m, x, y, z, false); g.add(o); return o; };
    add(Wc, 0.15, Lc, 0, 0, 0); add(Wc, 0.15, Lc, 0, Hc, 0); add(0.12, Hc, Lc, -Wc / 2, Hc / 2, 0);
    add(Wc, Hc, 0.12, 0, Hc / 2, Lc / 2); add(Wc, Hc, 0.12, 0, Hc / 2, -Lc / 2);
    const frontLen = Lc / 2 - (dz + door / 2), backLen = (dz - door / 2) + Lc / 2;
    add(0.12, Hc, frontLen, Wc / 2, Hc / 2, Lc / 2 - frontLen / 2); add(0.12, Hc, backLen, Wc / 2, Hc / 2, -Lc / 2 + backLen / 2);
    add(0.12, 0.5, door, Wc / 2, Hc - 0.25, dz);
    for (const z of [-5, -2.5, 0, 2.5, 5]) add(0.5, 0.5, 1.2, -1.7, 0.4, z, bench);      // benches along the left wall
    // a red cheat-line on the outside, broken by the door
    add(0.04, 0.3, Lc * 0.92, -Wc / 2 - 0.08, 1.9, 0, red);
    add(0.04, 0.3, frontLen * 0.9, Wc / 2 + 0.08, 1.9, Lc / 2 - frontLen / 2, red);
    add(0.04, 0.3, backLen * 0.9, Wc / 2 + 0.08, 1.9, -Lc / 2 + backLen / 2, red);
    // the jump light next to the door (its own material: the game toggles it)
    const jl = mesh(boxG(0.3, 0.3, 0.1), new THREE.MeshStandardMaterial({ color: 0x00aa00, emissive: 0x00ff30, emissiveIntensity: 1.2 }), Wc / 2 - 0.2, Hc - 0.7, dz + door / 2 + 0.3);
    g.add(jl); g.userData.light = jl;
    // outside: a flattened nose cone, a tapered tail cone, fin and tailplane, main wing with winglets
    const nose = mesh(coneNoseG(), metal, 0, Hc / 2, Lc / 2 + 2.5, true); nose.scale.set(1, 0.72, 1); g.add(nose);
    const tail = mesh(coneTailG(), metal, 0, Hc / 2, -Lc / 2 - 3, true); tail.scale.set(1, 0.95, 1); g.add(tail);
    g.add(mesh(boxG(0.3, 3.5, 3), metal, 0, Hc + 1.3, -Lc / 2 - 1, true));
    g.add(mesh(boxG(0.31, 0.5, 2.6), red, 0, Hc + 2.9, -Lc / 2 - 1));
    g.add(mesh(boxG(8, 0.16, 1.8), metal, 0, 2.5, -10.5, true));
    g.add(mesh(boxG(26, 0.3, 3.4), metal, 0, Hc + 0.3, 1.5, true));
    for (const s of [-1, 1]) g.add(mesh(boxG(0.12, 1.1, 0.9), metal, s * 13.05, Hc + 0.85, 1.5));
    // turboprop nacelles on the wing, each with a spinner and a 3-blade prop that spins about z
    const props = [];
    for (const s of [-1, 1]) {
      const nac = mesh(capG(0.5, 2.7), dark, s * 6, 2.7, 3.0, true); nac.rotation.x = Math.PI / 2; g.add(nac);
      g.add(mesh(spinnerG(), metal, s * 6, 2.7, 5.15, true));
      const prop = new THREE.Group(); prop.position.set(s * 6, 2.7, 4.95); g.add(prop);
      for (let k = 0; k < 3; k++) {
        const blade = new THREE.Group(); blade.rotation.z = k * TAU / 3 + (s > 0 ? 0 : 0.4); prop.add(blade);
        blade.add(mesh(bladeG(), dark, 0, 0.8, 0));
      }
      props.push(prop);
    }
    g.userData.props = props;
    g.userData.door = new V3(Wc / 2 + 0.2, 0.9, dz);
    return g;
  }

  // ---------------------------------------------------------------- parachute: 12 gores, scalloped rim, suspension lines
  // The canopy top is at 6.5 m above the origin (the jumper's feet); the lines end on a harness ring at 1.55 m.
  const CN = { R: 4.5, KY: 0.55, TOP: 6.5, N: 12, SUB: 8, ROWS: 10, SCALLOP: 0.13, HARNESS_Y: 1.55, HARNESS_R: 0.22 };
  const canopyMatCache = { m: null };
  function makeCanopy() {
    const g = new THREE.Group();
    const { R, KY, TOP, N, SUB, ROWS, SCALLOP, HARNESS_Y, HARNESS_R } = CN;
    const yc = TOP - R * KY, NC = N * SUB;
    // the rim is lowest at the middle of each gore and scallops up at the seams
    const thetaMax = phi => Math.PI / 2 - SCALLOP * Math.abs(2 * ((phi / TAU * N) % 1) - 1);
    // a point on the dome; k scales it about the apex-rim centre (k > 1 lifts line work off the fabric)
    const pt = (phi, t, out, k = 1) => {
      const a = thetaMax(phi) * t, s = Math.sin(a) * R * k;
      out.push(s * Math.cos(phi), yc + Math.cos(a) * KY * R * k, s * Math.sin(phi));
    };
    const pos = [], col = [], idx = [];
    const cA = new THREE.Color(0xf4f4f0), cB = new THREE.Color(0xd9402f);
    for (let i = 0; i <= NC; i++) {
      const phi = i / NC * TAU, c = (Math.min(N - 1, Math.floor(i / SUB)) % 2) ? cB : cA;
      for (let j = 0; j <= ROWS; j++) { pt(phi, j / ROWS, pos); col.push(c.r, c.g, c.b); }
    }
    for (let i = 0; i < NC; i++) for (let j = 0; j < ROWS; j++) {
      const a = i * (ROWS + 1) + j, b = (i + 1) * (ROWS + 1) + j;
      idx.push(a, b, b + 1, a, b + 1, a + 1);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    cg.setIndex(idx); cg.computeVertexNormals();
    if (!canopyMatCache.m) canopyMatCache.m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const dome = new THREE.Mesh(cg, canopyMatCache.m); dome.castShadow = true; g.add(dome);
    // ribs along the seams, a dark rim, and suspension lines from the gore bottoms and seams to the harness
    const lines = [];
    const seg2 = (a, b) => lines.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    for (let k = 0; k < N; k++) {
      const phi = k / N * TAU;
      for (let j = 0; j < ROWS; j++) { const a = [], b = []; pt(phi, j / ROWS, a, 1.01); pt(phi, (j + 1) / ROWS, b, 1.01); seg2(a, b); }
    }
    for (let i = 0; i < NC; i++) {
      const a = [], b = []; pt(i / NC * TAU, 1, a, 1.01); pt((i + 1) / NC * TAU, 1, b, 1.01); seg2(a, b);
    }
    for (let k = 0; k < N; k++) {
      const phiC = (k + 0.5) / N * TAU, phiS = k / N * TAU;
      const rimC = []; pt(phiC, 1, rimC, 0.995);
      const rimS = []; pt(phiS, 1, rimS, 0.995);
      seg2(rimC, [HARNESS_R * Math.cos(phiC), HARNESS_Y, HARNESS_R * Math.sin(phiC)]);
      seg2(rimS, [HARNESS_R * Math.cos(phiS) * 0.9, HARNESS_Y, HARNESS_R * Math.sin(phiS) * 0.9]);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1e1e1e })));
    return g;
  }

  // ---------------------------------------------------------------- register (16_game.js calls these when they are set)
  GX.models.human = makeHuman;
  GX.models.kart = makeKart;
  GX.models.plane = makePlane;
  GX.models.canopy = makeCanopy;
})();
