# Task 19: merge all to main, commit, deploy

## Goal
Merge outstanding work into `main`, commit, push, and deploy the 3D map to villevd.ca/carte.

## Status
In progress (2026-12-01).

## Findings
- `main` held an unfinished `stash pop` (after pulling 5e7c6a0 -> c6bbf53): conflict in `map3d/web/viewer/shell.html`,
  plus staged work (embed API, balloon cake lettering, underground fallback, zip fix in publish-carte.ps1).
- Release carte-20261201-1023 (live before this task) was built from the old base, without the newer origin/main viewer commits.
- Branches to merge: `origin/claude/bold-cray-c7cl4x` (publish-carte.cmd), `origin/claude/exciting-edison-6qgiup` (network traffic panel).
- NOT merged: `autobots/5bc80d1e` replaces poster/cli.py with a placeholder (breaks poster generation).
  `origin/claude/nostalgic-lumiere` and the other old origin branches are upstream-project history.
- The four stashes are identical copies of the applied changes; left in place.

## Files touched
- map3d/web/viewer/shell.html (conflict resolution)

## Next steps
Resolve, verify in a browser, merge, push, deploy, check live.
