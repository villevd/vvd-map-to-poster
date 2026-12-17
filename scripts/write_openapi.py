"""
Write ``openapi.json`` at the repository root from the kiosk API's route table (``map3d.api.build_openapi``).

    python scripts/write_openapi.py

The running API serves the same document at /api/v1/openapi.json. The committed copy lets tools read the
contract without starting the server; ``test/test_openapi_file.py`` fails when it is out of date.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from map3d import api  # noqa: E402

OUT = ROOT / "openapi.json"


def render() -> str:
    return json.dumps(api.build_openapi(), indent=2, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    OUT.write_text(render(), encoding="utf-8", newline="\n")
    print(f"Wrote {OUT}")
