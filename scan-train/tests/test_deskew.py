import cv2
import numpy as np
import pytest

from deskew import estimate_skew, deskew, pad_to_aspect


def test_pad_to_aspect_pads_wide_crops_only():
    wide = np.full((200, 2800), 180, np.uint8)
    wide[90:110] = 0
    out, top, left = pad_to_aspect(wide)
    assert left == 140 and out.shape == (1540, 3080) and top == 670
    assert (out[top + 90:top + 110, left:left + 2800] == 0).all() and out[0, 0] == 180  # content kept, paper border
    assert (out[top + 90:top + 110, :left] == 180).all()                 # side margin: the staff no longer touches the edge
    page, t, lf = pad_to_aspect(np.full((1327, 2842), 200, np.uint8))   # wide page: no side margin
    assert page.shape == (1421, 2842) and t == 47 and lf == 0
    tall = np.zeros((900, 1200), np.uint8)
    same, t, lf = pad_to_aspect(tall)
    assert same is tall and t == 0 and lf == 0
from melody import random_melody
from render import render_page


@pytest.fixture(scope="module")
def page():
    m = random_melody(3)
    img, staff, sym, notes = render_page(m, 3)
    return img, staff


@pytest.mark.parametrize("theta", [-9.0, -4.5, 0.0, 2.0, 7.5])
def test_estimate_skew_recovers_rotation(page, theta):
    img, _ = page
    h, w = img.shape
    R = cv2.getRotationMatrix2D((w / 2, h / 2), theta, 1.0)
    rot = cv2.warpAffine(img, R, (w, h), borderValue=255)
    assert estimate_skew(rot) == pytest.approx(theta, abs=0.3)


def test_deskew_returns_points_to_their_layout(page):
    img, staff = page
    h, w = img.shape
    R = cv2.getRotationMatrix2D((w / 2, h / 2), 8.0, 1.0)
    rot = cv2.warpAffine(img, R, (w, h), borderValue=255)
    orig = np.c_[staff[:, 0], staff[:, 1]]                       # staff top-left corners as points
    moved = np.c_[orig, np.ones(len(orig))] @ R.T
    out, boxes, angle = deskew(rot, np.c_[moved, moved])          # zero-size boxes carry points
    assert angle == pytest.approx(8.0, abs=0.3)
    back = boxes[:, :2]
    # upright again: the points differ from the originals by one translation only (within 0.6% of distance)
    d = (back - back[0]) - (orig - orig[0])
    assert np.abs(d).max() <= 0.006 * np.abs(orig - orig[0]).max() + 1.0
