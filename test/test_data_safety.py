"""A failed write keeps the previous file; rebuilding the aircraft library never deletes files it did not make."""

import tempfile
import unittest
from pathlib import Path

from map3d.aircraft import library
from poster.atomic import atomic_path, write_text


class Atomic(unittest.TestCase):
    def test_failed_write_keeps_previous_file_and_leaves_no_temp(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "wallpaper.json"
            write_text(f, "original")
            with self.assertRaises(RuntimeError):
                with atomic_path(f) as tmp:
                    tmp.write_text("half")
                    raise RuntimeError("disk full")
            self.assertEqual(f.read_text(), "original")
            self.assertEqual([p.name for p in Path(d).iterdir()], ["wallpaper.json"])


class AircraftLibrary(unittest.TestCase):
    def test_rebuild_removes_only_its_own_stale_models(self):
        with tempfile.TemporaryDirectory() as d:
            out = Path(d)
            (out / "mine.glb").write_bytes(b"user model")
            (out / "old.glb").write_bytes(b"stale")
            (out / "catalog.json").write_text('{"entries": [{"file": "old.glb"}]}')
            library.build_library(out, log=lambda *_: None)
            self.assertTrue((out / "mine.glb").exists())
            self.assertFalse((out / "old.glb").exists())


if __name__ == "__main__":
    unittest.main()
