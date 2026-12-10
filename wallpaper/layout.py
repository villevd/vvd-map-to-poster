"""Pure geometry for the desktop wallpaper: no Windows calls, no drawing, so it can be tested anywhere."""

from dataclasses import dataclass

MAX_INCHES = 20.0   # create_map_poster.py caps each side at 20 inches (6000 px at 300 DPI)
DPI = 300


@dataclass(frozen=True)
class Monitor:
    """One screen, in virtual-desktop pixels (the origin can be negative when a screen sits left of or above the primary)."""
    x: int
    y: int
    width: int
    height: int
    primary: bool = False
    name: str = ""


def virtual_rect(monitors):
    """Bounding box (x, y, width, height) of every screen: the area a spanned wallpaper covers."""
    if not monitors:
        raise ValueError("no monitors")
    left = min(m.x for m in monitors)
    top = min(m.y for m in monitors)
    right = max(m.x + m.width for m in monitors)
    bottom = max(m.y + m.height for m in monitors)
    return left, top, right - left, bottom - top


def relative_rects(monitors):
    """Each screen as (x, y, width, height) inside the wallpaper image, whose top-left corner is the desktop's."""
    left, top, _, _ = virtual_rect(monitors)
    return [(m.x - left, m.y - top, m.width, m.height) for m in monitors]


def render_inches(width, height):
    """Poster size in inches with the desktop's aspect ratio and the longer side at the 20 inch limit."""
    if width <= 0 or height <= 0:
        raise ValueError("size must be positive")
    if width >= height:
        return MAX_INCHES, round(MAX_INCHES * height / width, 3)
    return round(MAX_INCHES * width / height, 3), MAX_INCHES


def render_pixels(width, height):
    """Pixel size of the raw render for a desktop of this size."""
    w_in, h_in = render_inches(width, height)
    return round(w_in * DPI), round(h_in * DPI)


def upscale_factor(width, height):
    """How much the raw render is enlarged to fill the desktop (1 or less means it is sharp enough)."""
    raw_w, _ = render_pixels(width, height)
    return width / raw_w


MIN_KM = 4
MAX_KM = 24
DEFAULT_KM = 12


FETCH_STEP_M = 500


def fetch_distance(width, height, km=MAX_KM):
    """Whole-metre download radius that covers a zoom of `km`, rounded up to a 500 m step.

    create_map_poster.py keys its download cache on the exact radius, so it has to be a stable integer: a float
    that changes in the 6th decimal with the aspect ratio would never hit the cache. Passing the widest zoom
    (the default) makes every zoom, theme and label choice reuse one download.
    """
    ratio = max(width, height) / min(width, height)
    needed = km * 1000 * ratio / 4
    return int(-(-needed // FETCH_STEP_M) * FETCH_STEP_M)


def view_half(km, width, height):
    """Half the map's width and height in metres for a radius of `km` (mirrors create_map_poster.py)."""
    ratio = max(width, height) / min(width, height)
    long_half = km * 1000 * ratio / 4
    if width >= height:
        return long_half, long_half * height / width
    return long_half * width / height, long_half


def pan_limits(km, width, height):
    """How far (metres east/west, north/south) the view can move before it leaves the widest download."""
    reach = fetch_distance(width, height)
    hx, hy = view_half(km, width, height)
    return max(0, reach - hx), max(0, reach - hy)


def clamp_pan(dx, dy, km, width, height):
    lx, ly = pan_limits(km, width, height)
    return round(min(lx, max(-lx, dx))), round(min(ly, max(-ly, dy)))


def cache_key(parts):
    """Short stable id for a set of render settings, so an identical request reuses the file."""
    import hashlib
    text = "|".join(str(p) for p in parts)
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:12]
