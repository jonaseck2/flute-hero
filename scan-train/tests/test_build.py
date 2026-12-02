import numpy as np

from build_yolo_data import ds2_barlines


def staff_with(bar_x=None, stem_x=None, sp=16, w=900):
    img = np.full((400, w), 255, np.uint8)
    top = 100
    for k in range(5):
        img[top + k * sp:top + k * sp + 2, 50:w - 50] = 0
    box = (50, top, w - 50, top + 4 * sp + 2)
    others = []
    if bar_x is not None:
        img[top:top + 4 * sp + 2, bar_x:bar_x + 3] = 0          # bar line: full staff height, unannotated
    if stem_x is not None:
        img[top - 10:top + 4 * sp + 2, stem_x:stem_x + 2] = 0    # stem crossing the whole staff, annotated
        others.append((stem_x, top - 10, stem_x + 2, top + 4 * sp + 2))
    return img, box, others, sp


def test_finds_bar_line_and_skips_annotated_stem():
    img, box, others, sp = staff_with(bar_x=400, stem_x=600)
    bars = ds2_barlines(img, box, others, sp)
    assert len(bars) == 1
    assert 399 <= bars[0][0] <= 401 and 402 <= bars[0][2] <= 404


def test_no_bar_lines_on_plain_staff():
    img, box, others, sp = staff_with()
    assert ds2_barlines(img, box, others, sp) == []


def test_double_bar_is_one_box():
    img, box, others, sp = staff_with(bar_x=400)
    img[box[1]:box[3], 408:414] = 0                               # thick line 0.5 spacing to the right
    bars = ds2_barlines(img, box, others, sp)
    assert len(bars) == 1 and bars[0][2] >= 414
