# Dependency advisories and HSTS on the published map

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-19 21:55
- **Finished at:** 2026-12-19 22:25

## Asked
Make the security checklist at assemblypoint.ca/security pass for this project.

## Plan
- [x] Secrets in files and history (counts only): fixtures and one false positive, no real secret
- [x] `pip-audit -r requirements.txt`: 14 advisories (pillow, requests, urllib3, certifi, idna, geopy); all pinned past them, now 0
- [x] Full test run in a fresh venv built from the new pins: 177 pass; pip check clean
- [x] HSTS for /carte/*; the map stays embeddable (no X-Frame-Options, see embed-example.html)
- [x] `test/test_security_headers.py` (4 tests); `uv.lock` regenerated (also adds pyarrow of the optional extra)
- [x] changelog line

## Decisions
- Pillow 13.0.0, a major, because the two last advisories are fixed only there; poster, wallpaper and static-site tests pass on it.
- The WebSocket relay (worker/src/index.js) already caps rooms, message size and rate, and has tests: unchanged.

## Files touched
`requirements.txt`, `pyproject.toml`, `uv.lock`, `site/_headers`, `test/test_security_headers.py`, `CHANGELOG.md`

## Changelog line
Sécurité : mises à jour de dépendances et en-tête Strict-Transport-Security sur la carte publiée.

## Retro
- **Duration:** 30 min.
- **Verified how:** pytest in a fresh venv (177 pass, browser smoke test skipped), pip-audit 0.
- **Wasted time on:** nothing.
- **Faster next time:** none.
- **Perfect?** no: the kiosk API (`python -m map3d.api --host 0.0.0.0`) has CORS `*` by default and no rate limit; the live headers are not yet re-probed after deploy (publish is manual).
