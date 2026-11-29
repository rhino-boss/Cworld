"""
Removes a solid magenta (#FF00FF) chroma-key background from a Gemini image,
keying globally (not flood-fill) so enclosed holes inside glyphs/icons are
cleared too. Edge pixels blended with magenta get partial alpha and have the
magenta spill removed.

Usage: python dekey.py input output [--tol 90] [--soft 70]
"""
import argparse
import numpy as np
from PIL import Image


def dekey(img, tol, soft):
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # "magenta-ness": high red+blue, low green
    m = np.minimum(r, b) - g
    alpha = np.clip((tol + soft - m) / soft, 0.0, 1.0)
    # spill removal: for partially keyed pixels, pull r/b down toward g
    spill = 1.0 - alpha
    k = np.minimum(r, b) - g
    k = np.clip(k, 0, None) * spill
    out = a.copy()
    out[..., 0] = np.clip(r - k, 0, 255)
    out[..., 2] = np.clip(b - k, 0, 255)
    rgba = np.dstack([out, alpha * 255.0]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("output")
    ap.add_argument("--tol", type=float, default=90)
    ap.add_argument("--soft", type=float, default=70)
    args = ap.parse_args()
    dekey(Image.open(args.input), args.tol, args.soft).save(args.output)
    print("Saved", args.output)
