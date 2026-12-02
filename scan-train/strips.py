"""Staff strips: the symbol detector's input.

A strip is a staff cut out of the (deskewed) page and scaled so the line spacing is STRIP_SPACING px,
STRIP_H px tall and centred on the staff (4.67 spacings of margin above and below: room for D6 and its
stem). Wider strips are tiled into windows of at most STRIP_W px. The TypeScript twin (src/scan2/strip.ts)
must produce the same pixels: crop with a constant white border, then area-average resize.
"""
import cv2
import numpy as np

STRIP_SPACING = 12
STRIP_H = 160
STRIP_W = 1024
TILE_OVERLAP = 128


def estimate_spacing(img, box):
    """Staff line spacing in px: the most common distance between consecutive dark runs in a column.

    Run-length method (Fujinaga): in each column the staff lines are dark runs one spacing apart, so the mode
    of start-to-start distances between consecutive runs is the spacing. The row-darkness autocorrelation it
    replaces failed on dense, beamed phone photos (CPMS pages: 3.0 or negative spacings).
    The search range does not come from the box height: on phone photos the staff detector's boxes are loose
    (65..243 px tall for one ~23 px spacing), so the range is 4 px up to half the box height (max 60).
    A thin-run filter (leave out beams) was tried and made no difference on CPMS or the tests: removed.
    Returns 0.0 when there is no evidence; callers reject spacings outside 4..60.
    """
    x0, y0, x1, y1 = (float(v) for v in box)
    h = y1 - y0
    lo, hi = 4.0, min(60.0, max(8.0, h / 2))
    H, W = img.shape
    ry0, ry1 = int(max(0, y0 - 0.15 * h)), int(min(H, y1 + 0.15 * h))
    cx0, cx1 = int(max(0, x0 + 0.1 * (x1 - x0))), int(min(W, x1 - 0.1 * (x1 - x0)))
    if ry1 - ry0 < 8 or cx1 - cx0 < 4:
        return 0.0
    reg = np.ascontiguousarray(img[ry0:ry1, cx0:cx1:2])           # every second column is plenty
    dark = cv2.adaptiveThreshold(reg, 1, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 31, 15)
    pad = np.zeros((dark.shape[0] + 2, dark.shape[1]), np.int8)
    pad[1:-1] = dark
    d = np.diff(pad, axis=0)
    sc, sr = np.nonzero(d.T == 1)                                    # run starts, ordered by column then row
    dist = (sr[1:] - sr[:-1])[sc[1:] == sc[:-1]]                     # consecutive starts in the same column
    dist = dist[(dist >= lo) & (dist <= hi)]
    if len(dist) < 5:
        return 0.0
    counts = np.bincount(dist)
    m = int(np.argmax(counts))
    near = dist[np.abs(dist - m) <= 1]
    return float(near.mean())


def estimate_spacing_autocorr(img, box):
    """Previous method (row-darkness autocorrelation), kept to measure the change on existing datasets."""
    x0, y0, x1, y1 = (float(v) for v in box)
    h = y1 - y0
    cx0, cx1 = int(x0 + 0.25 * (x1 - x0)), int(x1 - 0.25 * (x1 - x0))
    ry0, ry1 = int(max(0, y0 - 0.1 * h)), int(min(img.shape[0], y1 + 0.1 * h))
    prof = 255.0 - img[ry0:ry1, max(0, cx0):max(cx0 + 1, cx1)].astype(np.float64).mean(1)
    prof -= prof.mean()
    n = len(prof)
    lo, hi = 3, max(4, int(h / 3))
    ac = np.array([np.dot(prof[:n - k], prof[k:]) / (n - k) for k in range(0, min(hi + 2, n - 1))])
    if len(ac) <= lo:  # box too small to hold a staff: callers reject spacing 0
        return 0.0
    k = lo + int(np.argmax(ac[lo:hi + 1]))
    if 1 <= k < len(ac) - 1:  # parabolic refinement
        a, b, c = ac[k - 1], ac[k], ac[k + 1]
        den = a - 2 * b + c
        if den < 0:
            return k + 0.5 * (a - c) / den
    return float(k)


def staff_strip(img, box, spacing):
    """-> (strip uint8 STRIP_H x W, transform (sx, sy, x0, y0)); page (x, y) -> ((x-x0)*sx, (y-y0)*sy)."""
    s = STRIP_SPACING / float(spacing)
    x0 = int(np.floor(box[0] - spacing))
    x1 = int(np.ceil(box[2] + spacing))
    ch = int(round(STRIP_H / s))
    yc = (box[1] + box[3]) / 2
    y0 = int(round(yc - ch / 2))
    H, W = img.shape
    crop = np.full((ch, x1 - x0), 255, np.uint8)
    sx0, sy0, sx1, sy1 = max(0, x0), max(0, y0), min(W, x1), min(H, y0 + ch)
    if sx1 > sx0 and sy1 > sy0:
        crop[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = img[sy0:sy1, sx0:sx1]
    out_w = max(1, int(round((x1 - x0) * s)))
    strip = cv2.resize(crop, (out_w, STRIP_H), interpolation=cv2.INTER_AREA)
    return strip, (out_w / (x1 - x0), STRIP_H / ch, float(x0), float(y0))


def to_strip(tf, x, y):
    sx, sy, x0, y0 = tf
    return (x - x0) * sx, (y - y0) * sy


def from_strip(tf, u, v):
    sx, sy, x0, y0 = tf
    return u / sx + x0, v / sy + y0


def tiles(width):
    """Start columns of STRIP_W windows covering [0, width) with TILE_OVERLAP overlap."""
    if width <= STRIP_W:
        return [0]
    step = STRIP_W - TILE_OVERLAP
    starts = list(range(0, width - STRIP_W, step)) + [width - STRIP_W]
    return sorted(set(starts))
