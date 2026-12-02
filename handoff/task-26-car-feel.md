# Task 26: car feel (Ctrl+G game)

Status: done. node --check passes; static export builds and the viewer contains the file. Not verified in a browser (per brief).

Goal: make driving feel like a real car without rewriting updateCar in 16_game.js.

What is in map3d/web/viewer/js/18_carfeel.js (GX 'enter' / 'update' / 'leave' hooks only):
1. Suspension: damped springs on pitch, roll and bob for the player car, driven by world-velocity change projected on the car's forward/right axes. Added to c.grp after placeCar; c.pitch/c.roll untouched.
2. Lamps: brake lights on braking/reversing/S key; headlights when REAL.night > 0.3. Uses userData.setBrake / setLights when a model provides them, else glow sprites on the car group.
3. Damage: per-car hp from crash impacts (c.hitT edge and speed lost). Below 40 grey bonnet smoke, below 15 fire, 0 = engine dead (velocity drag, toast). Repaired when the player re-enters a car.
4. Skid smoke from rear wheels when braking hard above 15 m/s (player car).
5. Chase camera: small pull-back and shake with speed. FOV already widens with speed in updateCarMode, so it was left alone.

Pooled puffs: 72 sprites on the game group, hidden on leave.

Files touched: map3d/web/viewer/js/18_carfeel.js (new), handoff/task-26-car-feel.md. 16_game.js not edited.
Export check: scratchpad carfeel folder.
Next steps: browser check of dive/roll sign and smoke placement (sign derived from the rotation convention, not observed).
