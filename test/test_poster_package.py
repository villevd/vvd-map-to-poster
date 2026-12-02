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


if __name__ == "__main__":
    unittest.main()
