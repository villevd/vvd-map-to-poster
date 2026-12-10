"""Window: detected screens, map settings, a live preview of the map over the screens, and the apply button."""

import os
import queue
import sys
import threading
import tkinter as tk
from tkinter import ttk

from PIL import Image, ImageTk

from . import apply, layout, monitors, render
from . import strings as S

PAD = 10
CANVAS_BG = "#1b1d22"
ACCENT = "#e8b04a"


class App(ttk.Frame):
    def __init__(self, root):
        super().__init__(root, padding=PAD)
        self.root = root
        self.screens = []
        self.image = None          # PIL image of the rendered wallpaper, None until generated
        self.image_path = None
        self.photo = None
        self.proc = None
        self.busy = False
        self.events = queue.Queue()

        self.city = tk.StringVar(value=render.DEFAULT_CITY)
        self.country = tk.StringVar(value=render.DEFAULT_COUNTRY)
        self.lat = tk.StringVar(value=render.DEFAULT_LAT)
        self.lon = tk.StringVar(value=render.DEFAULT_LON)
        self.theme = tk.StringVar(value=render.DEFAULT_THEME)
        self.km = tk.IntVar(value=render.DEFAULT_DISTANCE_M // 1000)
        self.labels = tk.BooleanVar(value=False)
        self.status = tk.StringVar(value=S.STATUS_READY)

        self._build()
        self.rescan()
        for var in (self.city, self.country, self.lat, self.lon, self.theme, self.km, self.labels):
            var.trace_add("write", lambda *_: self.invalidate())
        self.after(100, self._poll)

    # ---------- layout ----------
    def _build(self):
        self.grid(sticky="nsew")
        self.root.columnconfigure(0, weight=1)
        self.root.rowconfigure(0, weight=1)
        self.columnconfigure(1, weight=1)
        self.rowconfigure(0, weight=1)

        side = ttk.Frame(self, padding=(0, 0, PAD, 0))
        side.grid(row=0, column=0, sticky="ns")

        ttk.Label(side, text=S.SCREENS, font=("Segoe UI", 11, "bold")).grid(row=0, column=0, sticky="w")
        self.screen_list = ttk.Label(side, justify="left", wraplength=290)
        self.screen_list.grid(row=1, column=0, sticky="w", pady=(4, 0))
        self.scale_note = ttk.Label(side, justify="left", wraplength=290, foreground="#666")
        self.scale_note.grid(row=2, column=0, sticky="w", pady=(2, 4))
        ttk.Button(side, text=S.RESCAN, command=self.rescan).grid(row=3, column=0, sticky="ew")

        form = ttk.Frame(side)
        form.grid(row=4, column=0, sticky="ew", pady=(PAD * 2, 0))
        form.columnconfigure(1, weight=1)
        rows = ((S.CITY, self.city), (S.COUNTRY, self.country), (S.LAT, self.lat), (S.LON, self.lon))
        for i, (label, var) in enumerate(rows):
            ttk.Label(form, text=label).grid(row=i, column=0, sticky="w", pady=2)
            ttk.Entry(form, textvariable=var, width=22).grid(row=i, column=1, sticky="ew", padx=(8, 0), pady=2)
        ttk.Label(form, text=S.THEME).grid(row=4, column=0, sticky="w", pady=2)
        names = render.themes()
        ttk.Combobox(form, textvariable=self.theme, values=names, state="readonly").grid(
            row=4, column=1, sticky="ew", padx=(8, 0), pady=2)
        ttk.Label(form, text=S.ZOOM).grid(row=5, column=0, sticky="w", pady=2)
        zoom = ttk.Frame(form)
        zoom.grid(row=5, column=1, sticky="ew", padx=(8, 0))
        zoom.columnconfigure(0, weight=1)
        ttk.Scale(zoom, from_=4, to=40, variable=self.km, command=lambda v: self.km.set(round(float(v)))).grid(
            row=0, column=0, sticky="ew")
        self.zoom_label = ttk.Label(zoom, width=6, anchor="e")
        self.zoom_label.grid(row=0, column=1)
        self.km.trace_add("write", lambda *_: self.zoom_label.config(text=S.ZOOM_VALUE.format(km=self.km.get())))
        self.zoom_label.config(text=S.ZOOM_VALUE.format(km=self.km.get()))
        ttk.Checkbutton(form, text=S.LABELS, variable=self.labels).grid(row=6, column=0, columnspan=2, sticky="w",
                                                                         pady=(6, 0))

        self.btn_preview = ttk.Button(side, text=S.PREVIEW, command=lambda: self.start(apply_after=False))
        self.btn_preview.grid(row=5, column=0, sticky="ew", pady=(PAD * 2, 4))
        self.btn_apply = ttk.Button(side, text=S.APPLY, style="Accent.TButton",
                                    command=lambda: self.start(apply_after=True))
        self.btn_apply.grid(row=6, column=0, sticky="ew", pady=4, ipady=6)
        self.btn_restore = ttk.Button(side, text=S.RESTORE, command=self.restore)
        self.btn_restore.grid(row=7, column=0, sticky="ew", pady=4)
        ttk.Button(side, text=S.OPEN_FOLDER, command=self.open_folder).grid(row=8, column=0, sticky="ew", pady=4)

        self.canvas = tk.Canvas(self, bg=CANVAS_BG, highlightthickness=0, width=900, height=420)
        self.canvas.grid(row=0, column=1, sticky="nsew")
        self.canvas.bind("<Configure>", lambda _e: self.draw())

        bar = ttk.Frame(self)
        bar.grid(row=1, column=0, columnspan=2, sticky="ew", pady=(PAD, 0))
        bar.columnconfigure(0, weight=1)
        ttk.Label(bar, textvariable=self.status, wraplength=900).grid(row=0, column=0, sticky="w")
        self.progress = ttk.Progressbar(bar, mode="indeterminate", length=140)
        self.progress.grid(row=0, column=1, sticky="e")
        self.progress.grid_remove()

    # ---------- screens ----------
    def rescan(self):
        self.screens = monitors.detect()
        self.invalidate()
        if not self.screens:
            self.screen_list.config(text=S.NO_SCREENS)
            self.scale_note.config(text="")
            return
        lines = [S.SCREEN_ROW.format(n=i + 1, primary=S.PRIMARY if m.primary else "", w=m.width, h=m.height)
                 for i, m in enumerate(self.screens)]
        _, _, w, h = layout.virtual_rect(self.screens)
        lines.append(S.DESKTOP.format(w=w, h=h))
        self.screen_list.config(text="\n".join(lines))
        rw, rh = layout.render_pixels(w, h)
        f = layout.upscale_factor(w, h)
        self.scale_note.config(text=S.SCALE_NOTE.format(rw=rw, rh=rh, f=f) if f > 1.02 else S.SCALE_OK)

    # ---------- preview ----------
    def invalidate(self):
        """A setting changed: the old preview no longer matches."""
        self.image = None
        self.image_path = None
        if hasattr(self, "canvas"):
            self.draw()

    def draw(self):
        c = self.canvas
        c.delete("all")
        cw, ch = max(c.winfo_width(), 50), max(c.winfo_height(), 50)
        if not self.screens:
            c.create_text(cw // 2, ch // 2, text=S.NO_SCREENS, fill="#ccc", font=("Segoe UI", 12))
            return
        left, top, vw, vh = layout.virtual_rect(self.screens)
        scale = min((cw - 2 * PAD) / vw, (ch - 2 * PAD) / vh)
        ox, oy = (cw - vw * scale) / 2, (ch - vh * scale) / 2
        if self.image is not None:
            small = self.image.resize((max(1, round(vw * scale)), max(1, round(vh * scale))), Image.BILINEAR)
            self.photo = ImageTk.PhotoImage(small)
            c.create_image(ox, oy, image=self.photo, anchor="nw")
        else:
            bg, fg, _ = render.theme_colors(self.theme.get())
            c.create_rectangle(ox, oy, ox + vw * scale, oy + vh * scale, fill=bg, outline="")
            c.create_text(cw // 2, oy + vh * scale + 14, text=S.HINT_EMPTY, fill="#9aa0aa", font=("Segoe UI", 9))
        for i, m in enumerate(self.screens):
            x0, y0 = ox + (m.x - left) * scale, oy + (m.y - top) * scale
            x1, y1 = x0 + m.width * scale, y0 + m.height * scale
            c.create_rectangle(x0, y0, x1, y1, outline=ACCENT, width=2)
            tag = f"{i + 1}  ·  {m.width} × {m.height}"
            c.create_rectangle(x0 + 6, y0 + 6, x0 + 12 + 7 * len(tag), y0 + 26, fill="#1b1d22", outline="")
            c.create_text(x0 + 10, y0 + 16, text=tag, fill="white", anchor="w", font=("Segoe UI", 9, "bold"))

    # ---------- actions ----------
    def settings(self):
        lat, lon = self.lat.get().strip(), self.lon.get().strip()
        if bool(lat) != bool(lon):
            raise ValueError(S.BAD_NUMBER)
        for v in (lat, lon):
            if v:
                float(v)
        _, _, w, h = layout.virtual_rect(self.screens)
        return render.Settings(self.city.get().strip(), self.country.get().strip(), lat, lon, self.theme.get(),
                               self.km.get() * 1000, self.labels.get(), w, h)

    def set_busy(self, busy):
        self.busy = busy
        state = "disabled" if busy else "normal"
        for b in (self.btn_preview, self.btn_apply, self.btn_restore):
            b.config(state=state)
        if busy:
            self.progress.grid()
            self.progress.start(12)
        else:
            self.progress.stop()
            self.progress.grid_remove()

    def start(self, apply_after):
        if self.busy or not self.screens:
            return
        try:
            settings = self.settings()
        except ValueError as exc:
            self.status.set(S.STATUS_ERROR.format(msg=exc))
            return
        self.set_busy(True)
        self.status.set(S.STATUS_RENDER)
        threading.Thread(target=self._work, args=(settings, apply_after), daemon=True).start()

    def _work(self, settings, apply_after):
        try:
            path = render.render(settings, on_line=lambda t: self.events.put(("line", t)),
                                 on_process=lambda p: setattr(self, "proc", p))
            with Image.open(path) as img:
                img.load()
                loaded = img.copy()
            if apply_after:
                previous = apply.set_spanned(path)
                apply.remember(previous, render.PREVIOUS_FILE, render.OUT_DIR)
            self.events.put(("done", (path, loaded, apply_after)))
        except Exception as exc:  # shown to the user, never lost
            self.events.put(("error", str(exc)))

    def _poll(self):
        try:
            while True:
                kind, data = self.events.get_nowait()
                if kind == "line":
                    self.status.set(data[:160])
                elif kind == "done":
                    path, img, applied = data
                    self.set_busy(False)
                    self.image, self.image_path = img, path
                    self.status.set(S.STATUS_APPLIED if applied else S.STATUS_DONE.format(path=path))
                    self.draw()
                else:
                    self.set_busy(False)
                    self.status.set(S.STATUS_ERROR.format(msg=data.splitlines()[-1] if data else ""))
        except queue.Empty:
            pass
        self.after(100, self._poll)

    def restore(self):
        previous = apply.recall(render.PREVIOUS_FILE)
        if not previous:
            self.status.set(S.NOTHING_TO_RESTORE)
            return
        try:
            apply.restore(previous)
            self.status.set(S.STATUS_RESTORED)
        except OSError as exc:
            self.status.set(S.STATUS_ERROR.format(msg=exc))

    def open_folder(self):
        render.OUT_DIR.mkdir(parents=True, exist_ok=True)
        os.startfile(render.OUT_DIR) if sys.platform == "win32" else None

    def close(self):
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
        self.root.destroy()


def main():
    monitors.make_dpi_aware()
    root = tk.Tk()
    root.title(S.TITLE)
    root.minsize(900, 520)
    style = ttk.Style(root)
    if "vista" in style.theme_names():
        style.theme_use("vista")
    style.configure("Accent.TButton", font=("Segoe UI", 10, "bold"))
    app = App(root)
    root.protocol("WM_DELETE_WINDOW", app.close)
    root.mainloop()


if __name__ == "__main__":
    main()
