# Task 27: camera views and dashboard for driving

Status: in progress.

## Goal
V cycles the camera while in a car or kart: chase (base), hood, cockpit (driver eyes, driver model hidden, small near),
far chase. Hood and cockpit show a dashboard (analogue speed and rpm, gear, steering wheel). Toast the view name on change.

## Plan / approach
- New file `map3d/web/viewer/js/18_camera.js`, using GX hooks: 'update' runs after the base chase camera each frame and overrides
  camera position/quaternion/fov for non-chase views. 'enter' builds the dashboard DOM inside GX.api.hud().el. 'leave' and any
  non-car frame reset the view.
- Small edit in 16_game.js: expose `human` on GX.api (driver model) so the cockpit view can hide it.
- Key V detected through the K set (edge detection, since auto-repeat re-adds keys).

## Files touched
- map3d/web/viewer/js/18_camera.js (new)
- map3d/web/viewer/js/16_game.js (GX.api.human accessor only)

## Next steps
- Verify with node --check and the static_site export check.
