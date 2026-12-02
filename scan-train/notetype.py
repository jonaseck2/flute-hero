"""Note-type classifier: a crop around a notehead in the 12-px-spacing strip -> whole/half/quarter/eighth/sixteenth.

Crop: 4 spacings left and right, 5 above and below the head centre, white padding, area-resized to 64x48
(H x W). Network input: (255 - pixel) / 255, so ink is positive. Dots are not classified here; the
symbol detector's augmentationDot decides them.

Usage:
  python notetype.py build PRIVATE      # synth crops -> PRIVATE/data/notetype/{train,val}.npz
  python notetype.py train PRIVATE      # -> PRIVATE/models/notetype.pt, prints val accuracy + confusion
  python notetype.py export PRIVATE     # -> PRIVATE/models/notetype.onnx, checks argmax parity on 100 crops
"""
import json
import os
import sys
from collections import defaultdict

import cv2
import numpy as np

from classes import NOTE_TYPES
from strips import STRIP_SPACING, estimate_spacing, staff_strip, to_strip

CROP_H, CROP_W = 64, 48
HALF_W, HALF_H = 4 * STRIP_SPACING, 5 * STRIP_SPACING   # 48 x 60 strip px each side


def crop_head(strip, u, v):
    x0, y0 = int(round(u)) - HALF_W, int(round(v)) - HALF_H
    w, h = 2 * HALF_W, 2 * HALF_H
    out = np.full((h, w), 255, np.uint8)
    H, W = strip.shape
    sx0, sy0, sx1, sy1 = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if sx1 > sx0 and sy1 > sy0:
        out[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = strip[sy0:sy1, sx0:sx1]
    return cv2.resize(out, (CROP_W, CROP_H), interpolation=cv2.INTER_AREA)


def to_input(crops):
    return (255.0 - np.asarray(crops, np.float32)) / 255.0


try:
    import torch
    import torch.nn as nn

    class NoteTypeNet(nn.Module):
        def __init__(self, n=len(NOTE_TYPES)):
            super().__init__()
            def blk(a, b):
                return nn.Sequential(nn.Conv2d(a, b, 3, padding=1), nn.BatchNorm2d(b), nn.ReLU(inplace=True),
                                     nn.Conv2d(b, b, 3, padding=1), nn.BatchNorm2d(b), nn.ReLU(inplace=True),
                                     nn.MaxPool2d(2))
            self.f = nn.Sequential(blk(1, 16), blk(16, 32), blk(32, 64))      # 64x48 -> 8x6
            self.h = nn.Sequential(nn.Flatten(), nn.Dropout(0.3), nn.Linear(64 * 8 * 6, 128), nn.ReLU(inplace=True),
                                   nn.Dropout(0.3), nn.Linear(128, n))

        def forward(self, x):
            return self.h(self.f(x))
except ImportError:  # render-only environments
    NoteTypeNet = None


def _page_crops(args):
    path, staff, notes = args
    img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    out = []
    for box in staff:
        sp = estimate_spacing(img, box)
        if not 4 <= sp <= 60:
            continue
        strip, tf = staff_strip(img, box, sp)
        for n in notes:
            if box[1] - 4 * sp <= n["y"] <= box[3] + 4 * sp:
                u, v = to_strip(tf, n["x"], n["y"])
                out.append((crop_head(strip, u, v), NOTE_TYPES.index(n["type"])))
    return out


def build(private):
    from multiprocessing import Pool
    os.makedirs(f"{private}/data/notetype", exist_ok=True)
    for split in ("train", "val"):
        st = json.load(open(f"{private}/data/synth/staff-{split}.json"))
        notes = json.load(open(f"{private}/data/synth/notes-{split}.json"))
        root = st["info"]["image_root"]
        by_img = defaultdict(list)
        for a in st["annotations"]:
            x, y, w, h = a["bbox"]
            by_img[a["image_id"]].append((x, y, x + w, y + h))
        nb = defaultdict(list)
        for n in notes:
            nb[n["image"]].append(n)
        jobs = [(os.path.join(root, im["file_name"]), by_img[im["id"]], nb[im["file_name"]]) for im in st["images"]]
        with Pool(14) as p:
            res = [c for page in p.map(_page_crops, jobs, chunksize=8) for c in page]
        X = np.stack([c for c, _ in res])
        y = np.array([t for _, t in res], np.int64)
        np.savez_compressed(f"{private}/data/notetype/{split}.npz", X=X, y=y)
        print(split, X.shape, {NOTE_TYPES[k]: int((y == k).sum()) for k in range(len(NOTE_TYPES))})


def _augment(x, rng):
    """x: (B,64,48) float ink in [0,1]. Small shift (head localisation error), contrast, blur, noise."""
    out = np.empty_like(x)
    for i in range(len(x)):
        a = x[i]
        dx, dy = rng.integers(-2, 3), rng.integers(-2, 3)
        a = np.roll(np.roll(a, dy, 0), dx, 1)
        if rng.random() < 0.4:
            a = cv2.GaussianBlur(a, (0, 0), rng.uniform(0.4, 1.2))
        a = a * rng.uniform(0.6, 1.1) + rng.normal(0, 0.03, a.shape)
        out[i] = np.clip(a, 0, 1)
    return out


def confusion(y, p, n=len(NOTE_TYPES)):
    m = np.zeros((n, n), np.int64)
    np.add.at(m, (y, p), 1)
    return m


def train(private, epochs=12, bs=512):
    dev = "cuda"
    tr = np.load(f"{private}/data/notetype/train.npz")
    va = np.load(f"{private}/data/notetype/val.npz")
    Xtr, ytr = to_input(tr["X"]), tr["y"]
    Xva, yva = to_input(va["X"]), va["y"]
    counts = np.bincount(ytr, minlength=len(NOTE_TYPES)).astype(np.float64)
    w = torch.tensor((counts.sum() / np.maximum(counts, 1)) ** 0.5, dtype=torch.float32, device=dev)
    net = NoteTypeNet().to(dev)
    opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=epochs * (len(Xtr) // bs + 1))
    lossf = nn.CrossEntropyLoss(weight=w / w.mean())
    rng = np.random.default_rng(0)
    for ep in range(epochs):
        net.train()
        perm = rng.permutation(len(Xtr))
        for k in range(0, len(perm), bs):
            idx = perm[k:k + bs]
            xb = torch.from_numpy(_augment(Xtr[idx], rng)[:, None]).to(dev)
            loss = lossf(net(xb), torch.from_numpy(ytr[idx]).to(dev))
            opt.zero_grad()
            loss.backward()
            opt.step()
            sched.step()
        p = predict(net, Xva, dev)
        print(f"epoch {ep + 1}: loss {loss.item():.3f} val acc {(p == yva).mean():.4f}", flush=True)
    torch.save(net.state_dict(), f"{private}/models/notetype.pt")
    m = confusion(yva, p)
    print("val confusion (rows true, cols predicted):", NOTE_TYPES)
    for r, name in zip(m, NOTE_TYPES):
        print(f"  {name:>9}: {r.tolist()}")


def predict(net, X, dev="cuda", bs=2048):
    net.eval()
    out = []
    with torch.no_grad():
        for k in range(0, len(X), bs):
            out.append(net(torch.from_numpy(X[k:k + bs][:, None]).to(dev)).argmax(1).cpu().numpy())
    return np.concatenate(out)


def export(private):
    import onnxruntime as ort
    net = NoteTypeNet()
    net.load_state_dict(torch.load(f"{private}/models/notetype.pt", map_location="cpu"))
    net.eval()
    path = f"{private}/models/notetype.onnx"
    torch.onnx.export(net, torch.zeros(1, 1, CROP_H, CROP_W), path, opset_version=17, input_names=["crop"],
                      output_names=["logits"], dynamic_axes={"crop": {0: "n"}, "logits": {0: "n"}})
    va = np.load(f"{private}/data/notetype/val.npz")
    X = to_input(va["X"][:100])[:, None]
    pt = net(torch.from_numpy(X)).argmax(1).numpy()
    ox = ort.InferenceSession(path).run(None, {"crop": X})[0].argmax(1)
    print(f"onnx argmax parity on 100 crops: {(pt == ox).sum()}/100")


if __name__ == "__main__":
    cmd, private = sys.argv[1], sys.argv[2]
    os.makedirs(f"{private}/models", exist_ok=True)
    {"build": build, "train": train, "export": export}[cmd](private)
