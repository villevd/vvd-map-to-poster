# Task 23: drive the detected (aerial) cars

Status: done. node --check passes; static export (scratchpad/hijack) contains the code. Not verified in a browser.

## Goal
On foot within ~3 m of a visible detected car (GX.parked.query), show 'F ENTER VEHICLE'. F hides the instance
(GX.parked.hide), spawns a real drivable car (GX.api.spawnCar) and enters it. 15% of cars are locked (toast LOCKED,
horn blip), 10% have an alarm (~3 s horn, stops when the player moves away). A hidden car cannot be entered twice.

## Findings
- updateFoot (16_game.js) runs before the 'update' hook and sets hud.prompt; it consumes KeyF only for an ordinary car
  within nearestCar(3.4). So the hook skips when an ordinary car is in that range (base code keeps the key).
- GX.api exposes S, K, cars, spawnCar, enterCar, toast, toneHit, SFX.
- manageCars recycles AI cars beyond 380 m, so a hijacked car that drifts away simply disappears; nothing to restore.

## Files touched
- map3d/web/viewer/js/19_car_hijack.js (new)

## Limits
- The shared contract GX.parked (19_game_cars.js) must exist; the hook returns early without it.
- When an ordinary car is within reach, the detected car is skipped so updateFoot keeps the F key.

## Next steps
- Browser check not done here (not allowed for this task).
