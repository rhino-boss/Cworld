"""Cut the two Gemini 5x5 Chinese glyph sheets into the fw/fs/fd glyph sets,
sized like the existing CJK glyphs, and drop the Japanese/weather glyphs from
glyph_metrics.json. Run from art_source/walk_v7 after make_smallfont.py."""
import json
import os
import numpy as np
from PIL import Image, ImageFilter

SHEETS = [
    ("_cjk1_keyed.png", ["皮卡丘步野", "生的出現了", "使十萬伏特",
                         "擊中要害倒", "下還差獲勝"]),
    ("_cjk2_keyed.png", ["妙蛙種子小", "火龍傑尼龜", "鬼斯比獸利",
                         "得經驗值升", "級再走！♂"]),
]
DROP = "晴曇雨歩ピカチュウ"
CELL = 310.0  # typical full-width glyph box in these sheets (incl. outline)
COL_EDGES = [0, 432, 828, 1220, 1612, 2048]
DARK = (36, 38, 36)

M = json.load(open("glyph_metrics.json", encoding="utf-8"))
REF = "晴"  # existing CJK glyph used as the size reference per font
ref_dims = {f: (M[f][REF]["w"], M[f][REF]["h"], M[f][REF]["yoff"]) for f in M}
for f in M:
    for ch in DROP:
        M[f].pop(ch, None)


def rows_of(alpha):
    v = alpha.any(axis=1)
    out, s = [], None
    for i, c in enumerate(v):
        if c and s is None:
            s = i
        if not c and s is not None:
            if i - s > 60:
                out.append((s, i))
            s = None
    return out


def fill_only(g, grow=5):
    a = np.array(g).astype(np.float32)
    lum = a[..., :3].min(axis=2)
    m = np.clip((lum - 150) / 80, 0, 1) * (a[..., 3] / 255.0)
    mi = Image.fromarray((m * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(grow))
    return np.asarray(mi).astype(np.float32) / 255.0


idx = 0
for sheet, rows in SHEETS:
    im = Image.open(sheet).convert("RGBA")
    al = np.array(im)[..., 3] > 128
    rr = rows_of(al)
    assert len(rr) == 5, (sheet, rr)
    for (y0, y1), chars in zip(rr, rows):
        for c, ch in enumerate(chars):
            x0, x1 = COL_EDGES[c], COL_EDGES[c + 1]
            sub = al[y0:y1, x0:x1]
            ys, xs = np.where(sub)
            box = (x0 + xs.min(), y0 + ys.min(), x0 + xs.max() + 1, y0 + ys.max() + 1)
            g = im.crop(box)
            name = f"cjk_{idx:02d}"
            idx += 1
            for f in M:
                rw, rh, ryoff = ref_dims[f]
                sx, sy = rw / CELL, rh / CELL
                src = g
                if f == "fd":
                    m = fill_only(g)
                    arr = np.zeros((g.height, g.width, 4), np.uint8)
                    arr[..., 0], arr[..., 1], arr[..., 2] = DARK
                    arr[..., 3] = (m * 255).astype(np.uint8)
                    src = Image.fromarray(arr, "RGBA")
                w, h = max(1, round(g.width * sx)), max(1, round(g.height * sy))
                r = src.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA")
                os.makedirs("glyph_" + f, exist_ok=True)
                r.save(f"glyph_{f}/{f}_{name}.png")
                yoff = ryoff + round((box[1] - y0) * sy)
                M[f][ch] = {"name": name, "w": w, "h": h, "yoff": yoff}

json.dump(M, open("glyph_metrics.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("added", idx, "CJK glyphs; total per font", {f: len(M[f]) for f in M})
