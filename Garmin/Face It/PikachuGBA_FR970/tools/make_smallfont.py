"""Cut the Gemini small-font sheet into per-glyph PNGs.
White outlined set ('fw') for HUD text, dark fill-only set ('fd') for the
status box. Each glyph keeps its vertical offset relative to the line top so
baselines line up; metrics go to glyph_metrics.json."""
import json
import os
import numpy as np
from PIL import Image

SHEET = "_sf2_keyed.png"
ROWS = [
    ((69, 266), "0123456789"),
    ((364, 564), "ABCDEFGHIJKLM"),
    ((660, 859), "NOPQRSTUVWXYZ"),
    ((953, 1186), "v/:%,.-°"),
    ((1235, 1460), "晴曇雨歩ピカチュウ"),
]
NAMES = {**{c: "d" + c for c in "0123456789"}, **{c: "u" + c for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"},
         "v": "lv", "/": "slash", ":": "colon", "%": "pct", ",": "comma", ".": "period", "-": "minus", "°": "deg",
         "晴": "k_hare", "曇": "k_kumori", "雨": "k_ame", "歩": "k_ho",
         "ピ": "ka_pi", "カ": "ka_ka", "チ": "ka_chi", "ュ": "ka_yu", "ウ": "ka_u"}

im = Image.open(SHEET).convert("RGBA")
A = np.array(im)
alpha = A[..., 3] > 128

# reference line geometry from row 1 (digits = cap height incl. outline)
CAP_TOP, BASE = 69, 266
CAP_H = BASE - CAP_TOP


def glyph_boxes(y0, y1):
    cols = alpha[y0:y1].any(axis=0)
    runs, s = [], None
    for x, c in enumerate(cols):
        if c and s is None:
            s = x
        if not c and s is not None:
            runs.append((s, x)); s = None
    out = []
    for x0, x1 in runs:
        ys = np.where(alpha[y0:y1, x0:x1].any(axis=1))[0]
        out.append((x0, y0 + ys.min(), x1, y0 + ys.max() + 1))
    return out


def fill_only(g, grow=5):
    from PIL import ImageFilter
    a = np.array(g).astype(np.float32)
    lum = a[..., :3].min(axis=2)
    m = np.clip((lum - 150) / 80, 0, 1) * (a[..., 3] / 255.0)
    mi = Image.fromarray((m * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(grow))
    return np.asarray(mi).astype(np.float32) / 255.0


def build(prefix, sx, sy, cjk_sy, dark_rgb=None):
    os.makedirs("glyph_" + prefix, exist_ok=True)
    metrics = {}
    for (y0, y1), chars in ROWS:
        boxes = glyph_boxes(y0 - 10, y1 + 10)
        assert len(boxes) == len(chars), (chars, len(boxes))
        if chars[0] in "晴":
            cy = None
        # row baseline: median bottom of glyphs in this row
        bottoms = sorted(b[3] for b in boxes)
        tops = sorted(b[1] for b in boxes)
        row_base = bottoms[len(bottoms) // 2]
        row_top = tops[len(tops) // 2]
        for (x0, gy0, x1, gy1), ch in zip(boxes, chars):
            g = im.crop((x0, gy0, x1, gy1))
            is_cjk = ord(ch) > 0x3000
            ssy = cjk_sy if is_cjk else sy
            w, h = max(1, round(g.width * sx)), max(1, round(g.height * ssy))
            if dark_rgb is not None:
                m = fill_only(g)
                arr = np.zeros((g.height, g.width, 4), np.uint8)
                arr[..., 0], arr[..., 1], arr[..., 2] = dark_rgb
                arr[..., 3] = (m * 255).astype(np.uint8)
                g = Image.fromarray(arr, "RGBA")
            r = g.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA")
            if is_cjk:
                # vertically centre CJK on the Latin cap band
                yoff = round(CAP_H * sy / 2 - h / 2)
            else:
                yoff = round((gy0 - row_base + CAP_H) * sy)
            name = NAMES[ch]
            r.save(f"glyph_{prefix}/{prefix}_{name}.png")
            metrics[ch] = {"name": name, "w": w, "h": h, "yoff": yoff}
    return metrics


m = {
    "fw": build("fw", 0.108, 0.132, 0.12),
    "fs": build("fs", 0.090, 0.121, 0.111),
    "fd": build("fd", 0.086, 0.106, 0.098, dark_rgb=(36, 38, 36)),
}
json.dump(m, open("glyph_metrics.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print({k: len(v) for k, v in m.items()})
print({c: m["fw"][c] for c in "0Aв,°晴ピ" if c in m["fw"]})
