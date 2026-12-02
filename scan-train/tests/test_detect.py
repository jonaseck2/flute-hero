import numpy as np

from detect import decode, letterbox


def test_letterbox_places_top_left_and_pads_114():
    img = np.full((160, 600), 7, np.uint8)            # a strip: exactly 160 tall, so r = 1 (YOLOX also upscales)
    x, r = letterbox(img, 160, 1024)
    assert x.shape == (1, 3, 160, 1024) and r == 1.0
    assert x[0, 0, 50, 100] == 7 and x[0, 2, 50, 100] == 7
    assert x[0, 0, 150, 700] == 114 and x[0, 0, 50, 1000] == 114


def test_letterbox_scales_down_by_the_tighter_side():
    x, r = letterbox(np.zeros((1280, 640), np.uint8), 640, 640)
    assert r == 0.5 and x[0, 0, 600, 300] == 0 and x[0, 0, 600, 400] == 114


def test_decode_scales_scores_and_suppresses_per_class():
    rows = np.array([
        [50, 50, 20, 20, 0.9, 0.9, 0.1],   # class 0, score .81
        [52, 50, 20, 20, 0.8, 0.9, 0.1],   # overlaps the first, same class: suppressed
        [52, 50, 20, 20, 0.9, 0.1, 0.9],   # same place, class 1: kept
        [200, 50, 20, 20, 0.2, 0.9, 0.1],  # below conf
    ], np.float32)
    d = decode(rows, r=0.5, conf=0.3, iou=0.45)
    assert len(d) == 2
    assert sorted(d[:, 4].tolist()) == [0, 1]
    first = d[d[:, 4] == 0][0]
    assert np.allclose(first[:4], [80, 80, 120, 120]) and abs(first[5] - 0.81) < 1e-6
