# Task 19: merge all to main, commit, deploy

## Goal
Merge outstanding work into `main`, commit, push, and deploy the 3D map to villevd.ca/carte.

## Status
Done (2026-12-01).

## Findings
- `main` held an unfinished `stash pop` (after pulling 5e7c6a0 -> c6bbf53): conflict in `map3d/web/viewer/shell.html`,
  plus staged work (embed API, balloon cake lettering, underground fallback, zip fix in publish-carte.ps1).
- Release carte-20261201-1023 (live before this task) was built from the old base, without the newer origin/main viewer commits.
- Branches to merge: `origin/claude/bold-cray-c7cl4x` (publish-carte.cmd), `origin/claude/exciting-edison-6qgiup` (network traffic panel).
- NOT merged: `autobots/5bc80d1e` replaces poster/cli.py with a placeholder (breaks poster generation).
  `origin/claude/nostalgic-lumiere` and the other old origin branches are upstream-project history.
- The four stashes are identical copies of the applied changes; left in place.

## Verified (local static export of the merged tree, built-in browser)
Combined JS passes `node --check`; no console errors; embed API ready/highlight/arrived; round cake renders a PNG;
phone tabs open and the map draws at 375x812.

## Files touched
- map3d/web/viewer/shell.html (conflict resolution)
- merges 7159b22 (publish-carte.cmd), 3e0d520 (network traffic panel)

## Next steps
Push, deploy with `scripts/publish-carte.ps1 -Map "posters\val-d'or_gradient_roads_3d_20261127_090157.db" -Yes`
(name the map: the newest .db in posters/ is the small terracotta one), check live.

## Result
Done 2026-12-01: pushed main (1c9e788), release carte-20261201-1044, deploy run 46683025857 succeeded,
https://villevd.ca/carte/ serves build 1c9e788. The publish script reported failure only because `gh run watch`
hit the GitHub API rate limit.
