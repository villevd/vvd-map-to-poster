# Task 9: go-kart race (Ctrl+G game, R key)

Status: implemented; node --check passes and the static export contains it (not run in a browser). Code in map3d/web/viewer/js/18_race.js, no edits to 16_game.js needed (uses GX hooks and GX.api).

## Goal
While driving a go-kart (S.car.T.name === 'kart'), press R to start a race: loop circuit from the road graph (oval fallback),
8 checkpoint rings (InstancedMesh, next one highlighted), 3 laps, lap counter, timer, position, 3 AI karts, 3-2-1-GO,
finish panel with times, best lap in localStorage.

## Files touched
- map3d/web/viewer/js/18_race.js (new)
- handoff/task-9-race.md

## Design notes
- AI karts: spawnCar(..., 4, color), c.driver = 'ai'. The game's car loop brakes every car it does not drive, so AI velocity
  is written as pre-compensated (v + sign*(20dt + drag)) each frame before the game moves them.
- Progress: each racer is projected onto the track polyline; arc length accumulates; laps at multiples of track length.
- Cleanup on GX 'leave' and when the player leaves the kart.

## Next steps
- Browser check by the lead: press Ctrl+G, drive a kart (C), press R.
- Tune AI speed, track length window (800-1900 m), playtest at 60 fps.
