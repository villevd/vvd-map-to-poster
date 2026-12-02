# Ctrl+G: the game on the 3D map

Press **Ctrl+G** in the 3D viewer (`map3d/web/viewer`) to start a small open-world game on the city. It is an easter egg:
everything is procedural (no assets), the sounds are synthesised with Web Audio, and multiplayer is an optional
Cloudflare Durable Object. Without the server the game runs solo.

## Controls

| Key | Action |
| --- | --- |
| Ctrl+G | start / quit (Ctrl+G again while playing quits; Esc quits when the mouse is not locked) |
| Mouse | look around (pointer lock; dragging also looks where the browser refuses lock) |
| SPACE | in the plane: jump out when the light is green (after about 2 s). In the air: open the parachute. On foot: jump. In a car: handbrake |
| W A S D / arrows | move, drive, steer (relative to the camera on foot) |
| SHIFT | sprint on foot; drift in a car |
| F | enter a parked car (close by), exit it (slow down first) |
| C | spawn a go-kart next to you (one at a time) |
| H | horn (in a car) |
| M | mute / unmute |
| X | handbrake (in a car); skip the parachute flare when jumping low |
| R | start a race |
| N | next radio station |
| T | cycle the world visuals preset |

Flow: a plane circles over the centre of the view. Jump, skydive (wind streaks), open the parachute (it flares just above
the ground), land, then walk and drive. Health goes down on hard landings and crashes; at zero you are WASTED and respawn
on the nearest road after a few seconds.

## Architecture

All game code lives in `map3d/web/viewer/js/16_game.js`. The viewer joins every `js/NN_name.js` part in name order into one
module script, so the game parts share one scope (no imports, no exports, every part ends with a newline).

- **Collisions**: a height map per tile, rasterised from the tile meshes (ground, roads, parks, water, building roofs)
  in small time-sliced steps (`hfStep`). Walls are not rasterised: they show up as a jump in height. `surf(x, z)` gives the
  top surface, `null` where the map is not loaded yet.
- **Audio**: one `AudioContext` made on Ctrl+G (a user gesture) and closed on quit. Wind, plane, engine, road and horn are
  looped noise and oscillators; `SFX` holds one-shot sounds.
- **HUD**: its own DOM and CSS (`#gta`), shown only while playing. The viewer's own controls are hidden with the
  `body.game-on` class.
- **Modes**: `S.mode` is `plane | air | chute | foot | car` (or `off`). Each mode has an update function; the main loop in
  `14_settings.js` calls `GAME.update(dt)` while `GAME.on` and otherwise runs the orbit controls.
- **Multiplayer**: `netConnect` opens a WebSocket to `/carte/ws?room=<lat>_<lon>` (or `?mp=<url>` to point elsewhere),
  sends the pose about 12 times a second and draws the others as remote players. See `worker/src/index.js`.
- **Leave**: `leaveGame` restores the camera, exaggeration, imagery and shadow settings the viewer had before; cars, remotes
  and their GPU buffers are disposed (`disposeTree`); the socket and the audio context are closed.

### GX: the extension surface

`GX` is defined at the top of `16_game.js`. Parts after it (`17_*.js`, `18_*.js`, `19_*.js`, ...) extend it:

```js
GX.on('enter', () => { /* the game started */ });
GX.on('leave', () => { /* the game quit: drop what you own */ });
GX.on('update', dt => { /* every frame while playing */ });
GX.models.car = (type, color) => buildMyCar(type, color);   // also .human(color) .kart(color) .plane() .canopy()
```

A model builder must return a `THREE.Object3D` every time (the game does not check it). Hook errors are caught and logged
(`game hook failed`). `GX.api` (set at the end of `16_game.js`) exposes the internals: `S`, `K`, `cars`,
`remotes`, `surf()`, `spawnCar()`, `removeCar()`, `SFX`, `noiseHit()`, `toneHit()`, `hurt()`, `toast()` and helpers.
Keep per-run state in `enter` and clear it in `leave`; geometry you create for the game should be disposed in `leave`.

| File | Part |
| --- | --- |
| `16_game.js` | the game itself, GX, input, multiplayer client |
| `17_*.js`, `18_*.js`, `19_*.js` | extensions: model builders, traffic, pedestrians, music, world visuals, trees |

`window.__game` is a debugging handle (`toggle()`, `S`, `surf()`, `hfStep()`, `info()`).

## Multiplayer

The relay is `worker/src/index.js`: one Durable Object (`Room`) per map. It relays poses to the others and keeps nothing.

- Room size: 24 players. A full room answers 503 and the game stays solo.
- Each packet is rebuilt from known fields with clamped numbers; names are text only, at most 20 characters.
- Rate limits: at most one pose every 40 ms per player (about 25 a second), 60 messages a second in total; a socket over
  the limit for 5 seconds in a row is closed (1008).
- Idle: no message for 45 s and the player is dropped; the check runs every 15 s while the room has players, and the timer
  stops when the room is empty.
- Messages over 512 bytes are ignored.

### Deploy

The Worker and its static files are one deployment (`wrangler.toml`). The Durable Object binding `ROOM` (class `Room`) and
the `run_worker_first = ["/carte/ws"]` route are already there; the static bundle is described in `docs/deploy-carte.md`.

1. Build the bundle: `python -m map3d.static_site "posters/<map>.db" site/carte`.
2. Check the Worker locally: `npx wrangler dev` (then open the viewer with `?mp=ws://localhost:8787/carte/ws` to test
   two tabs).
3. Run the Worker tests: `node --test "worker/test/*.test.mjs"` (uses a fake WebSocket, no network).
4. Deploy: `npx wrangler deploy` (or the `deploy-carte.yml` workflow, which runs `wrangler deploy` with the repository
   secrets). The first deploy with a new Durable Object class runs the `v1` migration (`new_sqlite_classes = ["Room"]`);
   later deploys do not need it.
5. Test the live site with two browser windows on the same map (the room is named after the map's geo centre, or `main` for a map without one, so both windows need the same map).

Without step 4 the game still works; the HUD shows `SOLO (no multiplayer server)`.

## Testing

- `python -m pytest test/test_game.py` (pytest style; the functions can also be called one by one): the assembled page has the game, the parts are
  in name order, no part uses ES import/export, and `node --check` passes on the joined script (skipped without node).
- `node --test "worker/test/*.test.mjs"`: the relay's rules (join, relay, field validation, rate limit, room full, idle).
- Real play is not covered by tests: check the feel (landing, car handling, frame rate) in a browser.

## Known limits

- No save or scores; the world is the map you are viewing and the game is reset on each Ctrl+G.
- Collisions use the tiles that are loaded: a fast fall or a teleport can reach ground that is still streaming (the game
  waits in the air, or shows LOADING THE MAP on foot).
- Walls are detected from height jumps, so very thin walls and low fences may be walked through or hit late.
- Multiplayer shows poses only: no shared cars, no chat, no hit detection between players. Players in the same room must
  open the same map (the room is named after its geo centre, or `main`).
- Pointer lock depends on the browser: in some iframes and previews the mouse only looks while a button is held.
- Audio needs a user gesture; if the browser refuses the audio context the game is silent but still playable.
- Nominatim road names are requested at most once a second, and only while on foot or in a car.
