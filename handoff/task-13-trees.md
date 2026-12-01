# Task 13: nicer trees (viewer)

Goal: improve tree look in the 3D viewer without regenerating posters: silhouettes/shading, per-vertex AO and
tops-lighter gradient, per-tree colour variation, wind sway (off under PERF.aggr/potato), better far-LOD impostors.
New code goes in map3d/web/viewer/js/19_trees.js with minimal hooks in existing files.

Status: implemented in viewer; node --check and static export run (see below). Not checked in a browser (rule: no browser tools for this task), so the GLSL is unverified at run time.

What changed
- 19_trees.js (new): TREE_WIND uniforms + treeWindTick(); treeLeafPatch(mat, lit) adds to tree meshes a height shade
  (dark at crown base, light at top, from transformed.y - aBase) and a wind sway (top moves, base fixed); depth material gets the sway too.
  makeTreeAtlas(): 2-shape billboard atlas (round crown + tiered conifer) with soft alpha; treeImpostorMaterial(): alphaToCoverage,
  shape picked by position hash, light falloff from the top.
- 03_impostors.js: old makeTreeTexture and the inline ShaderMaterial removed; now calls makeTreeAtlas / treeImpostorMaterial.
- 05_imagery.js: treeLeafPatch calls for tree mesh material and tree depth material (2 lines).
- 14_settings.js: treeWindTick() call in the frame loop (1 line).

Wind is off when PERF.potato or PERF.aggr > 0.5.

Limitations
- Near-tree silhouettes cannot be changed in the viewer: the mesh has no species/kind per tree. Real conifer vs. round
  crowns need map3d/ground/trees.py to emit a per-face kind and a regenerated poster DB.
- Per-tree colour variation already existed (treeVar, TREE_SHIFTS); not changed.
- Impostor shape per tree is a hash of position, not a real species.

Files touched: map3d/web/viewer/js/19_trees.js (new), 03_impostors.js, 05_imagery.js, 14_settings.js, this file.

Next steps: browser check of the look and FPS (by the user); if real species are wanted, add kind to trees.py and regenerate.
