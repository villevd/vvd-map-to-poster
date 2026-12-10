🇫🇷 Français · [🇬🇧 English](README.md)

# Générateur d’affiches de cartes de villes

> **Note :** Ceci est une fourche du projet original [maptoposter](https://github.com/originalankur/maptoposter), maintenue spécialement pour générer des affiches de cartes et des fonds d’écran multi-écrans de Val-d'Or, Québec.

Générez de belles affiches de cartes minimalistes pour n’importe quelle ville du monde.

<img src="posters/old/singapore_neon_cyberpunk_20260118_153328.png" width="250">
<img src="posters/old/dubai_midnight_blue_20260118_140807.png" width="250">

## Exemples

| Pays         | Ville          | Thème           | Affiche |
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

### Avec uv (recommandé)

Assurez-vous que [uv](https://docs.astral.sh/uv/) est installé. Lancer le script en le faisant précéder de `uv run` crée et gère automatiquement un environnement virtuel.

```bash
# First run will automatically install dependencies
uv run ./create_map_poster.py --city "Paris" --country "France"

# Or sync dependencies explicitly first (using locked versions)
uv sync --locked
uv run ./create_map_poster.py --city "Paris" --country "France"
```

### Avec pip + venv

```bash
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## Utilisation

### Générer une affiche

Si vous utilisez `uv` :

```bash
uv run ./create_map_poster.py --city <city> --country <country> [options]
```

Sinon (pip + venv) :

```bash
python create_map_poster.py --city <city> --country <country> [options]
```

### Options obligatoires

| Option | Court | Description |
|--------|-------|-------------|
| `--city` | `-c` | Nom de la ville (utilisé pour le géocodage) |
| `--country` | `-C` | Nom du pays (utilisé pour le géocodage) |

### Options facultatives

| Option | Court | Description | Par défaut |
|--------|-------|-------------|------------|
| **Facultatif :** `--latitude` | `-lat` | Remplace la latitude du point central (à utiliser avec --longitude) | |
| **Facultatif :** `--longitude` | `-long` | Remplace la longitude du point central (à utiliser avec --latitude) | |
| **Facultatif :** `--country-label` | | Remplace le texte du pays affiché sur l’affiche | |
| **Facultatif :** `--theme` | `-t` | Nom du thème | terracotta |
| **Facultatif :** `--distance` | `-d` | Rayon de la carte en mètres | 18000 (1500 avec `--3d`) |
| **Facultatif :** `--list-themes` | | Liste tous les thèmes disponibles | |
| **Facultatif :** `--all-themes` | | Génère des affiches pour tous les thèmes disponibles | |
| **Facultatif :** `--width` | `-W` | Largeur de l’image en pouces | 12 (max. : 20) |
| **Facultatif :** `--height` | `-H` | Hauteur de l’image en pouces | 16 (max. : 20) |
| **Facultatif :** `--output-name` | `-o` | Nom du fichier à enregistrer dans `posters/` (voir ci-dessous) | ville, thème et date |

`--output-name` prend un nom de fichier, pas un chemin. L’extension est ajoutée (`-o my_poster` et `-o my_poster.png` enregistrent
tous deux `posters/my_poster.png`), `--all-themes` ajoute `_<theme>` au nom, et les fichiers existants ne sont jamais écrasés. Avec `--3d`,
toutes les sorties partagent le même nom; l’interface graphique ne liste que les cartes portant le nom par défaut, alors gardez le nom par défaut pour les y ouvrir.

### Prise en charge multilingue (i18n)

Affichez les noms de ville et de pays dans votre langue avec des polices personnalisées de Google Fonts :

| Option | Court | Description |
|--------|-------|-------------|
| `--display-city` | `-dc` | Nom d’affichage personnalisé pour la ville (p. ex. « 東京 ») |
| `--display-country` | `-dC` | Nom d’affichage personnalisé pour le pays (p. ex. « 日本 ») |
| `--font-family` | | Nom de la famille Google Fonts (p. ex. « Noto Sans JP ») |

**Exemples :**

```bash
# Japanese
python create_map_poster.py -c "Tokyo" -C "Japan" -dc "東京" -dC "日本" --font-family "Noto Sans JP"

# Korean
python create_map_poster.py -c "Seoul" -C "South Korea" -dc "서울" -dC "대한민국" --font-family "Noto Sans KR"

# Arabic
python create_map_poster.py -c "Dubai" -C "UAE" -dc "دبي" -dC "الإمارات" --font-family "Cairo"
```

**Note :** Les polices sont téléchargées automatiquement depuis Google Fonts et mises en cache localement dans `fonts/cache/`.

### Guide des résolutions (300 DPI)

Utilisez ces valeurs pour `-W` et `-H` afin de viser des résolutions précises :

| Cible | Résolution (px) | Pouces (-W / -H) |
|-------|-----------------|------------------|
| **Publication Instagram** | 1080 x 1080 | 3.6 x 3.6 |
| **Fond d’écran mobile** | 1080 x 1920 | 3.6 x 6.4 |
| **Fond d’écran HD** | 1920 x 1080 | 6.4 x 3.6 |
| **Fond d’écran 4K** | 3840 x 2160 | 12.8 x 7.2 |
| **Impression A4** | 2480 x 3508 | 8.3 x 11.7 |

### Exemples d’utilisation

#### Exemples de base

```bash
# Simple usage with default theme
python create_map_poster.py -c "Paris" -C "France"

# With custom theme and distance
python create_map_poster.py -c "New York" -C "USA" -t noir -d 12000
```

#### Exemples multilingues (écritures non latines)

Affichez les noms de ville dans leur écriture d’origine :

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

#### Exemples avancés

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

### Modèles 3D de villes (`--3d`)

Transformez n’importe quelle ville en modèle 3D : relief réel, bâtiments extrudés avec toits en pente, ponts, eau, parcs, forêts et
arbres, sur un socle comme une maquette physique de la ville. Les mêmes thèmes, polices et typographies s’appliquent.

```bash
# Rendered poster + interactive viewer (default outputs)
python create_map_poster.py -c "Val-d'Or" -C "Canada" -t terracotta --3d

# Everything: poster, interactive viewer, colored GLB (Blender/Quick Look), print-ready STL
python create_map_poster.py -c "Paris" -C "France" -t noir --3d -d 2000 --3d-outputs poster,html,glb,stl
```

| Option | Description | Par défaut |
|--------|-------------|------------|
| `--3d` | Construit un modèle 3D au lieu d’une affiche plate | |
| `--3d-outputs` | Au choix : `poster` (image rendue), `html` (visionneuse interactive), `glb` (modèle en couleurs), `stl` (impression 3D) | `poster,html` |
| `--azimuth` | Azimut de la caméra en degrés (180 = regarde vers le nord depuis le sud) | 225 |
| `--elevation` | Angle de la caméra au-dessus de l’horizon en degrés | 45 |
| `--exaggeration` | Exagération verticale du relief | 1.5 |
| `--building-exaggeration` | Exagération verticale des bâtiments et des arbres | identique à `--exaggeration` |
| `--zoom` | Recadre le modèle dans l’affiche rendue | 1 |
| `--tiles` | Construit une grille de tuiles tiles x tiles pour une zone détaillée plus grande (1-7) | 1 |
| `--print-size` | Largeur du modèle STL en millimètres | 200 |
| `--no-trees`, `--no-terrain`, `--no-buildings`, `--no-railways` | Omet une couche | |
| `--no-overture` | OpenStreetMap seulement | |

**Zones plus grandes (`--tiles`).** `--tiles 3 -d 700` construit une grille de 3 x 3 tuiles de 1,4 km (une zone de 4,2 km) qui reste détaillée;
`-d` est alors la demi-largeur d’*une* tuile. Les données et l’élévation sont récupérées une seule fois pour toute la zone, de sorte que les jonctions entre tuiles s’alignent.
La visionneuse interactive reste fluide sur les grands modèles :

| Technique | Ce qu’elle fait |
|-----------|-----------------|
| Niveau de détail | Chaque tuile est construite à trois niveaux (complet, moyen sans toits en pente ni petits bâtiments, lointain avec relief grossier et routes principales seulement); la visionneuse change de niveau selon la distance |
| Imposteurs en panneaux | À moyenne distance, les arbres deviennent des cartes instanciées par le GPU qui font face à la caméra (2 triangles au lieu de 6 à 12) |
| Chargement paresseux | Chaque tuile et chaque niveau sont décompressés et envoyés au GPU seulement au besoin, les plus proches d’abord; les tuiles cachées ne sont jamais chargées |
| Brouillard et distance d’affichage | Un brouillard de distance et un curseur de distance de vue éliminent les tuiles trop éloignées pour compter |
| Brouillard de guerre | Facultatif : seules les tuiles près de l’endroit exploré sont affichées, les autres restent des espaces réservés |
| Qualité adaptative | Les ombres suivent la caméra; la résolution de rendu baisse puis remonte selon la fréquence d’images (panneau Performance) |

Prévoyez des fichiers plus gros (environ 5 Mo par tuile) et une image d’affiche plus lente à produire (environ 45 s pour 3 x 3). Jusqu’à 7 x 7 est accepté; Overpass
peut refuser de très grandes requêtes OpenStreetMap, auquel cas Overture Maps comble les trous.

Un modèle 3D couvre beaucoup moins de terrain qu’une affiche plate : utilisez `-d 1000`-`2500` (le modèle est un carré de `2 x d` mètres).
Les sorties sont enregistrées à côté des affiches sous le nom `{city}_{theme}_3d_{timestamp}.{png,html,glb,stl}`.

### Interface graphique 3D

Vous préférez cliquer plutôt que taper? Double-cliquez sur `launch_gui.bat` (ou exécutez `python -m map3d.gui`). Une page s’ouvre dans votre navigateur
où vous choisissez une ville, un thème, un rayon et des couches, puis vous appuyez sur **Generate**, suivez la progression, et le modèle 3D interactif
s’ouvre directement. Les modèles précédents sont listés pour pouvoir les rouvrir instantanément, avec des liens de téléchargement pour tout PNG / GLB /
STL enregistré à côté. Elle ne fonctionne que sur votre propre machine (127.0.0.1, bibliothèque standard seulement) et appelle la même
ligne de commande `--3d` en arrière-plan.

**Circulation.** Voitures, petites voitures, camionnettes et camions roulent sur le vrai réseau routier et obéissent aux feux de circulation et aux panneaux d’arrêt cartographiés. Les camions et camionnettes sont beaucoup plus fréquents sur les routes principales numérotées (route 117 à Val-d'Or; modifiez `HEAVY_ROUTES` dans `map3d/traffic.py`), et les camions restent sur les routes principales. Les ronds-points sont détectés à partir de `junction=roundabout` d’OpenStreetMap ou à partir de boucles circulaires de route; les voitures y circulent à sens unique dans le sens antihoraire (horaire avec `right_hand=False`), lentement, et les voitures qui entrent cèdent le passage.

**Pluie et neige.** La section Météo de la visionneuse comporte des interrupteurs Pluie et Neige, chacun avec un curseur d’intensité, ainsi qu’un curseur de vent. Les deux sont des systèmes de particules GPU : la position de chaque particule est calculée dans le shader à partir d’une uniforme de temps, de sorte que le processeur ne fait rien à chaque image, l’intensité correspond au nombre de particules dessinées, et le réglage de qualité et le contrôleur adaptatif de fréquence d’images les éclaircissent automatiquement. La neige se dépose aussi sur les toits, le sol et les arbres en proportion de son intensité. La vue réaliste alimente le même système avec la météo réelle.

Vous pouvez aussi régler la météo vous-même : le sélecteur Conditions (dégagé, partiellement nuageux, couvert, brouillard, pluie légère ou forte, neige, blizzard, orage) ainsi que les curseurs de température, de couverture nuageuse, de pluie, de neige et de vent remplacent la météo en direct. Dans la vue réaliste, ils pilotent le ciel, les nuages, le brouillard, le couvert de neige et les particules (réglez la météo vous-même, ou choisissez *Live* pour revenir à la météo réelle).

**Sources de données** (toutes gratuites, sans clé d’API; chaque source qui échoue est ignorée et les autres continuent) :

| Source | Utilisée pour |
|--------|---------------|
| OpenStreetMap (via OSMnx) | Bâtiments avec `height` / `building:levels` / `roof:shape` / `building:part`, rues, ponts, eau, parcs, forêts, arbres, chemins de fer |
| [Overture Maps](https://overturemaps.org) (facultatif : `pip install pyarrow`) | Empreintes de bâtiments supplémentaires (Microsoft / Google ML) et hauteurs, eau, couverture du sol, et le réseau routier complet quand OpenStreetMap est inaccessible |
| AWS Terrain Tiles | Élévation : un mélange mondial de SRTM, NRCan CDEM, USGS 3DEP, EU-DEM et d’autres |

Les bâtiments sans hauteur cartographiée en reçoivent une estimée d’après leur type et leur empreinte. Les thèmes fonctionnent tels quels; pour peaufiner
l’apparence 3D, ajoutez des clés facultatives à un fichier JSON de thème : `ground`, `forest`, `tree`, `building_3d`, `frame`, `skirt`, `bridge`.
La visionneuse interactive `.html` nécessite un accès à Internet (elle charge three.js depuis un CDN); elle offre l’orbite et le zoom, des ombres
solaires en temps réel, des bascules de couches, l’exagération verticale et des commandes du soleil, ainsi qu’un bouton d’instantané PNG.
La **vue réaliste** (case à cocher dans la visionneuse) règle le soleil, le ciel et la saison selon l’emplacement du modèle et la
date et l’heure actuelles, affiche la météo actuelle d’Open-Meteo (seules les coordonnées du modèle sont envoyées), éclaire les fenêtres et
les rues la nuit, et fait circuler des voitures sur les routes. Un curseur d’heure de la journée permet de prévisualiser d’autres heures.

### Guide des distances

| Distance | Idéale pour |
|----------|-------------|
| 4000-6000m | Petites villes ou villes denses (Venise, centre d’Amsterdam) |
| 8000-12000m | Villes moyennes, centre-ville ciblé (Paris, Barcelone) |
| 15000-20000m | Grandes métropoles, vue complète de la ville (Tokyo, Mumbai) |

## Thèmes

17 thèmes disponibles dans le dossier `themes/` :

| Thème | Style |
|-------|-------|
| `gradient_roads` | Ombrage en dégradé doux |
| `contrast_zones` | Densité urbaine à fort contraste |
| `noir` | Fond noir pur, routes blanches |
| `midnight_blue` | Fond bleu marine avec routes dorées |
| `blueprint` | Esthétique de plan d’architecte |
| `neon_cyberpunk` | Sombre avec rose et cyan électriques |
| `warm_beige` | Tons sépia d’époque |
| `pastel_dream` | Pastels doux et atténués |
| `japanese_ink` | Style minimaliste de lavis d’encre |
| `emerald`      | Esthétique de vert foncé luxuriant |
| `forest` | Verts profonds et sauge |
| `ocean` | Bleus et turquoises pour les villes côtières |
| `terracotta` | Chaleur méditerranéenne |
| `sunset` | Oranges et roses chauds |
| `autumn` | Oranges brûlés et rouges de saison |
| `copper_patina` | Esthétique du cuivre oxydé |
| `monochrome_blue` | Une seule famille de bleus |

## Sortie

Les affiches sont enregistrées dans le dossier `posters/` selon le format :

```text
{city}_{theme}_{YYYYMMDD_HHMMSS}.png
```

## Ajouter des thèmes personnalisés

Créez un fichier JSON dans le dossier `themes/` :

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

## Structure du projet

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


## Guide du bidouilleur

Aide-mémoire pour les contributeurs qui veulent étendre ou modifier le script.

### Guide des contributeurs

- Les corrections de bogues sont bienvenues
- Ne soumettez pas d’interface utilisateur (web/bureau)
- Ne dockerisez pas pour l’instant
- Si vous générez une correction avec l’aide d’une IA, testez-la et comparez les versions avant et après de l’affiche
- Avant de vous lancer dans une grosse fonctionnalité, demandez dans les Discussions ou les Issues si elle sera acceptée

### Aperçu de l’architecture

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

### Fonctions clés

| Fonction | Rôle | À modifier quand... |
|----------|------|---------------------|
| `get_coordinates()` | Ville → lat/lon via Nominatim | Changement de fournisseur de géocodage |
| `create_poster()` | Chaîne principale de rendu | Ajout de nouvelles couches de carte |
| `get_edge_colors_by_type()` | Couleur des routes selon la balise OSM highway | Changement du style des routes |
| `get_edge_widths_by_type()` | Largeur des routes selon l’importance | Ajustement de l’épaisseur des traits |
| `create_gradient_fade()` | Effet de fondu haut/bas | Modification de la superposition en dégradé |
| `load_theme()` | Thème JSON → dict | Ajout de nouvelles propriétés de thème |
| `is_latin_script()` | Détecte l’écriture pour la typographie | Prise en charge de nouvelles écritures |
| `load_fonts()` | Charge les polices personnalisées ou par défaut | Changement de la logique de chargement des polices |

### Couches de rendu (ordre z)

```text
z=11  Text labels (city, country, coords)
z=10  Gradient fades (top & bottom)
z=3   Roads (via ox.plot_graph)
z=2   Parks (green polygons)
z=1   Water (blue polygons)
z=0   Background color
```

### Types de routes OSM → hiérarchie routière

```python
# In get_edge_colors_by_type() and get_edge_widths_by_type()
motorway, motorway_link     → Thickest (1.2), darkest
trunk, primary              → Thick (1.0)
secondary                   → Medium (0.8)
tertiary                    → Thin (0.6)
residential, living_street  → Thinnest (0.4), lightest
```

### Typographie et détection de l’écriture

Le script détecte automatiquement l’écriture des textes pour appliquer la typographie appropriée :

- **Écritures latines** (anglais, français, espagnol, etc.) : un espacement des lettres est appliqué pour l’effet élégant « P  A  R  I  S »
- **Écritures non latines** (japonais, arabe, thaï, coréen, etc.) : espacement naturel pour « 東京 » (aucun espace entre les caractères)

La détection d’écriture utilise les plages Unicode (U+0000-U+024F pour le latin). Si plus de 80 % des caractères alphabétiques sont latins, l’espacement est appliqué.

### Ajouter de nouvelles fonctionnalités

**Nouvelle couche de carte (p. ex. chemins de fer) :**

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

**Nouvelle propriété de thème :**

1. Ajoutez au JSON du thème : `"railway": "#FF0000"`
2. Utilisez dans le code : `THEME['railway']`
3. Ajoutez une valeur de repli dans le dict par défaut de `load_theme()`

### Positionnement de la typographie

Tout le texte utilise `transform=ax.transAxes` (coordonnées normalisées de 0 à 1) :

```text
y=0.14  City name (spaced letters for Latin scripts)
y=0.125 Decorative line
y=0.10  Country name
y=0.07  Coordinates
y=0.02  Attribution (bottom-right)
```

### Motifs OSMnx utiles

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

### Conseils de performance

- De grandes valeurs de `dist` (> 20 km) = téléchargements lents et forte consommation de mémoire
- Mettez les coordonnées en cache localement pour éviter les limites de débit de Nominatim
- Utilisez `network_type='drive'` plutôt que `'all'` pour des rendus plus rapides
- Réduisez `dpi` de 300 à 150 pour des aperçus rapides
