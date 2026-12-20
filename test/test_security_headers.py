"""The published map's header rules (Cloudflare static assets) and the pins the audit asked for."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent


def _rules():
    rules, current = {}, None
    for line in (ROOT / "site" / "_headers").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if not line[0].isspace():
            current = rules.setdefault(line.strip(), [])
        else:
            current.append(line.strip())
    return rules


def test_every_map_file_gets_the_baseline_headers():
    rule = " ".join(_rules()["/carte/*"])
    assert "X-Content-Type-Options: nosniff" in rule
    assert "Strict-Transport-Security: max-age=" in rule
    assert "Referrer-Policy: strict-origin-when-cross-origin" in rule
    assert "Permissions-Policy:" in rule


def test_the_map_can_still_be_embedded():
    # embed-example.html and the embed API are a feature: no rule may forbid framing.
    text = (ROOT / "site" / "_headers").read_text(encoding="utf-8").lower()
    assert "x-frame-options" not in text and "frame-ancestors" not in text


def test_requirements_and_pyproject_agree_on_every_pin():
    req = dict(re.findall(r"^([A-Za-z0-9_.-]+)==([^\s;]+)", (ROOT / "requirements.txt").read_text(), re.M))
    proj = dict(re.findall(r'"([A-Za-z0-9_.-]+)==([^"]+)"', (ROOT / "pyproject.toml").read_text()))
    for name, version in proj.items():
        assert req.get(name.replace("-", "_")) in (version, None) or req.get(name) == version, name


def test_pillow_is_past_the_advisories():
    # pillow 12.x still carried two open advisories; 13.0.0 is the first release without them (pip-audit, 2026-12-19).
    version = re.search(r"^pillow==(\d+)\.", (ROOT / "requirements.txt").read_text(), re.M)
    assert version and int(version.group(1)) >= 13
