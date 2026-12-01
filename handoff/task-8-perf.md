# Task 8: game performance

Status: done (edits applied, `node --check` passes, static export builds to scratchpad\perf). Not measured in a browser; gains are estimates. Lead to verify fps in the browser after merge.

## Goal
Optimise the Ctrl+G game hot paths in `map3d/web/viewer/js/16_game.js` without changing behaviour:
height-map rasteriser (hfRole / rasterGen / hfStep), per-frame allocations (chaseCamera clones, planeStep,
minimap drawMap, updateTrails, carPts / updateCar arrays), car / dust / skid counts scaled by PERF,
redundant surf() calls, throttled hfManage.

## Findings / changes (behaviour kept)
- Height map: pinhole pass uses one reused scratch array (was 3x `h.slice()` per tile) and no per-cell array literal; triangle fill uses precomputed barycentric coefficients (2 mul-add per pixel instead of 2 divisions); raw index/position arrays instead of getX calls; evicted height maps are pooled (max 4) instead of GC'd.
- surf(): no closure allocated per call (nearH helper).
- updateCar: no probe object, no carPts arrays, no pts/map/spread arrays (carPtsF writes into a Float64Array; wheel contacts unrolled).
- chaseCamera: no clone per frame. move(): no arrays per frame. updateFoot: no [1,-1] literal per car.
- Trails: no array literal per streak per frame, no V3 allocations.
- Minimap: road segments deduplicated with a per-segment stamp (no Set, no nearbyRoads array), points written to scalars (no array per point), redrawn at ~15 Hz (8 Hz on Potato or gfx > 0.5) instead of 20 Hz.
- HUD: speed/alt textContent only cleared when non-empty; net text only written on change.
- PERF scaling: car target 16 (10 when aggr > 0.5, 6 on Potato); dust puffs skipped on Potato and thinned by up to 50% at high aggr.
- Not done: tileAt still linear-scans tileList on a lastTile miss (tileList is mutated by push/splice, so a safe index needs invalidation); hfManage kept at 0.3 s.

## Files touched
- `map3d/web/viewer/js/16_game.js` (small targeted edits only)

## Next steps
- Lead: test fps in the browser (Ctrl+G, drive a car, fly, check the minimap). Measure the height-map build time per tile.
- Optional: a grid index for tileAt if profiling shows it hot with many cars.
