# Quality audit (ensure-high-quality) and no ALL CAPS

Status: closed, needs Alex: decide the large items in OPEN.md.
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-09 (local)
- **Finished at:** 2026-12-09

## Asked
Audit against vvd:ensure-high-quality and the UI design skill, fix the fails, land on main. Took the cheap, safe fixes; larger items are logged in `OPEN.md`.

## Plan
- [x] audit table (in the reply)
- [x] remove `text-transform: uppercase` from the GUI, viewer and game styles
- [x] changelog line
- [x] pytest passes (146); committed; on `main`
- [x] (closed: large items are tracked in OPEN.md and need an owner decision) large items: see `OPEN.md`

## Decisions
- `.gitignore` had another session's uncommitted edit: left alone, not staged.
- README stays English only: project section of AGENTS.md says `README.md` is English here.
- No version/About, /brand, /changelog, /tests, logging or URL-state work: each is a feature of its own.

## Files touched
- `map3d/web/gui/style.css`, `map3d/web/viewer/style.css`, `map3d/web/viewer/js/16_game.js`
- `CHANGELOG.md`, `handoffs/OPEN.md`, this file

## Changelog line
Labels in the GUI, the viewer and the game no longer use ALL CAPS.

## Retro
- **Duration:** about 20.
- **Verified how:** tests (full suite, 146 passed). Not looked at in a browser: CSS-only change, letter-spaced labels now lowercase.
- **Wasted time on:** nothing.
- **Faster next time:** a Playwright smoke test would check looks automatically.
- **Perfect?** no: most audit items still fail (see `OPEN.md`).
- **Follow-up:** see `OPEN.md`.
