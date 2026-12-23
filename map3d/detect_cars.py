"""Find the cars in a map's aerial pictures and write them as a JSON list the game draws as 3-D cars.

Cars parked in lots and along streets are only pixels in the satellite picture; the 3-D model has no object for them. This
script runs a pretrained oriented-box detector (YOLOv8-OBB, trained on the DOTA aerial data set, classes "small vehicle" and
"large vehicle") over the zoom-19 picture tiles (about 0.2 m per pixel) that ``map3d.static_site`` bakes, and for every car
keeps where it is, which way it points, how long and wide it is, the colour of its roof and its vehicle type.

Each row of the ``cars`` list is ``[east, z, heading, length, width, r, g, b, conf, type]``. Columns 0-8 are the original
format; column 9 is the type index into ``TYPES`` (0 sedan, 1 hatch, 2 SUV, 3 pickup, 4 van, 5 truck).

    python -m map3d.detect_cars posters/<map>.db               # writes posters/<map>.cars.json
    python -m map3d.detect_cars posters/<map>.db --bbox -60,420,100,580 --debug-png out.png --debug-bbox -60,420,100,580
    python -m map3d.static_site posters/<map>.db site/carte     # picks that file up (cars.json) when it exists

Needs ``pip install ultralytics`` (PyTorch comes with it); the weights download on first use. Runs on the CPU, a few
minutes to half an hour for a 3 km square. The viewer decides at play time which detections stand on flat ground (so a
false hit on a roof is dropped).

Quality filters (a detection is dropped when):
- its size is outside CAR_LEN / CAR_WID, or its length/width ratio is outside ASPECT (1.9-3.2: a car is about twice as long
  as it is wide; long thin roof edges and blobs fail this);
- its roof is a near-uniform dark blue-black patch (a shadow): median channel max below SHADOW_MAX, blue dominant, and the
  roof pixels vary by less than SHADOW_STD in every channel;
- it overlaps a more confident kept box: rotated-box IoU above OVERLAP_IOU (shapely), or, without shapely, centres closer
  than CENTRE_GAP metres.
Building footprints are not used: the baked map keeps buildings only as triangle meshes, not as footprints, so a
"not on a building" test would need a new data path; the viewer's flat-ground test already removes most roof hits.

Vehicle types (column 9), from the detector class and the box size in metres:
- "small vehicle" class: length < 4.8 -> hatch (1); width >= 2.5 and length >= 5.3 -> SUV (2); otherwise sedan (0).
  Calibrated on the detector's boxes, which run long and wide (a car of 4.7 x 1.8 m comes out near 5.1 x 2.4 m on the test
  lot: median length 5.06 m, width 2.38 m, quartiles 4.83 / 5.37 m).
- "large vehicle" class: length >= 7.0 -> truck (5); length >= 5.5 and width >= 2.0 -> van (4); length >= 5.0 -> pickup (3);
  otherwise SUV (2).

Roof colour: the median of the central half of the box (half the length and half the width), de-shadowed by keeping its hue
and saturation and lifting or capping its HSV value to [0.30, 0.92].
"""

from __future__ import annotations

import argparse
import colorsys
import io
import json
import math
import sys
import time
from pathlib import Path

from poster.atomic import write_text
from . import bakedmap
from . import satellite as sat

try:
    from shapely.geometry import Polygon as _Polygon
except ImportError:  # shapely is optional: the centre-distance rule is used instead
    _Polygon = None

ZOOM = 19
BLOCK = 3            # picture tiles per side in one detector window (768 px), stepped by 2 so every car is seen whole
UPSCALE = 2          # cars are ~22 px long at zoom 19: the detector does better with them larger
CAR_LEN = (3.0, 8.5)     # metres: plausible car / van / pickup / small truck
CAR_WID = (1.4, 3.3)
ASPECT = (1.9, 3.2)      # car length / width
OVERLAP_IOU = 0.2        # rotated-box IoU above which the weaker box is the same car
CENTRE_GAP = 1.2         # metres: without shapely, centres closer than this are the same car
SHADOW_MAX = 70          # roof median channel max below this (0-255) is dark
SHADOW_STD = 10          # roof pixels vary by less than this in every channel: uniform
V_MIN, V_MAX = 0.30, 0.92  # de-shadowed HSV value range
TYPES = ["sedan", "hatch", "suv", "pickup", "van", "truck"]
TYPE_COLOURS = [(255, 220, 0), (0, 230, 255), (80, 255, 80), (255, 150, 0), (255, 0, 255), (255, 50, 50)]
COLS = ["east", "z", "heading", "length", "width", "r", "g", "b", "conf", "type"]
DEDUPE_CELL = 9.0        # metres: spatial grid cell for the overlap test (larger than the longest car)


