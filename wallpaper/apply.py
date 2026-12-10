"""Read and set the Windows desktop wallpaper, spanned across every screen."""

import ctypes
import json
import sys
from pathlib import Path

SPI_SETDESKWALLPAPER = 0x14
SPI_GETDESKWALLPAPER = 0x73
SPIF_UPDATE_AND_BROADCAST = 0x03
STYLE_SPAN = "22"      # WallpaperStyle value for "Span" (Windows 8 and later)
STYLE_FILL = "10"
REG_PATH = r"Control Panel\Desktop"


def _registry():
    import winreg
    return winreg


def current():
    """The wallpaper now in use: {'path', 'style', 'tile'}."""
    if sys.platform != "win32":
        return {"path": "", "style": STYLE_FILL, "tile": "0"}
    buf = ctypes.create_unicode_buffer(520)
    ctypes.windll.user32.SystemParametersInfoW(SPI_GETDESKWALLPAPER, len(buf), buf, 0)
    reg = _registry()
    out = {"path": buf.value, "style": STYLE_FILL, "tile": "0"}
    with reg.OpenKey(reg.HKEY_CURRENT_USER, REG_PATH) as key:
        for field, name in (("style", "WallpaperStyle"), ("tile", "TileWallpaper")):
            try:
                out[field] = str(reg.QueryValueEx(key, name)[0])
            except OSError:
                pass
    return out


def _set(path, style, tile):
    reg = _registry()
    with reg.OpenKey(reg.HKEY_CURRENT_USER, REG_PATH, 0, reg.KEY_SET_VALUE) as key:
        reg.SetValueEx(key, "WallpaperStyle", 0, reg.REG_SZ, str(style))
        reg.SetValueEx(key, "TileWallpaper", 0, reg.REG_SZ, str(tile))
        # Without this Windows re-encodes the image as a 85% JPEG and softens fine map lines.
        reg.SetValueEx(key, "JPEGImportQuality", 0, reg.REG_DWORD, 100)
    ok = ctypes.windll.user32.SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, str(path), SPIF_UPDATE_AND_BROADCAST)
    if not ok:
        raise OSError(f"Windows refused the wallpaper {path}")


def set_spanned(path):
    """Use this image across all screens. The previous wallpaper is returned so it can be restored."""
    if sys.platform != "win32":
        raise OSError("Setting the wallpaper only works on Windows.")
    previous = current()
    _set(Path(path).resolve(), STYLE_SPAN, "0")
    return previous


def restore(previous):
    """Put back what current() returned before set_spanned."""
    _set(previous["path"], previous["style"], previous["tile"])


def remember(previous, file, our_dir):
    """Keep the previous wallpaper on disk, unless it is already one of ours (applying twice must not lose the original)."""
    file = Path(file)
    if previous["path"] and Path(previous["path"]).parent == Path(our_dir):
        return
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(previous), encoding="utf-8")


def recall(file):
    """The wallpaper saved by remember, or None."""
    try:
        return json.loads(Path(file).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
