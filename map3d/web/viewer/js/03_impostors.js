// ---------------------------------------------------------------- billboard impostors (instanced, GPU-side facing)
// Far tree billboards: the atlas and their shader live in 19_trees.js.
let treeTex = null;
function makeImpostors(arr, n) {
  treeTex = treeTex || makeTreeAtlas();
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const ib = new THREE.InstancedInterleavedBuffer(arr, 6);
  geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  geo.setAttribute('iSize', new THREE.InterleavedBufferAttribute(ib, 2, 3));
  geo.setAttribute('iTint', new THREE.InterleavedBufferAttribute(ib, 1, 5));
  geo.instanceCount = n;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTex: { value: treeTex }, uColor: { value: new THREE.Color() } }]);
  uniforms.uBF = heightU.uTF;   // far trees follow the tree height, not the building height
  impostorUniforms.push(uniforms);
  const mat = treeImpostorMaterial(uniforms);
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false; m.userData.impostor = true; m.userData.n = n; m.userData.role = 'tree'; m.userData.group = 'tree';
  return m;
}

