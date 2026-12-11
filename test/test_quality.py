"""Outcome tests for the build info, changelog parsing, test report, crash report and port handling."""

import os
import socket
import tempfile
import unittest
from pathlib import Path

from map3d import buildinfo, crash_report, gui, logging_config, pages, testreport

JUNIT = """<testsuites><testsuite>
<testcase classname="test.test_a" name="ok" time="0.5"/>
<testcase classname="test.test_a" name="bad" time="0.1"><failure message="boom"/></testcase>
<testcase classname="test.test_b" name="skip" time="0"><skipped/></testcase>
</testsuite></testsuites>"""

CHANGELOG = """# Changelog
## 2026-12-09
- Labels no longer use ALL CAPS.
  fr: Les libellés n'utilisent plus les majuscules.
- Second item
## [Unreleased]
- ignored
"""


class Build(unittest.TestCase):
    def test_version_shape(self):
        info = buildinfo.get()
        self.assertRegex(info["version"], r"^\d+\.\d+\.\d+$")
        self.assertEqual(info["version"], f"{buildinfo.MAJOR_MINOR}.{info['build']}")
        self.assertGreaterEqual(info["uptime_s"], 0)


class Changelog(unittest.TestCase):
    def test_parse_dated_sections_with_french(self):
        entries = pages.parse_changelog(CHANGELOG)
        self.assertEqual([e["date"] for e in entries], ["2026-12-09"])
        self.assertEqual(len(entries[0]["items"]), 2)
        self.assertTrue(entries[0]["items"][0]["fr"].startswith("Les libellés"))


class Report(unittest.TestCase):
    def test_junit_totals_and_failures(self):
        rep = testreport.parse_junit(JUNIT)
        self.assertEqual(rep["totals"], {"passed": 1, "failed": 1, "skipped": 1})
        self.assertEqual(rep["failures"][0]["name"], "bad")


class Crash(unittest.TestCase):
    def test_stale_pid_file_is_reported_once_running_is_not(self):
        with tempfile.TemporaryDirectory() as d:
            pid, log = Path(d) / "gui.pid", Path(d) / "app.log"
            log.write_text("12:00 ERROR x\nMemoryError\n", encoding="utf-8")
            pid.write_text("999999")
            self.assertIn("mémoire", crash_report.check_previous(pid, log))
            pid.write_text(str(os.getpid()))
            self.assertIsNone(crash_report.check_previous(pid, log))

    def test_no_pid_file_means_clean(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertIsNone(crash_report.check_previous(Path(d) / "none.pid", Path(d) / "none.log"))


class Port(unittest.TestCase):
    def test_busy_port_fails_with_a_clear_message(self):
        s = socket.socket()
        s.bind(("127.0.0.1", 0))
        s.listen(1)
        try:
            with self.assertRaises(OSError) as cm:
                gui.make_server(s.getsockname()[1])
            self.assertIn("déjà utilisé", str(cm.exception))
        finally:
            s.close()


class Logs(unittest.TestCase):
    def test_ring_buffer_tail(self):
        logging_config.setup_logging(log_file=None)
        logging_config.get_logger("test").info("hello ring")
        out = logging_config.tail(0)
        self.assertTrue(any("hello ring" in r["line"] for r in out["lines"]))
        self.assertEqual(logging_config.tail(out["next"])["lines"], [])


class WriteVersion(unittest.TestCase):
    def test_ci_environment_gives_run_link_and_buildinfo_reads_it(self):
        import importlib.util
        import json
        script = Path(__file__).resolve().parent.parent / "scripts" / "write_version.py"
        spec = importlib.util.spec_from_file_location("write_version", script)
        wv = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(wv)
        env = {"GITHUB_SERVER_URL": "https://github.com", "GITHUB_REPOSITORY": "o/r", "GITHUB_RUN_ID": "77",
               "GITHUB_RUN_NUMBER": "12", "GITHUB_SHA": "abcdef1234567"}
        info = wv.build_info(env)
        self.assertEqual((info["commit"], info["run_number"]), ("abcdef1", 12))
        self.assertEqual(info["run_url"], "https://github.com/o/r/actions/runs/77")
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "version.json"
            f.write_text(json.dumps(info), encoding="utf-8")
            old = buildinfo.VERSION_FILE
            buildinfo.VERSION_FILE = f
            try:
                loaded = buildinfo._load()
            finally:
                buildinfo.VERSION_FILE = old
        self.assertEqual(loaded["run_url"], info["run_url"])
        self.assertEqual(loaded["version"], f"1.0.{info['build']}")


if __name__ == "__main__":
    unittest.main()
