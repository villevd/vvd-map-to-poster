"""The Ctrl+G game (map3d/web/viewer/js/16_game.js and the parts that extend it): the assembled page, part order, syntax,
the GX extension surface, shared-scope names, key ownership, and the aerial-cars wiring (detect_cars -> static export -> viewer).

Runs with pytest, or call the test functions directly (the venv has no pytest):
    .venv/Scripts/python.exe test/test_game.py
"""
import json
import re
import shutil
import subprocess
import sys
import unittest
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:      # so the file also runs as a script from the repo
    sys.path.insert(0, str(ROOT))

from map3d import bakedmap, static_site, viewer  # noqa: E402

JS_DIR = viewer.WEB_DIR / "js"
GAME_PART = re.compile(r"^(16|17|18|19)_.*\.js$")   # the game and the parts that extend it (GX hooks, models, world visuals)
EXTENSION_PART = re.compile(r"^(17|18|19)_.*\.js$")  # parts after the game: they must not assume the game is running
ES_MODULE_LINE = re.compile(r"^[ \t]*(import[ \t]+[\w{*'\"]|export[ \t])", re.M)
TOP_DECL = re.compile(r"^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)", re.M)
# the game parts that must exist (the ones other parts depend on); the optional ones are checked when they are present
REQUIRED_GAME_PARTS = ["16_game.js", "17_models_cars.js", "17_models_people.js", "18_music.js", "18_peds.js",
                       "18_race.js", "18_traffic.js", "18_world.js", "19_game_cars.js", "19_game_detail.js"]
# keys the game owns (read from K, the held-key set); keys listed here are never deleted by an extension
HELD_KEYS = ["KeyH", "KeyX", "KeyR", "KeyT", "KeyN", "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight"]


def _parts():
    """The viewer parts in the order the viewer joins them (name order, as in viewer._assemble_template)."""
    return sorted(p.name for p in JS_DIR.glob("*.js"))


def _game_parts():
    return [n for n in _parts() if GAME_PART.match(n) and n != "16_embed_api.js"]   # the embed API is not a game part


def _text(name):
    return (JS_DIR / name).read_text(encoding="utf-8")


def _assembled():
    return "".join(_text(name) for name in _parts())


def _node():
    node = shutil.which("node")
    if node is None:
        raise unittest.SkipTest("node is needed for the syntax check")
    return node


def _node_check(path):
    res = subprocess.run([_node(), "--check", str(path)], capture_output=True, text=True)
    assert res.returncode == 0, f"{path.name}: {res.stderr}"


def _gx_api_members():
    """The names in the GX.api object literal in 16_game.js (the surface the extension parts may use)."""
    text = _text("16_game.js")
    start = text.index("GX.api = {")
    block = text[start:text.index("};", start)]
    return set(re.findall(r"(?:^|[,{\s])(\w+)\s*(?=:|,|\n|$)", block.split("{", 1)[1]))


# ---------------------------------------------------------------- the assembled page

def test_page_contains_the_game():
    page = viewer.TEMPLATE
    assert "const GX = { models: {}, hooks:" in page
    assert "window.__game" in page
    assert "GX.api = {" in page
    assert "GAME.toggle = () =>" in page
    assert "__VIEWER_JS__" not in page      # the JS placeholder was replaced
    assert _assembled() in page


def test_ctrl_g_opens_and_closes_the_game():
    game = _text("16_game.js")
    assert "e.code === 'KeyG'" in game
    assert "(e.ctrlKey || e.metaKey)" in game
    assert "GAME.toggle()" in game
    assert "if (!e.repeat) GAME.toggle();" in game   # holding the chord must not flicker the game


def test_parts_are_joined_in_name_order():
    names = _parts()
    assert names == sorted(names)
    assert names.index("15_cake.js") < names.index("16_game.js")
    assert all(re.match(r"^\d\d[a-z]?_[\w]+\.js$", n) for n in names), names
    # the game defines GX in part 16; later parts extend it, so the definition must come first in the joined script
    assert "const GX = " in _text("16_game.js")
    assert _assembled().index("const GX = ") < _assembled().index("GX.api = {")


def test_all_required_game_parts_exist():
    present = set(_parts())
    missing = [n for n in REQUIRED_GAME_PARTS if n not in present]
    assert not missing, f"game parts missing: {missing}"


def test_game_parts_come_after_the_game_definition():
    names = _game_parts()
    assert names[0] == "16_game.js", names
    assert all(n > "16_game.js" for n in names[1:]), names
    # every extension part sees GX (defined in 16) and the api (set at the end of 16) when the page loads
    assert all(_parts().index(n) > _parts().index("16_game.js") for n in names if EXTENSION_PART.match(n))


