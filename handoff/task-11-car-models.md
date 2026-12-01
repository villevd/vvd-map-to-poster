# Task 11: nicer cars (GX.models.car)

Status: implemented. `node --check` passes. Headless node test with the repo's three.js: all four types build,
~2500 triangles and 15 meshes per car, shared geometry and material cache confirmed, ground at y=0, front wheels
are userData.wheels[0..1] (+z). Not yet checked visually in the browser (lead to test after merge).

## What it does
- Side profile per type (sedan, sport, pickup, van) extruded across the width with bevels and wheel arches cut in.
- Tapered dark glass greenhouse, body-coloured roof panel and A/B/C pillars, mirrors, bumpers, grille with chrome bar,
  emissive headlights and taillights, number plates, door shut lines, handles, exhausts; sport spoiler; pickup bed.
- Wheels: shared lathe tyre and rim (disc plus five spokes per side). children[0] tyre, children[1] rim.
- Type 4 (kart) is delegated to GX.models.kart, or GX.api.makeKart when that is absent (makeKart does not call GX.models.car, so no recursion).
- Any exception falls back to a plain box car with the same contract.

## Contract
- Group faces +z, origin at ground centre, wheel centre y = 0.36.
- userData = { wheels, T: GX.api.CAR_TYPES[type], seat: Vector3 }.

## Files touched
- `map3d/web/viewer/js/17_models_cars.js` (new). 16_game.js not edited.

## Next steps
- Lead: browser check of silhouettes and wheel spin/steer; tune PROF table values if a car looks off.
