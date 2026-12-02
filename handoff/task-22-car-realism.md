# Task 22: car realism (drivable cars 0-3)

Status: in progress
Goal: make drivable cars (sedan, sport, pickup, van) in map3d/web/viewer/js/17_models_cars.js look like real cars.
Contract: Group faces +z, origin ground centre; userData = {wheels (front two steer), T, seat}; add setBrake(on), setLights(on); <= ~6000 tris per car; shared geometry/material caches.

Findings: (pending)
Files touched: map3d/web/viewer/js/17_models_cars.js
Next steps: read 16_game.js header, rewrite 17_models_cars.js, node --check, headless bounds/tri check, export check.
