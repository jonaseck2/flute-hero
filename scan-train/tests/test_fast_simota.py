import pytest
import torch

from fast_simota import matching_matrix_fast, matching_matrix_loop


@pytest.mark.parametrize("seed,num_gt,num_anchor", [(0, 1, 5), (1, 7, 40), (2, 60, 300), (3, 200, 900), (4, 3, 2)])
def test_fast_matching_equals_yolox_loop(seed, num_gt, num_anchor):
    g = torch.Generator().manual_seed(seed)
    cost = torch.rand(num_gt, num_anchor, generator=g) * 10          # continuous: no ties
    ious = torch.rand(num_gt, num_anchor, generator=g) * torch.rand(num_gt, 1, generator=g)  # per-box k 1..10
    assert torch.equal(matching_matrix_fast(cost, ious), matching_matrix_loop(cost, ious))


def test_dynamic_k_actually_varies():
    g = torch.Generator().manual_seed(5)
    ious = torch.rand(50, 400, generator=g) * torch.rand(50, 1, generator=g)
    ks = matching_matrix_loop(torch.rand(50, 400, generator=g), ious).sum(1)
    assert ks.min() < ks.max()   # the test above exercises different k per box, not one k for all
