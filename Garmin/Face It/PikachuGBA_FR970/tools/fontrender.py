import json
from PIL import Image
M = json.load(open("glyph_metrics.json", encoding="utf-8"))
_cache = {}
def glyph(prefix, ch):
    k = (prefix, ch)
    if k not in _cache:
        _cache[k] = Image.open(f"glyph_{prefix}/{prefix}_{M[prefix][ch]['name']}.png")
    return _cache[k]
def width(prefix, text, gap, space):
    w = 0
    for ch in text:
        w += space if ch == " " else M[prefix][ch]["w"]
        w += gap
    return w - gap
def draw(base, prefix, x, y, text, gap=1, space=7, justify="left"):
    tw = width(prefix, text, gap, space)
    if justify == "center": x -= tw // 2
    elif justify == "right": x -= tw
    for ch in text:
        if ch == " ":
            x += space + gap; continue
        g = glyph(prefix, ch)
        base.alpha_composite(g, (int(x), int(y + M[prefix][ch]["yoff"])))
        x += M[prefix][ch]["w"] + gap
    return tw
