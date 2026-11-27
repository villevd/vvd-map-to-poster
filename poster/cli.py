import argparse
import sys
from datetime import datetime

def print_examples():
    """
    Print examples of how to use the command line.
    """
    print("Examples:")
    print("  maptoposter --city=London --country=UK")
    print("  maptoposter --city=Paris --country=FR --theme=modern")
    print("  maptoposter --city=Tokyo --country=JP --theme=traditional --no-labels")


def list_themes():
    """
    List all available themes.
    """
    available_themes = get_available_themes()
    if not available_themes:
        print("No themes found in 'themes/' directory.")
        return
    print("Available themes:")
    for theme in sorted(available_themes):
        print(f"  {theme}")

def get_available_themes():
    """
    Get a list of available themes from the 'themes/' directory.
    """
    import os
    themes_dir = "themes/"
    if not os.path.exists(themes_dir):
        return []
    theme_files = [f for f in os.listdir(themes_dir) if f.endswith(".json")]
    return [f.replace(".json", "") for f in theme_files]

def load_fonts(font_family):
    """
    Load custom fonts from a specified font family.
    """
    import matplotlib
    try:
        matplotlib.font_manager.findfont(matplotlib.font_manager.FontProperties(family=font_family))
        return True
    except Exception as e:
        print(f"⚠ Failed to load '{font_family}', falling back to Roboto")
        return False

def create_map_poster(args):
    """
    Create a map poster based on the provided arguments.
    """
    # Default output name format
    default_output_name = f"{args.city}_{args.theme}_{datetime.now().strftime('%Y%m%d')}.png"
    
    # Use custom output name if specified, otherwise use default
    output_name = args.output_name if args.output_name else default_output_name
    
    print(f"Generating poster for {args.city}, {args.country} with theme '{args.theme}'")
    print(f"Output file: {output_name}")
    
    # Generate the poster (placeholder)
    return output_name

