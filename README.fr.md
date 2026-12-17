<div align="center">

# 🗺️ VVD Map to Poster

**Transformez n’importe quelle ville en affiche, en fond d’écran ou en modèle 3D que vous pouvez survoler.**

Conçu pour la [Ville de Val-d’Or](https://villevd.ca), Québec. Fonctionne pour toutes les villes du monde.

[![Python 3.11+](https://img.shields.io/badge/python-3.11%2B-3776AB?logo=python&logoColor=white)](pyproject.toml)
[![Données : OpenStreetMap](https://img.shields.io/badge/donn%C3%A9es-OpenStreetMap-7EBC6F?logo=openstreetmap&logoColor=white)](https://www.openstreetmap.org)
[![Licence](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)
[![Carte 3D en ligne](https://img.shields.io/badge/carte%203D-villevd.ca%2Fcarte-E3B341)](https://villevd.ca/carte)

<img src="docs/images/themes.jpg" alt="Val-d’Or en six thèmes : noir, bleu minuit, plan technique, coucher de soleil, forêt et encre japonaise" width="880">

<sub>Une ville, six des 21 thèmes. Chaque affiche ci-dessus a été produite avec une seule commande.</sub>

</div>

> Ceci est une fourche de [originalankur/maptoposter](https://github.com/originalankur/maptoposter). Elle ajoute un moteur 3D complet,
> un studio où tout se fait à la souris, des fonds d’écran multi-écrans et la carte 3D publique de Val-d’Or.

## Table des matières

[Ce que vous obtenez](#ce-que-vous-obtenez) · [Démarrage rapide](#démarrage-rapide) · [Studio 3D](#studio-3d) · [Affiches](#affiches) ·
[Thèmes](#thèmes) · [Référence de la ligne de commande](#référence-de-la-ligne-de-commande) · [Modèles de villes en 3D](#modèles-de-villes-en-3d---3d) ·
[Publication](#publier-la-carte-3d) · [Guide du bidouilleur](#guide-du-bidouilleur)

## Ce que vous obtenez

| | |
|---|---|
| 🖼️ **Affiches** | Affiches de cartes minimalistes, prêtes à imprimer, en 21 thèmes, jusqu’à 20 x 20 pouces, dans toutes les langues et tous les alphabets. |
| 🏙️ **Modèles 3D de villes** | Vrai relief, bâtiments extrudés avec toits en pente, ponts, eau, parcs, forêts et arbres sur un socle. |
| 🎛️ **Studio 3D** | Une application locale : choisissez un lieu, un thème et un rayon, appuyez sur un bouton, puis survolez le résultat. Aucun terminal requis. |
| 🚗 **Ville vivante** | Les voitures respectent les feux et les carrefours giratoires, météo en direct, pluie et neige, jour et nuit selon le vrai soleil. |
| 🖨️ **Exportation** | Affiche PNG, page HTML interactive, GLB en couleur (Blender, Quick Look) et STL prêt pour l’impression 3D. |
| 🌐 **Données ouvertes seulement** | OpenStreetMap, Overture Maps et AWS Terrain Tiles. Gratuit, sans clé d’API. |

## Démarrage rapide

Sous Windows, double-cliquez sur ce dont vous avez besoin. Le premier lancement crée tout seul l’environnement Python.

| Double-clic | Ce qui se passe |
|---|---|
| `launch_gui.bat` | Ouvre le **studio 3D** dans votre navigateur |
| `launch.bat` | Demande une ville et un pays, puis produit une **affiche** |
| `start_server.bat` | Démarre le serveur local utilisé par la borne |

Vous préférez un terminal? Une seule commande produit une affiche :

```bash
uv run ./create_map_poster.py --city "Val-d'Or" --country "Canada" --theme terracotta
```

<details>
<summary><b>Installer avec uv, ou avec pip et venv</b></summary>

Avec [uv](https://docs.astral.sh/uv/) (recommandé), préfixer la commande par `uv run` crée et gère l’environnement virtuel :

```bash
uv sync --locked          # facultatif : installer d'abord les versions verrouillées
uv run ./create_map_poster.py --city "Paris" --country "France"
```

Avec pip :

```bash
python -m venv .venv
source .venv/bin/activate  # Sous Windows : .venv\Scripts\activate
pip install -r requirements.txt
python create_map_poster.py --city "Paris" --country "France"
```

</details>

## Studio 3D

Lancez `launch_gui.bat` (ou `python -m map3d.gui`). Choisissez une ville, un thème, un rayon et les couches voulues, appuyez
sur le bouton doré, suivez la progression, et le modèle interactif s’ouvre juste à côté des commandes. Les modèles précédents sont conservés dans la
**Bibliothèque** pour être rouverts instantanément, avec des liens de téléchargement pour le PNG, le GLB et le STL enregistrés à côté.

<img src="docs/images/gui-3d.jpg" alt="Le studio 3D affichant Val-d’Or : les commandes à gauche, la ville en 3D inclinée à droite" width="880">

<sub>Le studio 3D sur une zone de 3 x 3 km de Val-d’Or, thème terracotta.</sub>

Il s’exécute uniquement sur votre propre machine (127.0.0.1, bibliothèque standard seulement) et appelle en dessous la même ligne de commande `--3d`.

**Dans la visionneuse**

- **Vrai soleil et ombres**, calculés d’après les coordonnées du modèle ainsi que la date et l’heure actuelles. Un curseur d’heure permet de prévisualiser d’autres moments de la journée.
- **Circulation.** Voitures, petites voitures, camionnettes et camions roulent sur le vrai réseau routier et respectent les feux de
  circulation et les panneaux d’arrêt cartographiés. Camions et camionnettes préfèrent les routes numérotées (la route 117 à Val-d’Or).
  Les carrefours giratoires sont détectés et parcourus dans le bon sens.
- **Météo.** Conditions en direct d’Open-Meteo (seules les coordonnées du modèle sont envoyées), ou réglez-la vous-même : dégagé, brouillard,
  pluie légère ou forte, neige, poudrerie, orage, plus des curseurs de température, de nuages, de vent et d’intensité.
- **Imagerie réelle** (facultatif) : sol satellite et vraies textures de bâtiments, chargés dans le navigateur lorsque vous les activez.
- **Ctrl+G** : un petit jeu en monde ouvert dans la ville. Voir [docs/game.md](docs/game.md).

## Affiches

Tout ce qui suit concerne l’affiche plate classique, une commande chacune.

<div align="center">
<img src="docs/images/poster-terracotta.jpg" alt="Affiche de Val-d’Or dans le thème terracotta" width="440">
</div>

```bash
# Thème par défaut
python create_map_poster.py -c "Paris" -C "France"

# Un autre thème et un rayon plus serré
python create_map_poster.py -c "New York" -C "USA" -t noir -d 12000

# Tous les thèmes d'un coup
python create_map_poster.py -c "Tokyo" -C "Japan" --all-themes

# Choisir le nom du fichier (enregistre posters/paris_gift.png)
python create_map_poster.py -c "Paris" -C "France" -o paris_gift

# Fixer le centre exact
python create_map_poster.py --city "New York" --country "USA" -lat 40.776676 -long -73.971321 -t noir
```

### Toutes les langues

Affichez les noms dans leur propre alphabet avec une police Google Fonts (téléchargée une fois, conservée dans `fonts/cache/`) :

```bash
python create_map_poster.py -c "Tokyo" -C "Japan" -dc "東京" -dC "日本" --font-family "Noto Sans JP" -t japanese_ink
python create_map_poster.py -c "Seoul" -C "South Korea" -dc "서울" -dC "대한민국" --font-family "Noto Sans KR" -t midnight_blue
python create_map_poster.py -c "Dubai" -C "UAE" -dc "دبي" -dC "الإمارات" --font-family "Cairo" -t terracotta
python create_map_poster.py -c "Bangkok" -C "Thailand" -dc "กรุงเทพมหานคร" -dC "ประเทศไทย" --font-family "Noto Sans Thai" -t sunset
python create_map_poster.py -c "Beijing" -C "China" -dc "北京" -dC "中国" --font-family "Noto Sans SC"
python create_map_poster.py -c "Phnom Penh" -C "Cambodia" -dc "ភ្នំពេញ" -dC "កម្ពុជា" --font-family "Noto Sans Khmer"
```

### Formats et fonds d’écran

Utilisez `-W` et `-H` (en pouces, 300 DPI) pour atteindre une résolution cible :

| Cible | Pixels | `-W` x `-H` |
|---|---|---|
| Publication Instagram | 1080 x 1080 | 3,6 x 3,6 |
| Fond d’écran mobile | 1080 x 1920 | 3,6 x 6,4 |
| Fond d’écran HD | 1920 x 1080 | 6,4 x 3,6 |
| Fond d’écran 4K | 3840 x 2160 | 12,8 x 7,2 |
| Impression A4 | 2480 x 3508 | 8,3 x 11,7 |

### Choisir un rayon

| Distance (`-d`, mètres) | Idéal pour |
|---|---|
| 4000 à 6000 | Petites villes denses (Venise, centre d’Amsterdam) |
| 8000 à 12000 | Villes moyennes, un centre-ville ciblé (Paris, Barcelone) |
| 15000 à 20000 | Grandes métropoles, la ville entière (Tokyo, Mumbai) |

Des idées qui fonctionnent bien : grille de Manhattan `-t noir -d 12000`, canaux de Venise `-t blueprint -d 4000`, anneaux d’Amsterdam
`-t ocean -d 6000`, médina de Marrakech `-t terracotta -d 5000`, la Tamise à Londres `-t noir -d 15000`.

## Thèmes

Les 21 thèmes se trouvent dans `themes/`. Affichez-les avec `--list-themes`.

| Thème | Style |
|---|---|
| `noir` | Fond tout noir, routes blanches |
| `midnight_blue` | Fond bleu marine, routes dorées |
| `blueprint` | Plan d’architecte |
| `neon_cyberpunk` | Sombre, avec du rose et du cyan électriques |
| `warm_beige` | Tons sépia d’autrefois |
| `pastel_dream` | Pastels doux et sourds |
| `japanese_ink` | Lavis d’encre minimaliste |
| `sage_ink` | Sauge et encre atténuées |
| `gallery_mono` | Monochrome de galerie d’art |
| `emerald` | Vert foncé luxuriant |
| `forest` | Verts profonds et sauge |
| `ocean` | Bleus et turquoises pour les villes côtières |
| `terracotta` | Chaleur méditerranéenne |
| `warm_terracotta_cream` | Terracotta sur fond crème |
| `sunset` | Orangés et roses chauds |
| `autumn` | Orangés brûlés et rouges |
| `copper_patina` | Cuivre oxydé |
| `monochrome_blue` | Une seule famille de bleus |
| `midnight_blue_contrast` | Bleu minuit, contraste plus élevé |
| `contrast_zones` | Densité urbaine à fort contraste |
| `gradient_roads` | Dégradé doux sur les routes |

**Créez le vôtre.** Déposez un fichier JSON dans `themes/` :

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

Pour le rendu 3D, ajoutez au besoin `ground`, `forest`, `tree`, `building_3d`, `frame`, `skirt`, `bridge`.

## Référence de la ligne de commande

Les affiches sont enregistrées dans `posters/` sous la forme `{ville}_{thème}_{AAAAMMJJ_HHMMSS}.png`.

| Option | Court | Description | Défaut |
|---|---|---|---|
| `--city` | `-c` | Nom de la ville (sert au géocodage). **Obligatoire** | |
| `--country` | `-C` | Nom du pays (sert au géocodage). **Obligatoire** | |
| `--latitude` | `-lat` | Remplace la latitude du centre (à utiliser avec `--longitude`) | |
| `--longitude` | `-long` | Remplace la longitude du centre (à utiliser avec `--latitude`) | |
| `--country-label` | | Remplace le texte du pays sur l’affiche | |
| `--theme` | `-t` | Nom du thème | terracotta |
| `--distance` | `-d` | Rayon de la carte en mètres | 18000 (1500 avec `--3d`) |
| `--list-themes` | | Liste tous les thèmes | |
| `--all-themes` | | Produit une affiche pour chaque thème | |
| `--width` | `-W` | Largeur en pouces | 12 (max. 20) |
| `--height` | `-H` | Hauteur en pouces | 16 (max. 20) |
| `--output-name` | `-o` | Nom du fichier à enregistrer dans `posters/` | ville, thème et date |
| `--display-city` | `-dc` | Nom affiché pour la ville (p. ex. « 東京 ») | |
| `--display-country` | `-dC` | Nom affiché pour le pays | |
| `--font-family` | | Famille Google Fonts (p. ex. « Noto Sans JP ») | |

`--output-name` attend un nom de fichier, pas un chemin. L’extension est ajoutée (`-o my_poster` et `-o my_poster.png` enregistrent tous deux
`posters/my_poster.png`), `--all-themes` ajoute `_<thème>` au nom, et les fichiers existants ne sont jamais écrasés. Avec `--3d`,
tous les fichiers de sortie partagent le même nom; le studio ne liste que les cartes portant le nom par défaut, alors gardez-le pour les ouvrir dans le studio.

## Modèles de villes en 3D (`--3d`)

Vrai relief, bâtiments extrudés avec toits en pente, ponts, eau, parcs, forêts et arbres, sur un socle comme une
maquette de ville. Les mêmes thèmes, polices et typographie s’appliquent.

```bash
# Affiche rendue + visionneuse interactive (sorties par défaut)
python create_map_poster.py -c "Val-d'Or" -C "Canada" -t terracotta --3d

# Tout : affiche, visionneuse interactive, GLB en couleur (Blender/Quick Look), STL prêt pour l'impression
python create_map_poster.py -c "Paris" -C "France" -t noir --3d -d 2000 --3d-outputs poster,html,glb,stl
```

| Option | Description | Défaut |
|---|---|---|
| `--3d` | Construit un modèle 3D plutôt qu’une affiche plate | |
| `--3d-outputs` | Une ou plusieurs valeurs parmi `poster` (image), `html` (visionneuse interactive), `glb` (modèle en couleur), `stl` (impression 3D) | `poster,html` |
| `--azimuth` | Cap de la caméra en degrés (180 = regarde vers le nord depuis le sud) | 225 |
| `--elevation` | Angle de la caméra au-dessus de l’horizon, en degrés | 45 |
| `--exaggeration` | Exagération verticale du relief | 1.5 |
| `--building-exaggeration` | Exagération verticale des bâtiments et des arbres | comme `--exaggeration` |
| `--zoom` | Recadre le modèle dans l’affiche rendue | 1 |
| `--tiles` | Construit une grille tuiles x tuiles pour une zone détaillée plus grande (1 à 7) | 1 |
| `--print-size` | Largeur du modèle STL en millimètres | 200 |
| `--no-trees`, `--no-terrain`, `--no-buildings`, `--no-railways` | Omet une couche | |
| `--no-overture` | OpenStreetMap seulement | |

Un modèle 3D couvre beaucoup moins de terrain qu’une affiche plate : utilisez `-d 1000` à `2500` (le modèle est un carré de `2 x d` mètres).
Les fichiers sont enregistrés à côté des affiches sous la forme `{ville}_{thème}_3d_{horodatage}.{png,html,glb,stl}`. La visionneuse
`.html` interactive a besoin d’un accès à Internet (elle charge three.js depuis un CDN).

### Zones plus grandes (`--tiles`)

`--tiles 3 -d 700` construit une grille de 3 x 3 tuiles de 1,4 km (une zone de 4,2 km) qui reste détaillée; `-d` est alors la demi-largeur
d’*une* tuile. Les données et l’élévation sont téléchargées une seule fois pour toute la zone, donc les joints des tuiles s’alignent. La visionneuse reste fluide sur les grands modèles :

| Technique | Ce qu’elle fait |
|---|---|
| Niveaux de détail | Chaque tuile est construite en trois niveaux (complet, moyen sans toits en pente ni petits bâtiments, lointain avec relief grossier et routes principales seulement); la visionneuse change selon la distance |
| Imposteurs en panneaux | À distance moyenne, les arbres deviennent des cartes orientées vers la caméra, instanciées sur le GPU (2 triangles au lieu de 6 à 12) |
| Chargement différé | Chaque tuile et chaque niveau ne sont décompressés et envoyés au GPU qu’au besoin, les plus proches d’abord; les tuiles cachées ne sont jamais chargées |
| Brouillard et distance de rendu | Un brouillard de distance et un curseur de distance de vue retirent les tuiles trop loin pour compter |
| Brouillard de guerre | Facultatif : seules les tuiles proches des zones explorées sont affichées |
| Qualité adaptative | Les ombres suivent la caméra; la résolution de rendu baisse puis remonte selon la fréquence d’images |

Prévoyez des fichiers plus gros (environ 5 Mo par tuile) et une image d’affiche plus lente (environ 45 s pour 3 x 3). Jusqu’à 7 x 7 est accepté;
Overpass peut refuser de très grandes requêtes OpenStreetMap, auquel cas Overture Maps comble les trous.

### Météo dans la visionneuse

La pluie et la neige ont chacune un curseur d’intensité, en plus d’un curseur de vent. Les deux sont des systèmes de particules GPU : la position
de chaque particule est calculée dans le nuanceur à partir d’une variable de temps, donc le processeur ne fait rien à chaque image, et le réglage de qualité ainsi que
le régulateur adaptatif de fréquence d’images les éclaircissent automatiquement. La neige se dépose sur les toits, le sol et les arbres en proportion de son intensité.
La **vue réaliste** règle le soleil, le ciel et la saison selon l’emplacement du modèle et la date actuelle, allume les fenêtres et
les rues la nuit et fait circuler des voitures sur les routes.

### Sources de données

Toutes gratuites, sans clé d’API. Une source qui échoue est ignorée et les autres continuent.

| Source | Utilisée pour |
|---|---|
| OpenStreetMap (via OSMnx) | Bâtiments avec `height`, `building:levels`, `roof:shape` et `building:part`, rues, ponts, eau, parcs, forêts, arbres, voies ferrées |
| [Overture Maps](https://overturemaps.org) (facultatif : `pip install pyarrow`) | Empreintes de bâtiments supplémentaires (Microsoft, Google ML) et hauteurs, eau, couverture du sol, et réseau routier complet quand OpenStreetMap est injoignable |
| AWS Terrain Tiles | Élévation : un mélange mondial de SRTM, CDEM de RNCan, 3DEP de l’USGS, EU-DEM et d’autres |

Les bâtiments sans hauteur cartographiée en reçoivent une estimée d’après leur type et leur empreinte.

## Publier la carte 3D

La carte publique à [villevd.ca/carte](https://villevd.ca/carte) est un paquet statique servi par un Worker Cloudflare. Nommez
explicitement la carte à publier (le `.db` le plus récent de `posters/` n’est pas toujours le bon) :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\publish-carte.ps1 -Map "<posters\...db>" -Yes
```

Détails de l’installation et du déploiement : [docs/deploy-carte.md](docs/deploy-carte.md). Intégration à la borne : [docs/kiosk-api.md](docs/kiosk-api.md).

## Vérifications

```powershell
.venv\Scripts\python.exe -m pytest -q
```

## Structure du projet

```text
maptoposter/
├── create_map_poster.py    # Ligne de commande des affiches
├── poster/                 # Rendu 2D : données OSM, thèmes, cache, CLI
├── map3d/                  # Moteur 3D, visionneuse, export GLB/STL/HTML, studio local (gui)
├── themes/                 # Fichiers JSON des thèmes
├── fonts/                  # Roboto + Google Fonts en cache
├── docs/                   # Guides et captures d'écran
├── worker/, wrangler.toml  # Worker Cloudflare pour villevd.ca/carte
├── launch.bat              # Produire une affiche
├── launch_gui.bat          # Ouvrir le studio 3D
└── posters/                # Fichiers produits (non suivis)
```

Plus de détails sur l’organisation du code : [docs/code-layout.md](docs/code-layout.md).

## Guide du bidouilleur

Aide-mémoire pour quiconque veut étendre le script.

### Contributeurs

- Les corrections de bogues sont les bienvenues.
- Si vous modifiez une affiche, comparez l’avant et l’après.
- Avant une grosse fonctionnalité, ouvrez un ticket pour demander si elle sera acceptée.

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

### Fonctions clés

| Fonction | Rôle | À modifier quand… |
|---|---|---|
| `get_coordinates()` | Ville vers lat/lon via Nominatim | Changement de fournisseur de géocodage |
| `create_poster()` | Chaîne principale de rendu | Ajout de nouvelles couches de carte |
| `get_edge_colors_by_type()` | Couleur des routes selon l’étiquette OSM highway | Changement du style des routes |
| `get_edge_widths_by_type()` | Largeur des routes selon l’importance | Ajustement de l’épaisseur des traits |
| `create_gradient_fade()` | Fondu en haut et en bas | Modification du dégradé superposé |
| `load_theme()` | Thème JSON vers dict | Ajout de nouvelles propriétés de thème |
| `is_latin_script()` | Détecte l’alphabet pour la typographie | Prise en charge de nouveaux alphabets |
| `load_fonts()` | Charge les polices personnalisées ou par défaut | Changement du chargement des polices |

### Couches de rendu (ordre z)

```text
z=11  Étiquettes (ville, pays, coordonnées)
z=10  Fondus de dégradé (haut et bas)
z=3   Routes (via ox.plot_graph)
z=2   Parcs
z=1   Eau
z=0   Couleur de fond
```

### Hiérarchie des routes

```text
motorway, motorway_link     La plus épaisse (1.2), la plus foncée
trunk, primary              Épaisse (1.0)
secondary                   Moyenne (0.8)
tertiary                    Mince (0.6)
residential, living_street  La plus mince (0.4), la plus pâle
```

### Typographie

Le texte latin (plus de 80 % de lettres latines) reçoit un espacement des lettres pour l’effet « P  A  R  I  S »; les autres alphabets gardent leur
espacement naturel (« 東京 »). Tout le texte utilise `transform=ax.transAxes` :

```text
y=0.14  Nom de la ville    y=0.10  Nom du pays
y=0.125 Ligne décorative   y=0.07  Coordonnées     y=0.02  Attribution
```

### Ajouter une couche de carte ou une propriété de thème

```python
# Dans create_poster(), après la récupération des parcs :
try:
    railways = ox.features_from_point(point, tags={'railway': 'rail'}, dist=dist)
except Exception:
    railways = None

# Puis tracer avant les routes :
if railways is not None and not railways.empty:
    railways = railways.to_crs(g_proj.graph["crs"])
    railways.plot(ax=ax, color=THEME['railway'], linewidth=0.5, zorder=2.5)
```

Pour une nouvelle propriété de thème : ajoutez `"railway": "#FF0000"` au JSON du thème, utilisez `THEME['railway']`, et ajoutez une valeur de repli dans `load_theme()`.

### Conseils de performance

- Un `dist` élevé (plus de 20 km) veut dire des téléchargements lents et beaucoup de mémoire.
- Gardez les coordonnées en cache local pour éviter les limites de débit de Nominatim.
- `network_type='drive'` est plus rapide que `'all'`.
- Faites passer `dpi` de 300 à 150 pour des aperçus rapides.

## Crédits

Données cartographiques © contributeurs d’[OpenStreetMap](https://www.openstreetmap.org/copyright), [Overture Maps Foundation](https://overturemaps.org),
élévation d’AWS Terrain Tiles. Générateur d’affiches original par [Ankur Gupta](https://github.com/originalankur/maptoposter).
Voir [LICENSE](LICENSE).