def test_game_parts_are_scripts_not_modules():
    for name in _game_parts():
        text = _text(name)
        assert not ES_MODULE_LINE.search(text), f"{name} uses import/export; parts share one module scope"
        assert text.endswith("\n"), f"{name} must end with a newline (parts are joined with no separator)"


def test_assembled_module_passes_node_check(tmp_path):
    mjs = tmp_path / "viewer.mjs"
    mjs.write_text(_assembled(), encoding="utf-8")
    _node_check(mjs)


def test_every_game_part_passes_node_check():
    for name in _game_parts():
        _node_check(JS_DIR / name)   # syntax only: a part alone may use names another part defines


# ---------------------------------------------------------------- GX: the extension surface

def test_hooks_are_fired_inside_try_catch():
    game = _text("16_game.js")
    assert "for (const f of GX.hooks[ev]) { try { f(...a); } catch (e) { console.warn('game hook failed:', ev, e); } }" in game


def test_gx_api_is_set_after_the_game_functions():
    game = _text("16_game.js")
    api_at = game.index("GX.api = {")
    for fn in ("function enterGame()", "function leaveGame()", "function gameUpdate(dt)"):
        assert game.index(fn) < api_at, f"{fn} must be defined before GX.api is filled"


def test_extension_parts_guard_gx_api_use():
    """A part that registers hooks, or captures GX.api when it loads, must check for the game first (GX.api is null
    until 16 has run). Parts that only use GX.api inside functions (lazily, after the game has started) are not checked."""
    guard = re.compile(r"typeof GX === 'undefined'|!GX\.api|!api\)|if \(!api\)|GX\.api\)|if \(EMBED \|\| !GX")
    for name in _game_parts():
        if not EXTENSION_PART.match(name):
            continue
        text = _text(name)
        loads_api = re.search(r"^\s*(?:const|let)\s[^\n]*=\s*GX\.api\b", text, re.M) is not None
        if "GX.on(" in text or loads_api:
            assert guard.search(text), f"{name} uses GX without a guard"


def test_gx_api_members_used_by_extensions_exist():
    members = _gx_api_members()
    assert {"S", "K", "cars", "surf", "toast", "hud", "roads", "nearbyRoads", "group", "CAR_TYPES", "A"} <= members
    alias = re.compile(r"(?:const|let)\s+(\w+)\s*=\s*(?:GX\.api|api)\s*[;,]")   # e.g. `const A = GX.api, S = A.S`
    missing = set()
    for name in _game_parts():
        if not EXTENSION_PART.match(name):
            continue
        text = _text(name)
        names = {"api", "API", "GX.api"} | set(alias.findall(text))
        for n in names:
            for used in re.findall(rf"(?<![\w.]){re.escape(n)}\.(\w+)", text):
                if used not in members:
                    missing.add(f"{name}: {n}.{used}")
    assert not missing, sorted(missing)


def test_top_level_names_are_unique_across_parts():
    """All parts share one module scope: a top-level const/let/function declared twice is a SyntaxError (or a silent override)."""
    seen = {}
    dupes = []
    for name in _parts():
        for m in TOP_DECL.finditer(_text(name)):
            if m.group(1) in seen:
                dupes.append(f"{m.group(1)}: {seen[m.group(1)]} and {name}")
            else:
                seen[m.group(1)] = name
    assert not dupes, dupes


# ---------------------------------------------------------------- keys

def test_held_keys_are_never_consumed_by_extensions():
    """H, X, R, T, N and the movement keys are read as held (K.has) or edge-detected; only the game deletes Space, F, C."""
    for name in _game_parts():
        if name == "16_game.js":
            continue
        text = _text(name)
        for key in HELD_KEYS:
            assert not re.search(rf"K\.delete\('{key}'\)", text), f"{name} consumes {key}"


def test_single_shot_keys_are_consumed_once_per_press():
    # C spawns a kart once per press: only the game's update deletes it
    hits = [n for n in _game_parts() if "K.delete('KeyC')" in _text(n)]
    assert hits == ["16_game.js"], hits
    # F enters / leaves the car in 16 (first), and the two take-overs (traffic in 18, detected parked cars in 19) run after
    # 16 in the frame and only when no ordinary car is in reach; each consumes it with K.delete, so one press is one action
    f_hits = sorted(n for n in _game_parts() if "K.delete('KeyF')" in _text(n))
    assert f_hits == ["16_game.js", "18_traffic.js", "19_car_hijack.js"], f_hits


