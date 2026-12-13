#!/usr/bin/env python3
"""Makes a tiny blurred version of every site image, so a soft colour wash shows while the real picture loads.

Writes content/lqip.json: {"<folder>/<name>": ["<data URI>", width, height]}. build.py puts it behind each picture.
optimise.py runs this at the end, so adding images as usual keeps it up to date.
Run on its own:  python3 lqip.py
"""
import base64
import glob
import io
import json
import os
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(ROOT, "static", "img")
OUT = os.path.join(ROOT, "content", "lqip.json")


def tiny(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    tw = 16
    th = max(1, round(h * tw / w))
    im = im.resize((tw, th), Image.BILINEAR)
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=50)
    b64 = base64.b64encode(buf.getvalue()).decode()
    # an SVG wrapper blurs it smoothly at any size, instead of the browser stretching 16 pixels into blocks
    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {tw} {th}' preserveAspectRatio='none'>"
           "<filter id='b' color-interpolation-filters='sRGB'><feGaussianBlur stdDeviation='1.2'/>"
           "<feComponentTransfer><feFuncA type='discrete' tableValues='1 1'/></feComponentTransfer></filter>"
           f"<image width='{tw}' height='{th}' preserveAspectRatio='none' filter='url(#b)' href='data:image/webp;base64,{b64}'/></svg>")
    from urllib.parse import quote
    return ["data:image/svg+xml," + quote(svg, safe=" /=:',.;"), w, h]


def main():
    out = {}
    for d in sorted(glob.glob(os.path.join(IMG, "*"))):
        if not os.path.isdir(d):
            continue
        folder = os.path.basename(d)
        for p in sorted(glob.glob(os.path.join(d, "*.jpg"))):
            name = os.path.splitext(os.path.basename(p))[0]
            if name in ("share", "feat-src") or name.startswith("feat-1600"):
                continue
            key = "feat" if name == "feat-800" else name
            try:
                out[f"{folder}/{key}"] = tiny(p)
            except Exception as ex:
                print("skip", p, ex)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"), sort_keys=True)
    print(len(out), "placeholders,", os.path.getsize(OUT) // 1024, "KB")


if __name__ == "__main__":
    main()
