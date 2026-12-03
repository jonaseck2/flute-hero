"""Sequence arm: CRNN-CTC reading a staff strip (160 px tall, 12 px line spacing) as tokens (seq_tokens.VOCAB).

Conv stack: height 160 -> 1, width / 4 (one time step per 4 strip px = 1/3 spacing); BiLSTM 2 x 256; linear to
the vocabulary + CTC blank (index 0). Input (255 - px) / 255, white padding on the right for batching.

Usage:
  python seq_model.py train PRIVATE [--epochs N] [--name NAME] [--scale-jitter]  -> PRIVATE/models/NAME.pt (default seq)
  python seq_model.py export PRIVATE [--name NAME]  -> PRIVATE/models/NAME.onnx; greedy-decode parity on 50 strips
--scale-jitter (v2): each training strip is resized horizontally by 0.5-1.3 (height and line spacing kept), because
the first model lost 8 of 25 notes on a page squeezed to 0.55 of its width.
"""
import argparse
import json
import os
import random
import time

import cv2
import numpy as np
import torch
import torch.nn as nn

from seq_tokens import INDEX, VOCAB

H = 160
CPMS_OVERSAMPLE = 8
SCALE_LO, SCALE_HI = 0.5, 1.3


def scale_jitter(img, n_tokens, rng):
    """Resize the strip horizontally by a random factor in [SCALE_LO, SCALE_HI]. CTC needs at least 2 * tokens + 1
    time steps (a blank between repeats), one per 4 px, so the squeeze stops where that would no longer hold."""
    h, w = img.shape
    lo = max(SCALE_LO, 4 * (2 * n_tokens + 1) / w)
    if lo >= SCALE_HI:
        return img
    nw = max(4, round(w * rng.uniform(lo, SCALE_HI)))
    return cv2.resize(img, (nw, h), interpolation=cv2.INTER_AREA if nw < w else cv2.INTER_LINEAR)


class CRNN(nn.Module):
    def __init__(self, n_out=len(VOCAB) + 1):
        super().__init__()
        def c(a, b):
            return [nn.Conv2d(a, b, 3, padding=1), nn.BatchNorm2d(b), nn.ReLU(inplace=True)]
        self.cnn = nn.Sequential(
            *c(1, 32), nn.MaxPool2d(2, 2),                 # 80 x W/2
            *c(32, 64), nn.MaxPool2d(2, 2),                # 40 x W/4
            *c(64, 128), *c(128, 128), nn.MaxPool2d((2, 1)),  # 20
            *c(128, 192), *c(192, 192), nn.MaxPool2d((2, 1)),  # 10
            *c(192, 256), nn.MaxPool2d((2, 1)),            # 5
            nn.Conv2d(256, 256, (5, 1)), nn.BatchNorm2d(256), nn.ReLU(inplace=True),  # 1
        )
        self.rnn = nn.LSTM(256, 256, num_layers=2, bidirectional=True, batch_first=True, dropout=0.2)
        self.fc = nn.Linear(512, n_out)

    def forward(self, x):                                  # x: (B, 1, 160, W) -> (B, W/4, n_out) log-probs
        f = self.cnn(x).squeeze(2).permute(0, 2, 1)
        y, _ = self.rnn(f)
        return self.fc(y).log_softmax(-1)


def load_rows(private, split):
    rows = [json.loads(l) for l in open(f"{private}/data/seq/{split}.jsonl")]
    for r in rows:
        r["path"] = f"{private}/data/seq/{split}/{r['file']}"
    return rows


def augment(img, rng):
    img = img.astype(np.float32)
    if rng.random() < 0.5:
        img = cv2.GaussianBlur(img, (0, 0), rng.uniform(0.3, 1.2))
    img = img * rng.uniform(0.7, 1.1) + rng.uniform(-25, 25) + np.random.normal(0, rng.uniform(0, 6), img.shape)
    dy = rng.randint(-3, 3)
    img = np.roll(img, dy, 0)
    return np.clip(img, 0, 255).astype(np.uint8)


def batch(rows, rng=None, jitter=False):
    imgs = [cv2.imread(r["path"], cv2.IMREAD_GRAYSCALE) for r in rows]
    if rng and jitter:
        imgs = [scale_jitter(i, len(r["tokens"]), rng) for i, r in zip(imgs, rows)]
    if rng:
        imgs = [augment(i, rng) for i in imgs]
    w = max(i.shape[1] for i in imgs)
    w = (w + 3) // 4 * 4
    x = np.zeros((len(imgs), 1, H, w), np.float32)
    for k, i in enumerate(imgs):
        x[k, 0, :, :i.shape[1]] = (255.0 - i) / 255.0
    tgt = [torch.tensor([INDEX[t] for t in r["tokens"]], dtype=torch.long) for r in rows]
    return torch.from_numpy(x), tgt, [i.shape[1] // 4 for i in imgs]


def greedy(logp, length):
    ids = logp[:length].argmax(-1).tolist()
    out, prev = [], 0
    for i in ids:
        if i != prev and i != 0:
            out.append(VOCAB[i - 1])
        prev = i
    return out


def edit(a, b):
    d = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        p, d[0] = d[0], i
        for j in range(1, len(b) + 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] != b[j - 1]))
    return d[len(b)]


