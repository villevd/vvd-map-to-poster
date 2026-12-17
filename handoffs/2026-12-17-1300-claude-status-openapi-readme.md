# Status page, openapi.json, French README, CI

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-17 12:30 (local)
- **Finished at:** 2026-12-17 13:10

## Asked
Bring the repo to 100% on the quality dashboard: README.fr.md mirroring README.md, a settings and a status page, openapi.json, a passing CI check.

## Plan
- [x] README.fr.md rewritten to mirror README.md (37 headings, 15 code blocks)
- [x] settings.js split out of pages.js; status.js and /status added
- [x] openapi.json generated from the API routes, with a drift test
- [x] ci.yml runs `pytest -q` on ubuntu-latest
- [x] changelog line
- [x] pytest passes; committed; on `main`

## Decisions
- The API already generated its own OpenAPI at runtime; the committed file is the same document, written by `scripts/write_openapi.py`.
- Status shows only live data (health, models, themes, test report). No fake uptime history.
- `publish-carte.cmd` had an unrelated local line-ending change: left alone (origin already normalized it).

## Files touched
- `README.fr.md`, `CHANGELOG.md`, `openapi.json`, `scripts/write_openapi.py`, `test/test_openapi_file.py`, `test/test_pages_assets.py`
- `map3d/pages.py`, `map3d/web/pages/{pages,settings,status}.js`, `map3d/web/pages/page.html`, `.github/workflows/ci.yml`

## Changelog line
New status page at /status ... (see CHANGELOG.md, 2026-12-17).

## Retro
- **Duration:** about 40 min.
- **Verified how:** tests (full pytest), one render per page (phone and desktop).
- **Wasted time on:** other (the usage limit reset, origin moved ahead during the pause).
- **Faster next time:** start from a worktree of origin/main when the main tree is dirty.
- **Perfect?** yes. The French text should be read by a native speaker.
- **Follow-up:** none
