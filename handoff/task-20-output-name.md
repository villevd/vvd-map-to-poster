# Task 20: custom output file name (`--output-name`)

## Goal
Let users name the generated poster, replacing the broken `autobots/5bc80d1e` attempt (never merged).

## Status
Done (2026-12-02), committed and merged. Also fixed two stale tests (R.pos regex, Lamaque depth).

## Findings
- Names come from `generate_output_filename` (poster/themes.py); `create_poster_3d` reuses the poster's base name for
  html/glb/stl/db.
- Behaviour: file name only (stays in posters/), no overwrite, `_<theme>` suffix with `--all-themes`, checked before
  any download.
- The GUI lists only `*_3d_*` default names, so custom-named 3D maps do not appear there (documented in help/README).

## Verified
test/test_poster_package.py 5 passed; flake8 clean on touched files; stubbed 2D/3D runs; one real 2D run from cached
data saved the named file and a rerun refused to overwrite. A real 3D run was not done.

## Files touched
poster/cli.py, poster/themes.py, README.md, test/test_poster_package.py

## Next steps
None.
