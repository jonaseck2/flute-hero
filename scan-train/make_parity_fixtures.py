"""Fixtures for the TypeScript twins (src/scan2): Python is the reference.

Usage: python make_parity_fixtures.py OUT_DIR   (normally ~/flute-hero-private/fixtures/parity)
For k in 0..2 writes:
  k.page.gray / k.page.dim     upright rendered page (grey bytes; "w h")
  k.rot.gray  / k.rot.dim      the same page rotated by k.json "rot_deg" (cv2 convention, white fill)
  k.json                        {rot_deg, skew_py, staff: [[x0,y0,x1,y1]], spacing_py: [..], strips: [[w,h]]}
  k-s<i>.strip.gray / .dim     staff_strip(page, staff[i], spacing_py[i])
"""
import json
import os
import sys

import cv2
import numpy as np

from deskew import estimate_skew
from melody import random_melody
from render import render_page
from strips import estimate_spacing, staff_strip


def save(path, img):
    open(path + ".gray", "wb").write(np.ascontiguousarray(img, np.uint8).tobytes())
    open(path + ".dim", "w").write(f"{img.shape[1]} {img.shape[0]}")


def main(out):
    os.makedirs(out, exist_ok=True)
    for k, (seed, rot) in enumerate([(21, -6.5), (22, 3.0), (23, 8.25)]):
        img, staff, _, _ = render_page(random_melody(seed), seed)
        h, w = img.shape
        R = cv2.getRotationMatrix2D((w / 2, h / 2), rot, 1.0)
        rimg = cv2.warpAffine(img, R, (w, h), borderValue=255)
        save(f"{out}/{k}.page", img)
        save(f"{out}/{k}.rot", rimg)
        sp = [float(estimate_spacing(img, b)) for b in staff]
        dims = []
        for i, (b, s) in enumerate(zip(staff, sp)):
            strip, tf = staff_strip(img, b, s)
            save(f"{out}/{k}-s{i}.strip", strip)
            dims.append([int(strip.shape[1]), int(strip.shape[0])])
        json.dump({"rot_deg": rot, "skew_py": float(estimate_skew(rimg)), "staff": staff.tolist(),
                   "spacing_py": sp, "strips": dims}, open(f"{out}/{k}.json", "w"))
        print(k, "skew", round(estimate_skew(rimg), 3), "staves", len(staff), "spacing", [round(s, 2) for s in sp])


if __name__ == "__main__":
    main(sys.argv[1])
