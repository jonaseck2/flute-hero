"""Stage 0: straighten a photo so staff lines run horizontally.

Staff lines are the longest straight dark structures on a sheet. For each candidate angle, project the dark
pixels onto the axis across the lines; at the right angle the five lines of every staff stack into sharp
peaks, so the sum of squared histogram counts is largest. Coarse search over +-12 deg, then a fine one.

Angle convention matches cv2.getRotationMatrix2D: estimate_skew returns the angle a page was rotated by
(positive = counter-clockwise on screen); deskew rotates by its negative. The TypeScript twin in
src/scan2 must give the same angle (parity test).
"""
import cv2
import numpy as np

MAX_DEG = 12.0
WORK_W = 1000
MAX_PTS = 80000


def _dark_points(img):
    s = min(1.0, WORK_W / img.shape[1])
    small = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA) if s < 1 else img
    dark = cv2.adaptiveThreshold(small, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 31, 15)
    ys, xs = np.nonzero(dark)
    if len(xs) > MAX_PTS:
        idx = np.random.default_rng(0).choice(len(xs), MAX_PTS, replace=False)
        xs, ys = xs[idx], ys[idx]
    return xs.astype(np.float64) - small.shape[1] / 2, ys.astype(np.float64), small.shape[0]


def _score(xs, ys, h, deg):
    yp = ys + np.tan(np.deg2rad(deg)) * xs
    hist = np.bincount(np.clip(np.round(yp).astype(np.int64) + h, 0, 3 * h), minlength=3 * h + 1)
    return float((hist.astype(np.float64) ** 2).sum())


def estimate_skew(img) -> float:
    xs, ys, h = _dark_points(img)
    if len(xs) < 50:
        return 0.0
    coarse = np.arange(-MAX_DEG, MAX_DEG + 1e-9, 0.5)
    best = max(coarse, key=lambda d: _score(xs, ys, h, d))
    fine = np.arange(best - 0.5, best + 0.5 + 1e-9, 0.05)
    return float(max(fine, key=lambda d: _score(xs, ys, h, d)))


def rotate(img, boxes, deg):
    """Rotate img by deg (cv2 convention) onto a canvas that keeps every pixel; carry boxes along."""
    h, w = img.shape
    R = cv2.getRotationMatrix2D((w / 2, h / 2), deg, 1.0)
    corners = np.array([[0, 0, 1], [w, 0, 1], [w, h, 1], [0, h, 1]], np.float64) @ R.T
    x0, y0 = corners.min(0)
    x1, y1 = corners.max(0)
    R[:, 2] -= [x0, y0]
    ow, oh = int(np.ceil(x1 - x0)), int(np.ceil(y1 - y0))
    border = int(np.median(np.concatenate([img[0], img[-1], img[:, 0], img[:, -1]])))
    out = cv2.warpAffine(img, R, (ow, oh), flags=cv2.INTER_LINEAR, borderValue=border)
    if boxes is None or len(boxes) == 0:
        return out, np.zeros((0, 4)), R
    b = np.asarray(boxes, np.float64).reshape(-1, 4)
    xs = np.stack([b[:, 0], b[:, 2], b[:, 2], b[:, 0]], 1)
    ys = np.stack([b[:, 1], b[:, 1], b[:, 3], b[:, 3]], 1)
    px = R[0, 0] * xs + R[0, 1] * ys + R[0, 2]
    py = R[1, 0] * xs + R[1, 1] * ys + R[1, 2]
    return out, np.stack([px.min(1), py.min(1), px.max(1), py.max(1)], 1), R


SIDE_MARGIN = 0.05
LINE_RATIO = 4.0


def pad_to_aspect(img, max_ratio=2.0):
    """Pad a very wide image (a crop of a single line) with paper colour: 5% of the width on each side, then
    top and bottom until w/h <= max_ratio.

    The staff detector learned staves on pages with white space around them. On tight one-line crops (CPMS
    lines, 2864 x ~210) it found a staff in 0 of 600 unpadded (spot check 2 of 40), 454 of 600 padded top
    and bottom, and 598 of 600 with the side margins too: a staff touching both edges is not a staff to it.
    A child can drag a crop this tight too. Side margins only for line crops (w/h > LINE_RATIO): on a wide
    page (2842 x 1327) they shrink it further in the 640 px detector input and a short second staff was missed.
    Returns (image, rows added on top, columns added on the left).
    """
    h, w = img.shape
    if int(np.ceil(w / max_ratio)) - h <= 0:
        return img, 0, 0
    border = int(np.median(np.concatenate([img[0], img[-1], img[:, 0], img[:, -1]])))
    left = int(SIDE_MARGIN * w) if w > LINE_RATIO * h else 0
    w2 = w + 2 * left
    need = max(0, int(np.ceil(w2 / max_ratio)) - h)
    top = need // 2
    out = cv2.copyMakeBorder(img, top, need - top, left, left, cv2.BORDER_CONSTANT, value=border)
    return out, top, left


def deskew(img, boxes=None):
    """-> (upright image, boxes moved with it, the estimated skew in degrees)."""
    deg = estimate_skew(img)
    out, nb, _ = rotate(img, boxes, -deg)
    return out, nb, deg
