# City Map Poster Generator

> **Note:** This is a fork of the original [maptoposter](https://github.com/originalankur/maptoposter) project, maintained specifically to generate map posters and multi-monitor wallpapers of Val-d'Or, Québec.

Generate beautiful, minimalist map posters for any city in the world.

<img src="posters/old/singapore_neon_cyberpunk_20260118_153328.png" width="250">
<img src="posters/old/dubai_midnight_blue_20260118_140807.png" width="250">

## Examples

| Country      | City           | Theme           | Poster |
|:------------:|:--------------:|:---------------:|:------:|
| USA          | San Francisco  | sunset          | <img src="posters/old/san_francisco_sunset_20260118_144726.png" width="250"> |
| Spain        | Barcelona      | warm_beige      | <img src="posters/old/barcelona_warm_beige_20260118_140048.png" width="250"> |
| Italy        | Venice         | blueprint       | <img src="posters/old/venice_blueprint_20260118_140505.png" width="250"> |
| Japan        | Tokyo          | japanese_ink    | <img src="posters/old/tokyo_japanese_ink_20260118_142446.png" width="250"> |
| India        | Mumbai         | contrast_zones  | <img src="posters/old/mumbai_contrast_zones_20260118_145843.png" width="250"> |
| Morocco      | Marrakech      | terracotta      | <img src="posters/old/marrakech_terracotta_20260118_143253.png" width="250"> |
| Singapore    | Singapore      | neon_cyberpunk  | <img src="posters/old/singapore_neon_cyberpunk_20260118_153328.png" width="250"> |
| Australia    | Melbourne      | forest          | <img src="posters/old/melbourne_forest_20260118_153446.png" width="250"> |
| UAE          | Dubai          | midnight_blue   | <img src="posters/old/dubai_midnight_blue_20260118_140807.png" width="250"> |
| USA          | Seattle        | emerald         | <img src="posters/old/seattle_emerald_20260124_162244.png" width="250"> |

## Installation

### With uv (Recommended)

Make sure [uv](https://docs.astral.sh/uv/) is installed. Running the script by prepending `uv run` automatically creates and manages a virtual environment.

```bash
# First run will automatically install dependencies
uv run ./create_map_poster.py --city "Paris" --country "France"

# Or sync dependencies explicitly first (using locked versions)
uv sync --locked
uv run ./create_map_poster.py --city "Paris" --country "France"
```

### With pip + venv

```bash
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## Usage

### Generate Poster

If you're using `uv`:

```bash
uv run ./create_map_poster.py --city <city> --country <country> [options]
```

Otherwise (pip + venv):

```bash
python create_map_poster.py --city <city> --country <country> [options]
```

### Required Options

| Option | Short | Description |
|--------|-------|-------------|
| `--city` | `-c` | City name (used for geocoding) |
| `--country` | `-C` | Country name (used for geocoding) |

### Optional Flags

| Option | Short | Description | Default |
|--------|-------|-------------|---------|
| **OPTIONAL:** `--latitude` | `-lat` | Override latitude center point (use with --longitude) | |
| **OPTIONAL:** `--longitude` | `-long` | Override longitude center point (use with --latitude) | |
| **OPTIONAL:** `--country-label` | | Override country text displayed on poster | |
| **OPTIONAL:** `--theme` | `-t` | Theme name | terracotta |
| **OPTIONAL:** `--distance` | `-d` | Map radius in meters | 18000 (1500 with `--3d`) |
| **OPTIONAL:** `--list-themes` | | List all available themes | |
| **OPTIONAL:** `--all-themes` | | Generate posters for all available themes | |
| **OPTIONAL:** `--width` | `-W` | Image width in inches | 12 (max: 20) |
| **OPTIONAL:** `--height` | `-H` | Image height in inches | 16 (max: 20) |
| **OPTIONAL:** `--ratio` |  | Aspect ratio: `16:9`, `4:3`, `3:2`, `21:9`, `a4`, `letter`, `square` or a custom `W:H` |  |
| **OPTIONAL:** `--dpi` |  | Resolution in dots per inch | 300 |
| **OPTIONAL:** `--size` |  | Exact size in pixels, such as `3840x2160` (overrides `--ratio`, `-W` and `-H`) |  |
| **OPTIONAL:** `--output-name` | `-o` | File name to save as in `posters/` (see below) | city, theme and date |

`--output-name` takes a file name, not a path. The extension is added (`-o my_poster` and `-o my_poster.png` both save
`posters/my_poster.png`), `--all-themes` appends `_<theme>` to it, and existing files are never overwritten. With `--3d`
every output shares the name; the GUI only lists maps with the default name, so keep the default to open them there.

### Multilingual Support - i18n

Display city and country names in your language with custom fonts from google fonts:

| Option | Short | Description |
|--------|-------|-------------|
| `--display-city` | `-dc` | Custom display name for city (e.g., "東京") |
| `--display-country` | `-dC` | Custom display name for country (e.g., "日本") |
| `--font-family` | | Google Fonts family name (e.g., "Noto Sans JP") |

**Examples:**

```bash
# Japanese
python create_map_poster.py -c "Tokyo" -C "Japan" -dc "東京" -dC "日本" --font-family "Noto Sans JP"

# Korean
python create_map_poster.py -c "Seoul" -C "South Korea" -dc "서울" -dC "대한민국" --font-family "Noto Sans KR"

# Arabic
python create_map_poster.py -c "Dubai" -C "UAE" -dc "دبي" -dC "الإمارات" --font-family "Cairo"
```

**Note**: Fonts are automatically downloaded from Google Fonts and cached locally in `fonts/cache/`.

### Aspect Ratios and Exact Sizes
```sh
python create_map_poster.py -c "Paris" -C "France" --ratio 16:9 --dpi 300   # 5760 x 3240 px
python create_map_poster.py -c "Paris" -C "France" --ratio a4               # 2480 x 3508 px
python create_map_poster.py -c "Paris" -C "France" --ratio 9:16 --dpi 100   # 1080 x 1920 px
python create_map_poster.py -c "Paris" -C "France" --size 3840x2160         # exactly 3840 x 2160 px
```
`a4` and `letter` are the real paper sizes, in portrait. Every other ratio is 19.2 inches on its long edge. The computed
size is printed before the map data is downloaded. `--ratio` cannot be combined with `-W` or `-H`. A `--size` longer than
20 inches at the chosen DPI keeps its pixels and raises the DPI.

### Resolution Guide (300 DPI)

Use these values for `-W` and `-H` to target specific resolutions:

| Target | Resolution (px) | Inches (-W / -H) |
|--------|-----------------|------------------|
| **Instagram Post** | 1080 x 1080 | 3.6 x 3.6 |
| **Mobile Wallpaper** | 1080 x 1920 | 3.6 x 6.4 |
| **HD Wallpaper** | 1920 x 1080 | 6.4 x 3.6 |
| **4K Wallpaper** | 3840 x 2160 | 12.8 x 7.2 |
| **A4 Print** | 2480 x 3508 | 8.3 x 11.7 |

### Usage Examples

#### Basic Examples

```bash
# Simple usage with default theme
python create_map_poster.py -c "Paris" -C "France"

# With custom theme and distance
python create_map_poster.py -c "New York" -C "USA" -t noir -d 12000
```

#### Multilingual Examples (Non-Latin Scripts)

Display city names in their native scripts:

```bash
# Japanese
python create_map_poster.py -c "Tokyo" -C "Japan" -dc "東京" -dC "日本" --font-family "Noto Sans JP" -t japanese_ink

# Korean
python create_map_poster.py -c "Seoul" -C "South Korea" -dc "서울" -dC "대한민국" --font-family "Noto Sans KR" -t midnight_blue

# Thai
python create_map_poster.py -c "Bangkok" -C "Thailand" -dc "กรุงเทพมหานคร" -dC "ประเทศไทย" --font-family "Noto Sans Thai" -t sunset

# Arabic
python create_map_poster.py -c "Dubai" -C "UAE" -dc "دبي" -dC "الإمارات" --font-family "Cairo" -t terracotta

# Chinese (Simplified)
python create_map_poster.py -c "Beijing" -C "China" -dc "北京" -dC "中国" --font-family "Noto Sans SC"

# Khmer
python create_map_poster.py -c "Phnom Penh" -C "Cambodia" -dc "ភ្នំពេញ" -dC "កម្ពុជា" --font-family "Noto Sans Khmer"
```

#### Advanced Examples

```bash
# Iconic grid patterns
python create_map_poster.py -c "New York" -C "USA" -t noir -d 12000           # Manhattan grid
python create_map_poster.py -c "Barcelona" -C "Spain" -t warm_beige -d 8000   # Eixample district

# Waterfront & canals
python create_map_poster.py -c "Venice" -C "Italy" -t blueprint -d 4000       # Canal network
python create_map_poster.py -c "Amsterdam" -C "Netherlands" -t ocean -d 6000  # Concentric canals
python create_map_poster.py -c "Dubai" -C "UAE" -t midnight_blue -d 15000     # Palm & coastline

# Radial patterns
python create_map_poster.py -c "Paris" -C "France" -t pastel_dream -d 10000   # Haussmann boulevards
python create_map_poster.py -c "Moscow" -C "Russia" -t noir -d 12000          # Ring roads

# Organic old cities
python create_map_poster.py -c "Tokyo" -C "Japan" -t japanese_ink -d 15000    # Dense organic streets
python create_map_poster.py -c "Marrakech" -C "Morocco" -t terracotta -d 5000 # Medina maze
python create_map_poster.py -c "Rome" -C "Italy" -t warm_beige -d 8000        # Ancient layout

# Coastal cities
python create_map_poster.py -c "San Francisco" -C "USA" -t sunset -d 10000    # Peninsula grid
python create_map_poster.py -c "Sydney" -C "Australia" -t ocean -d 12000      # Harbor city
python create_map_poster.py -c "Mumbai" -C "India" -t contrast_zones -d 18000 # Coastal peninsula

# River cities
python create_map_poster.py -c "London" -C "UK" -t noir -d 15000              # Thames curves
python create_map_poster.py -c "Budapest" -C "Hungary" -t copper_patina -d 8000  # Danube split

# Override center coordinates
python create_map_poster.py --city "New York" --country "USA" -lat 40.776676 -long -73.971321 -t noir

# List available themes
python create_map_poster.py --list-themes

# Generate posters for every theme
python create_map_poster.py -c "Tokyo" -C "Japan" --all-themes

# Choose the file name (saves posters/paris_gift.png)
python create_map_poster.py -c "Paris" -C "France" -o paris_gift
```

### 3D City Models (`--3d`)

Turn any city into a 3D model: real terrain, extruded buildings with pitched roofs, bridges, water, parks, forests and
trees, on a plinth like a physical city model. The same themes, fonts and typography apply.

```bash
# Rendered poster + interactive viewer (default outputs)
python create_map_poster.py -c "Val-d'Or" -C "Canada" -t terracotta --3d

# Everything: poster, interactive viewer, colored GLB (Blender/Quick Look), print-ready STL
python create_map_poster.py -c "Paris" -C "France" -t noir --3d -d 2000 --3d-outputs poster,html,glb,stl
```

| Option | Description | Default |
|--------|-------------|---------|
| `--3d` | Build a 3D model instead of a flat poster | |
| `--3d-outputs` | Any of `poster` (rendered image), `html` (interactive viewer), `glb` (colored model), `stl` (3D printing) | `poster,html` |
| `--azimuth` | Camera compass bearing in degrees (180 = looking north from the south) | 225 |
| `--elevation` | Camera angle above the horizon in degrees | 45 |
| `--exaggeration` | Vertical exaggeration of the terrain | 1.5 |
| `--building-exaggeration` | Vertical exaggeration of buildings and trees | same as `--exaggeration` |
| `--zoom` | Crop in on the model in the rendered poster | 1 |
| `--tiles` | Build a tiles x tiles grid of tiles for a larger detailed area (1-7) | 1 |
| `--print-size` | Width of the STL model in millimetres | 200 |
| `--no-trees`, `--no-terrain`, `--no-buildings`, `--no-railways` | Leave a layer out | |
| `--no-overture` | OpenStreetMap only | |

**Bigger areas (`--tiles`).** `--tiles 3 -d 700` builds a 3 x 3 grid of 1.4 km tiles (a 4.2 km area) that stays detailed;
`-d` is then the half-width of *one* tile. Data and elevation are fetched once for the whole area, so tile seams line up.
The interactive viewer stays fast on big models:

| Technique | What it does |
|-----------|--------------|
| Level of detail | Every tile is built at three levels (full, medium without pitched roofs and small buildings, far with coarse terrain and main roads only); the viewer switches by distance |
| Billboard impostors | At medium distance trees become GPU-instanced camera-facing cards (2 triangles instead of 6-12) |
| Lazy loading | Each tile and level is decompressed and uploaded only when needed, nearest first; hidden tiles are never loaded |
| Fog and draw distance | Distance fog plus a view-distance slider drop tiles that are too far to matter |
| Fog of war | Optional: only tiles near where you have explored are shown, the rest stay as placeholders |
| Adaptive quality | Shadows follow the camera; render resolution drops and recovers with the frame rate (Performance panel) |

Expect larger files (about 5 MB per tile) and a slower poster image (about 45 s for 3 x 3). Up to 7 x 7 is accepted; Overpass
may refuse very large OpenStreetMap queries, in which case Overture Maps still fills in.

A 3D model covers much less ground than a flat poster: use `-d 1000`-`2500` (the model is a `2 x d` metre square).
Outputs are saved next to the posters as `{city}_{theme}_3d_{timestamp}.{png,html,glb,stl}`.

### 3D GUI

Prefer clicking to typing? Double-click `launch_gui.bat` (or run `python -m map3d.gui`). It opens a page in your browser
where you choose a city, theme, radius and layers, press **Generate**, watch the progress, and the interactive 3D model
opens right there. Previous models are listed so you can reopen them instantly, with download links for any PNG / GLB /
STL saved alongside. It runs only on your own machine (127.0.0.1, standard library only) and calls the same
`--3d` command line underneath.

**Traffic.** Cars, small cars, pickup trucks and lorries drive the real street network and obey mapped traffic lights and stop signs. Lorries and pickups are far more common on numbered trunk routes (Route 117 in Val-d'Or; change `HEAVY_ROUTES` in `map3d/traffic.py`), and lorries keep to main roads. Roundabouts are detected from OpenStreetMap's `junction=roundabout` or from circular loops of road; cars circulate one-way counter-clockwise (clockwise with `right_hand=False`), slowly, and entering cars give way.

**Rain and snow.** The viewer's Weather section has Rain and Snow switches, each with an intensity slider, plus a wind slider. Both are GPU particle systems: every particle's position is computed in the shader from a time uniform, so the CPU does nothing per frame, intensity is the number of particles drawn, and the quality setting and the adaptive frame-rate controller thin them out automatically. Snow also settles on roofs, ground and trees in proportion to its intensity. The realistic view drives the same system from the real weather.

You can also set the weather yourself: the Conditions selector (clear, partly cloudy, overcast, fog, light or heavy rain, snow, blizzard, thunderstorm) plus temperature, cloud cover, rain, snow and wind sliders replace the live weather. In the realistic view they drive the sky, cloud, fog, snow cover and particles (set the weather yourself, or pick *Live* to go back to the real one).

**Data sources** (all free, no API key; each one that fails is skipped and the others carry on):

| Source | Used for |
|--------|----------|
| OpenStreetMap (via OSMnx) | Buildings with `height` / `building:levels` / `roof:shape` / `building:part`, streets, bridges, water, parks, forests, trees, railways |
| [Overture Maps](https://overturemaps.org) (optional: `pip install pyarrow`) | Extra building footprints (Microsoft / Google ML) and heights, water, land cover, and the full road network when OpenStreetMap is unreachable |
| AWS Terrain Tiles | Elevation: a global blend of SRTM, NRCan CDEM, USGS 3DEP, EU-DEM and others |

Buildings without a mapped height get one estimated from their type and footprint. Themes work unchanged; to fine-tune
the 3D look add optional keys to a theme JSON: `ground`, `forest`, `tree`, `building_3d`, `frame`, `skirt`, `bridge`.
The interactive `.html` viewer needs internet access (it loads three.js from a CDN); it has orbit/zoom, real-time sun
shadows, layer toggles, vertical exaggeration and sun controls, and a PNG snapshot button.
**Realistic view** (checkbox in the viewer) sets the sun, sky and season from the model's location and the current
date and time, shows current weather from Open-Meteo (only the model's coordinates are sent), lights windows and
streets at night, and drives cars along the roads. A time-of-day slider previews other hours.

### Distance Guide

| Distance | Best for |
|----------|----------|
| 4000-6000m | Small/dense cities (Venice, Amsterdam center) |
| 8000-12000m | Medium cities, focused downtown (Paris, Barcelona) |
| 15000-20000m | Large metros, full city view (Tokyo, Mumbai) |

## Themes

17 themes available in `themes/` directory:

| Theme | Style |
|-------|-------|
| `gradient_roads` | Smooth gradient shading |
| `contrast_zones` | High contrast urban density |
| `noir` | Pure black background, white roads |
| `midnight_blue` | Navy background with gold roads |
| `blueprint` | Architectural blueprint aesthetic |
| `neon_cyberpunk` | Dark with electric pink/cyan |
| `warm_beige` | Vintage sepia tones |
| `pastel_dream` | Soft muted pastels |
| `japanese_ink` | Minimalist ink wash style |
| `emerald`      | Lush dark green aesthetic |
| `forest` | Deep greens and sage |
| `ocean` | Blues and teals for coastal cities |
| `terracotta` | Mediterranean warmth |
| `sunset` | Warm oranges and pinks |
| `autumn` | Seasonal burnt oranges and reds |
| `copper_patina` | Oxidized copper aesthetic |
| `monochrome_blue` | Single blue color family |

## Output

Posters are saved to `posters/` directory with format:

```text
{city}_{theme}_{YYYYMMDD_HHMMSS}.png
```

## Adding Custom Themes

Create a JSON file in `themes/` directory:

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

## Project Structure

```text
map_poster/
├── create_map_poster.py    # Main script
├── font_management.py      # Font loading and Google Fonts integration
├── map3d/                  # 3D models: data providers, geometry, renderer, GLB/STL/HTML export, local GUI
├── launch_gui.bat          # Opens the 3D GUI (python -m map3d.gui)
├── themes/                 # Theme JSON files
├── fonts/                  # Font files
│   ├── Roboto-*.ttf        # Default Roboto fonts
│   └── cache/              # Downloaded Google Fonts (auto-generated)
├── posters/                # Generated posters
└── README.md
```


## Hacker's Guide

Quick reference for contributors who want to extend or modify the script.

### Contributors Guide

- Bug fixes are welcomed
- Don't submit user interface (web/desktop)
- Don't Dockerize for now
- If you vibe code any fix please test it and see before and after version of poster
- Before embarking on a big feature please ask in Discussions/Issue if it will be merged

### Architecture Overview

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

### Key Functions

| Function | Purpose | Modify when... |
|----------|---------|----------------|
| `get_coordinates()` | City → lat/lon via Nominatim | Switching geocoding provider |
| `create_poster()` | Main rendering pipeline | Adding new map layers |
| `get_edge_colors_by_type()` | Road color by OSM highway tag | Changing road styling |
| `get_edge_widths_by_type()` | Road width by importance | Adjusting line weights |
| `create_gradient_fade()` | Top/bottom fade effect | Modifying gradient overlay |
| `load_theme()` | JSON theme → dict | Adding new theme properties |
| `is_latin_script()` | Detects script for typography | Supporting new scripts |
| `load_fonts()` | Load custom/default fonts | Changing font loading logic |

### Rendering Layers (z-order)

```text
z=11  Text labels (city, country, coords)
z=10  Gradient fades (top & bottom)
z=3   Roads (via ox.plot_graph)
z=2   Parks (green polygons)
z=1   Water (blue polygons)
z=0   Background color
```

### OSM Highway Types → Road Hierarchy

```python
# In get_edge_colors_by_type() and get_edge_widths_by_type()
motorway, motorway_link     → Thickest (1.2), darkest
trunk, primary              → Thick (1.0)
secondary                   → Medium (0.8)
tertiary                    → Thin (0.6)
residential, living_street  → Thinnest (0.4), lightest
```

### Typography & Script Detection

The script automatically detects text scripts to apply appropriate typography:

- **Latin scripts** (English, French, Spanish, etc.): Letter spacing applied for elegant "P  A  R  I  S" effect
- **Non-Latin scripts** (Japanese, Arabic, Thai, Korean, etc.): Natural spacing for "東京" (no gaps between characters)

Script detection uses Unicode ranges (U+0000-U+024F for Latin). If >80% of alphabetic characters are Latin, spacing is applied.

### Adding New Features

**New map layer (e.g., railways):**

```python
# In create_poster(), after parks fetch:
try:
    railways = ox.features_from_point(point, tags={'railway': 'rail'}, dist=dist)
except:
    railways = None

# Then plot before roads:
if railways is not None and not railways.empty:
    railways = railways.to_crs(g_proj.graph["crs"])
    railways.plot(ax=ax, color=THEME['railway'], linewidth=0.5, zorder=2.5)
```

**New theme property:**

1. Add to theme JSON: `"railway": "#FF0000"`
2. Use in code: `THEME['railway']`
3. Add fallback in `load_theme()` default dict

### Typography Positioning

All text uses `transform=ax.transAxes` (0-1 normalized coordinates):

```text
y=0.14  City name (spaced letters for Latin scripts)
y=0.125 Decorative line
y=0.10  Country name
y=0.07  Coordinates
y=0.02  Attribution (bottom-right)
```

### Useful OSMnx Patterns

```python
# Get all buildings
buildings = ox.features_from_point(point, tags={'building': True}, dist=dist)

# Get specific amenities
cafes = ox.features_from_point(point, tags={'amenity': 'cafe'}, dist=dist)

# Different network types
G = ox.graph_from_point(point, dist=dist, network_type='drive')  # roads only
G = ox.graph_from_point(point, dist=dist, network_type='bike')   # bike paths
G = ox.graph_from_point(point, dist=dist, network_type='walk')   # pedestrian
```

### Performance Tips

- Large `dist` values (>20km) = slow downloads + memory heavy
- Cache coordinates locally to avoid Nominatim rate limits
- Use `network_type='drive'` instead of `'all'` for faster renders
- Reduce `dpi` from 300 to 150 for quick previews
