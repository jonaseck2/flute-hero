"""Staff-detector dataset at a chosen input side (v2 plan Task 2), staff boxes only.

build_yolo_data.py stores staff pages with the longest side 640 (and builds the symbol strips too). Training at
960 needs pages stored at 960, and the dense synthetic pages (make_staff_pages.py) added. Sources: DeepScoresV2,
the first synthetic pages, and the dense pages.

Usage: python build_staff_data.py PRIVATE SIDE [--workers W]   -> PRIVATE/yolo/staff<SIDE>/{train,val,annotations}
"""
import argparse
import os
from collections import Counter
from multiprocessing import Pool

import cv2

from build_yolo_data import load, write_coco

SOURCES = (("ds2", "deepscores"), ("synth", "synth"), ("dense", "synth_dense"))


def jobs(private):
    out = []
    for src, sub in SOURCES:
        for split in ("train", "val"):
            path = f"{private}/data/{sub}/staff-{split}.json"
            if not os.path.exists(path):
                continue
            st, by = load(path)
            root = st["info"]["image_root"]
            for im in st["images"]:
                out.append({"src": src, "split": split, "path": os.path.join(root, im["file_name"]),
                            "id": f"{src}-{im['id']}", "staff": [b[:4] for b in by[im["id"]]]})
    return out


def page(job, private, side):
    img = cv2.imread(job["path"], cv2.IMREAD_GRAYSCALE)
    if img is None:
        return None
    h, w = img.shape
    s = side / max(h, w)
    small = cv2.resize(img, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)
    name = f"{job['id']}.jpg"
    cv2.imwrite(f"{private}/yolo/staff{side}/{job['split']}/{name}", small, [cv2.IMWRITE_JPEG_QUALITY, 95])
    return {"split": job["split"], "src": job["src"], "file": name, "w": small.shape[1], "h": small.shape[0],
            "boxes": [[v * s for v in b] for b in job["staff"]]}


def _work(a):
    return page(*a)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("private")
    ap.add_argument("side", type=int)
    ap.add_argument("--workers", type=int, default=14)
    a = ap.parse_args()
    d = f"{a.private}/yolo/staff{a.side}"
    for sub in ("train", "val", "annotations"):
        os.makedirs(f"{d}/{sub}", exist_ok=True)
    with Pool(a.workers) as p:
        res = [r for r in p.map(_work, [(j, a.private, a.side) for j in jobs(a.private)], chunksize=8) if r]
    for split in ("train", "val"):
        rs = [r for r in res if r["split"] == split]
        st = write_coco(rs, ["staff"], f"{d}/annotations/{split}.json", "staff")
        print(f"{split}: pages {len(rs)} {dict(Counter(r['src'] for r in rs))}; staff boxes {len(st['annotations'])}")


if __name__ == "__main__":
    main()
