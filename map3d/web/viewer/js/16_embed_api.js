// ---------------------------------------------------------------- Embedding API (postMessage)
// A host page that shows this viewer in an iframe (?embed=1) can drive it. Every command is a message to the frame:
//   { vvd: 'map', cmd: 'camera',    lat, lon, dist, pitch, bearing, dur }   fly there (dist in metres, pitch 5-85 deg, bearing = compass deg, dur ms)
//   { vvd: 'map', cmd: 'highlight', kind: 'point'|'line'|'polygon', coords: [[lon, lat], ...], color, fly: {...camera args} }
//   { vvd: 'map', cmd: 'clear' }                                            remove the highlight
//   { vvd: 'map', cmd: 'orbit', on: true|false, speed }                     slow turn around the current target
// The viewer answers { vvd: 'map', event: 'ready' } once the first tiles are drawn, { event: 'arrived' } at the end of a
// flight, and { event: 'error', message } when a command fails.
// Initial camera from the address: ?lat=&lon=&dist=&pitch=&bearing= (applied at once, without the saved camera).
const embedApi = (() => {
  const K_LAT = 111132.0, K_LON = 111320.0 * Math.cos(CFG.geo.lat * Math.PI / 180);
  const toModel = (lon, lat) => ({ x: (lon - CFG.geo.lon) * K_LON, z: -(lat - CFG.geo.lat) * K_LAT });
  const inside = (m) => Math.abs(m.x) <= H * 0.98 && Math.abs(m.z) <= H * 0.98;
  const say = (o) => { try { if (window.parent !== window) window.parent.postMessage(Object.assign({ vvd: 'map' }, o), '*'); } catch (e) {} };
  const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const drape = (x, z) => placeSearch.groundAt(x, z) + 0.7;
  let fly = null, hl = null, hlT0 = 0, hlColor = new THREE.Color(0xffd23f), ready = false;

  function flyTo(a, instant) {
    const m = toModel(+a.lon, +a.lat);
    if (!isFinite(m.x) || !isFinite(m.z) || !inside(m)) throw new Error('outside the model');
    const y = placeSearch.groundAt(m.x, m.z, true);
    const world = new THREE.Vector3(m.x, y, m.z).applyMatrix4(root.matrixWorld);
    const pitch = THREE.MathUtils.clamp(a.pitch == null ? 50 : +a.pitch, 5, 85);
    const dist = THREE.MathUtils.clamp(+a.dist || 700, controls.minDistance, controls.maxDistance);
    let bearing = a.bearing;
    if (bearing == null) {   // keep the compass direction we are looking from
      const d = camera.position.clone().sub(controls.target);
      bearing = Math.atan2(d.x, -d.z) * 180 / Math.PI;
    }
    const toP = world.clone().add(dirFromCompass(+bearing, pitch).multiplyScalar(dist));
    skyDir = null; controls.autoRotate = false; placeSearch.cancelFly();
    if (instant || !(a.dur > 0)) {
      controls.target.copy(world); camera.position.copy(toP); fly = null; return;
    }
    // rise a little on long trips, so the move reads as a flight rather than a slide
    const from = camera.position.clone(), fromT = controls.target.clone();
    const lift = Math.min(from.distanceTo(toP) * 0.18, H * 0.6);
    fly = { t0: performance.now(), dur: +a.dur, fromT, fromP: from, toT: world, toP, lift };
  }

  function disposeHl() {
    if (!hl) return;
    root.remove(hl);
    hl.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    hl = null;
  }
  const basic = (opacity) => new THREE.MeshBasicMaterial({ color: hlColor, transparent: true, opacity, depthTest: false,
    depthWrite: false, side: THREE.DoubleSide });
  function split(a, b, c, depth, out) {
    const longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    if (depth < 5 && longest > 40) {
      const ab = a.clone().add(b).multiplyScalar(0.5), bc = b.clone().add(c).multiplyScalar(0.5), ca = c.clone().add(a).multiplyScalar(0.5);
      split(a, ab, ca, depth + 1, out); split(ab, b, bc, depth + 1, out); split(ca, bc, c, depth + 1, out); split(ab, bc, ca, depth + 1, out);
      return;
    }
    for (const p of [a, b, c]) out.push(p.x, drape(p.x, p.y), p.y);
  }
  // a street: a draped ribbon some metres wide (WebGL lines are one pixel, too thin to see from the air)
  function ribbon(pts, width) {
    const dense = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(a.distanceTo(b) / 6));
      for (let s = 0; s < n; s++) dense.push(a.clone().lerp(b, s / n));
    }
    dense.push(pts[pts.length - 1]);
    const pos = [], idx = [];
    for (let i = 0; i < dense.length; i++) {
      const p = dense[i], q = dense[Math.min(i + 1, dense.length - 1)], r = dense[Math.max(i - 1, 0)];
      const dx = q.x - r.x, dz = q.y - r.y, len = Math.hypot(dx, dz) || 1, nx = -dz / len * width / 2, nz = dx / len * width / 2;
      pos.push(p.x + nx, drape(p.x + nx, p.y + nz), p.y + nz, p.x - nx, drape(p.x - nx, p.y - nz), p.y - nz);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, basic(0)); m.renderOrder = 52; m.userData.target = 0.85; m.userData.steady = true;
    return m;
  }

  function highlight(a) {
    disposeHl();
    hlColor = new THREE.Color(a.color || 0xffd23f);
    const pts = (a.coords || []).map(c => toModel(+c[0], +c[1])).filter(m => isFinite(m.x) && isFinite(m.z));
    if (!pts.length) throw new Error('no coordinates');
    placeSearch.groundAt(0, 0, true);   // the terrain may have streamed in since the last call
    const V = pts.map(m => new THREE.Vector2(m.x, m.z));
    hl = new THREE.Group(); root.add(hl);
    if (a.kind === 'polygon' && V.length >= 3) {
      const edges = [], fills = [];
      for (let i = 0; i < V.length; i++) {
        const p0 = V[i], p1 = V[(i + 1) % V.length], k = Math.max(1, Math.ceil(p0.distanceTo(p1) / 8));
        for (let s = 0; s < k; s++) {
          const u = p0.clone().lerp(p1, s / k), v = p0.clone().lerp(p1, (s + 1) / k);
          edges.push(u.x, drape(u.x, u.y), u.y, v.x, drape(v.x, v.y), v.y);
        }
      }
      for (const [ia, ib, ic] of THREE.ShapeUtils.triangulateShape(V, [])) split(V[ia], V[ib], V[ic], 0, fills);
      const line = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(edges, 3)),
        new THREE.LineBasicMaterial({ color: hlColor, depthTest: false, transparent: true, opacity: 0 }));
      line.renderOrder = 53; line.userData.target = 1; line.userData.steady = true;
      const fill = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(fills, 3)), basic(0));
      fill.renderOrder = 51; fill.userData.target = +a.fill || 0.22; fill.userData.steady = true;
      hl.add(fill, line);
    } else if (a.kind === 'line' && V.length >= 2) {
      hl.add(ribbon(V, +a.width || 16));
    } else {
      const p = V[0], y = drape(p.x, p.y), r = +a.radius || 40;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 64).rotateX(-Math.PI / 2), basic(0));
      ring.position.set(p.x, y + 0.5, p.y); ring.scale.setScalar(r); ring.renderOrder = 52; ring.userData.target = 0.9;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 12, 1, true), basic(0));
      beam.position.set(p.x, y + 120, p.y); beam.scale.set(r * 0.12 + 0.5, 240, r * 0.12 + 0.5); beam.renderOrder = 52; beam.userData.target = 0.45;
      hl.add(ring, beam);
    }
    hlT0 = performance.now();
    if (a.fly) flyTo(a.fly);
  }
  function clear() { disposeHl(); }

  function update(now) {
    if (!ready && window.__ready) {
      ready = true;
      const lat = parseFloat(QS.get('lat')), lon = parseFloat(QS.get('lon'));
      if (isFinite(lat) && isFinite(lon)) {
        try {
          flyTo({ lat, lon, dist: parseFloat(QS.get('dist')) || 900, pitch: QS.get('pitch') == null ? 50 : +QS.get('pitch'),
            bearing: QS.get('bearing') == null ? 20 : +QS.get('bearing') }, true);
        } catch (e) { /* outside the model: keep the default view */ }
      }
      say({ event: 'ready' });
    }
    if (fly) {
      const k = Math.min(1, (now - fly.t0) / fly.dur), e = ease(k);
      controls.target.lerpVectors(fly.fromT, fly.toT, e);
      camera.position.lerpVectors(fly.fromP, fly.toP, e);
      camera.position.y += Math.sin(Math.PI * e) * fly.lift;
      if (k >= 1) { fly = null; say({ event: 'arrived' }); }
    }
    if (hl) {
      const k = Math.min(1, (now - hlT0) / 700), s = 0.5 + 0.5 * Math.sin((now - hlT0) / 330);
      hl.traverse(o => {
        if (!o.material || o.userData.target == null) return;
        o.material.opacity = o.userData.target * k * (o.userData.steady ? 1 : 0.65 + 0.35 * s);
      });
    }
  }
  const loop = (now) => { try { update(now); } catch (e) { /* never stop the viewer over the host's commands */ } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  ['pointerdown', 'wheel'].forEach(ev => renderer.domElement.addEventListener(ev, () => { fly = null; }, { passive: true }));

  addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.vvd !== 'map' || e.source !== window.parent) return;   // only the page that embeds us
    try {
      if (d.cmd === 'camera') flyTo(d, !(d.dur > 0));
      else if (d.cmd === 'highlight') highlight(d);
      else if (d.cmd === 'clear') clear();
      else if (d.cmd === 'orbit') { controls.autoRotate = !!d.on; controls.autoRotateSpeed = +d.speed || 0.6; if (d.on) { skyDir = null; fly = null; } }
      else if (d.cmd === 'ping') say({ event: ready ? 'ready' : 'loading' });
    } catch (err) { say({ event: 'error', message: String((err && err.message) || err), cmd: d.cmd }); }
  });
  return { flyTo, highlight, clear };
})();
