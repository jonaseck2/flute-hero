import numpy as np
import pytest

from classes import SYMBOL_INDEX
from melody import random_melody, bars, head_class
from render import render_page
from augment import camera

HEADS = {SYMBOL_INDEX[n] for n in ("noteheadBlack", "noteheadHalf", "noteheadWhole")}


def test_melody_range_and_bars():
    for seed in range(1000):
        m = random_melody(seed)
        assert -2 <= m.key_fifths <= 2
        assert m.time_sig in [(2, 4), (3, 4), (4, 4), (6, 8)]
        bs = bars(m)
        assert 8 <= len(bs) <= 16
        for b in bs:
            assert sum(n[1] for n in b) == pytest.approx(m.bar_len)
        assert all(60 <= n[0] <= 86 for n in m.notes if n[0] is not None)


@pytest.fixture(scope="module")
def pages():
    out = []
    for seed in range(4):
        m = random_melody(seed)
        out.append((m, *render_page(m, seed)))
    return out


def test_render_heads_match_notes(pages):
    for m, img, staff, sym, notes in pages:
        pitched = [n for n in m.notes if n[0] is not None]
        heads = [int(s[4]) for s in sym if int(s[4]) in HEADS]
        assert sorted(heads) == sorted(SYMBOL_INDEX[head_class(n)] for n in pitched)
        assert [n["midi"] for n in notes] == [n[0] for n in pitched]
        assert 1 <= len(staff) <= 4


def test_render_barlines_and_dots(pages):
    for m, img, staff, sym, notes in pages:
        cls = [int(s[4]) for s in sym]
        assert cls.count(SYMBOL_INDEX["barline"]) == len(bars(m))
        assert cls.count(SYMBOL_INDEX["augmentationDot"]) == sum(1 for n in m.notes if n[2])
        assert cls.count(SYMBOL_INDEX["clefG"]) == len(staff)


def test_render_boxes_sit_on_ink(pages):
    for m, img, staff, sym, notes in pages:
        for x0, y0, x1, y1, c in sym:
            patch = img[int(y0):int(np.ceil(y1)) + 1, int(x0):int(np.ceil(x1)) + 1]
            assert patch.min() < 128, (c, x0, y0)


def _ring_mean(img, x0, y0, x1, y1):
    w, h = x1 - x0, y1 - y0
    X0, Y0 = int(max(0, x0 - w)), int(max(0, y0 - h))
    X1, Y1 = int(min(img.shape[1], x1 + w)), int(min(img.shape[0], y1 + h))
    big = img[Y0:Y1, X0:X1].astype(float)
    inner = img[int(y0):int(y1) + 1, int(x0):int(x1) + 1].astype(float)
    return (big.sum() - inner.sum()) / max(1, big.size - inner.size), inner.mean()


def test_camera_keeps_boxes_on_heads(pages):
    for i, (m, img, staff, sym, notes) in enumerate(pages):
        heads = np.array([s[:4] for s in sym if int(s[4]) in HEADS])
        out, moved = camera(img, heads, seed=100 + i)
        assert out.dtype == np.uint8 and out.ndim == 2
        darker = [inner < ring for ring, inner in (_ring_mean(out, *b) for b in moved)]
        assert np.mean(darker) >= 0.95, np.mean(darker)
