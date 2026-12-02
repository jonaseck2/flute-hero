"""Build the YOLOX datasets from DeepScoresV2 (train/val) and the synthetic pages.

staff : whole pages, longest side resized to 640, staff boxes.
symbol: staff strips (strips.py), tiled to <= 1024 px wide, symbol boxes moved into each tile.

DeepScoresV2 draws bar lines but never labels them; mixed with synthetic pages (which do) the detector
would learn bar lines as background. ds2_barlines() labels them: inside a staff, a dark column covering
>= 90% of the staff height that touches no annotated symbol (stems are annotated) is a bar line.

Usage: python build_yolo_data.py PRIVATE_DIR [--overlays N] [--workers W]
Layout (YOLOX COCODataset): PRIVATE_DIR/yolo/<task>/{annotations/<split>.json, <split>/<image>}.
"""
import argparse
import json
import os
from collections import Counter, defaultdict
from multiprocessing import Pool

import cv2
import numpy as np

from classes import SYMBOL_CLASSES, SYMBOL_INDEX
from strips import STRIP_H, STRIP_W, estimate_spacing, staff_strip, tiles, to_strip

STAFF_SIDE = 640
BAR = SYMBOL_INDEX["barline"]


def ds2_barlines(img, staff, others, spacing):
    """Bar-line boxes inside one DS2 staff box. others: boxes of every annotated symbol on the page."""
    x0, y0, x1, y1 = (int(round(v)) for v in staff)
    reg = img[y0:y1, x0:x1] < 170   # DS2 anti-aliases thin bar lines to grey
    if reg.size == 0:
        return []
    cover = reg.mean(0) >= 0.9
    for bx0, by0, bx1, by1 in others:
        if bx1 - bx0 < 2 * spacing and by1 > y0 and by0 < y1:
            cover[max(0, int(bx0) - x0 - 1):max(0, int(np.ceil(bx1)) - x0 + 1)] = False
    cols = np.flatnonzero(cover)
    if len(cols) == 0:
        return []
    groups, start, prev = [], cols[0], cols[0]
    for c in cols[1:]:
        if c - prev > max(1.0, spacing):
            groups.append((start, prev))
            start = c
        prev = c
    groups.append((start, prev))
    return [(x0 + a, y0, x0 + b + 1, y1) for a, b in groups if (b - a + 1) <= 1.2 * spacing]


def load(path):
    d = json.load(open(path))
    by = defaultdict(list)
    for a in d["annotations"]:
        x, y, w, h = a["bbox"]
        by[a["image_id"]].append((x, y, x + w, y + h, a["category_id"]))
    return d, by


def ds2_all_boxes(private):
    """Every raw DS2 annotation box per image filename (stems, slurs, beams ... that our classes drop)."""
    raw = json.load(open(f"{private}/raw/ds2_dense/ds2_dense/deepscores_train.json"))
    names = {str(im["id"]): im["filename"] for im in raw["images"]}
    by = defaultdict(list)
    for a in raw["annotations"].values():
        if a["cat_id"][0] != "135":  # staff
            by[names[str(a["img_id"])]].append(tuple(float(v) for v in a["a_bbox"]))
    return by


def page_jobs(private):
    jobs = []
    ds2_all = ds2_all_boxes(private)
    for src, sub in (("ds2", "deepscores"), ("synth", "synth")):
        for split in ("train", "val"):
            st, st_by = load(f"{private}/data/{sub}/staff-{split}.json")
            sy, sy_by = load(f"{private}/data/{sub}/symbol-{split}.json")
            root = st["info"]["image_root"]
            for im in st["images"]:
                jobs.append({"src": src, "split": split, "path": os.path.join(root, im["file_name"]),
                             "id": f"{src}-{im['id']}", "staff": [b[:4] for b in st_by[im["id"]]],
                             "sym": sy_by[im["id"]],
                             "mask": ds2_all.get(im["file_name"], []) if src == "ds2" else []})
    return jobs


