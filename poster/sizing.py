"""Poster dimensions from --ratio, --dpi, --size, --width and --height."""

import re
from typing import NamedTuple, Optional

DEFAULT_WIDTH = 12.0
DEFAULT_HEIGHT = 16.0
DEFAULT_DPI = 300
MAX_INCHES = 20.0
MAX_PIXELS = 65535                  # matplotlib's PNG renderer needs each side under 2^16 pixels
RATIO_LONG_EDGE = 19.2              # inches, so 16:9 at 300 DPI is 5760 x 3240 (three times Full HD)

# Screen ratios are scaled to RATIO_LONG_EDGE; paper sizes keep their real dimensions
RATIO_PRESETS = ("16:9", "4:3", "3:2", "21:9", "a4", "letter", "square")
PAPER_INCHES = {"a4": (210 / 25.4, 297 / 25.4), "letter": (8.5, 11.0)}


class PosterSize(NamedTuple):
    width: float                    # inches
    height: float                   # inches
    dpi: Optional[float] = None     # None: no exact pixel size was asked for
    pixels: Optional[tuple] = None


def ratio_inches(ratio):
    """Width and height in inches for a preset name or a custom W:H ratio."""
    name = ratio.strip().lower()
    if name in PAPER_INCHES:
        return PAPER_INCHES[name]
    match = re.fullmatch(r"(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)", "1:1" if name == "square" else name, re.ASCII)
    w, h = (float(v) for v in match.groups()) if match else (0.0, 0.0)
    if w <= 0 or h <= 0:
        raise ValueError(f"--ratio {ratio!r} is not valid. Use {', '.join(RATIO_PRESETS)} or a custom W:H such as 5:4.")
    scale = RATIO_LONG_EDGE / max(w, h)
    return w * scale, h * scale


def parse_pixels(size):
    """(width, height) in pixels from a WxH string."""
    match = re.fullmatch(r"(\d+)x(\d+)", size.strip().lower(), re.ASCII)
    if not match:
        raise ValueError(f"--size {size!r} is not valid. Use WIDTHxHEIGHT in pixels, such as 3840x2160.")
    return int(match[1]), int(match[2])


def resolve_size(width=None, height=None, ratio=None, dpi=None, size=None):
    """
    Combine the size options into one PosterSize. --size wins over --ratio, --width and --height.

    Raises:
        ValueError: If an option is invalid or --ratio is mixed with --width/--height
    """
    if dpi is not None and dpi <= 0:
        raise ValueError("--dpi must be a positive number.")
    inches = (DEFAULT_WIDTH if width is None else width, DEFAULT_HEIGHT if height is None else height)
    if size is None and ratio is None and dpi is None:
        return PosterSize(*inches)

    dpi = dpi or DEFAULT_DPI
    if size is not None:
        pixels = parse_pixels(size)
        # The pixels are exact, so a size too large in inches raises the DPI instead of shrinking the image
        dpi = max(dpi, max(pixels) / MAX_INCHES)
    else:
        if ratio is not None:
            if width is not None or height is not None:
                raise ValueError("--ratio cannot be combined with --width or --height. Use --size for exact pixels.")
            inches = ratio_inches(ratio)
        pixels = tuple(round(v * dpi) for v in inches)
    if min(pixels) < 1 or max(pixels) > MAX_PIXELS:
        raise ValueError(f"{pixels[0]} x {pixels[1]} px is out of range: each side must be 1 to {MAX_PIXELS} pixels.")

    # matplotlib truncates inches * dpi: the thousandth of a pixel keeps float error from losing a whole one
    return PosterSize(*((p + 0.001) / dpi for p in pixels), dpi, pixels)