def test_ctrl_g_is_not_a_held_key():
    # Ctrl+G toggles on keydown and is never added to K (so it cannot be read as a move key)
    game = _text("16_game.js")
    assert "if ((e.ctrlKey || e.metaKey) && e.code === 'KeyG')" in game
    assert "K.add" in game and game.index("K.add") > game.index("'KeyG'")


# ---------------------------------------------------------------- aerial cars: detect_cars -> static export -> viewer

def test_detect_cars_imports_without_ultralytics():
    code = ("import sys, map3d.detect_cars as d; "
            "assert 'ultralytics' not in sys.modules, 'ultralytics imported at module load'; "
            "assert callable(d.detect) and callable(d.main)")
    res = subprocess.run([sys.executable, "-c", code], cwd=str(ROOT), capture_output=True, text=True)
    assert res.returncode == 0, res.stderr


def test_cars_json_contract_between_detector_and_viewer():
    detect_src = (ROOT / "map3d" / "detect_cars.py").read_text(encoding="utf-8")
    assert '"cars": rows' in detect_src and '"v": 1' in detect_src and '"cols": COLS' in detect_src
    assert "[east, z, heading, length, width, r, g, b, confidence" in _text("19_game_cars.js")   # columns 0-8; the type (9) is extra
    assert "Array.isArray(j.cars)" in _text("19_game_cars.js")
    assert 'cfg["carsUrl"] = "cars.json"' in (ROOT / "map3d" / "static_site.py").read_text(encoding="utf-8")


def test_static_export_ships_cars_json_when_the_detector_ran(tmp_path):
    db = tmp_path / "m.db"
    cfg = {"title": "Test", "bg": "#101010", "text": "#ffffff", "groups": [], "chunks": {"lat": 1, "lon": 2},
           "themes": {}, "theme": "t"}

    bakedmap.write(db, cfg, {"b0": zlib.compress(b"tile0")}, sat=None)
    cars = {"v": 1, "zoom": 19, "model": "test", "cars": [[1.0, 2.0, 0.5, 4.0, 1.8, 90, 90, 90, 0.9]]}
    db.with_suffix(".cars.json").write_text(json.dumps(cars), encoding="utf-8")
    out = static_site.export_static(db, tmp_path / "site", satellite=False, log=lambda *_: None)
    assert json.loads((out / "cars.json").read_text(encoding="utf-8"))["cars"][0][0] == 1.0
    html = (out / "index.html").read_text(encoding="utf-8")
    assert re.search(r'"carsUrl":\s*"cars.json"', html)


def test_static_export_without_cars_json_has_no_carsUrl(tmp_path):
    db = tmp_path / "m.db"
    cfg = {"title": "Test", "bg": "#101010", "text": "#ffffff", "groups": [], "chunks": {"lat": 1, "lon": 2},
           "themes": {}, "theme": "t"}

    bakedmap.write(db, cfg, {"b0": zlib.compress(b"tile0")}, sat=None)
    out = static_site.export_static(db, tmp_path / "site", satellite=False, log=lambda *_: None)
    assert not (out / "cars.json").exists()
    html = (out / "index.html").read_text(encoding="utf-8")
    cfg = json.loads(re.search(r'id="cfg">(.*?)</script>', html, re.S).group(1))   # the viewer's JS mentions carsUrl too: check the config
    assert "carsUrl" not in cfg


# ---------------------------------------------------------------- docs

def test_docs_list_every_control():
    doc = (ROOT / "docs" / "game.md").read_text(encoding="utf-8")
    controls = doc[doc.index("## Controls"):doc.index("## Architecture")]
    keys = re.findall(r"^\| ([^|]+?) \|", controls, re.M)
    for label in ["Ctrl+G", "W A S D", "SHIFT", "SPACE", "F", "C", "H", "M", "X", "R", "N", "T"]:
        assert any(re.search(rf"(?<![A-Za-z]){re.escape(label)}(?![A-Za-z])", k, re.I) for k in keys), label


def _run_all():
    """Call every test function directly (no pytest in the venv)."""
    import tempfile
    failed = 0
    tests = [(n, f) for n, f in sorted(globals().items()) if n.startswith("test_") and callable(f)]
    for name, fn in tests:
        try:
            if "tmp_path" in fn.__code__.co_varnames[:fn.__code__.co_argcount]:
                with tempfile.TemporaryDirectory() as d:
                    fn(Path(d))
            else:
                fn()
            print("ok  ", name)
        except unittest.SkipTest as e:
            print("skip", name, e)
        except Exception as e:  # noqa: BLE001 - report every failure
            failed += 1
            print("FAIL", name, repr(e)[:600])
    print(f"{len(tests) - failed} passed, {failed} failed of {len(tests)}")
    return failed


if __name__ == "__main__":
    raise SystemExit(1 if _run_all() else 0)
