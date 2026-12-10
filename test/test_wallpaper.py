"""Offline tests for the wallpaper maker's geometry and render command (no Windows calls, no network)."""

import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from wallpaper import layout, render, server  # noqa: E402
from wallpaper.layout import Monitor  # noqa: E402

# Three screens on top (one 352 px lower), one below and shifted: the real layout this tool was written for.
SCREENS = [
    Monitor(-2560, 0, 2560, 1440),
    Monitor(0, 0, 2560, 1440, primary=True),
    Monitor(2560, 352, 1920, 1080),
    Monitor(237, 1440, 1920, 1080),
]


class LayoutTests(unittest.TestCase):
    def test_virtual_rect_covers_every_screen(self):
        self.assertEqual(layout.virtual_rect(SCREENS), (-2560, 0, 7040, 2520))

    def test_relative_rects_start_at_image_corner(self):
        rects = layout.relative_rects(SCREENS)
        self.assertEqual(rects[0], (0, 0, 2560, 1440))
        self.assertEqual(rects[1], (2560, 0, 2560, 1440))
        self.assertEqual(rects[3], (2797, 1440, 1920, 1080))

    def test_render_size_keeps_aspect_and_cap(self):
        w_in, h_in = layout.render_inches(7040, 2520)
        self.assertEqual(w_in, 20.0)
        self.assertAlmostEqual(w_in / h_in, 7040 / 2520, places=2)
        w_in, h_in = layout.render_inches(1080, 1920)
        self.assertEqual(h_in, 20.0)
        self.assertLess(w_in, 20.0)

    def test_upscale_factor(self):
        self.assertAlmostEqual(layout.upscale_factor(7040, 2520), 7040 / 6000)
        self.assertLess(layout.upscale_factor(1920, 1080), 1)

    def test_cache_key_changes_with_any_setting(self):
        self.assertEqual(layout.cache_key(["a", 1]), layout.cache_key(["a", 1]))
        self.assertNotEqual(layout.cache_key(["a", 1]), layout.cache_key(["a", 2]))

    def test_no_monitors_is_an_error(self):
        with self.assertRaises(ValueError):
            layout.virtual_rect([])


class NamingTests(unittest.TestCase):
    def test_resolution_names(self):
        names = {(1280, 720): "HD", (1920, 1080): "Full HD", (2560, 1440): "QHD", (3840, 2160): "4K UHD",
                 (1080, 1920): "Full HD", (800, 600): "SD"}
        for size, name in names.items():
            self.assertEqual(server.resolution_label(*size), name)

    def test_fetch_distance_is_a_stable_whole_number_that_covers_the_zoom(self):
        d = layout.fetch_distance(7040, 2520)
        self.assertIsInstance(d, int)
        self.assertEqual(d % layout.FETCH_STEP_M, 0)
        self.assertGreaterEqual(d, layout.MAX_KM * 1000 * 7040 / 2520 / 4)
        # a tiny aspect change must not change the number, or the download cache would never be hit
        self.assertEqual(d, layout.fetch_distance(7041, 2520))
        self.assertLess(layout.fetch_distance(7040, 2520, 12), d)


class PanTests(unittest.TestCase):
    def test_no_room_to_pan_at_the_widest_zoom_and_room_when_zoomed_in(self):
        lx, ly = layout.pan_limits(layout.MAX_KM, 7040, 2520)
        self.assertLess(lx, 600)   # only the rounding of the download radius is left
        lx12, ly12 = layout.pan_limits(12, 7040, 2520)
        self.assertGreater(lx12, 6000)
        self.assertGreater(ly12, lx12)   # the map is wide, so there is more room up and down than sideways

    def test_clamp_pan_keeps_the_view_inside_the_download(self):
        dx, dy = layout.clamp_pan(10 ** 7, -10 ** 7, 12, 7040, 2520)
        lx, ly = layout.pan_limits(12, 7040, 2520)
        self.assertEqual((dx, dy), (round(lx), -round(ly)))
        self.assertEqual(layout.clamp_pan(100.4, -50.6, 12, 7040, 2520), (100, -51))


class CommandTests(unittest.TestCase):
    def settings(self, **over):
        base = dict(city="Val-d'Or", country="Canada", lat="48.1", lon="-77.7", theme="terracotta",
                    distance_m=12000, labels=False, width=7040, height=2520)
        base.update(over)
        return render.Settings(**base)

    def test_command_sizes_the_poster_for_the_desktop(self):
        cmd = render.command(self.settings(), "x")
        self.assertEqual(cmd[cmd.index("-W") + 1], "20.0")
        self.assertIn("--no-labels", cmd)
        self.assertEqual(cmd[cmd.index("-lat") + 1], "48.1")

    def test_blank_coordinates_search_the_city_and_labels_can_stay(self):
        cmd = render.command(self.settings(lat="", lon="", labels=True), "x")
        self.assertNotIn("-lat", cmd)
        self.assertNotIn("--no-labels", cmd)

    def test_every_zoom_downloads_the_same_area(self):
        a = render.command(self.settings(distance_m=6000), "x")
        b = render.command(self.settings(distance_m=20000), "x")
        self.assertEqual(a[a.index("--fetch-distance") + 1], b[b.index("--fetch-distance") + 1])

    def test_offset_is_passed_and_changes_the_output_name(self):
        cmd = render.command(self.settings(dx=1500, dy=-800), "x")
        self.assertEqual(cmd[cmd.index("--view-offset") + 1:cmd.index("--view-offset") + 3], ["1500", "-800"])
        self.assertNotIn("--view-offset", render.command(self.settings(), "x"))
        self.assertNotEqual(self.settings().output(), self.settings(dx=1500).output())

    def test_fallback_download_still_covers_an_offset_view(self):
        a = render.command(self.settings(), "x", wide=False)
        b = render.command(self.settings(dx=3000), "x", wide=False)
        self.assertGreater(int(b[b.index("--fetch-distance") + 1]), int(a[a.index("--fetch-distance") + 1]))

    def test_no_buildings_download_for_wallpapers(self):
        self.assertIn("--no-buildings", render.command(self.settings(), "x"))

    def test_output_name_depends_on_settings(self):
        self.assertNotEqual(self.settings().output(), self.settings(theme="noir").output())


if __name__ == "__main__":
    unittest.main()
