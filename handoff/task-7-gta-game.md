# Task 7: Ctrl+G GTA-style game easter egg

Status: implemented and smoke-tested in the built-in browser (static export). Not tested: audio by ear, real multiplayer, 60 fps feel.

## What it does
Ctrl+G: third-person view of a plane circling over the view centre, SPACE jumps, skydive with wind streaks, parachute (fast canopy, flare near the ground), then on foot (WASD, Shift, Space), F enters/exits parked cars, C spawns a go-kart, H horn, M mute, Ctrl+G quits. Health, WASTED/respawn, minimap, speedometer. Multiplayer via WebSocket (`/carte/ws`), solo when no server.

## Files
- `map3d/web/viewer/js/16_game.js` (all game code, own HUD/CSS/hotkey; debug handle `window.__game`)
- `map3d/web/viewer/js/14_settings.js`: `const GAME` + `if (GAME.on) GAME.update(...) else {orbit controls}` in the main loop
- `worker/src/index.js`, `wrangler.toml`: Durable Object `Room` relay, `run_worker_first = ["/carte/ws"]`

## Findings
- Collisions: per-tile height map rasterised from ground/road/building meshes (cell ~1.5 m, time-sliced); walls = height jumps.
- A concurrent process reset the working tree mid-task (deleted my files); restored from HEAD and re-added the loop hook.
- Browser pane here runs ~1 fps, so height-map build was driven manually with `__game.hfStep()` in tests.

## Next steps
- Deploy the Worker (`npx wrangler deploy`) for real multiplayer; test with two tabs via `wrangler dev`.
- Playtest at full frame rate: car feel, camera collisions, tune speeds.
- Add a test that the bundle contains `16_game.js`.
