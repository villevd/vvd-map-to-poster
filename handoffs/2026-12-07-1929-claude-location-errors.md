# Clear error when a location cannot be found
- **Agent:** claude (Opus 5.5)
- **Asked at:** 2026-12-07 19:29

## Asked
Short, actionable message and non-zero exit when geocoding or the OSM download fails; original error only with `--debug`.

## Plan
- [x] typed errors in `poster/osm.py`, caught in `poster/cli.py`
- [x] `--debug` option, README and changelog
- [x] offline tests

## Decisions
- The code lives in `poster/`; `create_map_poster.py` only re-exports it, so the handling is in `poster/cli.py`.
- `LocationError` and `MapDataError` extend `ValueError` and `RuntimeError`, so existing callers keep working.
- Several geocoder matches are not an error: the best match is used and its address printed, as before. Rejecting
  them would risk breaking commands that work today.
- OSMnx details go through `logging`: hidden in the CLI without `--debug`, still on stderr for the API server.

## Files touched
- `poster/osm.py`, `poster/cli.py`, `poster/render2d.py`, `poster/build3d.py`, `create_map_poster.py`
- `test/test_location_errors.py`, `README.md`, `CHANGELOG.md`

## Changelog line
**Clear location errors** (see `CHANGELOG.md`, Unreleased).

## Retro
- **Verified how:** `python -m unittest discover -s test` (pytest is not in the venv), no live network run. 4 tests in
  `test_traffic.py` fail in the Autobots worktree: Node reads the `.js` checks as ES modules (`require is not defined`).
- **Wasted time on:** flaky tool: a shell heredoc broke on quoting; use the Write tool.
- **Perfect?** yes, apart from no live run.
- **Follow-up:** none
