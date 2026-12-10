"""
Crash report: a pid file marks a running server and is removed on every clean exit. If it is still there at the next
start, the previous run died, and we say why in plain words (read from the tail of the previous log).
"""

from __future__ import annotations

import atexit
import os
import re
from pathlib import Path

from .logging_config import LOG_DIR, LOG_FILE, get_logger

PID_FILE = LOG_DIR / "gui.pid"
log = get_logger("crash")


def _alive(pid: int) -> bool:
    if pid <= 0:
        return False
    if os.name == "nt":
        import ctypes
        handle = ctypes.windll.kernel32.OpenProcess(0x1000, False, pid)    # PROCESS_QUERY_LIMITED_INFORMATION
        if not handle:
            return False
        ctypes.windll.kernel32.CloseHandle(handle)
        return True
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


def explain(tail: str) -> str:
    """A short plain-language cause from the last lines of the previous log."""
    m = list(re.finditer(r"^(\w+(?:Error|Exception|Interrupt)):?\s*(.*)$", tail, re.M))
    if "MemoryError" in tail:
        return "le serveur a manqué de mémoire"
    if m:
        return f"exception {m[-1].group(1)} : {m[-1].group(2)[:120]}".strip()
    if "Arrêt" in tail or "Stopped" in tail:
        return "arrêt demandé, mais le fichier de session n'a pas été retiré"
    return "arrêt brutal sans message (processus tué, fermeture de la fenêtre ou panne de courant)"


def check_previous(pid_file: Path = PID_FILE, log_file: Path = LOG_FILE) -> str | None:
    """Return the explanation when the previous run did not exit cleanly (and log it once), else None."""
    try:
        old = int(pid_file.read_text().strip())
    except (OSError, ValueError):
        return None
    if old == os.getpid() or _alive(old):
        return None
    try:
        tail = "".join(log_file.read_text(encoding="utf-8", errors="replace").splitlines(keepends=True)[-40:])
    except OSError:
        tail = ""
    why = explain(tail)
    log.warning("L'exécution précédente (pid %d) ne s'est pas terminée proprement : %s", old, why)
    return why


def mark_running(pid_file: Path = PID_FILE) -> None:
    pid_file.parent.mkdir(parents=True, exist_ok=True)
    pid_file.write_text(str(os.getpid()))

    def clear() -> None:
        try:
            if pid_file.read_text().strip() == str(os.getpid()):
                pid_file.unlink()
        except OSError:
            pass
    atexit.register(clear)
