"""Local web server behind the wallpaper window: screens, renders (one at a time, newest wins), previews, apply."""

import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image

from . import apply, layout, monitors, render
from . import strings as S

WEB = Path(__file__).parent / "web"
LAST_FILE = render.OUT_DIR / "last.json"
KEY_RE = re.compile(r"^[0-9a-f]{12}$")
PREVIEW_WIDTH = 2400
IDLE_QUIT_SECONDS = 120    # the window pings every few seconds; when it stops (hidden tabs are throttled), the app closes
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".ico": "image/x-icon"}


def resolution_label(w, h):
    """Common name of a screen size: HD, Full HD, QHD, 4K UHD..."""
    long_side = max(w, h)
    for limit, name in ((7680, "8K UHD"), (5120, "5K"), (3840, "4K UHD"), (2560, "QHD"), (1920, "Full HD"),
                        (1280, "HD")):
        if long_side >= limit:
            return name
    return "SD"


class Jobs:
    """One render at a time. A new request cancels the one running, so the newest settings always win."""

    def __init__(self):
        self.lock = threading.Lock()
        self.generation = 0
        self.proc = None
        self.state = {"state": "idle"}

    def snapshot(self):
        with self.lock:
            return dict(self.state)

    def start(self, settings):
        with self.lock:
            self.generation += 1
            gen = self.generation
            if self.proc and self.proc.poll() is None:
                self.proc.terminate()
            self.state = {"state": "running", "key": settings.key(), "progress": 0.02, "message": S.STARTING}
        threading.Thread(target=self._run, args=(settings, gen), daemon=True).start()

    def _update(self, gen, **fields):
        with self.lock:
            if gen == self.generation:
                self.state.update(fields)

    def _line(self, gen, line):
        for needle, label, progress in S.STAGES:
            if needle.lower() in line.lower():
                with self.lock:
                    if gen == self.generation:
                        self.state.update(message=label, progress=max(self.state.get("progress", 0), progress))
                return
        if line.startswith("Serveur de cartes"):
            self._update(gen, message=line)

    def _run(self, settings, gen):
        def set_proc(proc):
            with self.lock:
                self.proc = proc

        try:
            path = render.render(settings, on_line=lambda t: self._line(gen, t), on_process=set_proc,
                                 cancelled=lambda: gen != self.generation)
            self._update(gen, message=S.SAVING, progress=0.97)
            make_preview(path)
            self._update(gen, state="done", progress=1.0, message=S.DONE)
        except render.Cancelled:
            pass
        except Exception as exc:  # reported to the window, never lost
            self._update(gen, state="error", error=S.RENDER_FAILED)


def preview_path(png):
    return Path(png).with_suffix(".preview.jpg")


def make_preview(png):
    """A small JPEG of the wallpaper, so the window stays fast with a 7000 px image."""
    out = preview_path(png)
    if out.exists():
        return out
    with Image.open(png) as img:
        img.draft("RGB", (PREVIEW_WIDTH, PREVIEW_WIDTH))
        ratio = PREVIEW_WIDTH / img.width
        img.convert("RGB").resize((PREVIEW_WIDTH, max(1, round(img.height * ratio))), Image.BILINEAR).save(
            out, quality=88)
    return out


def theme_cards():
    cards = []
    for name in render.themes():
        try:
            data = json.loads((render.ROOT / "themes" / f"{name}.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        cards.append({"id": name, "name": data.get("name", name), "bg": data.get("bg", "#fff"),
                      "road": data.get("road_motorway", "#888"), "minor": data.get("road_residential", "#aaa"),
                      "water": data.get("water", "#ccc"), "text": data.get("text", "#000")})
    return cards