def main():
    """
    Main function to parse arguments and generate a map poster.
    """
    parser = argparse.ArgumentParser(description="City Map Poster Generator")
    parser.add_argument(
        "--city",
        required=True,
        help="Name of the city (e.g., London, Paris)",
    )
    parser.add_argument(
        "--country",
        required=True,
        help="Country code or name (e.g., UK, FR)",
    )
    parser.add_argument(
        "--theme",
        default="modern",
        choices=["modern", "traditional", "minimalist", "vintage"],
        help="Theme for the poster (default: modern)",
    )
    parser.add_argument(
        "--width",
        type=float,
        default=10.0,
        help="Width of the poster in inches (default: 10.0)",
    )
    parser.add_argument(
        "--height",
        type=float,
        default=8.0,
        help="Height of the poster in inches (default: 8.0)",
    )
    parser.add_argument(
        "--distance",
        type=float,
        default=500.0,
        help="Distance from city center to edge in meters (default: 500.0)",
    )
    parser.add_argument(
        "--font-family",
        default="Roboto",
        help="Font family to use for text labels (default: Roboto)",
    )
    parser.add_argument(
        "--list-themes",
        action="store_true",
        help="List all available themes and exit",
    )
    parser.add_argument(
        "--all-themes",
        action="store_true",
        help="Generate posters for all available themes",
    )
    parser.add_argument(
        "--no-labels",
        dest="labels",
        action="store_false",
        help="Disable the city/country title text (useful for tiled/panorama panels)",
    )
    parser.add_argument(
        "--no-gradient",
        dest="gradient",
        action="store_false",
        help="Disable the top/bottom vignette fade (useful for tiled/panorama panels, where each panel's fade would otherwise double up at the seams)",
    )
    parser.add_argument(
        "--3d",
        dest="three_d",
        action="store_true",
        help="Build a 3D city model (terrain, extruded buildings, trees, bridges) instead of a flat poster",
    )
    parser.add_argument(
        "--3d-outputs",
        dest="outputs",
        type=str,
        default="poster,db",
        help="With --3d: comma-separated outputs from poster (rendered image), db (baked map: the viewer data and the exports in one file, opened by the GUI), html (standalone interactive page), glb (colored 5D model), stl (3D-printing geometry). Default: poster,db",
    )
    parser.add_argument(
        "--azimuth",
        type=float,
        default=225.0,
        help="With --3d: compass bearing of the camera in degrees; 180 looks north from the south (default: 225)",
    )
    parser.add_argument(
        "--elevation",
        type=float,
        default=45.0,
        help="With --3d: camera height angle in degrees, 90 is straight down (default: 45)",
    )
    parser.add_argument(
        "--exaggeration",
        type=float,
        default=1.5,
        help="With --3d: vertical exaggeration of the terrain (default: 1.5)",
    )
    parser.add_argument(
        "--building-exaggeration",
        type=float,
        default=None,
        help="With --3d: vertical exaggeration of buildings and trees (default: same as --exaggeration)",
    )
    parser.add_argument(
        "--zoom",
        type=float,
        default=1.0,
        help="With --3d: >1 crops in on the model in the rendered poster (default: 1)",
    )
    parser.add_argument(
        "--print-size",
        dest="print_size",
        type=float,
        default=200.0,
        help="With --3d and the stl output: width of the printed model in millimetres (default: 200)",
    )
    parser.add_argument(
        "--tiles",
        type=int,
        default=1,
        help="With --3d: build a TILES x TILES grid, each tile --distance metres from centre to edge, so a larger area stays detailed. The viewer loads tiles on demand and simplifies distant ones (default: 1)",
    )
    parser.add_argument(
        "--no-trees",
        dest="trees",
        action="store_false",
        help="With --3d: leave out trees",
    )
    parser.add_argument(
        "--no-traffic",
        dest="traffic",
        action="store_false",
        help="With --3d: leave out the animated cars that stop at traffic signals and stop signs",
    )
    parser.add_argument(
        "--no-terrain",
        dest="terrain",
        action="store_false",
        help="With --3d: flat ground instead of real elevation",
    )
    parser.add_argument(
        "--no-overture",
        dest="overture",
        action="store_false",
        help="With --3d: use OpenStreetMap only, skip Overture Maps footprints/heights/land cover",
    )
    parser.add_argument(
        "--no-underground",
        dest="underground",
        action="store_false",
        help="With --3d: skip the geology, mines, drill holes and mining claims shown in the underground cutaway",
    )
    parser.add_argument(
        "--output-name",
        type=str,
        default=None,
        help="Custom output filename for generated poster (default: city_name_theme_date)",
    )
    
    parser.set_defaults(railways=True, buildings=True, labels=True, gradient=True, trees=True, terrain=True, overture=True, traffic=True, underground=True)

    args = parser.parse_args()

    # If no arguments provided, show examples
    if len(sys.argv) == 1:
        print_examples()
        sys.exit(0)

    # List themes if requested
    if args.list_themes:
        list_themes()
        sys.exit(0)

    # Validate required arguments
    if not args.city or not args.country:
        print("Error: --city and --country are required.")
        print_examples()
        sys.exit(1)

    # Enforce maximum dimensions
    if args.width > 20:
        print(f"⚠ Width {args.width} exceeds the maximum allowed limit of 20. It's enforced as max limit 20.")
        args.width = 20.0
    if args.height > 20:
        print(f"⚠ Height {args.height} exceeds the maximum allowed limit of 20. It's enforced as max limit 20.")
        args.height = 20.0

    outputs_3d = [o.strip().lower() for o in args.outputs.split(",") if o.strip()]
    if args.three_d:
        unknown = [o for o in outputs_3d if o not in THREE_D_OUTPUTS]
        if unknown or not outputs_3d:
            print(f"Error: unknown --3d-outputs {unknown or args.outputs!r}. Choose from: {', '.join(THREE_D_OUTPUTS)}")
            sys.exit(1)
        if not 5 <= args.elevation <= 90:
            print("Error: --elevation must be between 5 and 90 degrees.")
            sys.exit(1)
        if not 0.1 <= args.exaggeration <= 8:
            print("Error: --exaggeration must be between 0.1 and 8.")
            sys.exit(1)
        if args.building_exaggeration is not None and not 0.1 <= args.building_exaggeration <= 8:
            print("Error: --building-exaggeration must be between 0.1 and 8.")
            sys.exit(1)
        if args.zoom <= 0:
            print("Error: --zoom must be positive.")
            sys.exit(1)
        if not 1 <= args.tiles <= 7:
            print("Error: --tiles must be between 1 and 7.")
            sys.exit(1)
    if args.distance is None:
        args.distance = DEFAULT_DISTANCE_3D if args.three_d else DEFAULT_DISTANCE_2D
    if args.three_d and args.tiles > 3:
        print(f"⚠ {args.tiles} x {args.tiles} tiles is a very large model ({args.tiles * args.distance * 2 / 1000:.0f} km across): expect long builds and big files; the poster image is the slowest part, so consider --3d-outputs html.")
    if args.three_d and args.distance > 4000:
        print(f"⚠ A {args.distance} m radius is large for a 3D model: expect heavy downloads, slow builds and hundreds of thousands of buildings. {DEFAULT_DISTANCE_3D}-2500 m works best.")

    available_themes = get_available_themes()
    if not available_themes:
        print("No themes found in 'themes/' directory.")
        sys.exit(1)

    if args.all_themes:
        themes_to_generate = available_themes
    else:
        if args.theme not in available_themes:
            print(f"Error: Theme '{args.theme}' not found.")
            print(f"Available themes: {', '.join(available_themes)}")
            sys.exit(1)
        themes_to_generate = [args.theme]

    print("=" * 50)
    print("City Map Poster Generator")
    print("=" * 50)

    # Load custom fonts if specified
    custom_fonts = None
    if args.font_family:
        custom_fonts = load_fonts(args.font_family)
        if not custom_fonts:
            print(f"⚠ Failed to load '{args.font_family}', falling back to Roboto")

    # Create the poster
    create_map_poster(args)

if __name__ == "__main__":
    main()