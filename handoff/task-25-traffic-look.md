# Task 25: ambient traffic cars look like real vehicles

Status: done (model code). Not checked in a browser (rules: no browser or servers).

## Goal
Replace the toy-block car models in `map3d/web/viewer/js/06_traffic.js` (MODELS, profiles, materials, setup) with
vehicles that look real, within the instancing budget (about 300-600 triangles per car, few InstancedMesh sets).

## Plan
- Smooth side silhouettes (rounded bonnet, boot, roof) through THREE.SplineCurve, with a wheel arch cut over each axle.
- Small bevel on the body extrusion (bevelSegments 1).
- Tapered greenhouse: vertex pass scales z of vertices above the beltline, on body and glass alike.
- Dark glass band as a separate instanced part (existing).
- Bumpers as a second InstancedMesh with a fixed dark material (no instance colour).
- Lorry: sharp-edged cab and cargo box silhouette, cab window, no taper.
- Two extra colour variants per type.
- Per-frame pose code: only the bumper matrix added next to body and glass.

## Status of checks
- `node --check map3d/web/viewer/js/06_traffic.js`: passes.
- Static export (`map3d.static_site ... --detail-zoom 0`) to scratchpad\traffic-look: succeeded; the built index.html contains the new code.
- Traffic sim tests not run: the simulation (`map3d/traffic_sim.js`) was not changed, so they are not affected.
- Triangle estimate per car (hand count, no three.js in node to measure): hatch about 480, saloon/pickup about 400, lorry about 450 including wheels, glass and bumpers. Four InstancedMesh sets per type (bodies, glass, bumpers, wheels).

## Files touched
- `map3d/web/viewer/js/06_traffic.js` (car model block, materials, per-frame matrices for bumpers)

## Next steps
- Edit the model block, node --check, run the traffic checks, static export to the scratchpad folder.