class App:
    def __init__(self):
        self.token = secrets.token_urlsafe(16)
        self.jobs = Jobs()
        self.screens = []
        self.last_ping = None
        self.port = 0
        self.rescan()

    def rescan(self):
        self.screens = monitors.detect()

    def defaults(self):
        base = {"city": render.DEFAULT_CITY, "country": render.DEFAULT_COUNTRY, "lat": render.DEFAULT_LAT,
                "lon": render.DEFAULT_LON, "theme": render.DEFAULT_THEME, "km": layout.DEFAULT_KM, "labels": False, "dx": 0, "dy": 0}
        try:
            base.update(json.loads(LAST_FILE.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            pass
        return base

    def state(self):
        if not self.screens:
            return {"screens": [], "error": S.NO_SCREENS}
        left, top, w, h = layout.virtual_rect(self.screens)
        raw_w, raw_h = layout.render_pixels(w, h)
        return {
            "screens": [{"x": m.x - left, "y": m.y - top, "w": m.width, "h": m.height, "primary": m.primary,
                         "label": resolution_label(m.width, m.height)} for m in self.screens],
            "desktop": {"w": w, "h": h, "label": resolution_label(w, h), "raw": [raw_w, raw_h],
                        "upscale": round(layout.upscale_factor(w, h), 2)},
            "themes": theme_cards(), "defaults": self.defaults(),
            "km": {"min": layout.MIN_KM, "max": layout.MAX_KM},
            "reach": layout.fetch_distance(w, h),
            "canRestore": apply.recall(render.PREVIOUS_FILE) is not None,
        }

    def settings(self, body):
        lat, lon = str(body.get("lat", "")).strip(), str(body.get("lon", "")).strip()
        if bool(lat) != bool(lon):
            raise ValueError(S.BAD_COORDS)
        try:
            for v in (lat, lon):
                if v:
                    float(v)
            km = min(layout.MAX_KM, max(layout.MIN_KM, int(body.get("km", layout.DEFAULT_KM))))
        except (TypeError, ValueError):
            raise ValueError(S.BAD_COORDS) from None
        theme = str(body.get("theme", render.DEFAULT_THEME))
        if theme not in render.themes():
            raise ValueError(S.BAD_REQUEST)
        city = str(body.get("city", "")).strip()[:80]
        country = str(body.get("country", "")).strip()[:80]
        if not city or not country:
            raise ValueError(S.BAD_REQUEST)
        _, _, w, h = layout.virtual_rect(self.screens)
        try:
            dx, dy = layout.clamp_pan(float(body.get("dx", 0)), float(body.get("dy", 0)), km, w, h)
        except (TypeError, ValueError):
            raise ValueError(S.BAD_REQUEST) from None
        return render.Settings(city, country, lat, lon, theme, km * 1000, bool(body.get("labels")), w, h, dx, dy)

    def render(self, body):
        settings = self.settings(body)
        render.OUT_DIR.mkdir(parents=True, exist_ok=True)
        LAST_FILE.write_text(json.dumps({k: body.get(k) for k in
                                         ("city", "country", "lat", "lon", "theme", "km", "labels", "dx", "dy")}),
                             encoding="utf-8")
        png = settings.output()
        if png.exists():
            make_preview(png)
            return {"key": settings.key(), "cached": True}
        self.jobs.start(settings)
        return {"key": settings.key(), "cached": False}

    def apply(self, body):
        key = str(body.get("key", ""))
        png = render.OUT_DIR / f"wallpaper_{key}.png"
        if not KEY_RE.match(key) or not png.exists():
            raise ValueError(S.NOT_RENDERED)
        previous = apply.set_spanned(png)
        apply.remember(previous, render.PREVIOUS_FILE, render.OUT_DIR)
        return {"canRestore": True}

    def restore(self):
        previous = apply.recall(render.PREVIOUS_FILE)
        if not previous:
            raise ValueError(S.NO_PREVIOUS)
        apply.restore(previous)
        return {}

    def open_folder(self):
        render.OUT_DIR.mkdir(parents=True, exist_ok=True)
        if sys.platform == "win32":
            os.startfile(render.OUT_DIR)
        return {}


def make_handler(app):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *_args):
            pass

        def _send(self, status, body, ctype="application/json", extra=None):
            if not isinstance(body, bytes):
                body = json.dumps(body).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def _host_ok(self):
            return self.headers.get("Host", "") in (f"127.0.0.1:{app.port}", f"localhost:{app.port}")

        def do_GET(self):
            if not self._host_ok():
                return self._send(403, {"error": "forbidden"})
            path = self.path.split("?")[0]
            if path == "/api/state":
                return self._send(200, app.state())
            if path == "/api/job":
                return self._send(200, app.jobs.snapshot())
            if path == "/api/ping":
                app.last_ping = time.time()
                return self._send(200, {})
            m = re.match(r"^/img/([0-9a-f]{12})\.jpg$", path)
            if m:
                f = preview_path(render.OUT_DIR / f"wallpaper_{m.group(1)}.png")
                if f.exists():
                    return self._send(200, f.read_bytes(), "image/jpeg", {"Cache-Control": "max-age=86400"})
                return self._send(404, {"error": "missing"})
            name = "index.html" if path in ("/", "") else path.lstrip("/")
            f = (WEB / name).resolve()
            if WEB.resolve() in f.parents and f.is_file():
                body = f.read_bytes()
                if name == "index.html":
                    body = body.replace(b"__TOKEN__", app.token.encode())
                return self._send(200, body, TYPES.get(f.suffix, "application/octet-stream"))
            return self._send(404, {"error": "not found"})

        def do_POST(self):
            if not self._host_ok() or self.headers.get("X-Token") != app.token:
                return self._send(403, {"error": "forbidden"})
            length = int(self.headers.get("Content-Length") or 0)
            try:
                body = json.loads(self.rfile.read(length) or b"{}")
            except ValueError:
                return self._send(400, {"error": S.BAD_REQUEST})
            routes = {"/api/render": lambda: app.render(body), "/api/apply": lambda: app.apply(body),
                      "/api/restore": app.restore, "/api/open-folder": app.open_folder,
                      "/api/rescan": lambda: (app.rescan(), app.state())[1]}
            handler = routes.get(self.path)
            if not handler:
                return self._send(404, {"error": "not found"})
            try:
                return self._send(200, handler())
            except (ValueError, OSError) as exc:
                return self._send(400, {"error": str(exc)})

    return Handler


def browser_command(url):
    """An app-style window (no tabs or address bar) in Edge or Chrome, or None."""
    candidates = [shutil.which("msedge"), shutil.which("chrome")]
    for base in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"), os.environ.get("LocalAppData")):
        if base:
            candidates += [Path(base) / "Microsoft/Edge/Application/msedge.exe",
                           Path(base) / "Google/Chrome/Application/chrome.exe"]
    for exe in candidates:
        if exe and Path(exe).exists():
            profile = Path(os.environ.get("LOCALAPPDATA", render.ROOT)) / "maptoposter-wallpaper-window"
            return [str(exe), f"--app={url}", "--window-size=1440,860", f"--user-data-dir={profile}",
                    "--no-first-run", "--no-default-browser-check"]
    return None


def main(open_window=True):
    monitors.make_dpi_aware()
    app = App()
    server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(app))
    app.port = server.server_address[1]
    url = f"http://127.0.0.1:{app.port}/"
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f"Wallpaper maker: {url}", flush=True)
    if open_window:
        cmd = browser_command(url)
        if cmd:
            subprocess.Popen(cmd)
        else:
            import webbrowser
            webbrowser.open(url)
    started = time.time()
    while True:     # quit when the window has been closed
        time.sleep(1)
        seen = app.last_ping or started
        if time.time() - seen > (IDLE_QUIT_SECONDS if app.last_ping else 120):
            break
    server.shutdown()
    app.jobs.generation += 1
    if app.jobs.proc and app.jobs.proc.poll() is None:
        app.jobs.proc.terminate()


if __name__ == "__main__":
    main()
