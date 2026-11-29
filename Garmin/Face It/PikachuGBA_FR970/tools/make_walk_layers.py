"""Scale a Gemini side-scroll panorama to the reference proportions (horizon
at y=238 on the 454 screen) and cut seamless far/near tiles."""
import sys
import numpy as np
from PIL import Image

src, tag = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB")
W, H = im.size
a0 = np.asarray(im).astype(int)
# horizon = row with the biggest brightness/greenness jump in the middle band
g = a0[:, ::8, 1].mean(axis=1)
d = np.abs(np.diff(g))
lo, hi = int(H * 0.45), int(H * 0.65)
hz = lo + int(np.argmax(d[lo:hi])) + 1
s = 0.255
off = round(238 - hz * s)
sw, sh = round(W * s), round(H * s)
sc = np.asarray(im.resize((sw, sh), Image.LANCZOS)).astype(np.uint8)
canvas = np.zeros((454, sw, 3), np.uint8)
y0 = max(0, off)
canvas[y0:min(454, off + sh)] = sc[y0 - off:min(454, off + sh) - off]
for y in range(0, y0):
    canvas[y] = sc[0]
for y in range(min(454, off + sh), 454):
    canvas[y] = sc[-1]
A = canvas.astype(int)


def best(r0, r1, minw):
    reg = A[r0:r1]
    res = None
    for x1 in range(0, sw - minw):
        for x2 in range(x1 + minw, sw):
            dd = np.abs(reg[:, x2] - reg[:, x1]).mean() + 0.5 * np.abs(reg[:, x2 - 1] - reg[:, max(0, x1 - 1)]).mean()
            if res is None or dd < res[0]:
                res = (dd, x1, x2)
    return res


bf, bn = best(0, 238, 520), best(238, 454, 520)
Image.fromarray(canvas[0:238, bf[1]:bf[2]]).save(f"layer_far_{tag}.png")
Image.fromarray(canvas[238:454, bn[1]:bn[2]]).save(f"layer_near_{tag}.png")
print(tag, "horizon src", hz, "offset", off, "far", bf, "near", bn)
