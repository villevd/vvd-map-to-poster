# Task 15: car radio and ambience (procedural music)

## Goal
Add a procedural car radio (3 generative stations) and ambient layers (birds, city rumble) to the Ctrl+G game,
without touching the existing audio section of 16_game.js.

## Status
Done (pending lead browser test after merge). node --check passes; static export built to the scratchpad music folder.
Not committed.

## Design
- Key N (edge-detected from GX.api.K) cycles off -> 1 -> 2 -> 3 -> off. Works only in a car or kart; otherwise a toast says so.
  Listened via the update hook because 16_game.js stops N propagation on window keydown.
- Stations: NIGHTDRIVE 88.1 (synthwave pads, arp, four-on-the-floor), DUSTY TAPES 94.7 (lo-fi Rhodes, dusty drums,
  crackle, vinyl hiss), CITY FUNK 101.3 (bass line, funk stabs, drums). Progressions regenerate every 8 bars from a seeded PRNG.
- Look-ahead scheduler: setInterval 25 ms, 120 ms horizon, on the audio clock. A throttled tab skips ahead rather than bursting.
- Routing: melodic bus -> duck (kick sidechain) -> bus -> lowpass -> radio gain -> A.master, plus a send to A.rev.
  Drums bypass the duck. Hiss runs through the radio gain.
  Car: gain 0.22, lowpass 4.2 kHz. Foot: gain 0.05, lowpass 420 Hz, silent after 35 s. Plane/air/chute: silent.
- Ambience (foot or car): birds (short sine chirps, stereo-panned, every 2.5-8.5 s, lighter in car) and a faint
  low-passed brown-noise rumble with a 0.07 Hz swell. Birds are skipped on PERF.potato.
- Hooks: GX.on('enter') resets the station; GX.on('update') builds the graph once GX.api.A.ctx exists; GX.on('leave') tears down.

## Files touched
- map3d/web/viewer/js/18_music.js (new)
- handoff/task-15-music.md (new)

## Next steps
- Lead: test in the browser (enter a car, press N through the stations, exit on foot, fly).
- Tune levels by ear if the radio sits too loud over the engine (RADIO_CAR constant at the top of 18_music.js).
