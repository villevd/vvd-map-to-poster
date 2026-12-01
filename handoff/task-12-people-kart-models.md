# Task 12: nicer people, kart, plane and parachute models

Status: done, syntax-checked, built in node against the vendored three.js 0.160.0, static export OK (bundle contains the new models). Not yet playtested in the browser.

## Checks done
- `node --check` on 17_models_people.js: OK.
- Node build of all four models (scratch script under the scratchpad): human 0 to 1.80 m tall, feet at y=0, faces +z; kart 1.46 x 0.91 x 2.25 m with 4 wheels; plane door at (2.3, 0.9, -1), 2 props, light present; canopy top at 6.5 m, rim radius 4.5 m; about 119 meshes and 21k triangles in all four together.
- Static export to `scratchpad\people\site` succeeded.

## Goal
Replace the blocky Ctrl+G game models with nicer procedural ones, registered through the
`GX.models` extension surface in `16_game.js`:
- `GX.models.human(color)`: rounded limbs (capsule segments with pivots at shoulders and hips), hands, head with face, hair or cap, shirt collar, belt, trousers, shoes.
- `GX.models.kart(color)`: racing go-kart (shell, side pods, bucket seat, steering wheel, bumpers, exhaust, number disc, slick tyres with rims, engine block).
- `GX.models.plane()`: turboprop cargo plane, interior cabin kept, +x side door, emissive jump light, spinning props.
- `GX.models.canopy()`: parachute with gores, scalloped rim, suspension lines, top at 6.5 m above the feet.

## Contracts (must hold, used by 16_game.js)
- Human faces +z, feet at y=0, ~1.8 m. `userData = { armL, armR, legL, legR, torso, head }`; arm pivots at x=+/-0.3, y=1.48; leg pivots at x=+/-0.12, y=0.9. rotation.x swings, rotation.z spreads outward.
- Kart faces +z, about 2.2 x 1.3. `userData = { wheels[4], T, seat }`; wheels[0..1] are front (steer about y), each child[0] tyre and child[1] rim spin about x.
- Plane `userData.door` (local Vector3), `userData.light` (emissive mesh), `userData.props` (spun about z, origin at hub).
- Canopy origin at the jumper's feet.

## Files touched
- `map3d/web/viewer/js/17_models_people.js` (new, wrapped in an IIFE, shares only `GX`, `THREE`)
- No edits to `16_game.js` expected (the built-in fallbacks remain there).

## Findings
- three.js is 0.160.0, so CapsuleGeometry is available.
- `16_game.js` calls `GX.models.<name>` only when it is set; `GX.api` exposes CAR_TYPES (checked at call time, with a fallback).

## Next steps
- node --check, static export to the scratchpad folder, confirm the bundle includes 17_models_people.js.
- Lead to playtest in the browser (not done here; no servers started).
