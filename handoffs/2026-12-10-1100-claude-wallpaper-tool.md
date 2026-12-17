# Multi-screen wallpaper tool

Status: closed, needs Alex: click Apply on the desktop.
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-10 10:55 (local)
- **Finished at:** 2026-12-10 (see Retro)

## Asked
The old tool that made one Val-d'Or map spanning all screens (3 top, 1 bottom) is gone. Rebuild it as a GUI: detect
screens and their placement on Windows, handle scaling and resolution, preview the map over the screens, and one
button that renders and sets it as the desktop background.

## Plan
- [x] `wallpaper/layout.py` pure geometry (virtual desktop, render size, cache key)
- [x] `wallpaper/monitors.py` EnumDisplayMonitors, per-monitor DPI aware (physical pixels)
- [x] `wallpaper/render.py` runs create_map_poster.py at the desktop aspect, resizes to the exact desktop size
- [x] `wallpaper/apply.py` Span style, JPEGImportQuality 100, remember and restore the previous wallpaper
- [x] `wallpaper/gui.py` tkinter window, French strings in `strings.py`
- [x] `launch_wallpaper.bat`, `test/test_wallpaper.py`, changelog
- [x] real render checked on this PC
- [x] (closed: the Apply step changes the desktop, owner's action) apply button clicked (changes the desktop, left to the user)

## Decisions
- One image spanning the virtual desktop with Windows "Span" (WallpaperStyle 22): works for any arrangement.
- create_map_poster.py caps each side at 20 in (6000 px); wider desktops are enlarged slightly (shown in the window).
- Renders are cached by settings in `posters/wallpapers/desktop/`; the preview is the real render, because line
  widths depend on the poster size and a smaller test render would not look the same.
- UI in Québec French only (project rule); text in `wallpaper/strings.py`.

## Files touched
- `poster/cli.py`, `poster/render2d.py` (new `--fetch-distance`: download once at a fixed radius, crop to any zoom)
- `wallpaper/` (new; second pass: web UI in `wallpaper/web/`, tkinter window removed), `launch_wallpaper.bat`, `test/test_wallpaper.py`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
Added to `CHANGELOG.md` under 2026-12-10.

## Second pass (user: faster, modern, instant zoom, darken non-screens, HD/QHD/4K labels)
- Window is now a local web page in an Edge/Chrome app window; zoom rescales the shown map at once, render follows.
- Non-screen areas darkened; labels show HD, Full HD, QHD, 4K UHD.
- Open: the first wide download can fail when Overpass is busy; render then retries and finally falls back to a small area.

## Third pass: caching
- Cause 1: overpass-api.de now answers this address with "permanently banned" (HTTP 200 on /status), so every download failed.
  `poster/osm.py` now probes servers with a real Paris query, skips ones that refuse, adds maps.mail.ru, and moves to the next
  server when one fails a query. kumi.systems and private.coffee were down (broken database) on 2026-12-10.
- Cause 2: cache keys used a float radius that changed with the poster aspect; the wallpaper now passes a whole-metre radius.
- Result: first wide download 265 s, then another theme and another zoom 4 s each. Wallpapers skip buildings (`--no-buildings`).
- Note: `cache/` is 15 GB (OSMnx HTTP cache JSON); safe to delete the `*.json` files if space matters.

## Fourth pass: drag and wheel
- Pan = view offset in metres (`dx`, `dy`) from the downloaded centre, so panning reuses the cached download (`--view-offset` in
  `poster/cli.py`, `view_offset` in `poster/render2d.py`). Offsets are clamped to what the wide download covers (`layout.pan_limits`).
- Verified in the browser pane: drag and wheel change the URL state, a render with an offset completed from cache.

## Retro
- **Duration:** about 45 min, most of it waiting on the map server
- **Verified how:** unit tests (geometry, command), screen detection on the real 4 screens, one real render at 7040 x 2520 (posters/wallpapers/desktop), window screenshot with the preview
- **Wasted time on:** other: Overpass is slow, the 12 km download takes several minutes the first time
- **Faster next time:** pre-warm the cache for the user's desktop aspect
- **Perfect?** no: apply not clicked in this session (it changes the user's desktop)
- **Follow-up:** run `.\launch_wallpaper.bat`, press the apply button