def _metres_per_degree(lat0: float) -> tuple[float, float]:
    f = lat0 * math.pi / 180
    m_lat = 111132.92 - 559.82 * math.cos(2 * f) + 1.175 * math.cos(4 * f)
    m_lon = 111412.84 * math.cos(f) - 93.5 * math.cos(3 * f)
    return m_lat, m_lon


def _inv_lonlat(lon: float, lat: float, lat0: float, lon0: float) -> tuple[float, float]:
    """lon/lat -> model-local metres (east, north): the inverse of ``satellite._lonlat``."""
    m_lat, m_lon = _metres_per_degree(lat0)
    return (lon - lon0) * m_lon, (lat - lat0) * m_lat


def _scene_to_lonlat(east: float, z: float, lat0: float, lon0: float) -> tuple[float, float]:
    m_lat, m_lon = _metres_per_degree(lat0)
    return lon0 + east / m_lon, lat0 + (-z) / m_lat


def _tile_lonlat(x: float, y: float, z: int) -> tuple[float, float]:
    lon = x / 2 ** z * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / 2 ** z))))
    return lon, lat


def _lonlat_to_tile(lon: float, lat: float, z: int) -> tuple[float, float]:
    """The inverse of ``_tile_lonlat``: fractional picture-tile coordinates."""
    n = 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def _bbox_tiles(bbox: tuple[float, float, float, float], lat0: float, lon0: float, zoom: int, margin: int = 0):
    """Picture-tile range (x_lo, x_hi, y_lo, y_hi) covering a scene box x0,z0,x1,z1."""
    x0, z0, x1, z1 = bbox
    gx, gy = [], []
    for e, z in ((x0, z0), (x0, z1), (x1, z0), (x1, z1)):
        a, b = _lonlat_to_tile(*_scene_to_lonlat(e, z, lat0, lon0), zoom)
        gx.append(a)
        gy.append(b)
    return (math.floor(min(gx)) - margin, math.floor(max(gx)) + margin,
            math.floor(min(gy)) - margin, math.floor(max(gy)) + margin)


def vehicle_type(large: bool, length: float, width: float) -> int:
    """0 sedan, 1 hatch, 2 SUV, 3 pickup, 4 van, 5 truck (thresholds: see the module docstring)."""
    if large:
        if length >= 7.0:
            return 5
        if length >= 5.5 and width >= 2.0:
            return 4
        if length >= 5.0:
            return 3
        return 2
    if length < 4.8:
        return 1
    if width >= 2.5 and length >= 5.3:
        return 2
    return 0


def _is_shadow(px, np) -> bool:
    """Roof pixels that are one dark, blue-black, near-uniform patch: a shadow, not a car."""
    if len(px) < 4:
        return False
    r, g, b = np.median(px, axis=0)
    if max(r, g, b) > SHADOW_MAX or not (b >= r + 4 and b >= g):
        return False
    return float(px.std(axis=0).max()) < SHADOW_STD


def _roof_colour(px, np) -> tuple[int, int, int]:
    """Median roof colour, de-shadowed: hue and saturation kept, HSV value lifted/capped to [V_MIN, V_MAX]."""
    r, g, b = (float(c) / 255 for c in np.median(px, axis=0))
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    r, g, b = colorsys.hsv_to_rgb(h, s, min(V_MAX, max(V_MIN, v)))
    return round(r * 255), round(g * 255), round(b * 255)


def _outline(c: dict) -> list[tuple[float, float]]:
    """The four corners of a candidate's oriented box in scene metres (east, z)."""
    hl, hw = c["L"] / 2, c["W"] / 2
    ux, uz = c["ca"], c["sa"]           # long axis
    px, pz = -uz, ux                    # across it
    return [(c["e"] + sx * hl * ux + sy * hw * px, c["z"] + sx * hl * uz + sy * hw * pz)
            for sx, sy in ((1, 1), (1, -1), (-1, -1), (-1, 1))]


def _overlaps(a: dict, b: dict) -> bool:
    if _Polygon is not None:
        pa, pb = a.setdefault("poly", _Polygon(_outline(a))), b.setdefault("poly", _Polygon(_outline(b)))
        inter = pa.intersection(pb).area
        return inter > 0 and inter / (pa.area + pb.area - inter) > OVERLAP_IOU
    return math.hypot(a["e"] - b["e"], a["z"] - b["z"]) < CENTRE_GAP


def _dedupe(cands: list[dict]) -> list[dict]:
    """Greedy, most confident first: a box that overlaps a kept one is the same car and is dropped."""
    kept: list[dict] = []
    grid: dict[tuple[int, int], list[dict]] = {}
    for c in sorted(cands, key=lambda c: -c["conf"]):
        k = (math.floor(c["e"] / DEDUPE_CELL), math.floor(c["z"] / DEDUPE_CELL))
        near = [o for dx in (-1, 0, 1) for dz in (-1, 0, 1) for o in grid.get((k[0] + dx, k[1] + dz), ())]
        if any(_overlaps(c, o) for o in near):
            continue
        grid.setdefault(k, []).append(c)
        kept.append(c)
    return kept


