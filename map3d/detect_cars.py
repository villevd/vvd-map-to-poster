"""Find the cars in a map's aerial pictures and write them as a JSON list the game draws as 3-D cars.

Cars parked in lots and along streets are only pixels in the satellite picture; the 3-D model has no object for them. This
script runs a pretrained oriented-box detector (YOLOv8-OBB, trained on the DOTA aerial data set, classes "small vehicle" and
"large vehicle") over the zoom-19 picture tiles (about 0.2 m per pixel) that ``map3d.static_site`` bakes, and for every car
keeps where it is, which way it points, how long and wide it is, and the colour of its roof.

    python -m map3d.detect_cars posters/<map>.db               # writes posters/<map>.cars.json
    python -m map3d.static_site posters/<map>.db site/carte     # picks that file up (cars.json) when it exists

Needs ``pip install ultralytics`` (PyTorch comes with it); the weights download on first use. Runs on the CPU, a few
minutes to half an hour for a 3 km square. The viewer decides at play time which detections stand on flat ground (so a
false hit on a roof is dropped).
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
from pathlib import Path

from . import bakedmap
from . import satellite as sat

ZOOM = 19
BLOCK = 3            # picture tiles per side in one detector window (768 px), stepped by 2 so every car is seen whole
UPSCALE = 2          # cars are ~22 px long at zoom 19: the detector does better with them larger
CAR_LEN = (3.0, 8.5)     # metres: plausible car / van / pickup / small truck
CAR_WID = (1.4, 3.3)


def _inv_lonlat(lon: float, lat: float, lat0: float, lon0: float) -> tuple[float, float]:
    """lon/lat -> model-local metres (east, north): the inverse of ``satellite._lonlat``."""
    f = lat0 * math.pi / 180
    m_lat = 111132.92 - 559.82 * math.cos(2 * f) + 1.175 * math.cos(4 * f)
    m_lon = 111412.84 * math.cos(f) - 93.5 * math.cos(3 * f)
    return (lon - lon0) * m_lon, (lat - lat0) * m_lat


def _tile_lonlat(x: float, y: float, z: int) -> tuple[float, float]:
    lon = x / 2 ** z * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / 2 ** z))))
    return lon, lat


def detect(db: Path, out: Path, model_name: str = "yolov8n-obb.pt", conf: float = 0.3, zoom: int = ZOOM, log=print) -> int:
    import numpy as np
    from PIL import Image
    from ultralytics import YOLO

    cfg = bakedmap.read_cfg(db)
    geo = cfg.get("geo") or {}
    lat0, lon0 = float(geo["lat"]), float(geo["lon"])
    wanted = sat.detail_tiles(cfg, zoom)
    if not wanted:
        raise SystemExit("this map has no geo reference: nothing to scan")
    have = {(x, y) for _, x, y in wanted}
    xs = [x for x, _ in have]
    ys = [y for _, y in have]
    x_lo, x_hi, y_lo, y_hi = min(xs), max(xs), min(ys), max(ys)
    m_per_px = 156543.03 * math.cos(math.radians(lat0)) / 2 ** zoom

    model = YOLO(model_name)
    names = {int(k): str(v).lower() for k, v in model.names.items()}
    vehicle = [k for k, v in names.items() if "vehicle" in v]
    if not vehicle:
        raise SystemExit(f"{model_name} has no vehicle classes (has: {sorted(names.values())})")
    log(f"{model_name}: classes {[names[k] for k in vehicle]}; {len(wanted)} tiles at zoom {zoom} ({m_per_px:.2f} m/px)")

    cars: list[list] = []
    blocks = [(bx, by) for by in range(y_lo, y_hi + 1, BLOCK - 1) for bx in range(x_lo, x_hi + 1, BLOCK - 1)]
    t0 = time.time()
    for n, (bx, by) in enumerate(blocks, 1):
        mosaic = Image.new("RGB", (256 * BLOCK, 256 * BLOCK), (0, 0, 0))
        got = 0
        for j in range(BLOCK):
            for i in range(BLOCK):
                if (bx + i, by + j) not in have:
                    continue
                data = sat.fetch_tile(zoom, bx + i, by + j)
                if not data:
                    continue
                try:
                    import io
                    mosaic.paste(Image.open(io.BytesIO(data)).convert("RGB"), (256 * i, 256 * j))
                    got += 1
                except Exception:
                    pass
        if got < 3:
            continue
        big = mosaic.resize((mosaic.width * UPSCALE, mosaic.height * UPSCALE), Image.LANCZOS)
        res = model.predict(big, imgsz=big.width, conf=conf, verbose=False, device="cpu")[0]
        obb = res.obb
        if obb is None or len(obb) == 0:
            continue
        arr = np.asarray(mosaic)
        xywhr = obb.xywhr.cpu().numpy()
        cls = obb.cls.cpu().numpy().astype(int)
        cf = obb.conf.cpu().numpy()
        for (cx, cy, w, h, r), c, p in zip(xywhr, cls, cf):
            if c not in vehicle:
                continue
            cx, cy, w, h = cx / UPSCALE, cy / UPSCALE, w / UPSCALE, h / UPSCALE
            if cx >= 256 * (BLOCK - 1) or cy >= 256 * (BLOCK - 1):
                continue   # the next window owns this part: it sees the car with its own surroundings
            long_px, short_px = (w, h) if w >= h else (h, w)
            ang = r if w >= h else r + math.pi / 2
            length, width = long_px * m_per_px, short_px * m_per_px
            if not (CAR_LEN[0] <= length <= CAR_LEN[1] and CAR_WID[0] <= width <= CAR_WID[1]):
                continue
            # roof colour: the middle of the oriented box, in the original picture
            ca, sa = math.cos(ang), math.sin(ang)
            r0 = int(max(0, cy - long_px / 2)), int(min(arr.shape[0], cy + long_px / 2 + 1))
            c0 = int(max(0, cx - long_px / 2)), int(min(arr.shape[1], cx + long_px / 2 + 1))
            yy, xx = np.mgrid[r0[0]:r0[1], c0[0]:c0[1]]
            u = (xx - cx) * ca + (yy - cy) * sa            # along the long side
            v = -(xx - cx) * sa + (yy - cy) * ca           # across it
            m = (np.abs(u) < 0.3 * long_px) & (np.abs(v) < 0.3 * short_px)
            px = arr[r0[0]:r0[1], c0[0]:c0[1]][m]
            rgb = [int(v_) for v_ in np.median(px, axis=0)] if len(px) else [128, 128, 128]
            gx, gy = bx + cx / 256, by + cy / 256            # picture-tile units
            lon, lat = _tile_lonlat(gx, gy, zoom)
            east, north = _inv_lonlat(lon, lat, lat0, lon0)
            dx, dz = ca, sa                                  # image x is east, image y is south (the viewer's +z)
            cars.append([round(east, 2), round(-north, 2), round(math.atan2(dx, dz), 3), round(length, 2), round(width, 2),
                         rgb[0], rgb[1], rgb[2], round(float(p), 2)])
        if n % 40 == 0 or n == len(blocks):
            done = time.time() - t0
            log(f"  {n}/{len(blocks)} windows, {len(cars)} cars so far ({done / n * (len(blocks) - n) / 60:.0f} min left)")

    # the windows share no cars by construction, but two boxes on one car can still appear: drop the weaker one
    cars.sort(key=lambda c: -c[8])
    kept: list[list] = []
    grid: dict[tuple[int, int], list[list]] = {}
    for c in cars:
        k = (int(c[0] // 4), int(c[1] // 4))
        if any(math.hypot(c[0] - o[0], c[1] - o[1]) < 1.6 for dx in (-1, 0, 1) for dz in (-1, 0, 1) for o in grid.get((k[0] + dx, k[1] + dz), ())):
            continue
        grid.setdefault(k, []).append(c)
        kept.append(c)
    out.write_text(json.dumps({"v": 1, "zoom": zoom, "model": model_name, "cars": kept}, separators=(",", ":")), encoding="utf-8")
    log(f"{len(kept)} cars written to {out}")
    return len(kept)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Detect cars in a baked map's aerial pictures (YOLOv8-OBB)")
    ap.add_argument("db", help="baked map (.db)")
    ap.add_argument("--out", help="output JSON (default: <db>.cars.json next to the map)")
    ap.add_argument("--model", default="yolov8n-obb.pt", help="ultralytics OBB weights (yolov8s-obb.pt is slower and finds more)")
    ap.add_argument("--conf", type=float, default=0.3, help="minimum detection confidence")
    a = ap.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(errors="replace")
    db = Path(a.db)
    detect(db, Path(a.out) if a.out else db.with_suffix(".cars.json"), a.model, a.conf)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
