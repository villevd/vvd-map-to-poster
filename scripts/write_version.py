"""
Write ``map3d/version.json`` for a build (CI runs this before packaging or deploying).

    python scripts/write_version.py

Build = commit count (needs full history: ``fetch-depth: 0`` in actions/checkout). In GitHub Actions the commit,
run number and run URL come from the environment, so About links to the exact run.
"""

import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "map3d" / "version.json"


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()


def build_info(env=os.environ) -> dict:
    server, repo, run_id = env.get("GITHUB_SERVER_URL"), env.get("GITHUB_REPOSITORY"), env.get("GITHUB_RUN_ID")
    info = {
        "build": int(git("rev-list", "--count", "HEAD")),
        "commit": (env.get("GITHUB_SHA") or git("rev-parse", "HEAD"))[:7],
        "built_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    if server and repo:
        info["repo_url"] = f"{server}/{repo}"
    if run_id and server and repo:
        info["run_number"] = int(env.get("GITHUB_RUN_NUMBER") or 0) or None
        info["run_url"] = f"{server}/{repo}/actions/runs/{run_id}"
    return info


if __name__ == "__main__":
    data = build_info()
    OUT.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: 1.0.{data['build']} ({data['commit']})")
    sys.exit(0)
