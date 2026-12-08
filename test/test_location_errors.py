import contextlib
import io
import logging
import sys
import unittest
from pathlib import Path
from unittest import mock

from geopy.exc import GeocoderUnavailable

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from poster import cli, osm  # noqa: E402


class LocationErrorTests(unittest.TestCase):
    def setUp(self):
        logger = logging.getLogger("poster")
        self.addCleanup(logger.setLevel, logger.level)

    def run_cli(self, *extra, geocode=None, graph=None):
        """Run the CLI offline for 'Pariss, France'; returns (exit code, stdout + stderr)."""
        out = io.StringIO()
        argv = ["create_map_poster.py", "-c", "Pariss", "-C", "France", *extra]
        with mock.patch.object(sys, "argv", argv), \
                mock.patch.object(osm, "cache_get", return_value=None), \
                mock.patch.object(osm, "cache_set"), \
                mock.patch.object(osm.time, "sleep"), \
                mock.patch.object(osm.Nominatim, "geocode", return_value=None, side_effect=geocode), \
                mock.patch.object(osm.ox, "graph_from_point", side_effect=graph), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(out), \
                self.assertRaises(SystemExit) as stop:
            cli.main()
        return stop.exception.code, out.getvalue()

    def test_unknown_place(self):
        code, text = self.run_cli()
        self.assertEqual(code, 1)
        self.assertIn("❌ Could not locate 'Pariss, France'. Please check the spelling", text)
        self.assertNotIn("Traceback", text)

    def test_geocoder_failure_shows_details_only_with_debug(self):
        failure = GeocoderUnavailable("socket detail 123")
        code, text = self.run_cli(geocode=failure)
        self.assertEqual(code, 1)
        self.assertIn("❌ Could not locate 'Pariss, France'", text)
        self.assertNotIn("socket detail 123", text)
        code, text = self.run_cli("--debug", geocode=failure)
        self.assertEqual(code, 1)
        self.assertIn("socket detail 123", text)

    def test_street_download_failure_shows_details_only_with_debug(self):
        coords = ("--latitude", "48.85", "--longitude", "2.35")
        failure = ConnectionError("overpass detail 456")
        code, text = self.run_cli(*coords, graph=failure)
        self.assertEqual(code, 1)
        self.assertIn("❌ Could not download the street network for 'Pariss, France'", text)
        self.assertNotIn("overpass detail 456", text)
        self.assertNotIn("Traceback", text)
        code, text = self.run_cli(*coords, "--debug", graph=failure)
        self.assertEqual(code, 1)
        self.assertIn("overpass detail 456", text)


if __name__ == "__main__":
    unittest.main()
