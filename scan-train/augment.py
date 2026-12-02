"""Phone-camera look for a rendered page, with boxes carried through the same warp.

camera(img, boxes, seed) -> (img, boxes). boxes is (N,4) x0,y0,x1,y1; a zero-size box carries a point.
Order: paper texture -> pad onto a table -> page curl -> rotation + perspective -> shadow -> blur ->
sensor noise -> JPEG.
"""
import random

import cv2
import numpy as np


def _edge_points(boxes, k=5):
    t = np.linspace(0, 1, k)
    x0, y0, x1, y1 = (boxes[:, i:i + 1] for i in range(4))
    xs = np.concatenate([x0 + (x1 - x0) * t, x0 + (x1 - x0) * t, np.repeat(x0, k, 1), np.repeat(x1, k, 1)], 1)
    ys = np.concatenate([np.repeat(y0, k, 1), np.repeat(y1, k, 1), y0 + (y1 - y0) * t, y0 + (y1 - y0) * t], 1)
    return xs, ys


def camera(img, boxes, seed: int, return_info=False, rotation=None):
    """rotation: force the rotation in degrees (fixtures); None draws it from +-10 like everything else."""
    rng = random.Random(seed)
    nrng = np.random.default_rng(seed)
    boxes = np.asarray(boxes, dtype=np.float64).reshape(-1, 4)
    h, w = img.shape
    page = img.astype(np.float32)

    # paper: low-frequency tint + fine grain
    tint = cv2.resize(nrng.normal(0, 1, (8, 8)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    page = page * (1 - rng.uniform(0, 0.08) * (tint - tint.min()) / (np.ptp(tint) + 1e-6))
    page -= rng.uniform(0, 18)

    # pad onto a table
    m = int(rng.uniform(0.02, 0.10) * max(h, w))
    table = rng.uniform(60, 220)
    canvas = np.full((h + 2 * m, w + 2 * m), table, np.float32)
    canvas += cv2.GaussianBlur(nrng.normal(0, 12, canvas.shape).astype(np.float32), (0, 0), 3)
    canvas[m:m + h, m:m + w] = page
    H, W = canvas.shape
    xs, ys = _edge_points(boxes + [m, m, m, m])

    # cylindrical curl: vertical displacement as a function of x (forward: y' = y + d(x))
    amp = rng.uniform(-1, 1) * 0.02 * h
    d = lambda x: amp * (2 * x / W - 1) ** 2
    gx, gy = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    canvas = cv2.remap(canvas, gx, gy - d(gx).astype(np.float32), cv2.INTER_LINEAR,
                       borderMode=cv2.BORDER_CONSTANT, borderValue=table)
    ys = ys + d(xs)

    # rotation about the centre + perspective corner jitter (up to 8%)
    drawn = rng.uniform(-10, 10)          # always drawn, so a forced rotation leaves the rest of the stream alone
    th = np.deg2rad(drawn if rotation is None else rotation)
    c, s = np.cos(th), np.sin(th)
    src = np.float32([[0, 0], [W, 0], [W, H], [0, H]])
    ctr = np.float32([W / 2, H / 2])
    rot = (src - ctr) @ np.float32([[c, s], [-s, c]]) + ctr
    jit = np.float32([[rng.uniform(-0.08, 0.08) * W, rng.uniform(-0.08, 0.08) * H] for _ in range(4)])
    dst = rot + jit
    dst -= dst.min(0)
    ow, oh = int(np.ceil(dst[:, 0].max())), int(np.ceil(dst[:, 1].max()))
    M = cv2.getPerspectiveTransform(src, dst)
    out = cv2.warpPerspective(canvas, M, (ow, oh), flags=cv2.INTER_LINEAR,
                              borderMode=cv2.BORDER_CONSTANT, borderValue=table)
    pts = cv2.perspectiveTransform(np.stack([xs.ravel(), ys.ravel()], 1)[None].astype(np.float64), M)[0]
    px, py = pts[:, 0].reshape(xs.shape), pts[:, 1].reshape(ys.shape)
    nb = np.stack([px.min(1), py.min(1), px.max(1), py.max(1)], 1)

    # shadow: a soft linear gradient from a random side
    ang = rng.uniform(0, 2 * np.pi)
    gx, gy = np.meshgrid(np.linspace(-1, 1, ow, dtype=np.float32), np.linspace(-1, 1, oh, dtype=np.float32))
    ramp = np.clip((gx * np.cos(ang) + gy * np.sin(ang) + rng.uniform(-0.5, 0.8)) * 1.5, 0, 1)
    out *= 1 - rng.uniform(0, 0.45) * ramp

    # blur: gaussian or motion
    if rng.random() < 0.5:
        out = cv2.GaussianBlur(out, (0, 0), rng.uniform(0.3, 1.8))
    else:
        k = rng.choice([3, 5, 7, 9])
        ker = np.zeros((k, k), np.float32)
        ker[k // 2, :] = 1 / k
        R = cv2.getRotationMatrix2D((k / 2 - 0.5, k / 2 - 0.5), rng.uniform(0, 180), 1)
        ker = cv2.warpAffine(ker, R, (k, k))
        out = cv2.filter2D(out, -1, ker / max(ker.sum(), 1e-6))

    out += nrng.normal(0, rng.uniform(1, 7), out.shape).astype(np.float32)
    out = np.clip(out, 0, 255).astype(np.uint8)
    ok, enc = cv2.imencode(".jpg", out, [cv2.IMWRITE_JPEG_QUALITY, rng.randint(30, 90)])
    out = cv2.imdecode(enc, cv2.IMREAD_GRAYSCALE)

    nb[:, [0, 2]] = nb[:, [0, 2]].clip(0, ow)
    nb[:, [1, 3]] = nb[:, [1, 3]].clip(0, oh)
    if return_info:
        # edge_points: the warped sample points along each box edge, (N, 4k) each. A later rotation
        # (deskew) should move these and re-take min/max, so boxes stay tight instead of inflating twice.
        return out, nb, {"rotation_deg": np.rad2deg(th), "homography": M, "curl_px": amp, "margin": m,
                         "edge_points": (px, py)}
    return out, nb
