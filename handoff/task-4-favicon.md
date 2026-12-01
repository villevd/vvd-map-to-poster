# Task 4: add a favicon to the app

Status: done (inline SVG data-URI added to `map3d/web/viewer/shell.html`, same icon as the GUI's favicon.svg). Test still TODO.
Suggested agent: Haiku (simple task)

## Goal
Add a favicon to the viewer page (local GUI and static export at /carte/).

## Notes
- The page is rendered by `viewer.render_page` (`map3d/viewer.py`); the static export writes `index.html` in
  `map3d/static_site.py`.
- Prefer an inline SVG data-URI `<link rel="icon">` (no extra file, works for both the local server and the static
  site), plus optionally `favicon.svg` copied by `export_static`.

## Next steps
- [ ] Locate the `<head>` in the viewer template.
- [ ] Add the icon link; verify in local GUI and static export.
- [ ] Add a test asserting the link is in the rendered page.
