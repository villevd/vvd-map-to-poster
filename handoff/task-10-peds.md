# Task 10: pedestrians (18_peds.js)

## Goal
Up to 60 low-poly pedestrians walking along road edges near the player in the Ctrl+G game. Spawn/despawn in a 25-200 m ring, stand on GX.api.surf height, blocked by walls (height jump), flee fast cars (over 6 m/s and coming their way), get knocked down by cars over 6 m/s (fall, thud, lie, then get up or fade out). Instanced rendering, cleaned up on 'leave'.

## Status
Done, syntax checked, static export built. Not browser-tested (lead tests after merge). Not committed.

## Design
- Six InstancedMesh parts (torso, head, legL, legR, armL, armR), MAXP = 60 slots, one matrix per part per person, per-instance colours for shirt, trousers and skin. Shadows only when PERF.gfx < 0.5 and not potato.
- Walk: targets are road samples from GX.api.roads().spawn (nearbyRoads), offset 4-6 m to the person's side. Turn-around when no target is ahead.
- Count: 60 * (1 - 0.7 * PERF.aggr), zero on potato. Spawn ring 25-185 m, despawn beyond 205 m.
- Wall stop: surf() jump > 0.45 ahead or null height map; turn round.
- Flee: cars over 6 m/s whose path passes within 4.5 m laterally and within 3 s; plus stepping aside for the player on foot.
- Hit: car over 6 m/s inside its footprint. States fall (0.35 s) -> lie (2.5-4.5 s) -> up or gone (shrink).
- Thud via GX.api.toneHit and GX.api.noiseHit (throttled, only within 90 m).

## Files touched
- map3d/web/viewer/js/18_peds.js (new)
- 16_game.js not touched.

## Verification
- node --check on 18_peds.js: OK.
- Static export to scratchpad\peds: OK; extracted module parses with node --check.

## Next steps (lead)
- Browser test: Ctrl+G, walk near roads, drive a car into pedestrians, check FPS.
