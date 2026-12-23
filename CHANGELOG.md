# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 2026-12-23
- A crash or full disk no longer leaves half-written cache, font, wallpaper or car files, and rebuilding the aircraft library no longer deletes models it did not make.
  fr: Un plantage ou un disque plein ne laisse plus de fichiers de cache, de polices, de fond d’écran ou de voitures à moitié écrits, et la reconstruction de la bibliothèque d’avions ne supprime plus les modèles qu’elle n’a pas créés.

## 2026-12-19
- Security: Pillow, requests, urllib3, certifi, idna and geopy were updated to versions without known advisories, and the published map now sends a Strict-Transport-Security header.
  fr: Sécurité : Pillow, requests, urllib3, certifi, idna et geopy ont été mis à jour vers des versions sans avis connu, et la carte publiée envoie maintenant l'en-tête Strict-Transport-Security.

## 2026-12-17
- The start script now shows its steps with clear [ ok ], [ .. ] and [warn] tags, and tells you what to do next when something fails.
  fr: Le script de démarrage affiche maintenant ses étapes avec des repères clairs [ ok ], [ .. ] et [warn], et indique quoi faire en cas d'échec.
- New status page at /status: server response time, version, maps in the library and the latest test result. Settings now lives in its own script.
  fr: Nouvelle page d'état à /status : temps de réponse du serveur, version, cartes de la bibliothèque et dernier résultat des tests. Les réglages ont maintenant leur propre script.
- The French README mirrors the English one section by section, and openapi.json describes the kiosk API.
  fr: Le README français suit le README anglais section par section, et openapi.json décrit l'API de la borne.

## 2026-12-16
- The 3D map is also available at alderoberge.com/carte.
  fr: La carte 3D est aussi offerte à alderoberge.com/carte.

## 2026-12-10
- Wallpaper maker: drag the map to move it and scroll the wheel to zoom around the pointer. The preview follows
  instantly and the real map is drawn a moment later. Double-click or "Recentrer" puts it back in the middle.
  fr: Fond d’écran : glissez la carte pour la déplacer et utilisez la molette pour zoomer autour du pointeur. L’aperçu
  suit tout de suite et la vraie carte est dessinée un instant plus tard. Un double-clic ou « Recentrer » la remet au centre.
- Map downloads no longer get stuck when the main OpenStreetMap server refuses your address: the poster tool tests the
  servers with a real query and switches to one that works. The wallpaper maker downloads one wide area once, so
  changing the zoom, theme or city name afterwards takes a few seconds. Wallpapers no longer draw individual buildings.
  fr: Les téléchargements de cartes ne restent plus bloqués quand le serveur principal d’OpenStreetMap refuse votre
  adresse : l’outil teste les serveurs avec une vraie requête et passe à un qui fonctionne. Le fond d’écran télécharge
  une seule grande zone, donc changer le zoom, le thème ou le nom de la ville prend ensuite quelques secondes. Les
  fonds d’écran ne dessinent plus les bâtiments un à un.
- New wallpaper maker (`launch_wallpaper.bat`): detects your screens and how they are arranged, shows the map over
  them, and sets one map spanning all of them as your desktop background in one click. It can put your old
  wallpaper back.
  fr: Nouvel outil de fond d’écran (`launch_wallpaper.bat`) : il détecte vos écrans et leur disposition, montre la
  carte par-dessus, et applique en un clic une seule carte étalée sur tous les écrans. Il peut remettre l’ancien fond.
- The README is redesigned with screenshots of the 3D studio and posters in several themes; the old example images
  no longer exist, so they are replaced.

## 2026-12-11
- About shows the CI run (link) of a deployed build.
  fr: À propos affiche l’exécution CI (avec lien) d’une version déployée.
- The model panel no longer logs a 404 for maps without detected cars; the Tests page shows screenshots from a new browser smoke test.
  fr: Le panneau du modèle ne journalise plus de 404 pour les cartes sans voitures détectées; la page Tests affiche les captures d’un nouveau test de fumée dans le navigateur.
- The GUI has Settings (version, build time, live server log), Changelog, Tests and Brand pages, and a version tag in the panel footer.
  fr: L’interface a des pages Réglages (version, heure de construction, journal du serveur en direct), Journal des changements, Tests et Marque.