def _row(c: dict) -> list:
    return [round(c["e"], 2), round(c["z"], 2), round(math.atan2(c["ca"], c["sa"]), 3), round(c["L"], 2), round(c["W"], 2),
            c["rgb"][0], c["rgb"][1], c["rgb"][2], round(c["conf"], 2), c["type"]]


def render_debug(out_png: Path, bbox, cands: list[dict], zoom: int, lat0: float, lon0: float, scale: int = 2, log=print) -> None:
    """The aerial tiles of a scene box with each detected oriented box drawn in its type colour and labelled."""
    from PIL import Image, ImageDraw, ImageFont

    xlo, xhi, ylo, yhi = _bbox_tiles(bbox, lat0, lon0, zoom)
    mosaic = Image.new("RGB", ((xhi - xlo + 1) * 256, (yhi - ylo + 1) * 256), (0, 0, 0))
    for y in range(ylo, yhi + 1):
        for x in range(xlo, xhi + 1):
            data = sat.fetch_tile(zoom, x, y)
            if data:
                try:
                    mosaic.paste(Image.open(io.BytesIO(data)).convert("RGB"), ((x - xlo) * 256, (y - ylo) * 256))
                except Exception:
                    pass

    def to_pixel(e: float, z: float) -> tuple[float, float]:
        gx, gy = _lonlat_to_tile(*_scene_to_lonlat(e, z, lat0, lon0), zoom)
        return (gx - xlo) * 256, (gy - ylo) * 256

    p0, p1 = to_pixel(bbox[0], bbox[1]), to_pixel(bbox[2], bbox[3])
    box = (math.floor(min(p0[0], p1[0])), math.floor(min(p0[1], p1[1])), math.ceil(max(p0[0], p1[0])), math.ceil(max(p0[1], p1[1])))
    img = mosaic.crop(box)
    img = img.resize((img.width * scale, img.height * scale), Image.LANCZOS)
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.load_default(size=15)
    except TypeError:
        font = ImageFont.load_default()

    def to_img(e: float, z: float) -> tuple[float, float]:
        px, py = to_pixel(e, z)
        return (px - box[0]) * scale, (py - box[1]) * scale

    for c in cands:
        pts = [to_img(e, z) for e, z in _outline(c)]
        col = TYPE_COLOURS[c["type"]]
        draw.line(pts + [pts[0]], fill=col, width=2)
        front = to_img(c["e"] + c["ca"] * c["L"] / 2, c["z"] + c["sa"] * c["L"] / 2)
        draw.line([to_img(c["e"], c["z"]), front], fill=col, width=2)
        label = f"{TYPES[c['type']]} {c['conf']:.2f}"
        draw.text((pts[0][0] + 2, pts[0][1] - 16), label, fill=col, font=font, stroke_width=2, stroke_fill=(0, 0, 0))
    for i, (name, col) in enumerate(zip(TYPES, TYPE_COLOURS)):
        n = sum(1 for c in cands if c["type"] == i)
        draw.text((8, 8 + 20 * i), f"{name}: {n}", fill=col, font=font, stroke_width=2, stroke_fill=(0, 0, 0))
    img.save(out_png)
    log(f"debug picture with {len(cands)} cars written to {out_png}")


