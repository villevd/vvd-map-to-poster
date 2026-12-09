import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


class PosterPackageTests(unittest.TestCase):
    def test_3d_code_fingerprint_reads_map3d_sources(self):
        from poster.build3d import _map3d_stamp
        stamp = _map3d_stamp()
        self.assertEqual(len(stamp), 10)
        self.assertNotEqual(stamp, "0" * 10)

    def test_old_entry_point_names_still_exported(self):
        import create_map_poster as cmp
        for name in ("build_scene_3d", "load_theme", "get_coordinates", "_cache_digest", "CACHE_DIR_PATH"):
            self.assertTrue(hasattr(cmp, name), name)

    def test_custom_output_name_drops_the_written_extension(self):
        from poster.themes import custom_output_stem
        self.assertEqual(custom_output_stem("gift", ["png"]), "gift")
        self.assertEqual(custom_output_stem(" Gift.PNG ", ["png"]), "Gift")
        self.assertEqual(custom_output_stem("val-d'or v1.2", ["png"]), "val-d'or v1.2")
        self.assertEqual(custom_output_stem("model.db", ["png", "db"]), "model")

    def test_custom_output_name_rejects_paths_and_wrong_extensions(self):
        from poster.themes import custom_output_stem
        for name in ("", "  ", ".png", "..", "a/b", "..\\b", "c:x", "what?", "end.", "gift.pdf", "gift.db"):
            with self.assertRaises(ValueError, msg=name):
                custom_output_stem(name, ["png"])

    def test_output_file_name(self):
        from poster.settings import POSTERS_DIR
        from poster.themes import generate_output_filename
        custom = generate_output_filename("Paris", "noir", "PNG", "gift")
        self.assertEqual(custom, os.path.join(POSTERS_DIR, "gift.png"))
        default = Path(generate_output_filename("New York", "noir", "png")).name
        self.assertRegex(default, r"^new_york_noir_\d{8}_\d{6}\.png$")

    def test_ratio_and_dpi_give_pixel_dimensions(self):
        from poster.sizing import resolve_size
        for ratio, dpi, pixels in (
            ("16:9", 300, (5760, 3240)), ("4:3", 300, (5760, 4320)), ("3:2", 300, (5760, 3840)),
            ("21:9", 300, (5760, 2469)), ("A4", None, (2480, 3508)), ("letter", 300, (2550, 3300)),
            ("square", 100, (1920, 1920)), ("9:16", 100, (1080, 1920)), ("2.5:1", 100, (1920, 768)),
        ):
            self.assertEqual(resolve_size(ratio=ratio, dpi=dpi).pixels, pixels, ratio)
        self.assertEqual(resolve_size(width=6, height=4, dpi=150).pixels, (900, 600))

    def test_size_overrides_the_other_dimensions(self):
        from poster.sizing import MAX_INCHES, resolve_size
        self.assertEqual(resolve_size(5, 5, "a4", 150, "3840x2160").pixels, (3840, 2160))
        large = resolve_size(size="12000x6000")
        self.assertEqual((large.pixels, large.dpi), ((12000, 6000), 12000 / MAX_INCHES))

    def test_without_size_options_the_default_poster_is_unchanged(self):
        from poster.sizing import resolve_size
        self.assertEqual(resolve_size(), (12, 16, None, None))
        self.assertEqual(resolve_size(width=8), (8, 16, None, None))

    def test_invalid_size_options_are_rejected(self):
        from poster.sizing import resolve_size
        for options in ({"ratio": "wide"}, {"ratio": "16:0"}, {"ratio": "-1:2"}, {"ratio": ""}, {"size": "100"},
                        {"size": "0x100"}, {"size": "70000x10"}, {"dpi": 0}, {"ratio": "16:9", "dpi": 9999},
                        {"ratio": "16:9", "width": 10}):
            with self.assertRaises(ValueError, msg=options):
                resolve_size(**options)

    def test_saved_poster_has_the_exact_pixel_size(self):
        import tempfile
        from unittest import mock

        import matplotlib.pyplot as plt
        import networkx as nx
        from poster import cli, render2d

        graph = nx.MultiDiGraph(crs="epsg:4326")
        for i, (x, y) in enumerate(((-77.9, 48.0), (-77.7, 48.0), (-77.7, 48.2), (-77.9, 48.2))):
            graph.add_node(i, x=x, y=y)
        for i in range(4):
            graph.add_edge(i, (i + 1) % 4, highway="primary", length=1000)
        with tempfile.TemporaryDirectory() as tmp:
            for flags, pixels in ((["--ratio", "a4", "--dpi", "70"], (579, 819)), (["--size", "641x359"], (641, 359))):
                out = os.path.join(tmp, "poster.png")
                argv = ["x", "-c", "Test", "-C", "Test", "-lat", "48.1", "-long=-77.8", "-d", "8000", *flags]
                with mock.patch.object(sys, "argv", argv), \
                        mock.patch.object(render2d, "fetch_graph", return_value=graph), \
                        mock.patch.object(render2d, "fetch_features", return_value=None), \
                        mock.patch.object(cli, "generate_output_filename", return_value=out):
                    cli.main()
                height, width = plt.imread(out).shape[:2]
                self.assertEqual((width, height), pixels)


if __name__ == "__main__":
    unittest.main()
