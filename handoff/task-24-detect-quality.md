# Task 24: detection quality and vehicle types

## Goal
Improve `map3d/detect_cars.py` detection quality, add a vehicle type column (row[9]), better roof colours, and a `--debug-png` overlay. Render a debug PNG of the densest parking lot (scene x=20, z=500, 160 m wide) to `handoff/detect-debug.png`.

## Status
- [in progress] Read detect_cars.py, satellite.py, bakedmap.py.

## Findings
- detect_cars.py: YOLOv8-OBB, 'small vehicle' / 'large vehicle' classes, rows [east, z, heading, length, width, r, g, b, conf].
- Existing cars file: posters/val-d'or_midnight_blue_contrast_3d_20261130_085423.cars.json (2248 cars).

## Files touched
- map3d/detect_cars.py (owned)
- posters/val-d'or_midnight_blue_contrast_3d_20261130_085423.cars.json (owned, to be replaced if results change; old kept as .cars.old.json)
- handoff/detect-debug.png (to create)

## Next steps
1. Implement type classification, filters (shadow, overlap, aspect ratio), median/HSV colour, --debug-png/--debug-bbox, --limit/--bbox for testing.
2. py_compile, small-area test.
3. Render debug PNG at x=20, z=500, 160 m.
4. Full rerun to a new file if results changed, then swap.
