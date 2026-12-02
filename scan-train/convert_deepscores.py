"""DeepScoresV2 (dense) -> COCO JSON for the two detector tasks.

Usage: python convert_deepscores.py RAW_DS2_DIR OUT_DIR
Writes OUT_DIR/{staff,symbol}-{train,val,test}.json. Val is every 10th train image by id.
"""
import json
import os
import sys
from collections import Counter

from classes import DS2_STAFF, DS2_TO_SYMBOL, SYMBOL_CLASSES, SYMBOL_INDEX


def _target(task, name):
    if task == "staff":
        return 0 if name == DS2_STAFF else None
    sym = DS2_TO_SYMBOL.get(name)
    return SYMBOL_INDEX[sym] if sym else None


def convert(ds, task, images=None, image_root=""):
    """Convert a DeepScoresV2 dict to a COCO dict for task 'staff' or 'symbol'."""
    if task not in ("staff", "symbol"):
        raise ValueError(task)
    cats = ds["categories"]
    names = ["staff"] if task == "staff" else SYMBOL_CLASSES
    out = {
        "info": {"source": "DeepScoresV2 dense", "task": task, "image_root": image_root},
        "categories": [{"id": i, "name": n} for i, n in enumerate(names)],
        "images": [],
        "annotations": [],
    }
    anns = ds["annotations"]
    for img in images if images is not None else ds["images"]:
        out["images"].append({"id": int(img["id"]), "file_name": img["filename"],
                              "width": img["width"], "height": img["height"]})
        for aid in img["ann_ids"]:
            a = anns[aid]
            t = _target(task, cats[a["cat_id"][0]]["name"])
            if t is None:
                continue
            x0, y0, x1, y1 = (float(v) for v in a["a_bbox"])
            out["annotations"].append({"id": len(out["annotations"]) + 1, "image_id": int(img["id"]),
                                       "category_id": t, "bbox": [x0, y0, x1 - x0, y1 - y0],
                                       "area": (x1 - x0) * (y1 - y0), "iscrowd": 0})
    return out


def split_train(images):
    imgs = sorted(images, key=lambda i: int(i["id"]))
    return [im for k, im in enumerate(imgs) if k % 10 != 0], [im for k, im in enumerate(imgs) if k % 10 == 0]


def main(raw, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    root = os.path.join(raw, "images")
    train = json.load(open(os.path.join(raw, "deepscores_train.json")))
    test = json.load(open(os.path.join(raw, "deepscores_test.json")))
    tr, va = split_train(train["images"])
    for task in ("staff", "symbol"):
        for split, src, imgs in (("train", train, tr), ("val", train, va), ("test", test, test["images"])):
            coco = convert(src, task, imgs, root)
            json.dump(coco, open(os.path.join(out_dir, f"{task}-{split}.json"), "w"))
            per = Counter(coco["categories"][a["category_id"]]["name"] for a in coco["annotations"])
            print(f"{task}-{split}: {len(coco['images'])} images, {len(coco['annotations'])} boxes")
            for n in [c["name"] for c in coco["categories"]]:
                print(f"  {n}: {per.get(n, 0)}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
