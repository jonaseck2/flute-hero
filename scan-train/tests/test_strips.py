import numpy as np
import pytest

from melody import random_melody
from render import render_page
from strips import STRIP_H, STRIP_SPACING, estimate_spacing, staff_strip, to_strip


def synthetic_staff(spacing, w=2000, h=700, top=250, thick=3):
    img = np.full((h, w), 255, np.uint8)
    for k in range(5):
        y = int(round(top + k * spacing))
        img[y:y + thick, 100:w - 100] = 0
    box = np.array([100, top, w - 100, top + 4 * spacing + thick], np.float64)
    return img, box


def test_strip_spacing():
    img, box = synthetic_staff(30)
    strip, tf = staff_strip(img, box, 30.0)
    assert strip.shape[0] == STRIP_H
    full = np.array([0, 0, strip.shape[1], strip.shape[0]], np.float64)
    assert estimate_spacing(strip, full) == pytest.approx(STRIP_SPACING, abs=0.5)


@pytest.mark.parametrize("spacing", [9.0, 14.5, 22.0, 31.0])
def test_estimate_spacing_synthetic(spacing):
    img, box = synthetic_staff(spacing, thick=2)
    assert estimate_spacing(img, box) == pytest.approx(spacing, abs=0.5)


def test_estimate_spacing_on_render():
    for seed in range(3):
        img, staff, sym, notes = render_page(random_melody(seed), seed)
        true = notes[0]["spacing"]
        for box in staff:
            assert estimate_spacing(img, box) == pytest.approx(true, abs=0.6)


def test_strip_transform_puts_heads_on_ink():
    img, staff, sym, notes = render_page(random_melody(5), 5)
    sp = notes[0]["spacing"]
    hits, total = 0, 0
    for box in staff:
        strip, tf = staff_strip(img, box, sp)
        for n in notes:
            filled = n["type"] in ("quarter", "eighth", "sixteenth")   # half/whole heads are hollow
            if filled and box[1] - 4 * sp <= n["y"] <= box[3] + 4 * sp:
                u, v = to_strip(tf, n["x"], n["y"])
                total += 1
                hits += strip[int(round(v)), int(round(u))] < 128
    assert total > 10 and hits / total >= 0.95
