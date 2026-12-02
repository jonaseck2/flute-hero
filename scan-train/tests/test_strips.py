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
    u0, v0 = to_strip(tf, box[0], box[1])
    u1, v1 = to_strip(tf, box[2], box[3])                  # the staff box in strip coordinates, as scan.ts uses it
    assert estimate_spacing(strip, np.array([u0, v0, u1, v1])) == pytest.approx(STRIP_SPACING, abs=0.5)


@pytest.mark.parametrize("spacing", [9.0, 14.5, 22.0, 31.0])
def test_estimate_spacing_synthetic(spacing):
    img, box = synthetic_staff(spacing, thick=2)
    assert estimate_spacing(img, box) == pytest.approx(spacing, abs=0.5)


@pytest.mark.parametrize("spacing", [12.0, 22.7])
def test_estimate_spacing_with_beams_over_grey_lines(spacing):
    """CPMS phone photos: dense sixteenth beams (solid, black) inside the staff box, staff lines thin and grey.
    The row-darkness autocorrelation peaked at the smallest lag there (spacing 3.0 on real pages)."""
    img, box = synthetic_staff(spacing, thick=2)
    img[img == 0] = 150                                                  # grey, thin staff lines
    top = int(box[1])
    for x0 in range(150, 1850, 160):                                     # beam groups: two thick bars
        img[top - 4:top + int(0.45 * spacing), x0:x0 + 110] = 0
        img[top + int(0.7 * spacing):top + int(1.15 * spacing), x0:x0 + 110] = 0
    assert estimate_spacing(img, box) == pytest.approx(spacing, abs=0.6)


@pytest.mark.parametrize("spacing", [12.0, 22.7])
def test_estimate_spacing_with_uneven_light(spacing):
    """Phone photos: a strong light gradient across the staff box (CPMS pages gave 3.0 or negative spacings)."""
    img, box = synthetic_staff(spacing, thick=2)
    ramp = np.linspace(0, 140, img.shape[0])[:, None]                  # top bright, bottom dark
    shaded = np.clip(img.astype(float) * 0.55 + 100 - ramp + np.random.default_rng(0).normal(0, 6, img.shape), 0, 255).astype(np.uint8)
    assert estimate_spacing(shaded, box) == pytest.approx(spacing, abs=0.6)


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
