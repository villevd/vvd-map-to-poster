# Task 30: pedestrians that look and behave like people, plus wildlife

## Goal
- 18_peds.js: proportioned instanced people (torso, pelvis, neck, head with hair, limbs, hands, shoes), varied height/build, clothing palettes, walk cycle with speed-matched cadence, idle poses, groups of 2-3, a few dogs on leashes.
- Behaviour: junction crossing only when clear, kerb waits, stop-and-look on honk, panic-run from crashes, turn head on player horn, idle outside shops. State machine at 10 Hz (within 120 m) and 2 Hz (beyond).
- 18_wildlife.js (new): ~60 flocking birds above the city (instanced boids), scared by fast driving / parachute; a few crows on the ground that fly off within 8 m. Scaled by PERF.aggr, off under PERF.potato, cleaned up on 'leave'.

## Status
- In progress.

## Findings
- (pending)

## Files touched
- map3d/web/viewer/js/18_peds.js (owned)
- map3d/web/viewer/js/18_wildlife.js (new)

## Next steps
- Read 16_game.js GX surface and 18_peds.js; design the rig; implement; node --check; static export check.
