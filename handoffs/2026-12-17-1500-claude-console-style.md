# Console output style in the launcher

## Asked
Apply the Assembly Point console output standard (console-style/STANDARD.md) to this app's launcher console.

## Plan
- [x] Copy apconsole.ps1 into the repo root
- [x] start_server.ps1 uses Step ok/run/warn/fail with next: hints
- [x] Ran it (GUI started on 8777, then stopped with stop_server.bat)
- [x] Changelog line, commit, push main

## Decisions
- Launcher steps only; the GUI server log stays in logs\gui-<port>.log (not changed).

## Files touched
- start_server.ps1, apconsole.ps1, CHANGELOG.md, this file

## Changelog line
Start script shows steps with [ ok ]/[ .. ]/[warn] tags and next: hints.

## Retro
- Verified how: ran start_server.ps1 -NoBrowser, saw the real output; checked ASCII-only.
- Could not run: the fail path (no free port, timeout).
