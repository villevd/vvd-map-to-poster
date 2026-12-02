# Task 28: QA2 integration check of the Ctrl+G game parts

## Goal
Integration QA of the game parts (06-19 viewer JS, 16_game.js core, detect_cars.py, static_site cars.json wiring):
- extend test/test_game.py (part presence, node --check, assembly order, GX guards, cars.json helper, detect_cars lazy import)
- review new parts for bugs (name collisions, cleanup on leave, GX hooks before GX.api, key double-use)
- update docs/game.md (controls, parts table, aerial-cars pipeline, known limits)

## Status
- [in progress] handoff created, surveying files

## Findings
(none yet)

## Files touched
- handoff/task-28-qa2.md
- test/test_game.py (planned)
- docs/game.md (planned)

## Next steps
1. Survey 16_game.js GX usage, static_site.py carsUrl, detect_cars.py
2. Extend test/test_game.py
3. Name-collision and key review across parts
4. Update docs/game.md
5. Re-run checks in last phase; export QA to scratchpad qa2 folder