def detect(db: Path, out: Path | None, model_name: str = "yolov8n-obb.pt", conf: float = 0.3, zoom: int = ZOOM,
           bbox: tuple[float, float, float, float] | None = None, debug_png: Path | None = None, log=print) -> int:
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
    if bbox is not None:
        x_lo, x_hi, y_lo, y_hi = _bbox_tiles(bbox, lat0, lon0, zoom, margin=2)   # two tiles of context around the box
        have = {(x, y) for x, y in have if x_lo <= x <= x_hi and y_lo <= y <= y_hi}
        if not have:
            raise SystemExit("the box is outside this map's aerial pictures")
    xs = [x for x, _ in have]
    ys = [y for _, y in have]
    x_lo, x_hi, y_lo, y_hi = min(xs), max(xs), min(ys), max(ys)
    m_per_px = 156543.03 * math.cos(math.radians(lat0)) / 2 ** zoom

    model = YOLO(model_name)
    names = {int(k): str(v).lower() for k, v in model.names.items()}
    vehicle = [k for k, v in names.items() if "vehicle" in v]
    if not vehicle:
        raise SystemExit(f"{model_name} has no vehicle classes (has: {sorted(names.values())})")
    log(f"{model_name}: classes {[names[k] for k in vehicle]}; {len(have)} tiles at zoom {zoom} ({m_per_px:.2f} m/px)")

    cands: list[dict] = []
    rej = {"size": 0, "aspect": 0, "shadow": 0}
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
                rej["size"] += 1
                continue
            if not (ASPECT[0] <= length / width <= ASPECT[1]):
                rej["aspect"] += 1
                continue
            # roof colour: the central half of the oriented box, in the original picture
            ca, sa = math.cos(ang), math.sin(ang)
            r0 = int(max(0, cy - long_px / 2)), int(min(arr.shape[0], cy + long_px / 2 + 1))
            c0 = int(max(0, cx - long_px / 2)), int(min(arr.shape[1], cx + long_px / 2 + 1))
            yy, xx = np.mgrid[r0[0]:r0[1], c0[0]:c0[1]]
            u = (xx - cx) * ca + (yy - cy) * sa            # along the long side
            v = -(xx - cx) * sa + (yy - cy) * ca           # across it
            m = (np.abs(u) < 0.25 * long_px) & (np.abs(v) < 0.25 * short_px)
            px = arr[r0[0]:r0[1], c0[0]:c0[1]][m].astype(float)
            if _is_shadow(px, np):
                rej["shadow"] += 1
                continue
            rgb = _roof_colour(px, np) if len(px) else (128, 128, 128)
            gx, gy = bx + cx / 256, by + cy / 256            # picture-tile units
            lon, lat = _tile_lonlat(gx, gy, zoom)
            east, north = _inv_lonlat(lon, lat, lat0, lon0)
            e, z = float(east), float(-north)                # z: the viewer's +z is south
            if bbox is not None and not (min(bbox[0], bbox[2]) <= e <= max(bbox[0], bbox[2])
                                         and min(bbox[1], bbox[3]) <= z <= max(bbox[1], bbox[3])):
                continue
            cands.append({"e": e, "z": z, "ca": ca, "sa": sa, "L": float(length), "W": float(width), "conf": float(p),
                          "rgb": rgb, "type": vehicle_type(names[int(c)].startswith("large"), length, width)})
        if n % 40 == 0 or n == len(blocks):
            done = time.time() - t0
            log(f"  {n}/{len(blocks)} windows, {len(cands)} candidates so far ({done / n * (len(blocks) - n) / 60:.0f} min left)")

    kept = _dedupe(cands)
    log(f"rejected: {rej['size']} size, {rej['aspect']} aspect, {rej['shadow']} shadow, {len(cands) - len(kept)} overlapping; "
        f"{len(kept)} cars kept")
    if out is not None:
        rows = [_row(c) for c in kept]
        write_text(out, json.dumps({"v": 1, "zoom": zoom, "model": model_name, "cols": COLS, "types": TYPES, "cars": rows},
                                   separators=(",", ":"), default=float))
        log(f"{len(kept)} cars written to {out}")
    if debug_png is not None:
        if bbox is None:
            raise SystemExit("--debug-png needs --debug-bbox x0,z0,x1,z1")
        render_debug(debug_png, bbox, kept, zoom, lat0, lon0, log=log)
    return len(kept)


def _parse_bbox(text: str | None) -> tuple[float, float, float, float] | None:
    if not text:
        return None
    parts = [float(p) for p in text.split(",")]
    if len(parts) != 4:
        raise SystemExit("a box is x0,z0,x1,z1 (scene metres)")
    return parts[0], parts[1], parts[2], parts[3]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Detect cars in a baked map's aerial pictures (YOLOv8-OBB)")
    ap.add_argument("db", help="baked map (.db)")
    ap.add_argument("--out", help="output JSON (default: <db>.cars.json next to the map; a --bbox run writes only when this is given)")
    ap.add_argument("--model", default="yolov8n-obb.pt", help="ultralytics OBB weights (yolov8s-obb.pt is slower and finds more)")
    ap.add_argument("--conf", type=float, default=0.3, help="minimum detection confidence")
    ap.add_argument("--bbox", help="only scan this scene box x0,z0,x1,z1 (metres) for a quick test")
    ap.add_argument("--debug-png", help="render the aerial tiles of --debug-bbox with the detected boxes and types to this PNG")
    ap.add_argument("--debug-bbox", help="scene box x0,z0,x1,z1 (metres) for --debug-png")
    a = ap.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(errors="replace")
    db = Path(a.db)
    bbox = _parse_bbox(a.debug_bbox or a.bbox)
    if a.debug_png and bbox is None:
        ap.error("--debug-png needs --debug-bbox x0,z0,x1,z1")
    if a.out:
        out = Path(a.out)
    else:
        out = None if bbox is not None else db.with_suffix(".cars.json")
    detect(db, out, a.model, a.conf, bbox=bbox, debug_png=Path(a.debug_png) if a.debug_png else None)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
