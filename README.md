<div align="center">

# 🗺️ VVD Map to Poster

**Turn any city into a poster, a wallpaper, or a 3D model you can fly around.**

Made for [Ville de Val-d'Or](https://villevd.ca), Québec. Works for any city on Earth.

[![Python 3.11+](https://img.shields.io/badge/python-3.11%2B-3776AB?logo=python&logoColor=white)](pyproject.toml)
[![Data: OpenStreetMap](https://img.shields.io/badge/data-OpenStreetMap-7EBC6F?logo=openstreetmap&logoColor=white)](https://www.openstreetmap.org)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![3D map live](https://img.shields.io/badge/3D%20map-villevd.ca%2Fcarte-E3B341)](https://villevd.ca/carte)

<img src="docs/images/themes.jpg" alt="Val-d'Or in six themes: noir, midnight blue, blueprint, sunset, forest and japanese ink" width="880">

<sub>One city, six of the 21 themes. Every poster above was made with a single command.</sub>

</div>

> This is a fork of [originalankur/maptoposter](https://github.com/originalankur/maptoposter). It adds a full 3D engine,
> a point-and-click studio, multi-monitor wallpapers and the public 3D map of Val-d'Or.

## Contents

[What you get](#what-you-get) · [Quick start](#quick-start) · [3D studio](#3d-studio) · [Posters](#posters) ·
[Themes](#themes) · [Command line reference](#command-line-reference) · [3D city models](#3d-city-models---3d) ·
[Publishing](#publishing-the-3d-map) · [Hacker's guide](#hackers-guide)

## What you get

| | |
|---|---|
| 🖼️ **Posters** | Minimal, print-ready map posters in 21 themes, any size up to 20 x 20 inches, any language and script. |
| 🏙️ **3D city models** | Real terrain, extruded buildings with pitched roofs, bridges, water, parks, forests and trees on a plinth. |
| 🎛️ **3D studio** | A local app: pick a place, a theme and a radius, press one button, fly around the result. No terminal needed. |
| 🚗 **Living city** | Cars obey traffic lights and roundabouts, live weather, rain and snow, day and night from the real sun. |
| 🖨️ **Export** | PNG poster, interactive HTML, colored GLB (Blender, Quick Look) and print-ready STL for 3D printing. |
| 🌐 **Open data only** | OpenStreetMap, Overture Maps and AWS Terrain Tiles. Free, no API key. |

## Quick start

On Windows, double-click what you need. The first run creates the Python environment by itself.

| Double-click | What happens |
|---|---|
| `launch_gui.bat` | Opens the **3D studio** in your browser |
| `launch.bat` | Asks for a city and a country, then makes a **poster** |
| `start_server.bat` | Starts the local server used by the kiosk |

Prefer a terminal? One command makes a poster:

```bash
uv run ./create_map_poster.py --city "Val-d'Or" --country "Canada" --theme terracotta
```

<details>
<summary><b>Install with uv, or with pip and venv</b></summary>

With [uv](https://docs.astral.sh/uv/) (recommended), prepending `uv run` creates and manages the virtual environment:

```bash
uv sync --locked          # optional: install the locked versions first
uv run ./create_map_poster.py --city "Paris" --country "France"
```

With pip:

```bash
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
python create_map_poster.py --city "Paris" --country "France"
```

</details>

## 3D studio

Run `launch_gui.bat` (or `python -m map3d.gui`). Choose a city, a theme, a radius and the layers you want, press
the gold button, watch the progress, and the interactive model opens right beside the controls. Earlier models are kept in the
**Library** so you can reopen them instantly, with download links for the PNG, GLB and STL saved next to them.

<img src="docs/images/gui-3d.jpg" alt="The 3D studio showing Val-d'Or: controls on the left, the tilted 3D city on the right" width="880">

<sub>The 3D studio on a 3 x 3 km area of Val-d'Or, terracotta theme.</sub>

It runs only on your own machine (127.0.0.1, standard library only) and calls the same `--3d` command line underneath.

**Inside the viewer**

- **Real sun and shadows**, from the model's coordinates and the current date and time. A time-of-day slider previews other hours.
- **Traffic.** Cars, small cars, pickup trucks and lorries drive the real street network and obey mapped traffic lights and
  stop signs. Lorries and pickups favour numbered trunk routes (Route 117 in Val-d'Or). Roundabouts are detected and
  circulated in the right direction.
- **Weather.** Live conditions from Open-Meteo (only the model's coordinates are sent), or set it yourself: clear, fog,
  light or heavy rain, snow, blizzard, thunderstorm, plus temperature, cloud, wind and intensity sliders.
- **Real imagery** (optional): satellite ground and real building textures, loaded in the browser when you switch them on.
- **Ctrl+G**: a small open-world game on the city. See [docs/game.md](docs/game.md).

## Posters

Everything below is the classic flat poster, one command each.

<div align="center">
<img src="docs/images/poster-terracotta.jpg" alt="Val-d'Or poster in the terracotta theme" width="440">
</div>

```bash
# Default theme
python create_map_poster.py -c "Paris" -C "France"

# Another theme and a tighter radius
python create_map_poster.py -c "New York" -C "USA" -t noir -d 12000

# Every theme at once
python create_map_poster.py -c "Tokyo" -C "Japan" --all-themes

# Choose the file name (saves posters/paris_gift.png)
python create_map_poster.py -c "Paris" -C "France" -o paris_gift

# Pin the exact centre
python create_map_poster.py --city "New York" --country "USA" -lat 40.776676 -long -73.971321 -t noir
```

### Any language

Show names in their own script with a Google Font (downloaded once, cached in `fonts/cache/`):

```bash
python create_map_poster.py -c "Tokyo" -C "Japan" -dc "東京" -dC "日本" --font-family "Noto Sans JP" -t japanese_ink
python create_map_poster.py -c "Seoul" -C "South Korea" -dc "서울" -dC "대한민국" --font-family "Noto Sans KR" -t midnight_blue
python create_map_poster.py -c "Dubai" -C "UAE" -dc "دبي" -dC "الإمارات" --font-family "Cairo" -t terracotta
python create_map_poster.py -c "Bangkok" -C "Thailand" -dc "กรุงเทพมหานคร" -dC "ประเทศไทย" --font-family "Noto Sans Thai" -t sunset
python create_map_poster.py -c "Beijing" -C "China" -dc "北京" -dC "中国" --font-family "Noto Sans SC"
python create_map_poster.py -c "Phnom Penh" -C "Cambodia" -dc "ភ្នំពេញ" -dC "កម្ពុជា" --font-family "Noto Sans Khmer"
```

### Sizes and wallpapers

Use `-W` and `-H` (inches, 300 DPI) to hit a target resolution:

| Target | Pixels | `-W` x `-H` |
|---|---|---|
| Instagram post | 1080 x 1080 | 3.6 x 3.6 |
| Mobile wallpaper | 1080 x 1920 | 3.6 x 6.4 |
| HD wallpaper | 1920 x 1080 | 6.4 x 3.6 |
| 4K wallpaper | 3840 x 2160 | 12.8 x 7.2 |
| A4 print | 2480 x 3508 | 8.3 x 11.7 |

### Picking a radius

| Distance (`-d`, metres) | Best for |
|---|---|
| 4000 to 6000 | Small, dense cities (Venice, central Amsterdam) |
| 8000 to 12000 | Medium cities, a focused downtown (Paris, Barcelona) |
| 15000 to 20000 | Large metros, the full city (Tokyo, Mumbai) |

Ideas that work well: Manhattan grid `-t noir -d 12000`, Venice canals `-t blueprint -d 4000`, Amsterdam rings
`-t ocean -d 6000`, Marrakech medina `-t terracotta -d 5000`, London's Thames `-t noir -d 15000`.

## Themes

21 themes live in `themes/`. List them with `--list-themes`.

| Theme | Style |
|---|---|
| `noir` | Pure black background, white roads |
| `midnight_blue` | Navy background with gold roads |
| `blueprint` | Architectural blueprint |
| `neon_cyberpunk` | Dark with electric pink and cyan |
| `warm_beige` | Vintage sepia tones |
| `pastel_dream` | Soft muted pastels |
| `japanese_ink` | Minimalist ink wash |
| `sage_ink` | Muted sage and ink |
| `gallery_mono` | Gallery-wall monochrome |
| `emerald` | Lush dark green |
| `forest` | Deep greens and sage |
| `ocean` | Blues and teals for coastal cities |
| `terracotta` | Mediterranean warmth |
| `warm_terracotta_cream` | Terracotta on cream |
| `sunset` | Warm oranges and pinks |
| `autumn` | Burnt oranges and reds |
| `copper_patina` | Oxidized copper |
| `monochrome_blue` | One blue family |
| `midnight_blue_contrast` | Midnight blue, higher contrast |
| `contrast_zones` | High-contrast urban density |
| `gradient_roads` | Smooth gradient shading |

**Make your own.** Drop a JSON file in `themes/`:

```json
{
  "name": "My Theme",
  "description": "Description of the theme",
  "bg": "#FFFFFF",
  "text": "#000000",
  "gradient_color": "#FFFFFF",
  "water": "#C0C0C0",
  "parks": "#F0F0F0",
  "road_motorway": "#0A0A0A",
  "road_primary": "#1A1A1A",
  "road_secondary": "#2A2A2A",
  "road_tertiary": "#3A3A3A",
  "road_residential": "#4A4A4A",
  "road_default": "#3A3A3A"
}
```

For the 3D look, add any of `ground`, `forest`, `tree`, `building_3d`, `frame`, `skirt`, `bridge`.

## Command line reference

Posters are saved to `posters/` as `{city}_{theme}_{YYYYMMDD_HHMMSS}.png`.

| Option | Short | Description | Default |
|---|---|---|---|
| `--city` | `-c` | City name (used for geocoding). **Required** | |
| `--country` | `-C` | Country name (used for geocoding). **Required** | |
| `--latitude` | `-lat` | Override the centre latitude (use with `--longitude`) | |
| `--longitude` | `-long` | Override the centre longitude (use with `--latitude`) | |
| `--country-label` | | Override the country text on the poster | |
| `--theme` | `-t` | Theme name | terracotta |
| `--distance` | `-d` | Map radius in metres | 18000 (1500 with `--3d`) |
| `--list-themes` | | List all themes | |
| `--all-themes` | | Make a poster for every theme | |
| `--width` | `-W` | Width in inches | 12 (max 20) |
| `--height` | `-H` | Height in inches | 16 (max 20) |
| `--output-name` | `-o` | File name to save as in `posters/` | city, theme and date |
| `--display-city` | `-dc` | Name shown for the city (e.g. "東京") | |
| `--display-country` | `-dC` | Name shown for the country | |
| `--font-family` | | Google Fonts family (e.g. "Noto Sans JP") | |

`--output-name` takes a file name, not a path. The extension is added (`-o my_poster` and `-o my_poster.png` both save
`posters/my_poster.png`), `--all-themes` appends `_<theme>` to it, and existing files are never overwritten. With `--3d`
every output shares the name; the studio only lists maps with the default name, so keep the default to open them there.

## 3D city models (`--3d`)

Real terrain, extruded buildings with pitched roofs, bridges, water, parks, forests and trees, on a plinth like a
physical city model. The same themes, fonts and typography apply.

```bash
# Rendered poster + interactive viewer (default outputs)
python create_map_poster.py -c "Val-d'Or" -C "Canada" -t terracotta --3d

# Everything: poster, interactive viewer, colored GLB (Blender/Quick Look), print-ready STL
python create_map_poster.py -c "Paris" -C "France" -t noir --3d -d 2000 --3d-outputs poster,html,glb,stl
```

| Option | Description | Default |
|---|---|---|
| `--3d` | Build a 3D model instead of a flat poster | |
| `--3d-outputs` | Any of `poster` (image), `html` (interactive viewer), `glb` (colored model), `stl` (3D printing) | `poster,html` |
| `--azimuth` | Camera compass bearing in degrees (180 = looking north from the south) | 225 |
| `--elevation` | Camera angle above the horizon in degrees | 45 |
| `--exaggeration` | Vertical exaggeration of the terrain | 1.5 |
| `--building-exaggeration` | Vertical exaggeration of buildings and trees | same as `--exaggeration` |
| `--zoom` | Crop in on the model in the rendered poster | 1 |
| `--tiles` | Build a tiles x tiles grid for a larger detailed area (1 to 7) | 1 |
| `--print-size` | Width of the STL model in millimetres | 200 |
| `--no-trees`, `--no-terrain`, `--no-buildings`, `--no-railways` | Leave a layer out | |
| `--no-overture` | OpenStreetMap only | |

A 3D model covers much less ground than a flat poster: use `-d 1000` to `2500` (the model is a `2 x d` metre square).
Outputs are saved next to the posters as `{city}_{theme}_3d_{timestamp}.{png,html,glb,stl}`. The interactive `.html`
viewer needs internet access (it loads three.js from a CDN).

### Bigger areas (`--tiles`)

`--tiles 3 -d 700` builds a 3 x 3 grid of 1.4 km tiles (a 4.2 km area) that stays detailed; `-d` is then the half-width
of *one* tile. Data and elevation are fetched once for the whole area, so tile seams line up. The viewer stays fast on big models:

| Technique | What it does |
|---|---|
| Level of detail | Every tile is built at three levels (full, medium without pitched roofs and small buildings, far with coarse terrain and main roads only); the viewer switches by distance |
| Billboard impostors | At medium distance trees become GPU-instanced camera-facing cards (2 triangles instead of 6 to 12) |
| Lazy loading | Each tile and level is decompressed and uploaded only when needed, nearest first; hidden tiles are never loaded |
| Fog and draw distance | Distance fog plus a view-distance slider drop tiles too far to matter |
| Fog of war | Optional: only tiles near where you have explored are shown |
| Adaptive quality | Shadows follow the camera; render resolution drops and recovers with the frame rate |

Expect larger files (about 5 MB per tile) and a slower poster image (about 45 s for 3 x 3). Up to 7 x 7 is accepted;
Overpass may refuse very large OpenStreetMap queries, in which case Overture Maps still fills in.

### Weather in the viewer

Rain and Snow each have an intensity slider, plus a wind slider. Both are GPU particle systems: every particle's position
is computed in the shader from a time uniform, so the CPU does nothing per frame, and the quality setting and the adaptive
frame-rate controller thin them out automatically. Snow settles on roofs, ground and trees in proportion to its intensity.
The **Realistic view** sets the sun, sky and season from the model's location and the current date, lights windows and
streets at night, and drives cars along the roads.

### Data sources

All free, no API key. A source that fails is skipped and the others carry on.

| Source | Used for |
|---|---|
| OpenStreetMap (via OSMnx) | Buildings with `height`, `building:levels`, `roof:shape` and `building:part`, streets, bridges, water, parks, forests, trees, railways |
| [Overture Maps](https://overturemaps.org) (optional: `pip install pyarrow`) | Extra building footprints (Microsoft, Google ML) and heights, water, land cover, and the full road network when OpenStreetMap is unreachable |
| AWS Terrain Tiles | Elevation: a global blend of SRTM, NRCan CDEM, USGS 3DEP, EU-DEM and others |

Buildings without a mapped height get one estimated from their type and footprint.

## Publishing the 3D map

The public map at [villevd.ca/carte](https://villevd.ca/carte) is a static bundle served by a Cloudflare Worker. Name the
map you want to publish explicitly (the newest `.db` in `posters/` is not always the right one):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\publish-carte.ps1 -Map "<posters\...db>" -Yes
```

Setup and deployment details: [docs/deploy-carte.md](docs/deploy-carte.md). Kiosk integration: [docs/kiosk-api.md](docs/kiosk-api.md).

## Checks

```powershell
.venv\Scripts\python.exe -m pytest -q
```

## Project structure

```text
maptoposter/
├── create_map_poster.py    # Poster command line
├── poster/                 # 2D rendering: OSM data, themes, cache, CLI
├── map3d/                  # 3D engine, viewer, GLB/STL/HTML export, local studio (gui)
├── themes/                 # Theme JSON files
├── fonts/                  # Roboto + cached Google Fonts
├── docs/                   # Guides and screenshots
├── worker/, wrangler.toml  # Cloudflare Worker for villevd.ca/carte
├── launch.bat              # Make a poster
├── launch_gui.bat          # Open the 3D studio
└── posters/                # Generated output (not tracked)
```

More on how the code is laid out: [docs/code-layout.md](docs/code-layout.md).

## Hacker's guide

Quick reference for anyone extending the script.

### Contributors

- Bug fixes are welcome.
- If you change a poster, check the before and after.
- Before a big feature, open an issue to ask if it will be merged.

### Architecture

```text
┌─────────────────┐     ┌──────────────┐     ┌─────────────────┐
│   CLI Parser    │────▶│  Geocoding   │────▶│  Data Fetching  │
│   (argparse)    │     │  (Nominatim) │     │    (OSMnx)      │
└─────────────────┘     └──────────────┘     └─────────────────┘
                                                     │
                        ┌──────────────┐             ▼
                        │    Output    │◀────┌─────────────────┐
                        │  (matplotlib)│     │   Rendering     │
                        └──────────────┘     │  (matplotlib)   │
                                             └─────────────────┘
```

### Key functions

| Function | Purpose | Modify when... |
|---|---|---|
| `get_coordinates()` | City to lat/lon via Nominatim | Switching geocoding provider |
| `create_poster()` | Main rendering pipeline | Adding new map layers |
| `get_edge_colors_by_type()` | Road colour by OSM highway tag | Changing road styling |
| `get_edge_widths_by_type()` | Road width by importance | Adjusting line weights |
| `create_gradient_fade()` | Top and bottom fade | Modifying the gradient overlay |
| `load_theme()` | JSON theme to dict | Adding new theme properties |
| `is_latin_script()` | Detects script for typography | Supporting new scripts |
| `load_fonts()` | Load custom or default fonts | Changing font loading |

### Rendering layers (z-order)

```text
z=11  Text labels (city, country, coords)
z=10  Gradient fades (top & bottom)
z=3   Roads (via ox.plot_graph)
z=2   Parks
z=1   Water
z=0   Background color
```

### Road hierarchy

```text
motorway, motorway_link     Thickest (1.2), darkest
trunk, primary              Thick (1.0)
secondary                   Medium (0.8)
tertiary                    Thin (0.6)
residential, living_street  Thinnest (0.4), lightest
```

### Typography

Latin text (more than 80% Latin letters) gets letter spacing for the "P  A  R  I  S" look; other scripts keep natural
spacing ("東京"). All text uses `transform=ax.transAxes`:

```text
y=0.14  City name        y=0.10  Country name
y=0.125 Decorative line  y=0.07  Coordinates     y=0.02  Attribution
```

### Adding a map layer or a theme property

```python
# In create_poster(), after the parks fetch:
try:
    railways = ox.features_from_point(point, tags={'railway': 'rail'}, dist=dist)
except Exception:
    railways = None

# Then plot before the roads:
if railways is not None and not railways.empty:
    railways = railways.to_crs(g_proj.graph["crs"])
    railways.plot(ax=ax, color=THEME['railway'], linewidth=0.5, zorder=2.5)
```

For a new theme property: add `"railway": "#FF0000"` to the theme JSON, use `THEME['railway']`, and add a fallback in `load_theme()`.

### Performance tips

- A large `dist` (over 20 km) means slow downloads and heavy memory.
- Cache coordinates locally to avoid Nominatim rate limits.
- `network_type='drive'` is faster than `'all'`.
- Lower `dpi` from 300 to 150 for quick previews.

## Credits

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, [Overture Maps Foundation](https://overturemaps.org),
elevation from AWS Terrain Tiles. Original poster generator by [Ankur Gupta](https://github.com/originalankur/maptoposter).
See [LICENSE](LICENSE).
