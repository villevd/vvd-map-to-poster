# Quality fixes from the audit
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-09
- **Finished at:** 2026-12-11

## Asked
"Yes, fix all" for the open audit items. Most code landed in 2f03ea0 (committed by another session).

## Plan
- [x] build version, health, About, update banner (buildinfo.py, pages)
- [x] logging, ring buffer, crash report, browser console log, strict port
- [x] /settings /changelog /tests /brand pages, library as table, URL state, favicon.ico
- [x] OpenAPI at /docs, README.fr.md
- [x] changelog, tests (test_quality.py), checks pass; on main

## Decisions
- Version = 1.0.<commit count>, no version.json written by CI yet (falls back to git).
- README.md stays English, README.fr.md added (AGENTS.md says README.md is English here).

## Files touched
map3d/{buildinfo,logging_config,crash_report,testreport,pages}.py, map3d/web/pages/*, map3d/web/gui/*, test/test_quality.py, CHANGELOG.md, .gitignore

## Changelog line
Added under 2026-12-11.

## Retro
- **Duration:** long, interrupted.
- **Verified how:** tests (173 passed); settings, changelog, tests, brand pages and library table looked at in the browser pane. Library table is cramped in the narrow panel; dark/light and phone width not checked.
- **Wasted time on:** stale server (old process kept port 8790).
- **Faster next time:** Playwright smoke test.
- **Perfect?** no (library table now fits the panel, checked at desktop and phone width, light theme).
- **Follow-up:** see OPEN.md.