def build_page(job, private):
    img = cv2.imread(job["path"], cv2.IMREAD_GRAYSCALE)
    if img is None:
        return None
    h, w = img.shape
    s = STAFF_SIDE / max(h, w)
    small = cv2.resize(img, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)
    sname = f"{job['id']}.jpg"
    cv2.imwrite(f"{private}/yolo/staff/{job['split']}/{sname}", small, [cv2.IMWRITE_JPEG_QUALITY, 95])
    staff_rec = {"file": sname, "w": small.shape[1], "h": small.shape[0],
                 "boxes": [[v * s for v in b] for b in job["staff"]]}
    sym = list(job["sym"])
    others = job["mask"] or [b[:4] for b in sym]
    tiles_out, added_bars = [], 0
    for k, box in enumerate(job["staff"]):
        sp = estimate_spacing(img, box)
        if not 4 <= sp <= 60:
            continue
        if job["src"] == "ds2":
            bars = ds2_barlines(img, box, others, sp)
            sym += [(*b, BAR) for b in bars]
            added_bars += len(bars)
        strip, tf = staff_strip(img, box, sp)
        moved = []
        for x0, y0, x1, y1, c in sym:
            u0, v0 = to_strip(tf, x0, y0)
            u1, v1 = to_strip(tf, x1, y1)
            moved.append((u0, v0, u1, v1, c))
        for t0 in tiles(strip.shape[1]):
            tile = strip[:, t0:t0 + STRIP_W]
            tw = tile.shape[1]
            boxes = []
            for u0, v0, u1, v1, c in moved:
                a0, b0, a1, b1 = u0 - t0, v0, u1 - t0, v1
                area = max(1e-6, (a1 - a0) * (b1 - b0))
                c0, d0, c1, d1 = max(0, a0), max(0, b0), min(tw, a1), min(STRIP_H, b1)
                if c1 - c0 < 1 or d1 - d0 < 1 or (c1 - c0) * (d1 - d0) / area < 0.6:
                    continue
                boxes.append([c0, d0, c1, d1, int(c)])
            name = f"{job['id']}-s{k}-t{t0}.png"
            cv2.imwrite(f"{private}/yolo/symbol/{job['split']}/{name}", tile)
            tiles_out.append({"file": name, "w": tw, "h": STRIP_H, "boxes": boxes, "spacing": sp})
    return {"split": job["split"], "src": job["src"], "staff": staff_rec, "tiles": tiles_out, "bars": added_bars}


def _work(a):
    return build_page(*a)


def write_coco(recs, names, path, kind):
    out = {"categories": [{"id": i, "name": n} for i, n in enumerate(names)], "images": [], "annotations": []}
    for i, r in enumerate(recs, start=1):
        out["images"].append({"id": i, "file_name": r["file"], "width": r["w"], "height": r["h"]})
        for b in r["boxes"]:
            x0, y0, x1, y1 = b[:4]
            c = b[4] if kind == "symbol" else 0
            out["annotations"].append({"id": len(out["annotations"]) + 1, "image_id": i, "category_id": int(c),
                                       "bbox": [x0, y0, x1 - x0, y1 - y0], "area": (x1 - x0) * (y1 - y0), "iscrowd": 0})
    json.dump(out, open(path, "w"))
    return out


def overlay_tiles(private, recs, n):
    d = f"{private}/overlays/strips"
    os.makedirs(d, exist_ok=True)
    for r in recs[:n]:
        img = cv2.cvtColor(cv2.imread(f"{private}/yolo/symbol/{r['split']}/{r['file']}", 0), cv2.COLOR_GRAY2BGR)
        for x0, y0, x1, y1, c in r["boxes"]:
            col = (255, 0, 255) if c == BAR else (0, 0, 255) if c < 3 else (0, 160, 0)
            cv2.rectangle(img, (int(x0), int(y0)), (int(np.ceil(x1)) - 1, int(np.ceil(y1)) - 1), col, 1)
        cv2.imwrite(f"{d}/{r['file']}", img)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("private")
    ap.add_argument("--overlays", type=int, default=30)
    ap.add_argument("--workers", type=int, default=14)
    ap.add_argument("--limit", type=int, default=0)
    a = ap.parse_args()
    p = a.private
    for task in ("staff", "symbol"):
        for split in ("train", "val"):
            os.makedirs(f"{p}/yolo/{task}/{split}", exist_ok=True)
        os.makedirs(f"{p}/yolo/{task}/annotations", exist_ok=True)
    jobs = page_jobs(p)
    if a.limit:
        jobs = jobs[:a.limit // 2] + [j for j in jobs if j["src"] == "synth"][:a.limit // 2]
    with Pool(a.workers) as pool:
        res = [r for r in pool.map(_work, [(j, p) for j in jobs], chunksize=4) if r]
    for split in ("train", "val"):
        rs = [r for r in res if r["split"] == split]
        st = write_coco([r["staff"] for r in rs], ["staff"], f"{p}/yolo/staff/annotations/{split}.json", "staff")
        tl = [dict(t, split=split) for r in rs for t in r["tiles"]]
        sy = write_coco(tl, SYMBOL_CLASSES, f"{p}/yolo/symbol/annotations/{split}.json", "symbol")
        cnt = Counter(SYMBOL_CLASSES[a["category_id"]] for a in sy["annotations"])
        by_src = Counter(r["src"] for r in rs)
        print(f"{split}: pages {len(rs)} {dict(by_src)}; staff boxes {len(st['annotations'])}; "
              f"strip tiles {len(tl)}; DS2 bar lines found {sum(r['bars'] for r in rs)}")
        print("  " + ", ".join(f"{n} {cnt.get(n, 0)}" for n in SYMBOL_CLASSES))
        if split == "train":
            ds2_tiles = [t for t in tl if t["file"].startswith("ds2")][: a.overlays // 2]
            syn_tiles = [t for t in tl if t["file"].startswith("synth")][: a.overlays // 2]
            overlay_tiles(p, ds2_tiles + syn_tiles, a.overlays)


if __name__ == "__main__":
    main()
