"""
Turns a Gemini-generated sprite on a plain white studio backdrop into a
transparent PNG, then (unless --full) crops to the opaque bounding box.

Usage:
    python dewhite.py input.png output.png [--full] [--threshold 18] [--pad 4]

--full      keep the full canvas size instead of cropping to the bbox of
            non-transparent pixels (for background/layer art where the
            white area is meant to stay as transparent padding, not be
            cropped away).
--threshold how close to pure white (0-255 distance) a pixel must be to
            count as background. Raise it if fringing remains, lower it if
            it's eating legitimate white details (eye highlights, etc).
--pad       pixels of fully-transparent padding to keep around the cropped
            bbox (ignored with --full).

Only pixels reachable by a flood fill FROM THE IMAGE BORDER are treated as
background, so isolated white pixels inside the subject (eye highlights,
teeth, etc.) are never eaten. The alpha falloff at the matte edge is
softened by distance to the nearest background pixel, to avoid a hard
white fringe.
"""
import sys
import argparse
from collections import deque
from PIL import Image


def is_bgish(px, threshold):
    r, g, b = px[0], px[1], px[2]
    return (255 - r) + (255 - g) + (255 - b) <= threshold


def flood_fill_background(img, threshold):
    w, h = img.size
    px = img.load()
    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if not seen[y * w + x] and is_bgish(px[x, y], threshold):
                seen[y * w + x] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not seen[y * w + x] and is_bgish(px[x, y], threshold):
                seen[y * w + x] = 1
                q.append((x, y))

    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx]:
                if is_bgish(px[nx, ny], threshold):
                    seen[ny * w + nx] = 1
                    q.append((nx, ny))
    return seen


def soften_edge(img, bg_mask, threshold):
    """One ring of distance-based alpha falloff around the matte edge."""
    w, h = img.size
    px = img.load()
    out = Image.new("RGBA", (w, h))
    opx = out.load()
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            r, g, b = px[x, y][:3]
            if bg_mask[idx]:
                opx[x, y] = (r, g, b, 0)
                continue
            # distance to pure white, remapped so near-background pixels
            # (likely matte edge) get partial alpha instead of a hard cut
            dist = (255 - r) + (255 - g) + (255 - b)
            if dist <= threshold * 2:
                alpha = int(255 * min(1.0, dist / (threshold * 2)))
            else:
                alpha = 255
            opx[x, y] = (r, g, b, alpha)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("output")
    ap.add_argument("--full", action="store_true")
    ap.add_argument("--threshold", type=int, default=18)
    ap.add_argument("--pad", type=int, default=4)
    args = ap.parse_args()

    img = Image.open(args.input).convert("RGB")
    bg_mask = flood_fill_background(img, args.threshold)
    out = soften_edge(img, bg_mask, args.threshold)

    if not args.full:
        bbox = out.getbbox()
        if bbox:
            x0, y0, x1, y1 = bbox
            w, h = out.size
            x0 = max(0, x0 - args.pad)
            y0 = max(0, y0 - args.pad)
            x1 = min(w, x1 + args.pad)
            y1 = min(h, y1 + args.pad)
            out = out.crop((x0, y0, x1, y1))

    out.save(args.output)
    print(f"Saved {args.output} ({out.size[0]}x{out.size[1]})")


if __name__ == "__main__":
    main()
