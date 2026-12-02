"""Strips + token sequences for the sequence arm.

Synthetic: every staff of the generated pages (data/synth), labels from the stored boxes and notes.
CPMS training lines (real phone photos): deskew -> staff detector -> strip, as at inference; tokens from the
.semantic label. Every 10th CPMS line goes to val, so validation has real photos too. CPMS test lines are
never touched here.

Usage: python build_seq_data.py PRIVATE [--workers W]
Writes PRIVATE/data/seq/{train,val}/<name>.png and PRIVATE/data/seq/{train,val}.jsonl ({file, tokens, src}).
"""
import argparse
import json
import os
from collections import Counter, defaultdict
from multiprocessing import Pool

import cv2
import numpy as np

from deskew import estimate_skew, pad_to_aspect, rotate
from seq_tokens import INDEX, cpms_tokens, staff_tokens
from strips import estimate_spacing, staff_strip

_DET = None


def _detector(private):
    global _DET
    if _DET is None:
        from detect import Detector
        _DET = Detector(f"{private}/models/staff.onnx", 640, 640, conf=0.3, iou=0.45)
    return _DET


def synth_jobs(private, split):
    st = json.load(open(f"{private}/data/synth/staff-{split}.json"))
    sy = json.load(open(f"{private}/data/synth/symbol-{split}.json"))
    notes = json.load(open(f"{private}/data/synth/notes-{split}.json"))
    root = st["info"]["image_root"]
    sb, yb, nb = defaultdict(list), defaultdict(list), defaultdict(list)
    for a in st["annotations"]:
        x, y, w, h = a["bbox"]; sb[a["image_id"]].append((x, y, x + w, y + h))
    for a in sy["annotations"]:
        x, y, w, h = a["bbox"]; yb[a["image_id"]].append((x, y, x + w, y + h, a["category_id"]))
    for n in notes:
        nb[n["image"]].append(n)
    return [("synth", split, os.path.join(root, im["file_name"]), f"synth-{im['id']}", sb[im["id"]], yb[im["id"]],
             nb[im["file_name"]]) for im in st["images"]]


def synth_page(job, private):
    _, split, path, name, staves, sym, notes = job
    img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    sym = np.array(sym, np.float32).reshape(-1, 5)
    out = []
    for k, box in enumerate(staves):
        sp = estimate_spacing(img, box)
        if not 4 <= sp <= 60:
            continue
        toks = staff_tokens(box, sym, notes, sp)
        if not toks:
            continue
        strip, _ = staff_strip(img, box, sp)
        f = f"{name}-s{k}.png"
        cv2.imwrite(f"{private}/data/seq/{split}/{f}", strip)
        out.append((split, {"file": f, "tokens": toks, "src": "synth"}))
    return out


def cpms_line(job, private):
    _, split, path, name, toks = job
    img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    if img is None or not toks:
        return []
    up, _, _ = rotate(img, None, -estimate_skew(img))
    up, _, _ = pad_to_aspect(up)
    det = _detector(private)(up)
    if not len(det):
        return []
    box = det[np.argmax(det[:, 5]), :4]
    sp = estimate_spacing(up, box)
    if not 4 <= sp <= 60:
        return []
    strip, _ = staff_strip(up, box, sp)
    f = f"cpms-{name}.png"
    cv2.imwrite(f"{private}/data/seq/{split}/{f}", strip)
    return [(split, {"file": f, "tokens": toks, "src": "cpms"})]


def _work(a):
    job, private = a
    return synth_page(job, private) if job[0] == "synth" else cpms_line(job, private)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("private")
    ap.add_argument("--workers", type=int, default=12)
    a = ap.parse_args()
    p = a.private
    for s in ("train", "val"):
        os.makedirs(f"{p}/data/seq/{s}", exist_ok=True)
    jobs = synth_jobs(p, "train") + synth_jobs(p, "val")
    cp = json.load(open(f"{p}/data/cpms/sequences-train.json"))
    for i, it in enumerate(cp):
        jobs.append(("cpms", "val" if i % 10 == 0 else "train", it["image"], it["id"], cpms_tokens(" ".join(it["tokens"]))))
    with Pool(a.workers) as pool:
        res = [r for page in pool.map(_work, [(j, p) for j in jobs], chunksize=4) for r in page]
    for s in ("train", "val"):
        rows = [r for sp, r in res if sp == s]
        with open(f"{p}/data/seq/{s}.jsonl", "w") as fh:
            for r in rows:
                fh.write(json.dumps(r) + "\n")
        src = Counter(r["src"] for r in rows)
        unknown = sum(1 for r in rows for t in r["tokens"] if t not in INDEX)
        print(f"{s}: {len(rows)} strips {dict(src)}; tokens {sum(len(r['tokens']) for r in rows)}; out-of-vocab {unknown}")
    print("cpms lines in:", len(cp), "strips out:", sum(1 for sp, r in res if r["src"] == "cpms"))


if __name__ == "__main__":
    main()
