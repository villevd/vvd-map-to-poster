"""The Ctrl+G game (map3d/web/viewer/js/16_game.js and the parts that extend it): the assembled page, part order, syntax."""
import re
import shutil
import subprocess
import unittest

from map3d import viewer

JS_DIR = viewer.WEB_DIR / "js"
GAME_PART = re.compile(r"^(16|17|18|19)_.*\.js$")   # the game and the parts that extend it (GX hooks, models, world visuals)
ES_MODULE_LINE = re.compile(r"^[ \t]*(import[ \t]+[\w{*'\"]|export[ \t])", re.M)


def _parts():
    """The viewer parts in the order the viewer joins them (name order, as in viewer._assemble_template)."""
    return sorted(p.name for p in JS_DIR.glob("*.js"))


def _text(name):
    return (JS_DIR / name).read_text(encoding="utf-8")


def _assembled():
    return "".join(_text(name) for name in _parts())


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


def test_game_parts_are_scripts_not_modules():
    for name in _parts():
        if not GAME_PART.match(name):
            continue
        text = _text(name)
        assert not ES_MODULE_LINE.search(text), f"{name} uses import/export; parts share one module scope"
        assert text.endswith("\n"), f"{name} must end with a newline (parts are joined with no separator)"


def test_assembled_module_passes_node_check(tmp_path):
    if shutil.which("node") is None:
        raise unittest.SkipTest("node is needed for the syntax check")
    mjs = tmp_path / "viewer.mjs"
    mjs.write_text(_assembled(), encoding="utf-8")
    res = subprocess.run(["node", "--check", str(mjs)], capture_output=True, text=True)
    assert res.returncode == 0, res.stderr
