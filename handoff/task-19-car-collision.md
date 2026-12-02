# Task 19: collision with the detected parked cars

Status: code written, `node --check` passes on both files. Not yet tested in the browser (lead tests).

## Goal
- On foot, the player cannot walk through the parked cars from the aerial pictures (`GX.parked`, from 19_game_cars.js).
- The driven car (and AI cars) bounce off them: push out, velocity impulse, crash SFX; the driven car also shakes and takes damage as in carCollisions.
- Parked cars are immovable (no shove).

## Files touched
- `map3d/web/viewer/js/19_car_collision.js` (new): polls `GX.parked.query(player x, z, 40)` at 10 Hz; `GX.footBlock(S)` pushes the player out of the two-circle scheme; `GX.on('update')` bounces the driven car and AI/rolling cars.
- `map3d/web/viewer/js/16_game.js`: one line in `updateFoot`, `if (GX.footBlock) GX.footBlock(S);`, before the ground height is read so the human model syncs the same frame.

## Notes
- Guarded: does nothing if `GX.parked` is missing.
- Parked cars are only checked when they are in the 40 m poll around the player.

## Next steps
- Lead: walk into a detected car (should stop), drive into one (should bounce, crash sound, shake).
