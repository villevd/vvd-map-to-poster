# Task 5: terrain exaggeration must not change the mine labels

Status: code done, untested in a browser

## Done
- Cause: in `map3d/web/viewer/js/09b_underground.js` the mine label sits at `y + r*21` under `root`, which is stretched by
  `root.scale.y` (terrain exaggeration), so the offset above the mine grew with the slider (size was already compensated).
- Fix: label stores `baseY` + `lift`; `ugUpdate` sets `position.y = baseY + lift / root.scale.y` each frame.
- Not changed: the beacon/shaft geometry (still follows exaggeration, by design) and the elevation-scale sea label
  (already fixed height).
- If "shouldn't change" meant something else (e.g. also the label's anchor following the shaft depth), re-check.
Suggested agent: Sonnet 5.5 (never Opus)

## Goal
Changing the terrain/vertical exaggeration setting should not move or alter the mine labels (underground labels).

## Findings
(none yet)

## Next steps
- [ ] Find the exaggeration setting in the viewer JS and where mine labels are positioned.
- [ ] Decide what "shouldn't change" means (label position vs text/depth value) and fix.
- [ ] Add a test if feasible.
