"""9-slice the Gemini status box to the reference's 181x89 frame, keep the
EXP label/end caps at true aspect, and export the gold fill strip."""
from PIL import Image

src = Image.open("_box_keyed.png").convert("RGBA")


def rs(img, w, h):
    return img.convert("RGBa").resize((max(1, round(w)), max(1, round(h))), Image.LANCZOS).convert("RGBA")


FX0, FY0, FX1, FY1 = 184, 226, 1898, 830
L, R, T, B = 120, 130, 110, 110
s = 0.075
TW, TH = 192, 84
OX, OY = 17, 0
OUT_W, OUT_H = 210, 101

frame = src.crop((FX0, FY0, FX1, FY1))
fw, fh = frame.size
tl, tr, tb, tbm = round(L * s), round(R * s), round(T * s), round(B * s)
cw, ch = TW - tl - tr, TH - tb - tbm
out = Image.new("RGBA", (OUT_W, OUT_H), (0, 0, 0, 0))

def put(region, x, y, w, h):
    out.paste(rs(frame.crop(region), w, h), (OX + x, OY + y))

# corners
put((0, 0, L, T), 0, 0, tl, tb)
put((fw - R, 0, fw, T), tl + cw, 0, tr, tb)
put((0, fh - B, L, fh), 0, tb + ch, tl, tbm)
put((fw - R, fh - B, fw, fh), tl + cw, tb + ch, tr, tbm)
# edges
put((L, 0, fw - R, T), tl, 0, cw, tb)
put((L, fh - B, fw - R, fh), tl, tb + ch, cw, tbm)
put((0, T, L, fh - B), 0, tb, tl, ch)
put((fw - R, T, fw, fh - B), tl + cw, tb, tr, ch)
# center: flat cream sampled from the middle of the panel
cream = frame.crop((fw // 2 - 50, 140, fw // 2 + 50, 200))
out.paste(rs(cream, cw, ch), (OX + tl, OY + tb))

# tail (below frame, bottom-left), uniform scale
tail = src.crop((340, FY1 - 2, 620, 975))
ts = 0.1
tail_r = rs(tail, tail.width * ts, tail.height * ts)
out.alpha_composite(tail_r, (OX + round((340 - FX0) * s) - 4, OY + TH - 1))

# EXP bar: label + stretched track + right cap, height 15, total width 138
BX0, BY0, BX1, BY1 = 405, 466, 1776, 580
bh = 13
k = bh / (BY1 - BY0)
lab = src.crop((BX0, BY0, 640, BY1))
cap = src.crop((1745, BY0, BX1, BY1))
mid = src.crop((700, BY0, 1700, BY1))
labw, capw = round(lab.width * k), round(cap.width * k)
midw = 135 - labw - capw
bar = Image.new("RGBA", (135, bh), (0, 0, 0, 0))
bar.paste(rs(lab, labw, bh), (0, 0))
bar.paste(rs(mid, midw, bh), (labw, 0))
bar.paste(rs(cap, capw, bh), (labw + midw, 0))
BAR_X, BAR_Y = OX + 35, OY + 39
out.alpha_composite(bar, (BAR_X, BAR_Y))
out.save("status_box.png")

# gold fill strip from the bottom (full) copy, sized to the track interior
fill_src = src.crop((700, 1381, 1700, 1457))
inner_h = round((1457 - 1381) * k)
fill_w = midw + capw - 2
fill = rs(fill_src, fill_w, inner_h)
fill.save("exp_fill.png")
track_x = BAR_X + labw
track_y = BAR_Y + round((1381 - 1367 + (1367 - BY0)) * k)
print("box", out.size, "bar label w", labw, "fill", fill.size, "fill at", track_x, track_y)
