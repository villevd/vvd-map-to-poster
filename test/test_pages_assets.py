"""Every standard page is routed and every script or stylesheet it loads exists."""

import re
import unittest

from map3d import pages


class StandardPages(unittest.TestCase):
    def test_every_page_has_a_route(self):
        for name in pages.PAGES:
            self.assertEqual(pages.page_name(f"/{name}"), name)

    def test_assets_exist_and_the_shell_loads_only_served_assets(self):
        for name, (path, _ctype) in pages.ASSETS.items():
            self.assertTrue(path.is_file(), name)
        shell = (pages.PAGES_DIR / "page.html").read_text(encoding="utf-8")
        for asset in re.findall(r'"/assets/([^"]+)"', shell):
            self.assertIn(asset, pages.ASSETS)


if __name__ == "__main__":
    unittest.main()
