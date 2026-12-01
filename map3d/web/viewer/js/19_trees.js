// ---------------------------------------------------------------- trees: leaf shading, wind sway and far impostors
// Loaded after 03_impostors.js (shared scope). Three things, all viewer-side, so existing poster databases work unchanged:
//   1. Near tree meshes: a height shade (the crown's base is darker, its top lighter) multiplied into the tree colour, and a
//      wind sway in the vertex shader (the top moves, the base does not). Wind is off under load (PERF.potato or aggr > 0.5).
//   2. Far impostors: a two-shape atlas (a round crown and a tiered conifer) with soft alpha edges (alpha to coverage, so no
//      sorting) and a light falloff from the top. Each tree picks its shape from a hash of its position.
//   3. A per-frame tick (treeWindTick) that feeds the shared time and amplitude uniforms.

const TREE_WIND = { time: { value: 0 }, amp: { value: 1 } };   // shared by every patched tree material
function treeWindTick() {
  TREE_WIND.amp.value = (PERF.potato || PERF.aggr > 0.5) ? 0 : 1;   // under load the trees stand still
  TREE_WIND.time.value = performance.now() / 1000;
}

// Patches a tree material (after heightScale and cutMaterial, so aBase and the scaled height are already in place).
// lit: the visible crown material (gets the height shade); the shadow (depth) material only needs the same sway, so the
// shadows follow the moving crowns.
function treeLeafPatch(mat, lit) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uTreeTime = TREE_WIND.time; sh.uniforms.uTreeAmp = TREE_WIND.amp;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTreeTime; uniform float uTreeAmp; varying float vTreeAo;')
      .replace('#include <project_vertex>', `{
          // height above the crown's base, in scene metres (heightScale has already scaled it)
          float hgt = max(transformed.y - aBase, 0.0);
          vTreeAo = mix(0.52, 1.06, smoothstep(0.5, 8.0, hgt));   // dark low down, light at the top
          float sw = smoothstep(1.0, 9.0, hgt);                  // the top moves most, the base not at all
          float gust = 0.6 + 0.4 * sin(uTreeTime * 0.37 + transformed.x * 0.05 + transformed.z * 0.04);
          float ph = uTreeTime * 1.7 + transformed.x * 0.21 + transformed.z * 0.17 + aBase * 0.9;
          transformed.x += uTreeAmp * sw * sw * 0.45 * gust * sin(ph);
          transformed.z += uTreeAmp * sw * sw * 0.25 * gust * cos(ph * 0.8);
        }
        #include <project_vertex>`);
    if (lit) sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTreeAo;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTreeAo;');
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + (lit ? 'tl' : 'td');
}

// Far impostor atlas: two 96 x 160 shapes side by side. Left: a round, lobed crown on a trunk. Right: a tiered conifer.
// Drawn in greys (the theme's tree colour is multiplied in by the shader). The edge fades to transparent instead of a hard
// cut-out, and the lower part is shaded so the crown reads as a volume.
function makeTreeAtlas() {
  const W = 96, H = 160;
  const c = document.createElement('canvas'); c.width = 2 * W; c.height = H;
  const g = c.getContext('2d');
  let seed = 7;                                              // fixed seed: the picture is the same on every load
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const soft = 'filter' in g;                                 // a light blur softens the foliage where supported
  for (let v = 0; v < 2; v++) {
    const ox = v * W;
    g.save(); g.beginPath(); g.rect(ox, 0, W, H); g.clip();
    // trunk (opaque, a little darker than the crown so it reads at distance)
    g.fillStyle = '#8c8c8c'; g.fillRect(ox + W / 2 - 2.5, H * 0.6, 5, H * 0.4);
    if (soft) g.filter = 'blur(1.2px)';
    if (v === 0) {
      // round crown: clumps, drawn bottom to top, each with a lit upper-left and a fading rim
      const clumps = [];
      for (let i = 0; i < 30; i++) {
        const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd());
        clumps.push([ox + W / 2 + Math.cos(a) * d * W * 0.36, H * 0.4 + Math.sin(a) * d * H * 0.24, 9 + rnd() * 11]);
      }
      clumps.sort((p, q) => q[1] - p[1]);
      for (const [x, y, r] of clumps) {
        const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#d0d0d0');
        gr.addColorStop(0.9, '#7a7a7a'); gr.addColorStop(1, 'rgba(122,122,122,0)');
        g.fillStyle = gr;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    } else {
      // conifer: four tiers, each a triangle with a slightly broader base, from a narrow top to a wide bottom
      const cx = ox + W / 2;
      for (let k = 0; k < 4; k++) {
        const base = H * (0.9 - k * 0.19), half = W * (0.46 - k * 0.09), apex = base - H * 0.34;
        const gr = g.createLinearGradient(cx - half, apex, cx + half, base);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#d8d8d8'); gr.addColorStop(1, '#7e7e7e');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(cx, apex); g.lineTo(cx + half, base); g.lineTo(cx - half, base); g.closePath(); g.fill();
      }
    }
    if (soft) g.filter = 'none';
    // the underside of the foliage is in shadow
    g.globalCompositeOperation = 'source-atop';
    const shade = g.createLinearGradient(0, H * 0.1, 0, H * 0.7);
    shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.38)');
    g.fillStyle = shade; g.fillRect(ox, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace; return tex;
}

// Shader for the instanced far trees (called from makeImpostors in 03_impostors.js).
function treeImpostorMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms, fog: true, side: THREE.DoubleSide,
    alphaToCoverage: true,                 // the soft alpha edge becomes coverage: no sorting, no hard cut-out
    vertexShader: `
      attribute vec3 iPos; attribute vec2 iSize; attribute float iTint; uniform float uBF;
      varying vec2 vUv; varying float vTint;
      #include <fog_pars_vertex>
      void main() {
        vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        vec3 wp = iPos + right * position.x * iSize.x + vec3(0.0, 1.0, 0.0) * position.y * iSize.y * uBF;
        vec4 mvPosition = viewMatrix * modelMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        // pick the crown shape from the tree's position: a hash, so the forest is a mix of round and conifer
        float shape = step(0.5, fract(sin(dot(iPos.xz, vec2(12.9898, 78.233))) * 43758.5453));
        vUv = vec2((uv.x + shape) * 0.5, uv.y); vTint = iTint;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D uTex; uniform vec3 uColor; varying vec2 vUv; varying float vTint;
      #include <fog_pars_fragment>
      void main() {
        vec4 t = texture2D(uTex, vUv);
        if (t.a < 0.03) discard;
        float lit = mix(0.8, 1.06, vUv.y);     // light falls from above: the top of the crown is brighter
        gl_FragColor = vec4(uColor * vTint * t.rgb * 0.85 * lit, t.a);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
