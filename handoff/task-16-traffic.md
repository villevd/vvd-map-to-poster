# Task 16: AI traffic (18_traffic.js)

## Goal
Make about half of the ambient cars drive along the road polylines near the player (right-hand lane, junction joins, obstacle braking, horn, crash reaction). Player can hijack a moving AI car with F. Clean up on 'leave'.

## Status
Done, syntax-checked and exported (node --check OK for 18_traffic.js and 16_game.js; static export OK at scratchpad\traffic). Not tested in the browser (lead to do that).

## Findings / design
- Parked cars within 25..200 m of the player roll a 50% "drive" flag (c.aiRoll). Active AI cars are capped by PERF: 8 at aggr 0, 2 at aggr 1, none on potato.
- An AI car is attached to the nearest road segment (within 5 m), facing the way its heading points. It uses GX.api.updateCar with throttle/steer/brake only.
- Lookahead steering on the lane point (2.3 m right of travel direction), speed 8..14 m/s with curve slowing. Obstacles (cars, the player on foot, remote players on foot) cap the speed by stopping distance.
- Junctions: next segment whose start (or end, driven backwards) is within 3 m of the segment end, no U-turns. Dead end: turn round.
- Crash into the player's car: 2.5 s stop plus horn. Stuck for 10 s: released (parked), which clears jams.
- Released or far (>300 m) AI cars go back to parked; manageCars removes them beyond 380 m.

## Files touched
- map3d/web/viewer/js/18_traffic.js (new)
- map3d/web/viewer/js/16_game.js (3 small edits):
  - manageCars removal also removes driver 'ai' cars beyond 380 m
  - gameUpdate brake-only loop skips driver 'ai' cars (they are driven by 18_traffic.js)

## Next steps (lead)
- Browser test: Ctrl+G, walk near roads, check AI cars move in lane, stop behind obstacles, honk, react to the player's car, and that F on a moving AI car pulls the driver out and enters it.
- Possible tuning: the 8-car cap, the 50% roll, and the 10 s stuck release.