def evaluate(net, rows, dev, bs=32):
    net.eval()
    errs, toks = 0, 0
    with torch.no_grad():
        for k in range(0, len(rows), bs):
            part = rows[k:k + bs]
            x, _, lens = batch(part)
            lp = net(x.to(dev)).cpu()
            for r, l, L in zip(part, lp, lens):
                errs += edit(greedy(l, L), r["tokens"])
                toks += len(r["tokens"])
    return errs / max(1, toks)


def width_batches(rows, budget):
    """Batches of similar width, at most `budget` padded pixel columns each (batch size x widest strip).

    Each batch is padded to its widest strip. Mixed at random, the 2-3k px CPMS lines padded most batches to
    their width; full-resolution activations then overflowed the 16 GB card and the WSL driver spilled to
    system memory (100% "busy" at 79 W, 40 min per epoch). Sorted by width, a batch stays within budget.
    """
    out, cur = [], []
    for r in sorted(rows, key=lambda r: (r["w"], r["file"])):
        if cur and (len(cur) + 1) * r["w"] > budget:
            out.append(cur)
            cur = []
        cur.append(r)
    if cur:
        out.append(cur)
    return out


def train(private, epochs=30, budget=16 * 1024, name="seq", jitter=False):
    dev = "cuda"
    rng = random.Random(0)
    tr = load_rows(private, "train")
    va = load_rows(private, "val")
    tr = [r for r in tr if r["src"] == "synth"] + [r for r in tr if r["src"] == "cpms"] * CPMS_OVERSAMPLE
    for r in tr + va:
        r["w"] = cv2.imread(r["path"], cv2.IMREAD_GRAYSCALE).shape[1]
    va_syn = [r for r in va if r["src"] == "synth"]
    va_cp = [r for r in va if r["src"] == "cpms"]
    net = CRNN().to(dev)
    print("params", sum(p.numel() for p in net.parameters()), flush=True)
    opt = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=1e-4)
    batches = width_batches(tr, budget)
    print("train strips", len(tr), "batches", len(batches), "widest", max(r["w"] for r in tr), flush=True)
    steps = epochs * len(batches)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 1e-3, total_steps=steps, pct_start=0.1)
    ctc = nn.CTCLoss(blank=0, zero_infinity=True)
    best = 1e9
    for ep in range(epochs):
        net.train()
        rng.shuffle(batches)
        t0 = time.time()
        for part in batches:
            x, tgt, lens = batch(part, rng, jitter)
            lp = net(x.to(dev)).permute(1, 0, 2)                   # (T, B, C) for CTC
            loss = ctc(lp, torch.cat(tgt).to(dev), torch.tensor(lens), torch.tensor([len(t) for t in tgt]))
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(net.parameters(), 5.0)
            opt.step()
            sched.step()
        s, c = evaluate(net, va_syn, dev), evaluate(net, va_cp, dev)
        print(f"epoch {ep + 1}: loss {loss.item():.3f} token error synth val {100 * s:.2f}% cpms val {100 * c:.2f}% ({time.time() - t0:.0f} s)", flush=True)
        if c + s < best:
            best = c + s
            torch.save(net.state_dict(), f"{private}/models/{name}.pt")
    print("best (synth + cpms token error)", round(100 * best, 2))


def export(private, name="seq"):
    import onnxruntime as ort
    net = CRNN()
    net.load_state_dict(torch.load(f"{private}/models/{name}.pt", map_location="cpu"))
    net.eval()
    path = f"{private}/models/{name}.onnx"
    torch.onnx.export(net, torch.zeros(1, 1, H, 1024), path, opset_version=17, input_names=["strip"],
                      output_names=["logp"], dynamic_axes={"strip": {3: "w"}, "logp": {1: "t"}}, dynamo=False)
    s = ort.InferenceSession(path)
    rows = load_rows(private, "val")[:50]
    same = 0
    for r in rows:
        x, _, lens = batch([r])
        a = greedy(net(x)[0], lens[0])
        b = greedy(torch.from_numpy(s.run(None, {"strip": x.numpy()})[0][0]), lens[0])
        same += a == b
    print(f"onnx greedy parity on 50 strips: {same}/50; size {os.path.getsize(path) / 1e6:.2f} MB")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd")
    ap.add_argument("private")
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--name", default="seq")
    ap.add_argument("--scale-jitter", action="store_true")
    a = ap.parse_args()
    train(a.private, a.epochs, name=a.name, jitter=a.scale_jitter) if a.cmd == "train" else export(a.private, a.name)