- The library is a sortable, searchable table; the tab, open map, search and sort are in the URL so a refresh restores them.
  fr: La bibliothèque est un tableau triable et filtrable; l’onglet, la carte ouverte, la recherche et le tri sont dans l’adresse.
- A banner offers a refresh when a new version is served; an overlay shows when the server is unreachable.
  fr: Une bannière propose de rafraîchir quand une nouvelle version est servie; un message s’affiche si le serveur est injoignable.
- The server fails with a clear message (naming the process) when its port is taken, instead of picking another one.
  fr: Le serveur échoue avec un message clair (nom du processus) quand son port est pris, au lieu d’en choisir un autre.
- Server log file (logs/app.log), crash report at next start, OpenAPI docs at /docs, and a Québec French README.
  fr: Fichier journal, rapport de plantage au démarrage suivant, docs OpenAPI sur /docs et README en français du Québec.

## 2026-12-09
- Labels in the GUI, the viewer and the game no longer use ALL CAPS.

## [Unreleased] - Community Contributions

### Added
- **Self-installing launchers** - `launch.bat`, `launch_gui.bat` and `start_server.bat` create `.venv` and install
  `requirements.txt` when needed (`ensure_env.ps1`).
- **Real imagery in the 3D viewer** - two toggles: *Satellite ground (map overlay)* drapes Esri World Imagery under the
  ground, forest and parks (as the vvd-kiosk does), and *Real building textures* puts the same photo on roofs and walls.
  Tiles load in the browser when toggled on, so the file itself stays self-contained; the attribution is shown in the corner.
- **3D city models** (`--3d`) - new `map3d/` package. Builds terrain, extruded buildings (pitched roofs for houses),
  bridges, water, parks, forests and trees from OpenStreetMap, Overture Maps (optional, `pyarrow`) and AWS Terrain Tiles.
  Outputs: rendered poster (same themes/typography), self-contained interactive three.js viewer (`.html`), colored `.glb`
  and print-scaled `.stl`. New options: `--3d-outputs`, `--azimuth`, `--elevation`, `--exaggeration`, `--zoom`,
  `--print-size`, `--no-trees`, `--no-terrain`, `--no-overture`. Offline tests in `test/test_map3d.py`.
- **Multi-tile 3D models** (`--tiles N`, 1-7) with viewer performance features: three levels of detail per tile, billboard tree impostors, lazy per-tile loading, distance fog with a draw distance, fog of war, camera-following shadows and adaptive resolution.
- **3D GUI** - `launch_gui.bat` / `python -m map3d.gui`: a local browser page (stdlib only, 127.0.0.1) to generate 3D models,
  watch progress, view them interactively and reopen previous ones.

### Changed
- 3D map on phones (villevd.ca/carte): the controls are a bottom sheet with four tabs (Map, Look, Weather, Underground)
  behind a Controls button, instead of one long panel over the map. Desktop shows the same controls stacked; *Land a plane* moved
  under Map and *Realistic view* moved above Weather.
- Phone controls sheet: the tabs size to their labels so *Underground* fits on 320px-wide phones, and the place name
  in the sheet header is no longer all-caps.
- The 3D viewer shows its version, git build and how long ago the page was built, under the title in the controls.
  The phone sheet respects the iOS toolbar and home indicator.
- The 3D viewer's default view is closer and looks almost straight down (Reset view returns to it). Sky view is still a button.
- The 3D viewer's address bar follows the view: latitude, longitude, distance, direction and tilt, plus the settings and theme.
  *Copy link to this view* (Map tab) copies a link that opens the same view. Opening a link replaces this browser's saved settings.
- The underground legend at the top is smaller, and on phones it starts folded so it does not cover the map (tap Legend to open it).
- `--distance` now defaults per mode: 18000 m for flat posters (unchanged), 1500 m with `--3d`.
- Poster typography moved into `add_poster_labels()` so 2D and 3D posters share it (2D output is unchanged).

