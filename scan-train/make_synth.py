"""Generate synthetic recorder sheets with camera augmentation.

Usage: python make_synth.py OUT_DIR N [--start S] [--overlays DIR] [--workers W]
Writes OUT_DIR/images/NNNNN.jpg, OUT_DIR/{staff,symbol}-{train,val}.json (COCO, val = every 20th page),
OUT_DIR/notes-{train,val}.json ([{image, x, y, midi, type, dotted, spacing}]), and overlays for the first 20.
Seeds are page indices, so a page can be regenerated exactly.
"""
import argparse
import json
import os
import random
from multiprocessing import Pool

import cv2
import numpy as np

from augment import camera
from classes import SYMBOL_CLASSES
from deskew import estimate_skew, rotate
from melody import random_melody
from render import render_page

COLOURS = [(0, 0, 255), (0, 128, 255), (255, 0, 255), (255, 0, 0), (0, 160, 0)]


def make(i, out_dir):
    m = random_melody(i)
    img, staff, sym, notes = render_page(m, i)
    pts = np.array([[n["x"], n["y"], n["x"], n["y"]] for n in notes]).reshape(-1, 4)
    allb = np.concatenate([staff, sym[:, :4], pts]) if len(sym) else np.concatenate([staff, pts])
    if random.Random(i).random() < 0.15:     # 15% clean pages, as from a scanner or a PDF
        out = img
        px = np.stack([allb[:, 0], allb[:, 2], allb[:, 2], allb[:, 0]], 1)
        py = np.stack([allb[:, 1], allb[:, 1], allb[:, 3], allb[:, 3]], 1)
    else:
        out, _, info = camera(img, allb, seed=i, return_info=True)
        px, py = info["edge_points"]
    # Stage 0, exactly as at inference: estimate the skew and rotate upright; move the edge points, not boxes
    skew = estimate_skew(out)
    out, _, R = rotate(out, None, -skew)
    qx = R[0, 0] * px + R[0, 1] * py + R[0, 2]
    qy = R[1, 0] * px + R[1, 1] * py + R[1, 2]
    oh, ow = out.shape
    moved = np.stack([qx.min(1).clip(0, ow), qy.min(1).clip(0, oh), qx.max(1).clip(0, ow), qy.max(1).clip(0, oh)], 1)
    ns, nm = len(staff), len(sym)
    staff2, sym2, pts2 = moved[:ns], moved[ns:ns + nm], moved[ns + nm:]
    name = f"{i:05d}.jpg"
    cv2.imwrite(os.path.join(out_dir, "images", name), out, [cv2.IMWRITE_JPEG_QUALITY, 92])
    h, w = out.shape
    note_rows = [{"image": name, "x": float(p[0]), "y": float(p[1]), "midi": n["midi"], "type": n["type"],
                  "dotted": n["dotted"], "spacing": n["spacing"]} for p, n in zip(pts2, notes)]
    return {"i": i, "file": name, "w": w, "h": h, "staff": staff2.tolist(),
            "sym": [[*b, int(c)] for b, c in zip(sym2.tolist(), sym[:, 4])], "notes": note_rows}


def overlay(rec, out_dir, ov_dir):
    img = cv2.cvtColor(cv2.imread(os.path.join(out_dir, "images", rec["file"]), cv2.IMREAD_GRAYSCALE), cv2.COLOR_GRAY2BGR)
    for x0, y0, x1, y1 in rec["staff"]:
        cv2.rectangle(img, (int(x0), int(y0)), (int(x1), int(y1)), (0, 200, 0), 2)
    for x0, y0, x1, y1, c in rec["sym"]:
        cv2.rectangle(img, (int(x0), int(y0)), (int(x1), int(y1)), COLOURS[c % len(COLOURS)], 1)
    for n in rec["notes"]:
        cv2.circle(img, (int(n["x"]), int(n["y"])), 3, (255, 128, 0), -1)
        cv2.putText(img, str(n["midi"]), (int(n["x"]) - 8, int(n["y"]) - 8), cv2.FONT_HERSHEY_PLAIN, 0.9, (255, 0, 0), 1)
    cv2.imwrite(os.path.join(ov_dir, rec["file"].replace(".jpg", ".png")), img)


def coco(recs, task, root):
    names = ["staff"] if task == "staff" else SYMBOL_CLASSES
    out = {"info": {"source": "synthetic recorder sheets (Verovio)", "task": task, "image_root": root},
           "categories": [{"id": k, "name": n} for k, n in enumerate(names)], "images": [], "annotations": []}
    for r in recs:
        out["images"].append({"id": r["i"], "file_name": r["file"], "width": r["w"], "height": r["h"]})
        rows = [(*b, 0) for b in r["staff"]] if task == "staff" else r["sym"]
        for x0, y0, x1, y1, c in rows:
            if x1 - x0 < 1 or y1 - y0 < 1:
                continue
            out["annotations"].append({"id": len(out["annotations"]) + 1, "image_id": r["i"], "category_id": int(c),
                                       "bbox": [x0, y0, x1 - x0, y1 - y0], "area": (x1 - x0) * (y1 - y0), "iscrowd": 0})
    return out


def _work(args):
    return make(*args)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out_dir")
    ap.add_argument("n", type=int)
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--overlays")
    ap.add_argument("--workers", type=int, default=14)
    a = ap.parse_args()
    os.makedirs(os.path.join(a.out_dir, "images"), exist_ok=True)
    with Pool(a.workers) as p:
        recs = p.map(_work, [(i, a.out_dir) for i in range(a.start, a.start + a.n)], chunksize=8)
    if a.overlays:
        os.makedirs(a.overlays, exist_ok=True)
        for r in recs[:20]:
            overlay(r, a.out_dir, a.overlays)
    root = os.path.abspath(os.path.join(a.out_dir, "images"))
    splits = {"train": [r for r in recs if r["i"] % 20 != 0], "val": [r for r in recs if r["i"] % 20 == 0]}
    for split, rs in splits.items():
        for task in ("staff", "symbol"):
            json.dump(coco(rs, task, root), open(os.path.join(a.out_dir, f"{task}-{split}.json"), "w"))
        json.dump([n for r in rs for n in r["notes"]], open(os.path.join(a.out_dir, f"notes-{split}.json"), "w"))
    from collections import Counter
    cnt = Counter(SYMBOL_CLASSES[int(s[4])] for r in recs for s in r["sym"])
    print(f"pages {len(recs)} (train {len(splits['train'])}, val {len(splits['val'])}); "
          f"staves {sum(len(r['staff']) for r in recs)}; notes {sum(len(r['notes']) for r in recs)}")
    for n in SYMBOL_CLASSES:
        print(f"  {n}: {cnt.get(n, 0)}")


if __name__ == "__main__":
    main()
