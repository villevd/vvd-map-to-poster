# Data-safety audit
- **Agent:** claude (Sonnet 5.6)
- **Asked at:** 2026-12-23

## Asked
Audit every write and delete path for lost data or missing undo; fix what fails.

## Plan
- [x] atomic writes (poster/atomic.py): HTTP cache, fonts, wallpaper PNG, previous-wallpaper record, cars.json
- [x] aircraft rebuild deletes only models its previous catalog listed
- [x] test/test_data_safety.py, changelog, on main

## Decisions
- No undo added: the GUI has no delete or overwrite action; posters use new timestamped names and refuse to overwrite.
- No backups: everything written can be regenerated, except the previous-wallpaper record (now atomic).
- export glb/stl/html left non-atomic: new name per build.

## Retro
- **Verified how:** full test suite (190 passed, with another session's uncommitted changes in the tree).
- **Perfect?** yes for the paths found by search.
