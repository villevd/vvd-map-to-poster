# Task 20: Show aerial cars in the GUI (non-static mode)

## Goal
- GET /api/cars?map=<name>: serves `<db stem>.cars.json` next to the map; 404 with `{"cars": []}` when missing.
- viewer.db_page sets cfg.carsUrl to that route when the file exists (GUI mode only; static mode unchanged).
- POST /api/detect-cars {map}: runs map3d.detect_cars.detect in a background thread; one at a time (409);
  400 with a clear message when ultralytics is not installed or the map is not a baked map.
- GET /api/detect-cars?since=N: state (idle|running|done|error), lines, done/total windows, count.
- GUI: Insights tab shows "Cars from the aerial pictures", count, Detect cars button, progress bar, Reload model.

## Status
- Done. py_compile and node --check pass. Live check on a spare port (8791, stopped afterwards):
  /api/cars returns the 2248-car list for the Val-d'Or map, 404 for an unknown map, the model page carries carsUrl,
  /api/detect-cars idle state and 400 for bad names. Static export still writes carsUrl "cars.json".
- Not run end to end: a real POST /api/detect-cars (about 12 min on CPU).

## Files touched
- map3d/gui.py: imports (importlib.util), WINDOWS_RE, cars_file(), CarsJob, CARS_JOB/CARS_LOCK, start_cars(), routes.
- map3d/viewer.py: db_page() sets carsUrl when `<db>.cars.json` exists.
- map3d/web/gui/js/03_models.js: renderInsights adds #carsBox and calls refreshCars().
- map3d/web/gui/js/08_cars.js (new): refreshCars, renderCarsCard, renderCarsProgress, startDetectCars, startCarsPoll.

## Notes
- The viewer reads cars on model load, so after a detection the card offers "Reload model".
- cars.json is not in the GUI's hot-reload watch list; the card refreshes after detection instead.
