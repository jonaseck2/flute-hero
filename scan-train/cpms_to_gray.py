"""CPMS test line images -> .gray/.dim (raw grey bytes; "w h") for the TypeScript evaluation.

Usage: python cpms_to_gray.py PRIVATE
Reads PRIVATE/data/cpms/sequences-test.json, writes PRIVATE/data/cpms/test-gray/<id>.{gray,dim}.
"""
import json
import os
import sys

import cv2


def main(private):
    items = json.load(open(f"{private}/data/cpms/sequences-test.json"))
    out = f"{private}/data/cpms/test-gray"
    os.makedirs(out, exist_ok=True)
    for it in items:
        img = cv2.imread(it["image"], cv2.IMREAD_GRAYSCALE)
        open(f"{out}/{it['id']}.gray", "wb").write(img.tobytes())
        open(f"{out}/{it['id']}.dim", "w").write(f"{img.shape[1]} {img.shape[0]}")
    print(len(items), "line images ->", out)


if __name__ == "__main__":
    main(sys.argv[1])
