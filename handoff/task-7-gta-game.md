# Task 7: Ctrl+G GTA-style game easter egg

Status: in progress

## Goal
Ctrl+G in the 3D viewer launches a GTA-like game: start in a plane (SFX), Space to jump, skydive/parachute, walk, enter and drive cars, collisions, tile streaming, multiplayer. Plan: `C:\Users\rotmg\.claude\plans\add-ctrl-g-easter-egg-glimmering-yeti.md`.

## Findings
- Viewer JS is concatenated from `map3d/web/viewer/js/*.js` (sorted); new part `16_game.js`.
- Hooks: loop in `14_settings.js`, hotkey near `10_search.js:4`, tile manager `08_tile_manager.js`.
- No multiplayer backend exists; add Cloudflare Worker + Durable Object (`worker/`).

## Files touched
(none yet)

## Next steps
1. Read hook points. 2. Write `16_game.js`. 3. Wire hooks/HUD. 4. Worker. 5. Test.
