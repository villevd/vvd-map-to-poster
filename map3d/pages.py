"""
The standard pages of the GUI (/settings, /status, /brand, /changelog, /tests) and the JSON they read.

The pages are one shell (``web/pages/page.html``) filled in by ``pages.js`` from these endpoints, so what they show
always comes from the real data: ``buildinfo`` for the version, ``CHANGELOG.md``, the generated test report and the
design tokens in ``pages.css``.
"""

from __future__ import annotations

import re
import threading
from pathlib import Path

from . import buildinfo, logging_config, testreport

WEB_DIR = Path(__file__).resolve().parent / "web"
PAGES_DIR = WEB_DIR / "pages"
GUI_JS_DIR = WEB_DIR / "gui" / "js"
CHANGELOG = buildinfo.REPO_DIR / "CHANGELOG.md"
SMOKE_DIR = buildinfo.REPO_DIR / "logs" / "smoke"
PAGES = ("settings", "status", "brand", "changelog", "tests")
ALIASES = {"/about": "settings", "/reglages": "settings", "/marque": "brand", "/journal": "changelog"}
ASSETS = {                      # served at /assets/<name>
    "pages.css": (PAGES_DIR / "pages.css", "text/css; charset=utf-8"),
    "pages.js": (PAGES_DIR / "pages.js", "text/javascript; charset=utf-8"),
    "table.css": (PAGES_DIR / "table.css", "text/css; charset=utf-8"),
    "table.js": (PAGES_DIR / "table.js", "text/javascript; charset=utf-8"),
    "settings.js": (PAGES_DIR / "settings.js", "text/javascript; charset=utf-8"),
    "status.js": (PAGES_DIR / "status.js", "text/javascript; charset=utf-8"),
    "diag.js": (GUI_JS_DIR / "00a_diag.js", "text/javascript; charset=utf-8"),
}
DATE_RE = re.compile(r"^##\s+(?P<date>\d{4}-\d{2}-\d{2})\s*$")
_build_cache: dict[str, int] = {}
_tests_lock = threading.Lock()


def page_name(path: str) -> str | None:
    path = path.rstrip("/") or "/"
    name = ALIASES.get(path) or path.lstrip("/")
    return name if name in PAGES else None


def render_page(name: str) -> str:
    shell = (PAGES_DIR / "page.html").read_text(encoding="utf-8")
    return shell.replace("__PAGE__", name)


def _build_for_date(date: str) -> int | None:
    """The build number (commit count) a change dated ``date`` shipped in."""
    if date not in _build_cache:
        out = buildinfo._git("rev-list", "--count", f"--before={date} 23:59:59", "HEAD")
        _build_cache[date] = int(out) if out.isdigit() else 0
    return _build_cache[date] or None


def parse_changelog(text: str) -> list[dict]:
    """Dated sections of ``CHANGELOG.md``, newest first as written. Items: ``- text`` plus an optional ``fr:`` line."""
    entries: list[dict] = []
    cur: dict | None = None
    for raw in text.splitlines():
        m = DATE_RE.match(raw)
        if m:
            cur = {"date": m["date"], "build": _build_for_date(m["date"]), "items": []}
            entries.append(cur)
            continue
        if raw.startswith("## "):
            cur = None                      # an undated section ("Unreleased", old releases) is not listed
            continue
        if cur is None:
            continue
        if raw.startswith("- "):
            cur["items"].append({"en": raw[2:].strip(), "fr": ""})
        elif raw.strip().lower().startswith("fr:") and cur["items"]:
            cur["items"][-1]["fr"] = raw.strip()[3:].strip()
        elif raw.startswith("  ") and raw.strip() and cur["items"]:
            last = cur["items"][-1]
            last["en"] += " " + raw.strip()
    return entries


def changelog() -> dict:
    try:
        text = CHANGELOG.read_text(encoding="utf-8")
    except OSError:
        text = ""
    return {"entries": parse_changelog(text), "build": buildinfo.get()["build"]}


def run_tests_async() -> bool:
    """Start the suite in the background; False when a run is already going."""
    if not _tests_lock.acquire(blocking=False):
        return False

    def work():
        try:
            testreport.run()
        finally:
            _tests_lock.release()
    threading.Thread(target=work, daemon=True, name="test-run").start()
    return True


def tests_state() -> dict:
    return {"running": _tests_lock.locked(), "report": testreport.load()}


def handle_get(h, path: str, q: dict) -> bool:
    """Serve a page, an asset or one of the JSON endpoints. Returns False when ``path`` is not ours."""
    name = page_name(path)
    if name:
        h._send(200, render_page(name).encode("utf-8"), "text/html; charset=utf-8", {"Cache-Control": "no-store"})
        return True
    if path.startswith("/assets/"):
        asset = ASSETS.get(path[len("/assets/"):])
        if asset is None or not asset[0].is_file():
            h._error(404, "Not found")
        else:
            h._send(200, asset[0].read_bytes(), asset[1], {"Cache-Control": "no-store"})
        return True
    if path.startswith("/smoke/"):
        f = SMOKE_DIR / Path(path[len("/smoke/"):]).name
        if f.suffix != ".png" or not f.is_file():
            h._error(404, "Not found")
        else:
            h._send(200, f.read_bytes(), "image/png", {"Cache-Control": "no-store"})
        return True
    if path == "/api/smoke":
        h._json({"shots": sorted(p.name for p in SMOKE_DIR.glob("*.png")) if SMOKE_DIR.is_dir() else []})
        return True
    if path in ("/api/version", "/api/health"):
        h._json({"status": "ok", **buildinfo.get(), "dependencies": {"git": bool(buildinfo._INFO["commit"] != "dev")}})
        return True
    if path == "/api/changelog":
        h._json(changelog())
        return True
    if path == "/api/tests":
        h._json(tests_state())
        return True
    if path == "/api/logs":
        h._json(logging_config.tail(int(q.get("since", ["0"])[0] or 0)))
        return True
    return False


def handle_post(h, path: str) -> bool:
    if path == "/api/tests/run":
        if run_tests_async():
            h._json({"started": True})
        else:
            h._error(409, "Les tests sont déjà en cours d'exécution")
        return True
    return False

