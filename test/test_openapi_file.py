"""The committed openapi.json must match what the API generates from its routes."""

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import write_openapi  # noqa: E402


class OpenApiFile(unittest.TestCase):
    def test_committed_file_is_current(self):
        committed = json.loads((ROOT / "openapi.json").read_text(encoding="utf-8"))
        self.assertEqual(committed, json.loads(write_openapi.render()),
                         "openapi.json is stale: run python scripts/write_openapi.py")


if __name__ == "__main__":
    unittest.main()
