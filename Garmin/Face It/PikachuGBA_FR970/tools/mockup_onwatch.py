"""
Composites the real resources/drawables/*.png assets into an accurate
on-watch mockup of the walking screen and the battle screen, following the
exact layout/colors/positions from PikachuGBAView.mc's drawWalkingMode() and
drawBattleMode(). Uses the real pixel-font glyph PNGs for all text, so the
result is pixel-accurate to what onUpdate() actually draws (minus a live
simulator, which this session can't screenshot directly).
"""
from PIL import Image, ImageDraw
import os

D = "resources/drawables/"
W = H = 454


def hx(c):
    return ((c >> 16) & 255, (c >> 8) & 255, c & 255)


def load(name):
    return Image.open(D + name).convert("RGBA")


def paste(base, img, x, y):
    base.alpha_composite(img, (int(x), int(y)))


def rrect(draw, box, radius, fill=None, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


# ---- pixel font (matches glyphForChar / drawPixelText) ----
SPACE_W = 8
GLYPH_GAP = 2


def glyph_name(c, dark):
    suf = "_dark" if dark else ""
    if c.isalpha():
        return f"letter_{c.lower()}{suf}.png"
    if c.isdigit():
        return f"small_{c}{suf}.png"
    if c == ":":
        return f"small_colon{suf}.png"
    if c == "!":
        return f"excl{suf}.png"
    if c == "+":
        return f"plus{suf}.png"
    if c == "%":
        return f"pct{suf}.png"
    if c == "/":
        return f"slash{suf}.png"
    return None


_glyph_cache = {}


def glyph(c, dark):
    key = (c, dark)
    if key not in _glyph_cache:
        n = glyph_name(c, dark)
        _glyph_cache[key] = load(n) if (n and os.path.exists(D + n)) else None
    return _glyph_cache[key]


def text_width(text, dark):
    w = 0
    for c in text:
        if c == " ":
            w += SPACE_W + GLYPH_GAP
        else:
            g = glyph(c, dark)
            w += (g.width if g else SPACE_W) + GLYPH_GAP
    return w - GLYPH_GAP if w else 0


def draw_pixel_text(base, x, top_y, text, dark, justify="left"):
    total = text_width(text, dark)
    if justify == "center":
        cx = x - total / 2
    elif justify == "right":
        cx = x - total
    else:
        cx = x
    for c in text:
        if c == " ":
            cx += SPACE_W + GLYPH_GAP
        else:
            g = glyph(c, dark)
            if g:
                paste(base, g, cx, top_y)
                cx += g.width + GLYPH_GAP
            else:
                cx += SPACE_W + GLYPH_GAP


def draw_pixel_time(base, center_x, top_y, time_str, big):
    bmps = {}
    for ch in "0123456789:":
        name = ("digit_big_" if big else "digit_") + (
            "colon" if ch == ":" else ch
        ) + ".png"
        bmps[ch] = load(name) if os.path.exists(D + name) else None
    spacing = 3 if big else 2
    total = sum((bmps[c].width + spacing) for c in time_str if bmps[c]) - spacing
    x = center_x - total / 2
    for c in time_str:
        b = bmps[c]
        if b:
            paste(base, b, x, top_y)
            x += b.width + spacing


def gba_box(draw, x, y, w, h):
    rrect(draw, [x, y, x + w, y + h], 8, fill=hx(0x282828))
    rrect(draw, [x + 3, y + 3, x + w - 3, y + h - 3], 6, fill=hx(0xF8F8E8))
    rrect(draw, [x + 5, y + 5, x + w - 5, y + h - 5], 4, outline=hx(0x788868), width=1)


def hp_bar(draw, x, y, w, ratio):
    rrect(draw, [x, y, x + w, y + 10], 4, fill=hx(0x383838))
    color = 0x38D858
    if ratio < 0.25:
        color = 0xE83828
    elif ratio < 0.5:
        color = 0xF8C828
    fw = int((w - 4) * ratio)
    if fw > 0:
        rrect(draw, [x + 2, y + 2, x + 2 + fw, y + 8], 2, fill=hx(color))


def stat_pill_bg(draw, x, y, w, h):
    rrect(draw, [x - 2, y - 2, x + w + 4, y + h + 4], (h + 4) // 2, fill=hx(0x383828))
    rrect(draw, [x, y, x + w, y + h], h // 2, fill=hx(0xF8F8E8))


def outlined_blocks(draw, color, blocks):
    for (bx, by, bw, bh) in blocks:
        draw.rectangle([bx - 1, by - 1, bx + bw + 1, by + bh + 1], fill=hx(0x101010))
    for (bx, by, bw, bh) in blocks:
        draw.rectangle([bx, by, bx + bw, by + bh], fill=hx(color))


def bottom_stats(base, draw, cx, y, hr_str, steps, battery):
    pill_h, pad, icon_gap, gap_between = 30, 10, 6, 10
    text_top = (pill_h - 18) // 2
    steps_str = str(steps)
    batt_str = f"{battery}%"
    heart_w, steps_w, batt_w = 14, 12, 23

    hr_pill_w = pad * 2 + heart_w + icon_gap + text_width(hr_str, True)
    steps_pill_w = pad * 2 + steps_w + icon_gap + text_width(steps_str, True)
    batt_pill_w = pad * 2 + batt_w + icon_gap + text_width(batt_str, True)
    total_w = hr_pill_w + steps_pill_w + batt_pill_w + gap_between * 2
    start_x = cx - total_w / 2

    stat_pill_bg(draw, start_x, y, hr_pill_w, pill_h)
    hxp, hy = start_x + pad, y + (pill_h - 13) / 2
    outlined_blocks(draw, 0xE03838, [
        (hxp + 2, hy, 4, 4), (hxp + 8, hy, 4, 4), (hxp, hy + 2, 14, 5),
        (hxp + 2, hy + 7, 10, 3), (hxp + 5, hy + 10, 4, 3),
    ])
    draw_pixel_text(base, hxp + heart_w + icon_gap, y + text_top, hr_str, True)

    steps_x = start_x + hr_pill_w + gap_between
    stat_pill_bg(draw, steps_x, y, steps_pill_w, pill_h)
    sx, sy = steps_x + pad, y + (pill_h - 16) / 2
    outlined_blocks(draw, 0x3878C8, [
        (sx, sy, 5, 8), (sx, sy + 10, 5, 3), (sx + 7, sy + 3, 5, 8), (sx + 7, sy + 13, 5, 3),
    ])
    draw_pixel_text(base, sx + steps_w + icon_gap, y + text_top, steps_str, True)

    batt_x = steps_x + steps_pill_w + gap_between
    stat_pill_bg(draw, batt_x, y, batt_pill_w, pill_h)
    bx, by = batt_x + pad, y + (pill_h - 15) / 2
    draw.rectangle([bx - 1, by - 1, bx + 21, by + 14], fill=hx(0x282818))
    draw.rectangle([bx + 21, by + 2, bx + 24, by + 9], fill=hx(0x282818))
    draw.rectangle([bx, by, bx + 20, by + 13], fill=hx(0xF8F8E8))
    bat_color = 0x38B850 if battery > 50 else (0xE8A818 if battery > 20 else 0xD82828)
    fw = max(2, int(16 * battery / 100)) if battery > 0 else 0
    draw.rectangle([bx + 2, by + 2, bx + 2 + fw, by + 11], fill=hx(bat_color))
    draw_pixel_text(base, bx + batt_w + icon_gap, y + text_top, batt_str, True)


def circular_crop(img):
    out = Image.new("RGBA", img.size, (0, 0, 0, 255))
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).ellipse([0, 0, img.size[0] - 1, img.size[1] - 1], fill=255)
    out.paste(img, (0, 0), mask)
    return out


def make_walking():
    base = load("bg_day.png")
    draw = ImageDraw.Draw(base)
    cx = W // 2

    draw_pixel_time(base, cx, 2, "14:32", True)
    draw_pixel_text(base, cx - 72, 112, "11/29 SUN", False, "center")
    draw_pixel_text(base, cx + 76, 112, "22C SUN", False, "center")

    pika = load("pika_walk_r1.png")
    paste(base, pika, 68, 332 - pika.height)

    box_x, box_y, box_w, box_h = 186, 194, 224, 108
    gba_box(draw, box_x, box_y, box_w, box_h)
    draw_pixel_text(base, box_x + 12, box_y + 6, "PIKACHU LV7", True)
    draw_pixel_text(base, box_x + 12, box_y + 38, "EXP", True)
    rrect(draw, [box_x + 64, box_y + 46, box_x + 64 + 144, box_y + 58], 3, fill=hx(0x404040))
    exp_w = int(140 * 0.6)
    rrect(draw, [box_x + 66, box_y + 48, box_x + 66 + exp_w, box_y + 56], 2, fill=hx(0x38B0FF))
    draw_pixel_text(base, box_x + 12, box_y + 68, "NEXT:120 STP", True)

    bottom_stats(base, draw, cx, 362, "78", 8421, 82)
    return circular_crop(base)


def make_battle():
    base = load("bg_battle_dusk.png")
    draw = ImageDraw.Draw(base)
    cx = W // 2

    draw_pixel_time(base, cx, 4, "14:32", False)

    ebx, eby, ebw, ebh = 52, 82, 206, 68
    gba_box(draw, ebx, eby, ebw, ebh)
    draw_pixel_text(base, ebx + 10, eby + 4, "CHARMANDER LV5", True)
    hp_bar(draw, ebx + 10, eby + 40, 182, 0.65)

    enemy = load("enemy_charmander.png")
    paste(base, enemy, 272, 112)

    pika_back = load("pika_back.png")
    paste(base, pika_back, 70, 178)

    pbx, pby, pbw, pbh = 196, 200, 214, 82
    gba_box(draw, pbx, pby, pbw, pbh)
    draw_pixel_text(base, pbx + 10, pby + 3, "PIKACHU LV7", True)
    hp_bar(draw, pbx + 10, pby + 34, 190, 0.82)
    draw_pixel_text(base, pbx + 198, pby + 45, "82/100", True, "right")
    rrect(draw, [pbx + 42, pby + 72, pbx + 42 + int(158 * 0.6), pby + 77], 0, fill=hx(0x38A8F8))

    dlg_x, dlg_y, dlg_w, dlg_h = 50, 288, W - 100, 74
    rrect(draw, [dlg_x, dlg_y, dlg_x + dlg_w, dlg_y + dlg_h], 10, fill=hx(0xD85838))
    rrect(draw, [dlg_x + 5, dlg_y + 5, dlg_x + dlg_w - 5, dlg_y + dlg_h - 5], 6, fill=hx(0x286878))
    draw_pixel_text(base, cx, dlg_y + 8, "PIKACHU USED THUNDERBOLT!", False, "center")
    draw_pixel_text(base, cx, dlg_y + 38, "42 STP TO WIN!", False, "center")

    bottom_stats(base, draw, cx, 372, "112", 8421, 82)
    return circular_crop(base)


if __name__ == "__main__":
    os.makedirs("art_source", exist_ok=True)
    make_walking().convert("RGB").save("art_source/_mockup_walking.png")
    make_battle().convert("RGB").save("art_source/_mockup_battle.png")
    print("done")
