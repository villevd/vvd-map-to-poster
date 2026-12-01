# Task 17: QA and robustness (Ctrl+G game, worker, tests, docs)

Status: done. Not committed. Not tested in a real browser (no browser or servers used, per brief).

## Goal
1. test/test_game.py: assembled page has the game, parts in name order, node --check, no ES import/export in game parts.
2. Harden worker/src/index.js and add worker/test/room.test.mjs (node test runner, fake WebSocketPair/Response).
3. Review 16_game.js for bugs and leaks; fix with small Edits.
4. docs/game.md: controls, architecture, multiplayer deploy, known limits.

## Done
- worker/src/index.js: per-socket rate limit (60 msgs/s, closed 1008 after 5 bad seconds), pose at most every 40 ms,
  number clamping and name cleaning (poseOf, cleanName), 'hi' sets name, 'p' ping answer, idle reaper (45 s, check every
  15 s, timer stopped when empty), drop() idempotent and announces leave, room full at 24.
- worker/test/room.test.mjs: 14 tests, all pass. Run with `node --test "worker/test/*.test.mjs"` (a bare directory
  argument does not work on Node 22).
- test/test_game.py: 5 pytest-style tests; pytest is not in .venv, so run by calling the functions (all pass, node check
  passes). Export check: scratchpad qa folder, extracted module script passes node --check.
- 16_game.js fixes: disposeTree() for removed cars, remote players, remote bodies and labels; removeCar guards indexOf;
  die() gets the human out of the wreck; planeS.spd reset in startPlane; WebSocket handlers ignore a socket that was
  already replaced; leaveGame detaches the socket first and clears A.master/A.rev; enterGame resets per-run S fields and
  splits the HUD build from the game group build; Ctrl+G auto-repeat no longer toggles.
- docs/game.md written.

## Known, not changed
- Pointer lock depends on the browser; audio needs a gesture.
- Height-map queue (hfQueue) is not cleared on leave; ROAD.cache grows per session.

## Files touched
- worker/src/index.js, worker/test/room.test.mjs (new), test/test_game.py (new), docs/game.md (new)
- map3d/web/viewer/js/16_game.js (small Edits only)
- handoff/task-17-qa.md

## Next steps
- Playtest leaving/re-entering and a death inside a car in a real browser.
- Deploy the Worker and test two tabs with `wrangler dev`.
