# Task 18: cars from the aerial pictures (YOLO) drawn as 3-D cars

Status: done and checked in the browser. ultralytics 8.4.224 installed into `.venv` with `uv pip install --python .venv/Scripts/python.exe ultralytics`; detection found 2248 cars on the Val-d'Or map (~12 min on CPU); parking lots fill with correctly aligned, correctly coloured cars. Not done: collision with them, GUI-mode serving.

## Pieces
- `map3d/detect_cars.py`: `python -m map3d.detect_cars posters/<map>.db` scans the zoom-19 tiles (3x3-tile windows, 2x upscale) with YOLOv8-OBB (DOTA classes "small/large vehicle"), keeps length/width plausible for cars, takes the roof colour from the box, writes `<db>.cars.json` (`[east, z, heading, length, width, r, g, b, conf]`, scene metres).
- `map3d/static_site.py`: copies `<db>.cars.json` to `cars.json` and sets `cfg.carsUrl`.
- `map3d/web/viewer/js/19_game_cars.js`: instanced cars (underbody, body, cabin, glass) within 170 m of the player, flat ground only, colour boosted a little.
- Zoom-19 tiles: `static_site --detail-zoom 19` (default) bakes them; `19_game_detail.js` drapes the sharp picture around the player.

## Notes / limits
- Weights (`yolov8n-obb.pt`, ~6 MB) download on first run. CPU only: expect 15-30 min for 3 km.
- Cars are decoration: no collision yet. Heading is ambiguous by 180 degrees.
- GUI (non-static) mode does not serve cars.json yet.
