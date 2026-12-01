# Task 14: world visuals for the Ctrl+G game

Owner: agent for `map3d/web/viewer/js/18_world.js` (world visuals). Other agents edit other 17_*/18_* parts and 16_game.js.

## Goal
While playing (Ctrl+G), add: an in-game clock (1 day per 20 min, starts 09:30, key T cycles presets with a toast),
sun/sky/fog/windows/street lamps driven by the existing realistic machinery (11_realistic.js, 12_weather.js), car headlights
(emissive glow sprites and a ground light pool, car/kart only, at night), a ground-level haze, speed lines (CSS) at speed in
cars/karts, a soft sun glare (CSS), and a sun shadow window that follows the player. Everything restored on 'leave'.

## Status
Done: 18_world.js written. `node --check` passes; static export to the scratch folder (world14) includes it. Not run in a browser (lead tests).

## Design notes
- Time: forces `REAL.on = true` while playing and drives `REAL.override` + `applyRealistic()` (throttled to every 2 s while
  the clock advances). On leave: if realistic was on, restore its override and re-apply; if it was off, `setRealistic(false)`
  and restore the viewer's sun azimuth/elevation.
- Haze: scales the fog that applyRealistic creates (near/far) by player mode (foot/car full, chute/air partial, plane none).
- Headlights: one group attached to the player's car group; shown only at night.
- T is read by edge-detecting `GX.api.K` in the update hook (the game's keydown handler stops propagation, so no own listener).

## Files touched
- `map3d/web/viewer/js/18_world.js` (new)
- `handoff/task-14-world.md` (this note)

## Next steps
- Lead: browser test with Ctrl+G, press T through the presets, check headlights at night, speed lines and glare, and that leaving restores the sky.
- Playtest: haze distances (`HAZE_*` constants), headlight placement on each car type, glare strength.
