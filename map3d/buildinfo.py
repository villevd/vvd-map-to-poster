"""
One source of truth for "which version is running".

``map3d/version.json`` (written by ``scripts/write-version.py``, which CI runs before a deploy) wins when it exists.
Otherwise the values come from git: BUILD is the commit count, the time is the newest source file of this package
(so a stale local server is obvious), and the commit is the short SHA of HEAD.
"""

from __future__ import annotations

import json
import re
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path

PKG_DIR = Path(__file__).resolve().parent
REPO_DIR = PKG_DIR.parent
VERSION_FILE = PKG_DIR / "version.json"
MAJOR_MINOR = "1.0"
STARTED = time.time()
SOURCE_SUFFIXES = (".py", ".js", ".css", ".html")


def _git(*args: str) -> str:
    try:
        out = subprocess.run(["git", *args], cwd=REPO_DIR, capture_output=True, text=True, timeout=5)
    except (OSError, subprocess.SubprocessError):
        return ""
    return out.stdout.strip() if out.returncode == 0 else ""


def _repo_url() -> str:
    url = _git("remote", "get-url", "origin")
    m = re.match(r"(?:git@github\.com:|https://github\.com/)(?P<slug>[^\s]+?)(?:\.git)?$", url)
    return f"https://github.com/{m.group('slug')}" if m else ""


def _newest_source_time() -> float:
    newest = 0.0
    for p in PKG_DIR.rglob("*"):
        if p.suffix in SOURCE_SUFFIXES and "__pycache__" not in p.parts:
            try:
                newest = max(newest, p.stat().st_mtime)
            except OSError:
                pass
    return newest or STARTED


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _load() -> dict:
    data: dict = {}
    try:
        data = json.loads(VERSION_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        pass
    repo = data.get("repo_url") or _repo_url()
    if "build" in data and "commit" in data:
        build, commit, built_at = int(data["build"]), str(data["commit"]), str(data.get("built_at") or _iso(STARTED))
    else:
        count = _git("rev-list", "--count", "HEAD")
        build = int(count) if count.isdigit() else 0
        commit = _git("rev-parse", "--short", "HEAD") or "dev"
        built_at = _iso(_newest_source_time())
    return {
        "version": f"{MAJOR_MINOR}.{build}", "build": build, "commit": commit, "built_at": built_at,
        "repo_url": repo, "commit_url": f"{repo}/commit/{commit}" if repo and commit != "dev" else "",
        "run_number": data.get("run_number"), "run_url": data.get("run_url") or "",
    }


_INFO = _load()


def get() -> dict:
    """Build info plus the live uptime of this process."""
    return {**_INFO, "started_at": _iso(STARTED), "uptime_s": int(time.time() - STARTED)}


def stamp() -> dict:
    """Just the part that identifies a build (what the "new version available" check compares)."""
    return {"version": _INFO["version"], "commit": _INFO["commit"], "built_at": _INFO["built_at"]}
