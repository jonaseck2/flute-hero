"""Dense synthetic pages for the staff detector (v2 plan Task 2).

Whole-photo scans of the family's sheets missed staves on multi-voice pages (up to 12 staves) and the top staff
under a title. The first training pages had one voice, at most 4 staves and no title. These pages have 1-3 voices
per system (render_page voices), and a printed title (and composer) above the first staff on 60 %.
Only staff boxes are written: the symbol detector's data is unchanged.

Usage: python make_staff_pages.py OUT_DIR N [--start S] [--workers W] [--overlays DIR]
Writes OUT_DIR/images/NNNNNN.jpg and OUT_DIR/staff-{train,val}.json (COCO, val = every 20th page).
Seeds start at 200000 by default (training pages used 0..4999, fixtures 1000000+).
"""
import argparse
import json
import os
import random
from multiprocessing import Pool

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from augment import camera
from deskew import estimate_skew, rotate
from make_synth import coco
from melody import random_melody
from render import render_page

FONTS = ["/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
         "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]
WORDS = ["Vals", "Polska", "Marsch", "Visa", "Koral", "Dans", "Sommar", "Vinter", "Blomster", "Ljus", "Stjärna",
         "Song", "Dance", "March", "Air", "Hymn", "Lullaby", "River", "Morning", "Branle", "Tune", "Jig"]
VOICE_P = [0.3, 0.35, 0.35]


def add_title(img, staff, rng):
    """Title (and sometimes a composer line) above the first staff, when the page has room for it."""
    top = float(np.min(staff[:, 1]))
    sp = float(np.median(staff[:, 3] - staff[:, 1])) / 4
    size = int(sp * rng.uniform(1.6, 3.0))
    y = int(top - sp * rng.uniform(3.5, 6) - size)
    if y < 5 or size < 8:
        return img
    pil = Image.fromarray(img)
    d = ImageDraw.Draw(pil)
    title = " ".join(rng.choice(WORDS) for _ in range(rng.randint(1, 3)))
    if rng.random() < 0.3:
        title = f"{rng.randint(1, 99)}. {title}"
    f = ImageFont.truetype(rng.choice(FONTS), size)
    w = d.textlength(title, font=f)
    x = (img.shape[1] - w) / 2 if rng.random() < 0.7 else float(np.min(staff[:, 0]))
    d.text((x, y), title, fill=int(rng.uniform(0, 60)), font=f)
    if rng.random() < 0.6:
        f2 = ImageFont.truetype(FONTS[1], max(8, size // 2))
        d.text((float(np.max(staff[:, 2])) - size * 5, y + size * 1.2), "Trad. " + rng.choice(WORDS), fill=30, font=f2)
    return np.array(pil)


def make(i, out_dir):
    rng = random.Random(i * 31 + 7)
    m = random_melody(i)
    voices = rng.choices([1, 2, 3], VOICE_P)[0]
    img, staff, _, _ = render_page(m, i, voices=voices, pencil_p=0.1)
    if rng.random() < 0.6:
        img = add_title(img, staff, rng)
    if rng.random() < 0.15:
        out = img
        px = np.stack([staff[:, 0], staff[:, 2], staff[:, 2], staff[:, 0]], 1)
        py = np.stack([staff[:, 1], staff[:, 1], staff[:, 3], staff[:, 3]], 1)
    else:
        out, _, info = camera(img, staff, seed=i, return_info=True)
        px, py = info["edge_points"]
    skew = estimate_skew(out)
    out, _, R = rotate(out, None, -skew)
    qx = R[0, 0] * px + R[0, 1] * py + R[0, 2]
    qy = R[1, 0] * px + R[1, 1] * py + R[1, 2]
    oh, ow = out.shape
    boxes = np.stack([qx.min(1).clip(0, ow), qy.min(1).clip(0, oh), qx.max(1).clip(0, ow), qy.max(1).clip(0, oh)], 1)
    name = f"{i:06d}.jpg"
    cv2.imwrite(os.path.join(out_dir, "images", name), out, [cv2.IMWRITE_JPEG_QUALITY, 92])
    return {"i": i, "file": name, "w": ow, "h": oh, "staff": boxes.tolist(), "sym": [], "voices": voices}


def _work(a):
    return make(*a)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out_dir")
    ap.add_argument("n", type=int)
    ap.add_argument("--start", type=int, default=200000)
    ap.add_argument("--workers", type=int, default=14)
    ap.add_argument("--overlays")
    a = ap.parse_args()
    os.makedirs(os.path.join(a.out_dir, "images"), exist_ok=True)
    with Pool(a.workers) as p:
        recs = p.map(_work, [(i, a.out_dir) for i in range(a.start, a.start + a.n)], chunksize=8)
    root = os.path.abspath(os.path.join(a.out_dir, "images"))
    for split, rs in (("train", [r for r in recs if r["i"] % 20 != 0]), ("val", [r for r in recs if r["i"] % 20 == 0])):
        json.dump(coco(rs, "staff", root), open(os.path.join(a.out_dir, f"staff-{split}.json"), "w"))
    if a.overlays:
        os.makedirs(a.overlays, exist_ok=True)
        for r in recs[:12]:
            im = cv2.cvtColor(cv2.imread(os.path.join(a.out_dir, "images", r["file"]), 0), cv2.COLOR_GRAY2BGR)
            for x0, y0, x1, y1 in r["staff"]:
                cv2.rectangle(im, (int(x0), int(y0)), (int(x1), int(y1)), (0, 200, 0), 2)
            cv2.imwrite(os.path.join(a.overlays, r["file"]), cv2.resize(im, None, fx=0.4, fy=0.4))
    st = [len(r["staff"]) for r in recs]
    print(f"pages {len(recs)}; staves {sum(st)} (max {max(st)} per page); voices "
          f"{ {v: sum(r['voices'] == v for r in recs) for v in (1, 2, 3)} }")


if __name__ == "__main__":
    main()
