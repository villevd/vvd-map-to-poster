"""
Browser smoke test: open every standard page in a real Chromium (Playwright) at desktop and phone width, fail on
JavaScript errors or failed requests, check there is no horizontal scroll, and save a screenshot of each to
``logs/smoke/`` (the /tests page shows them). Skipped when Playwright or its browser is not installed.
"""

import threading
import unittest
from pathlib import Path

from map3d import gui

try:
    from playwright.sync_api import sync_playwright
except ImportError:                                  # pragma: no cover
    sync_playwright = None

SHOTS = Path(__file__).resolve().parent.parent / "logs" / "smoke"
PAGES = [("map", "/"), ("library", "/?tab=library"), ("settings", "/settings"), ("changelog", "/changelog"),
         ("tests", "/tests"), ("brand", "/brand")]
VIEWPORTS = [("desktop", {"width": 1280, "height": 800}, "dark"), ("phone", {"width": 375, "height": 812}, "light")]


@unittest.skipIf(sync_playwright is None, "playwright is not installed")
class Smoke(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = gui.make_server(0)
        cls.port = cls.server.server_address[1]
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.pw = sync_playwright().start()
        try:
            cls.browser = cls.pw.chromium.launch()
        except Exception as e:                       # browser binary missing
            cls.pw.stop()
            cls.server.shutdown()
            raise unittest.SkipTest(f"chromium unavailable: {e}")
        SHOTS.mkdir(parents=True, exist_ok=True)
        for old in SHOTS.glob("*.png"):
            old.unlink()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def visit(self, name, path, vp_name, viewport, scheme):
        ctx = self.browser.new_context(viewport=viewport, color_scheme=scheme)
        page = ctx.new_page()
        problems = []
        page.on("pageerror", lambda e: problems.append(f"js error: {e}"))
        page.on("response", lambda r: problems.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        page.goto(f"http://127.0.0.1:{self.port}{path}", wait_until="load")
        page.wait_for_timeout(1500)
        page.screenshot(path=str(SHOTS / f"{name}-{vp_name}.png"))
        overflow = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        ctx.close()
        return problems, overflow

    def test_every_page_loads_cleanly_at_both_sizes(self):
        for name, path in PAGES:
            for vp_name, viewport, scheme in VIEWPORTS:
                with self.subTest(page=name, viewport=vp_name):
                    problems, overflow = self.visit(name, path, vp_name, viewport, scheme)
                    self.assertEqual(problems, [])
                    self.assertLessEqual(overflow, 1, "page scrolls sideways")


if __name__ == "__main__":
    unittest.main()
