"""Render the map for the whole desktop by running create_map_poster.py, then fit it to the exact desktop size."""

import os
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

from PIL import Image

from poster.atomic import atomic_path

from . import layout
from .strings import RETRY as RETRY_TEXT

ROOT = Path(__file__).resolve().parent.parent
POSTERS = ROOT / "posters"
OUT_DIR = POSTERS / "wallpapers" / "desktop"
PREVIOUS_FILE = OUT_DIR / "previous.json"

# Val-d'Or, pinned like scripts/generate-vdo-wallpapers.sh so the map always lines up with the dashboard.
DEFAULT_CITY = "Val-d'Or"
DEFAULT_COUNTRY = "Canada"
DEFAULT_LAT = "48.1023356"
DEFAULT_LON = "-77.7875715"
DEFAULT_THEME = "terracotta"
DEFAULT_DISTANCE_M = layout.DEFAULT_KM * 1000
ATTEMPTS = 4


@dataclass(frozen=True)
class Settings:
    city: str
    country: str
    lat: str
    lon: str
    theme: str
    distance_m: int
    labels: bool
    width: int      # desktop size in pixels
    height: int
    dx: int = 0     # view offset in metres east of the centre
    dy: int = 0     # view offset in metres north of the centre

    def key(self):
        return layout.cache_key([self.city, self.country, self.lat, self.lon, self.theme, self.distance_m,
                                 self.labels, self.width, self.height, self.dx, self.dy, "no-buildings"])

    def output(self):
        return OUT_DIR / f"wallpaper_{self.key()}.png"


def themes():
    from poster.themes import get_available_themes
    return get_available_themes()


def theme_colors(name):
    """(background, text, accent) hex colours of a theme, for the empty preview."""
    import json
    try:
        data = json.loads((ROOT / "themes" / f"{name}.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return "#f5ede4", "#8b4513", "#c0623a"
    return data.get("bg", "#f5ede4"), data.get("text", "#8b4513"), data.get("road_motorway", "#c0623a")


def command(settings, stem, wide=True):
    """The create_map_poster.py command line for these settings."""
    w_in, h_in = layout.render_inches(settings.width, settings.height)
    cmd = [sys.executable, str(ROOT / "create_map_poster.py"),
           "-c", settings.city, "-C", settings.country,
           "-t", settings.theme, "-d", str(settings.distance_m),
           "-W", str(w_in), "-H", str(h_in), "-f", "png", "--output-name", stem, "--no-gradient"]
    # Wide: one big download shared by every zoom. The last tries use just this zoom's area, which is easier on a busy
    # server. Either way the radius is a whole number so the download cache is hit again next time.
    km = layout.MAX_KM if wide else settings.distance_m / 1000
    fetch = layout.fetch_distance(settings.width, settings.height, km)
    if not wide:   # cover the offset view too
        fetch = layout.fetch_distance(settings.width, settings.height, km) + (
            -(-max(abs(settings.dx), abs(settings.dy)) // layout.FETCH_STEP_M) * layout.FETCH_STEP_M)
    cmd += ["--fetch-distance", str(fetch), "--no-buildings"]
    if settings.dx or settings.dy:
        cmd += ["--view-offset", str(settings.dx), str(settings.dy)]
    if settings.lat.strip() and settings.lon.strip():
        cmd += ["-lat", settings.lat.strip(), "-long", settings.lon.strip()]
    if not settings.labels:
        cmd.append("--no-labels")
    return cmd


def _run(settings, stem, on_line, on_process, wide=True):
    """One create_map_poster.py run. Returns the last output lines."""
    env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUNBUFFERED="1")
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    proc = subprocess.Popen(command(settings, stem, wide), cwd=ROOT, env=env, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace",
                            creationflags=flags)
    if on_process:
        on_process(proc)
    tail = []
    for line in proc.stdout:
        line = line.strip()
        if line:
            tail = (tail + [line])[-8:]
            if on_line:
                on_line(line)
    proc.wait()
    return tail


class Cancelled(Exception):
    """The caller asked to stop (settings changed while rendering)."""


def render(settings, on_line=None, on_process=None, cancelled=lambda: False):
    """Make the wallpaper file for these settings and return its path. An identical earlier render is reused."""
    target = settings.output()
    if target.exists():
        return target
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    stem = f"wallpaper_raw_{settings.key()}"
    raw = POSTERS / f"{stem}.png"
    for attempt in range(1, ATTEMPTS + 1):
        tail = _run(settings, stem, on_line, on_process, wide=attempt < ATTEMPTS - 1)
        if cancelled():
            raw.unlink(missing_ok=True)
            raise Cancelled()
        if raw.exists():
            break
        if attempt < ATTEMPTS:
            wait = 15 * 2 ** (attempt - 1)     # the public map server is often at capacity: back off and retry
            if on_line:
                on_line(RETRY_TEXT.format(wait=wait, n=attempt, total=ATTEMPTS - 1))
            for _ in range(wait):
                if cancelled():
                    raise Cancelled()
                time.sleep(1)
    else:
        raise RuntimeError("The map could not be rendered:\n" + "\n".join(tail))
    try:
        with Image.open(raw) as img, atomic_path(target) as tmp:    # a partial PNG would be reused forever
            img.convert("RGB").resize((settings.width, settings.height), Image.LANCZOS).save(tmp)
    finally:
        raw.unlink(missing_ok=True)
    return target
