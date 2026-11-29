"""Renders the v7 walking screen exactly as PikachuGBAView.mc draws it (same
constants), from the real drawable files, and builds comparison images
against the user's reference frame."""
import json
import sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = "C:/Users/User/Rhin/TypeC/Workspace/Garmin/Face It/PikachuGBA_FR970/"
D = ROOT + "resources/drawables/"
M = json.load(open(ROOT + "tools/glyph_metrics.json", encoding="utf-8"))

L = json.load(open(ROOT + "tools/walk_layout.json", encoding="utf-8"))


def img(name):
    return Image.open(D + name).convert("RGBA")


_cache = {}


def glyph(prefix, ch):
    k = (prefix, ch)
    if k not in _cache:
        _cache[k] = img(f"{prefix}_{M[prefix][ch]['name']}.png")
    return _cache[k]


def text_w(prefix, text, gap, space):
    w = 0
    for ch in text:
        w += (space if ch == " " else M[prefix][ch]["w"]) + gap
    return w - gap if w else 0


def draw_text(base, prefix, x, y, text, gap, space, justify="left"):
    tw = text_w(prefix, text, gap, space)
    if justify == "center":
        x -= tw // 2
    elif justify == "right":
        x -= tw
    for ch in text:
        if ch == " ":
            x += space + gap
            continue
        base.alpha_composite(glyph(prefix, ch), (int(x), int(y + M[prefix][ch]["yoff"])))
        x += M[prefix][ch]["w"] + gap


def draw_time(base, cx, top, s, gap):
    gl = [img("tb_" + ("colon" if c == ":" else c) + ".png") for c in s]
    tw = sum(g.width for g in gl) + gap * (len(gl) - 1)
    x = cx - tw // 2
    for g in gl:
        base.alpha_composite(g, (x, top))
        x += g.width + gap


def tile(base, layer, y, off):
    w = layer.width
    x = -(off % w)
    while x < 454:
        base.alpha_composite(layer, (x, y))
        x += w


def render(far_off, near_off, frame, layer_tag="", exp_ratio=0.45, t="10:08", date="11/27 FRI",
           wx="22\u00b0C \u6674", icon="sun", lv=25, nxt=300, hr="72", steps="8,432", batt=85):
    base = Image.new("RGBA", (454, 454), (0, 0, 0, 255))
    tile(base, img(f"walk_far{layer_tag}.png"), 0, far_off)
    tile(base, img(f"walk_near{layer_tag}.png"), L["horizon"], near_off)

    draw_text(base, "fw", 227, 50, date, L["date_gap"], L["date_space"], "center")
    draw_time(base, 227, 84, t, L["time_gap"])

    d = ImageDraw.Draw(base)
    sx, sy, rx, ry = L["shadow"]
    d.ellipse([sx - rx, sy - ry, sx + rx, sy + ry], fill={"": (100, 115, 62), "_dusk": (79, 60, 50), "_night": (36, 48, 67)}[layer_tag])
    p = img(f"pika_side_{frame + 1}.png")
    base.alpha_composite(p, (L["pika_x"], L["pika_feet_y"] - p.height))


    y = L["stats_y"]
    h = img("icon_heart.png"); base.alpha_composite(h, (L["heart_x"], y + L["heart_dy"]))
    draw_text(base, "fs", L["hr_x"], y, hr, L["sgap"], L["sspace"])
    st = img("icon_steps.png"); base.alpha_composite(st, (L["steps_icon_x"], y + L["steps_dy"]))
    draw_text(base, "fs", L["steps_x"], y, steps + "\u6b65", L["sgap"], L["sspace"])
    b = img("icon_battery.png"); base.alpha_composite(b, (L["batt_icon_x"], y + L["batt_dy"]))
    draw_text(base, "fs", L["batt_x"], y, str(batt) + "%", L["sgap"], L["sspace"])

    mask = Image.new("L", (454, 454), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, 453, 453], fill=255)
    out = Image.new("RGBA", (454, 454), (0, 0, 0, 255))
    out.paste(base, (0, 0), mask)
    return out.convert("RGB")


if __name__ == "__main__":
    ref = Image.open(ROOT + "art_source/ref/walk_reference_454_level.png").convert("RGB")
    far_off, near_off = int(sys.argv[1]), int(sys.argv[2])
    ours = render(far_off, near_off, 0)
    ours.save(ROOT + "art_source/_v7_walk_mock.png")
    side = Image.new("RGB", (908, 454))
    side.paste(ref, (0, 0)); side.paste(ours, (454, 0))
    side.save(ROOT + "art_source/_v7_side_by_side.png")
    Image.blend(ref, ours, 0.5).resize((908, 908), Image.NEAREST).save(ROOT + "art_source/_v7_overlay.png")
