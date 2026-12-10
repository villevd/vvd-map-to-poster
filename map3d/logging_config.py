"""
Server logging: one ``setup_logging()`` call (idempotent) for every entry point.

Every line reads like a table row: time, level, ``module.function:line``, message. The same lines go to the
console (colored when Rich is installed), a rotating file (``logs/app.log``) and an in-memory ring buffer that
``GET /api/logs?since=<seq>`` serves, so the page can show a live console without tailing a file.
"""

from __future__ import annotations

import itertools
import logging
import logging.handlers
import os
import sys
import threading
from collections import deque
from pathlib import Path

LOG_DIR = Path(__file__).resolve().parent.parent / "logs"
LOG_FILE = LOG_DIR / "app.log"
RING_SIZE = 1000
ROOT_NAME = "map3d"
FORMAT = "%(asctime)s %(levelname)-5s %(caller)-26s %(message)s"
DATE_FORMAT = "%H:%M:%S"
_COLORS = {"DEBUG": "\033[90m", "INFO": "\033[36m", "WARNING": "\033[33m", "ERROR": "\033[31m", "CRITICAL": "\033[1;31m"}

_lock = threading.Lock()
_ring: deque[dict] = deque(maxlen=RING_SIZE)
_seq = itertools.count(1)
_configured = False


class _Caller(logging.Filter):
    """Adds a short, fixed-width ``module.function:line`` column."""

    def filter(self, record: logging.LogRecord) -> bool:
        caller = f"{record.module}.{record.funcName}:{record.lineno}"
        record.caller = caller if len(caller) <= 26 else "…" + caller[-25:]
        return True


class _Ring(logging.Handler):
    def emit(self, record: logging.LogRecord) -> None:
        try:
            line = self.format(record)
            with _lock:
                _ring.append({"seq": next(_seq), "level": record.levelname, "line": line})
        except Exception:                      # a logging bug must never break the app
            self.handleError(record)


class _Console(logging.StreamHandler):
    def format(self, record: logging.LogRecord) -> str:
        text = super().format(record)
        if getattr(self.stream, "isatty", lambda: False)() and not os.environ.get("NO_COLOR"):
            color = _COLORS.get(record.levelname, "")
            level = record.levelname.ljust(5)
            text = text.replace(level, f"{color}{level}\033[0m", 1)
        return text


class _SafeRotating(logging.handlers.RotatingFileHandler):
    """Windows cannot rename a log that an editor or OneDrive holds open: skip the rollover, never flood."""

    def doRollover(self) -> None:
        try:
            super().doRollover()
        except OSError:
            self.maxBytes = 0 if self.maxBytes == 0 else self.maxBytes * 2   # try again much later
            if self.stream is None:
                self.stream = self._open()


def setup_logging(level: int = logging.INFO, log_file: Path | None = LOG_FILE) -> logging.Logger:
    """Configure the ``map3d`` logger once. Under pytest nothing is written to the real log file."""
    global _configured
    root = logging.getLogger(ROOT_NAME)
    with _lock:
        if _configured:
            return root
        _configured = True
    root.setLevel(level)
    root.propagate = False
    fmt = logging.Formatter(FORMAT, DATE_FORMAT)
    caller = _Caller()
    handlers: list[logging.Handler] = [_Console(sys.stderr), _Ring()]
    if log_file is not None and "PYTEST_CURRENT_TEST" not in os.environ:
        try:
            log_file.parent.mkdir(parents=True, exist_ok=True)
            handlers.append(_SafeRotating(log_file, maxBytes=2_000_000, backupCount=5, encoding="utf-8"))
        except OSError:
            pass
    for h in handlers:
        h.setFormatter(fmt)
        h.addFilter(caller)
        root.addHandler(h)
    return root


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(f"{ROOT_NAME}.{name}")


def tail(since: int = 0, limit: int = 500) -> dict:
    """Ring buffer lines with a sequence number above ``since`` (what ``GET /api/logs`` returns)."""
    with _lock:
        rows = [r for r in _ring if r["seq"] > since][-limit:]
    return {"lines": rows, "next": rows[-1]["seq"] if rows else since}


def banner(name: str, version: str, url: str) -> None:
    """Startup banner, then the caller logs a plain ready line."""
    log = get_logger("startup")
    log.info("%s v%s", name, version)
    log.info("Ouvrez %s", url)
