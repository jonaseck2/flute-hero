"""Note-type classifier on real phone photos (plan Review Focus 4): CPMS whole-page photos with labelled heads.

CPMS label/*.json gives, per staff row, notes with x, y = top-left of the head box and a duration index
(0 whole, 1 half, 2 half., 3 quarter, 4 quarter., 5 eighth, 6 eighth., 7 16th, 8 16th., 9 32nd).
Pipeline per photo, as at inference: deskew (label points move with it) -> staff detector (ONNX) ->
spacing -> strip -> crop at the head -> classifier. The head centre is the label corner + half a head,
snapped to the nearest dark blob within 0.7 spacing. 32nd notes have no class and are left out.

Usage: python eval_notetype_cpms.py PRIVATE
"""
import glob
import json
import os
import sys

import cv2
import numpy as np
import onnxruntime as ort

from classes import NOTE_TYPES
from deskew import estimate_skew, rotate
from detect import Detector
from notetype import crop_head, confusion, to_input
from strips import STRIP_SPACING, estimate_spacing, staff_strip, to_strip

DUR = {0: "whole", 1: "half", 2: "half", 3: "quarter", 4: "quarter", 5: "eighth", 6: "eighth", 7: "sixteenth", 8: "sixteenth"}


def snap(strip, u, v):
    """Centroid of the dark blob (thin lines opened away) nearest to (u, v), within 0.7 spacing."""
    r = int(0.7 * STRIP_SPACING) + 6
    x0, y0 = max(0, int(u) - r), max(0, int(v) - r)
    win = strip[y0:int(v) + r, x0:int(u) + r]
    ink = cv2.morphologyEx((win < 128).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, stats, cents = cv2.connectedComponentsWithStats(ink)
    best = None
    for k in range(1, n):
        cx, cy = cents[k][0] + x0, cents[k][1] + y0
        d = np.hypot(cx - u, cy - v)
        if d <= 0.7 * STRIP_SPACING and (best is None or d < best[0]):
            best = (d, cx, cy)
    return (best[1], best[2]) if best else (u, v)


def main(private):
    staff = Detector(f"{private}/models/staff.onnx", 640, 640, conf=0.3, iou=0.45)
    net = ort.InferenceSession(f"{private}/models/notetype.onnx")
    ys, ps, skipped = [], [], {"32nd": 0, "no staff": 0}
    for lf in sorted(glob.glob(f"{private}/raw/CPMS/label/*.json")):
        name = os.path.basename(lf)[:-5]
        img = cv2.imread(f"{private}/raw/CPMS/data/{name}.jpeg", cv2.IMREAD_GRAYSCALE)
        lab = json.load(open(lf))
        skew = estimate_skew(img)
        up, _, R = rotate(img, None, -skew)
        boxes = staff(up)[:, :4]
        if not len(boxes):
            continue
        sps = [estimate_spacing(up, b) for b in boxes]
        ok = [i for i, s in enumerate(sps) if 4 <= s <= 60]      # same rule as the scanner
        skipped["bad spacing staves"] = skipped.get("bad spacing staves", 0) + len(boxes) - len(ok)
        boxes, sps = boxes[ok], [sps[i] for i in ok]
        strips = [staff_strip(up, b, s) for b, s in zip(boxes, sps)]
        crops, labels = [], []
        for row in lab.values():
            for nt in row:
                if nt["duration"] == 9:
                    skipped["32nd"] += 1
                    continue
                x, y = R @ np.array([nt["x"], nt["y"], 1.0])
                k = next((i for i, b in enumerate(boxes) if b[1] - 4 * sps[i] <= y <= b[3] + 4 * sps[i]
                          and b[0] - 2 * sps[i] <= x <= b[2]), None)
                if k is None:
                    skipped["no staff"] += 1
                    continue
                sp = sps[k]
                strip, tf = strips[k]
                u, v = to_strip(tf, x + 0.6 * sp, y + 0.5 * sp)   # label is the head box's top-left corner
                u, v = snap(strip, u, v)
                crops.append(crop_head(strip, u, v))
                labels.append(NOTE_TYPES.index(DUR[nt["duration"]]))
        if crops:
            logits = net.run(None, {"crop": to_input(np.stack(crops))[:, None]})[0]
            ys += labels
            ps += logits.argmax(1).tolist()
    y, p = np.array(ys), np.array(ps)
    print(f"CPMS page photos: {len(y)} heads classified, accuracy {100 * (y == p).mean():.2f}%  (skipped {skipped})")
    m = confusion(y, p)
    print("confusion (rows label, cols predicted):", NOTE_TYPES)
    for r, n in zip(m, NOTE_TYPES):
        print(f"  {n:>9}: {r.tolist()}  ({100 * r[NOTE_TYPES.index(n)] / max(1, r.sum()):.1f}% right)")


if __name__ == "__main__":
    main(sys.argv[1])
