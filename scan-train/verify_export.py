"""Check an exported YOLOX ONNX file against the PyTorch checkpoint on one validation image.

Usage: python verify_export.py EXP_FILE CKPT ONNX
Prints the max abs difference of the raw outputs, and the max box-corner difference (px) of the decoded,
NMS-filtered detections. The plan's bar: same boxes within 1 px.
"""
import importlib.util
import json
import os
import sys

import cv2
import numpy as np
import onnxruntime as ort
import torch

from detect import decode, letterbox


def main(exp_file, ckpt, onnx_path):
    spec = importlib.util.spec_from_file_location("exp", exp_file)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    exp = mod.Exp()
    model = exp.get_model()
    # our own checkpoint; YOLOX stores numpy scalars, which torch>=2.6 refuses under weights_only=True
    model.load_state_dict(torch.load(ckpt, map_location="cpu", weights_only=False)["model"])
    model.eval()
    model.head.decode_in_inference = True
    val = json.load(open(os.path.join(exp.data_dir, "annotations", exp.val_ann)))
    im = val["images"][0]
    img = cv2.imread(os.path.join(exp.data_dir, "val", im["file_name"]), cv2.IMREAD_GRAYSCALE)
    x, r = letterbox(img, *exp.test_size)
    with torch.no_grad():
        pt = model(torch.from_numpy(x)).numpy()[0]
    ox = ort.InferenceSession(onnx_path).run(None, {ort.InferenceSession(onnx_path).get_inputs()[0].name: x})[0][0]
    print(f"raw output max |diff| {np.abs(pt - ox).max():.5f} over {pt.shape}")
    a = decode(pt, r, exp.test_conf, exp.nmsthre)
    b = decode(ox, r, exp.test_conf, exp.nmsthre)
    print(f"detections torch {len(a)} onnx {len(b)}")
    if len(a) and len(a) == len(b):
        a, b = a[np.lexsort(a[:, :2].T)], b[np.lexsort(b[:, :2].T)]
        print(f"max box corner |diff| {np.abs(a[:, :4] - b[:, :4]).max():.3f} px; classes equal {bool((a[:, 4] == b[:, 4]).all())}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
