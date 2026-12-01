# Task 3: fix browser console errors on /carte/

Status: code done, untested (pytest unavailable in sandbox; run `pytest test/test_static_site.py` on Windows, then re-export and redeploy)

## Done
- `static_site.py`: writes `cfg["satZooms"]` (zooms actually exported).
- `05_imagery.js` `buildSatCanvas`: clamps zoom to exported zooms, so no more z16 404s (including the close-up upgrade).
- `site/_headers`: `! Permissions-Policy` then a clean policy for /carte/* (removes the unknown Privacy Sandbox features;
  if the warning persists it is a Cloudflare zone-level managed header).
- Cloudflare beacon error: ad-blocker only, ignore or disable Web Analytics auto-injection.
- TODO: add a test for `satZooms` in test/test_static_site.py.
Suggested agent: Sonnet 5.5 (never Opus)

## Reported errors
1. `Permissions-Policy` header: unrecognized features attribution-reporting, private-aggregation, join-ad-interest-group,
   run-ad-auction, browsing-topics. Likely injected by the host (Cloudflare) or set in `site/_headers`; must not be sent
   (or be removed) so Chrome stops warning.
2. `static.cloudflareinsights.com/beacon.min.js` ERR_BLOCKED_BY_CLIENT: ad blocker blocking Cloudflare Web Analytics
   auto-injection. Harmless; disable auto-injection in the Cloudflare dashboard if wanted.
3. Hundreds of `GET /carte/sat/16/<x>/<y>.jpg 404` (x 18567-18587, y 22773-22781+). `loadSatHi` / `buildSatCanvas` /
   `satBitmap` in the viewer template request zoom-16 satellite tiles that were never exported to the site.

## Findings
- `map3d/static_site.py` only writes sat tiles stored in the .db (or fetched up to `satellite.BAKE_LIMIT`).
  If z16 tiles are missing, the viewer still tries to upgrade to them.
- `site/_headers` sets no Permissions-Policy.

## Next steps
- [ ] Find loadSatHi/upgradeSat in the viewer template (map3d/web or viewer.py) and make it skip hi-res tiles that the
      static export does not contain (e.g. cfg flag `satMaxZ`, or stop retrying after a 404).
- [ ] Add a manifest/max zoom to the static cfg in `export_static`.
- [ ] Override Permissions-Policy in `site/_headers` if the header is ours.
- [ ] Add/adjust tests in `test/test_static_site.py`.