### Added (community)
- **uv package manager support** ([PR #20](https://github.com/originalankur/maptoposter/pull/20))
  - Added `pyproject.toml` with project metadata and dependencies
  - Added `uv.lock` for reproducible builds
  - Added shebang to `create_map_poster.py` for direct execution
  - Updated README with uv installation instructions
- **Python version specification** - `requires-python = ">=3.11"` in pyproject.toml (fixes [#79](https://github.com/originalankur/maptoposter/issues/79))
- **Coordinate override** - `--latitude` and `--longitude` arguments to override the geocoded center point (existing from upstream PR #106, clarifies [#100](https://github.com/originalankur/maptoposter/issues/100))
  - Still requires `--city` and `--country` for display name
  - Useful for precise location control

### Fixed
- **Z-order bug** - Roads now render above parks and water features (fixes [#39](https://github.com/originalankur/maptoposter/issues/39), relates to [PR #42](https://github.com/originalankur/maptoposter/pull/42))
  - Water layer: `zorder=1` → `zorder=0.5`
  - Parks layer: `zorder=2` → `zorder=0.8`
  - Roads remain at `zorder=2` (matplotlib default), ensuring proper layering
- **Text scaling for landscape orientations** - Font size now scales based on `min(height, width)` instead of just width (fixes [#112](https://github.com/originalankur/maptoposter/issues/112))

### Changed
- Updated `.gitignore` with poster outputs, Python build artifacts, IDE files, and OS-specific files

---

## [0.3.0] - 2026-01-27 (Maintainer: @originalankur)

### Added
- **Custom coordinates support** - `--latitude` and `--longitude` arguments ([#106](https://github.com/originalankur/maptoposter/pull/106))
- **Emerald theme** - Lush dark green aesthetic with mint accents ([#114](https://github.com/originalankur/maptoposter/pull/114))
- **GitHub Actions** - PR checks workflow ([#98](https://github.com/originalankur/maptoposter/pull/98))
- **Conflict labeling** - Auto-label PRs with merge conflicts

### Changed
- **Default theme** changed from `feature_based` to `terracotta` ([#131](https://github.com/originalankur/maptoposter/pull/131))
- **Default distance** changed from 12000m to 18000m ([#128](https://github.com/originalankur/maptoposter/pull/128))
- **Max dimensions** enforced at 20 inches for width/height (supports up to 4K resolution) ([#128](https://github.com/originalankur/maptoposter/pull/128), [#129](https://github.com/originalankur/maptoposter/pull/129))

### Removed
- `feature_based` theme ([#131](https://github.com/originalankur/maptoposter/pull/131))

### Fixed
- Cache directory handling ([#109](https://github.com/originalankur/maptoposter/pull/109))
- Dynamic font scaling based on poster width

---

## [0.2.1] - 2026-01-18 (Maintainer: @originalankur)

### Added
- **SVG/PDF export** - `--format` flag for vector output ([#57](https://github.com/originalankur/maptoposter/pull/57))
- **Variable poster dimensions** - `-W` and `-H` arguments ([#59](https://github.com/originalankur/maptoposter/pull/59))
- **Caching** - Downloaded OSM data is now cached locally
- **Rate limiting** - 0.3s delay between API requests

### Fixed
- Map warping issues with variable dimensions ([#59](https://github.com/originalankur/maptoposter/pull/59))
- Edge nodes retention for complete road networks ([#27](https://github.com/originalankur/maptoposter/pull/27))
- Point geometry filtering to prevent dots on maps
- Dynamic font size adjustment for long city names
- Nominatim timeout increased to 10 seconds

### Changed
- Graph projection to linear coordinates for proper aspect ratio
- Improved cache handling with hashed filenames and error handling

---

## [0.2.0] - 2026-01-17 (Tag: v0.2)

### Added
- Example poster images in README
- Initial theme collection

---

## [0.1.0] - 2026-01-17 (Initial Release)

### Added
- Initial maptoposter source code
- README with usage instructions
- 17 built-in themes:
  - autumn, blueprint, contrast_zones, copper_patina
  - forest, gradient_roads, japanese_ink, midnight_blue
  - monochrome_blue, neon_cyberpunk, noir, ocean
  - pastel_dream, sunset, terracotta, warm_beige
- Core features:
  - City/country based map generation
  - Customizable themes via JSON
  - Road hierarchy coloring
  - Water and park feature rendering
  - Typography with Roboto font
  - Coordinate display
  - OSM attribution
