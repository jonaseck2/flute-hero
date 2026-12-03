import random

import numpy as np

from seq_model import SCALE_HI, SCALE_LO, scale_jitter


def test_jitter_keeps_height_and_stays_in_range():
    rng = random.Random(1)
    img = np.full((160, 800), 255, np.uint8)
    widths = [scale_jitter(img, 10, rng).shape for _ in range(200)]
    assert all(h == 160 for h, _ in widths)
    ws = [w for _, w in widths]
    assert min(ws) >= round(800 * SCALE_LO) and max(ws) <= round(800 * SCALE_HI)
    assert min(ws) < 500 and max(ws) > 950            # both squeezed and stretched strips occur


def test_jitter_never_leaves_ctc_too_few_time_steps():
    rng = random.Random(2)
    img = np.full((160, 400), 255, np.uint8)
    for _ in range(200):                              # 40 tokens need >= 81 steps = 324 px
        assert scale_jitter(img, 40, rng).shape[1] // 4 >= 2 * 40 + 1


def test_too_short_for_any_squeeze_is_returned_as_is():
    img = np.full((160, 100), 255, np.uint8)
    assert scale_jitter(img, 40, random.Random(3)) is img
