"""
Test report for the /tests page: run pytest, write ``logs/test-report.json`` (never typed by hand).

    python -m map3d.testreport            # run the suite and write the report
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

from . import buildinfo

REPO = Path(__file__).resolve().parent.parent
REPORT = REPO / "logs" / "test-report.json"
KNOWN_FAILURES: list[str] = []          # copy of "known failures" in AGENTS.md (none today)


def parse_junit(xml_text: str) -> dict:
    """Suites, totals and failing tests from a pytest ``--junitxml`` file."""
    root = ET.fromstring(xml_text)
    suites: dict[str, dict] = {}
    failures: list[dict] = []
    tests: list[dict] = []
    for case in root.iter("testcase"):
        suite = (case.get("classname") or "").split(".")[0:2]
        name = ".".join(suite) or "tests"
        status, message = "passed", ""
        for tag, label in (("failure", "failed"), ("error", "failed"), ("skipped", "skipped")):
            el = case.find(tag)
            if el is not None:
                status, message = label, (el.get("message") or (el.text or "")).strip()[:300]
        dur = float(case.get("time") or 0)
        s = suites.setdefault(name, {"suite": name, "passed": 0, "failed": 0, "skipped": 0, "duration_s": 0.0})
        s[status] += 1
        s["duration_s"] = round(s["duration_s"] + dur, 2)
        tests.append({"suite": name, "name": case.get("name") or "", "status": status, "duration_s": round(dur, 3)})
        if status == "failed":
            failures.append({"suite": name, "name": case.get("name") or "", "message": message})
    totals = {k: sum(s[k] for s in suites.values()) for k in ("passed", "failed", "skipped")}
    return {"totals": totals, "suites": sorted(suites.values(), key=lambda s: s["suite"]),
            "failures": failures, "tests": tests}


def build_report(xml_text: str, duration_s: float, ci_run_url: str = "") -> dict:
    info = buildinfo.get()
    return {"ran_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "duration_s": round(duration_s, 1),
            "commit": info["commit"], "version": info["version"], "run_url": ci_run_url or info["run_url"],
            "known_failures": KNOWN_FAILURES, **parse_junit(xml_text)}


def run(path: Path = REPORT) -> dict:
    """Run the whole suite, write the report, return it."""
    import time
    started = time.time()
    with tempfile.TemporaryDirectory() as d:
        xml = Path(d) / "junit.xml"
        subprocess.run([sys.executable, "-m", "pytest", "-q", f"--junitxml={xml}", "-p", "no:cacheprovider"],
                       cwd=REPO, capture_output=True, text=True)
        report = build_report(xml.read_text(encoding="utf-8"), time.time() - started)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, indent=1), encoding="utf-8")
    return report


def load(path: Path = REPORT) -> dict | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


if __name__ == "__main__":
    rep = run()
    t = rep["totals"]
    print(f"{t['passed']} passed, {t['failed']} failed, {t['skipped']} skipped in {rep['duration_s']} s")
    sys.exit(1 if t["failed"] else 0)
