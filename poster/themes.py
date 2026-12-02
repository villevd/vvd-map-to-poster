"""Poster themes: discovery, loading and the active theme shared by the drawing code."""

import json
import os
from datetime import datetime
from .settings import FILE_ENCODING, POSTERS_DIR, THEMES_DIR

# Extensions of every file a run can write (2-D formats and --3d-outputs)
OUTPUT_EXTENSIONS = ("png", "svg", "pdf", "html", "glb", "stl", "db")


def generate_output_filename(city, theme_name, output_format, output_name=None):
    """
    Generate unique output filename with city, theme, and datetime.

    output_name (see custom_output_stem) replaces the whole generated name; the extension is still added.
    """
    if not os.path.exists(POSTERS_DIR):
        os.makedirs(POSTERS_DIR)

    ext = output_format.lower()
    if output_name:
        return os.path.join(POSTERS_DIR, f"{output_name}.{ext}")
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    city_slug = city.lower().replace(" ", "_")
    filename = f"{city_slug}_{theme_name}_{timestamp}.{ext}"
    return os.path.join(POSTERS_DIR, filename)


def custom_output_stem(name, extensions):
    """
    Check a user-chosen output name and return it without its extension.

    Args:
        name: A bare file name, with or without an extension
        extensions: The extensions this run writes; one of them at the end of the name is dropped

    Raises:
        ValueError: the name is not a plain file name, or ends in the extension of a file this run does not write
    """
    stem = name.strip()
    root, ext = os.path.splitext(stem)
    ext = ext[1:].lower()
    if ext in extensions:
        stem = root
    elif ext in OUTPUT_EXTENSIONS:
        raise ValueError(f"'{name}' ends in .{ext}, but this run writes {', '.join('.' + e for e in extensions)}. "
                         "Change the name, --format or --3d-outputs.")
    if (not stem or stem.startswith(".") or stem.endswith((".", " "))
            or any(c in '<>:"/\\|?*' or ord(c) < 32 for c in stem)):
        raise ValueError(f"'{name}' is not a usable file name. Give a name only (files are saved in {POSTERS_DIR}/), "
                         'without any of < > : " / \\ | ? *')
    return stem


def get_available_themes():
    """
    Scans the themes directory and returns a list of available theme names.
    """
    if not os.path.exists(THEMES_DIR):
        os.makedirs(THEMES_DIR)
        return []

    themes = []
    for file in sorted(os.listdir(THEMES_DIR)):
        if file.endswith(".json"):
            theme_name = file[:-5]  # Remove .json extension
            themes.append(theme_name)
    return themes


def load_theme(theme_name="terracotta"):
    """
    Load theme from JSON file in themes directory.
    """
    theme_file = os.path.join(THEMES_DIR, f"{theme_name}.json")

    if not os.path.exists(theme_file):
        print(f"⚠ Theme file '{theme_file}' not found. Using default terracotta theme.")
        # Fallback to embedded terracotta theme
        return {
            "name": "Terracotta",
            "description": "Mediterranean warmth - burnt orange and clay tones on cream",
            "bg": "#F5EDE4",
            "text": "#8B4513",
            "gradient_color": "#F5EDE4",
            "water": "#A8C4C4",
            "parks": "#E8E0D0",
            "road_motorway": "#A0522D",
            "road_primary": "#B8653A",
            "road_secondary": "#C9846A",
            "road_tertiary": "#D9A08A",
            "road_residential": "#E5C4B0",
            "road_default": "#D9A08A",
            "railway": "#8B4513",
            "building": "#EADFD3",
        }

    with open(theme_file, "r", encoding=FILE_ENCODING) as f:
        theme = json.load(f)
        print(f"✓ Loaded theme: {theme.get('name', theme_name)}")
        if "description" in theme:
            print(f"  {theme['description']}")
        return theme


# Load theme (can be changed via command line or input)
# The active theme, shared by every drawing function. It is updated in place (set_active_theme), so
# modules that imported THEME always see the current one.
THEME = dict[str, str]()


def set_active_theme(theme: dict) -> None:
    THEME.clear()
    THEME.update(theme)
