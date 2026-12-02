import cv2
import numpy as np
import torch

from melody import random_melody
from notetype import CROP_H, CROP_W, NoteTypeNet, crop_head
from render import render_page
from strips import estimate_spacing, staff_strip, to_strip


def test_crop_is_centred():
    img, staff, sym, notes = render_page(random_melody(11), 11)
    checked = 0
    for box in staff:
        sp = estimate_spacing(img, box)
        strip, tf = staff_strip(img, box, sp)
        for n in notes:
            if n["type"] not in ("quarter", "eighth", "sixteenth") or not (box[1] - 3 * sp <= n["y"] <= box[3] + 3 * sp):
                continue
            u, v = to_strip(tf, n["x"], n["y"])
            c = crop_head(strip, u, v)
            assert c.shape == (CROP_H, CROP_W) and c.dtype == np.uint8
            # open away thin stems and staff lines; the dark blob under the centre is the head, centred
            ink = cv2.morphologyEx((c < 128).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
            _, lab = cv2.connectedComponents(ink)
            k = lab[CROP_H // 2, CROP_W // 2]
            assert k != 0, "no head blob under the crop centre"
            ys, xs = np.nonzero(lab == k)
            assert abs(xs.mean() - (CROP_W - 1) / 2) <= 2 and abs(ys.mean() - (CROP_H - 1) / 2) <= 2, (xs.mean(), ys.mean())
            checked += 1
    assert checked >= 10


def test_net_shapes():
    net = NoteTypeNet()
    out = net(torch.zeros(4, 1, CROP_H, CROP_W))
    assert out.shape == (4, 5)
