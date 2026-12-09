# Aspect-ratio presets (`--ratio`, `--dpi`, `--size`)
- **Agent:** claude (Opus 5.5)
- **Asked at:** 2026-12-08 19:14
- **Finished at:** 2026-12-08 19:25 (approximate)

## Asked
Add `--ratio` (named presets or W:H) that gives pixel dimensions with `--dpi`, print the computed size, and keep `--size`
as the exact pixel override. Neither `--dpi` nor `--size` existed, so both were added.

## Plan
- [x] size logic in its own module
- [x] CLI flags, 2D and 3D posters
- [x] tests, README, changelog line
- [ ] committed and on `main` (Autobots does this)

## Decisions
- Ratios are 19.2 in on the long edge, which gives the requested 5760 x 3240 for 16:9 at 300 DPI. a4 and letter keep their
  real paper size, portrait.
- With any of the three flags the 2D image is saved without the "tight" trim, which changes the pixel size (the default
  12 x 16 poster saves as 3630 x 4830). Without them, output is as before.
- `--ratio` with `--width`/`--height` is an error; `--size` wins over all of them.
- A `--size` over 20 in raises the DPI, so the pixels stay exact.

## Files touched
- `poster/sizing.py` (new), `poster/cli.py`, `poster/render2d.py`, `poster/build3d.py`
- `test/test_poster_package.py`, `README.md`, `CHANGELOG.md`

## Changelog line
**Aspect-ratio presets** (see `CHANGELOG.md`, Unreleased / Added).

## Retro
- **Duration:** about 11 minutes.
- **Verified how:** `test/test_poster_package.py` (10) and `test/test_map3d.py` (38) pass; CLI renders on a synthetic
  street grid checked for pixel size, two of them by eye.
- **Wasted time on:** missing deps: the venv has no pytest, so the test files were run directly.
- **Faster next time:** run `python test/<file>.py` directly.
- **Perfect?** No real city download and no 3D poster render with the new flags.
- **Follow-up:** none.
