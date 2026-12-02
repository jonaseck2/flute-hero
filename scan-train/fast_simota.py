"""Vectorised YOLOX SimOTA dynamic-k matching.

YOLOXHead.simota_matching loops over every ground-truth box in Python, one topk and one GPU->CPU sync each.
Staff strips carry 50-200 labelled symbols, so the symbol detector's training step was CPU-bound (one core
at 90%, GPU 16-58%). dynamic_k <= n_candidate_k <= 10, so a single topk with k = max(dynamic_k) and a rank
mask give the same matching matrix (tie order aside). install() patches YOLOXHead; the exp files call it.
"""
import torch


def matching_matrix_loop(cost, pair_wise_ious):
    """The original YOLOX loop, kept for the equivalence test."""
    matching_matrix = torch.zeros_like(cost, dtype=torch.uint8)
    n_candidate_k = min(10, pair_wise_ious.size(1))
    topk_ious, _ = torch.topk(pair_wise_ious, n_candidate_k, dim=1)
    dynamic_ks = torch.clamp(topk_ious.sum(1).int(), min=1)
    for gt_idx in range(cost.size(0)):
        _, pos_idx = torch.topk(cost[gt_idx], k=dynamic_ks[gt_idx], largest=False)
        matching_matrix[gt_idx][pos_idx] = 1
    return matching_matrix


def matching_matrix_fast(cost, pair_wise_ious):
    n_candidate_k = min(10, pair_wise_ious.size(1))
    topk_ious, _ = torch.topk(pair_wise_ious, n_candidate_k, dim=1)
    dynamic_ks = torch.clamp(topk_ious.sum(1).int(), min=1)
    max_k = min(int(dynamic_ks.max()), cost.size(1))          # one sync per image instead of one per box
    _, idx = torch.topk(cost, k=max_k, dim=1, largest=False)    # sorted ascending
    keep = torch.arange(max_k, device=cost.device)[None, :] < dynamic_ks[:, None]
    matching_matrix = torch.zeros_like(cost, dtype=torch.uint8)
    matching_matrix.scatter_(1, idx, keep.to(torch.uint8))
    return matching_matrix


def simota_matching(self, cost, pair_wise_ious, gt_classes, num_gt, fg_mask):
    """Drop-in replacement for YOLOXHead.simota_matching (same body after the matching matrix)."""
    matching_matrix = matching_matrix_fast(cost, pair_wise_ious)
    anchor_matching_gt = matching_matrix.sum(0)
    if anchor_matching_gt.max() > 1:
        multiple_match_mask = anchor_matching_gt > 1
        _, cost_argmin = torch.min(cost[:, multiple_match_mask], dim=0)
        matching_matrix[:, multiple_match_mask] *= 0
        matching_matrix[cost_argmin, multiple_match_mask] = 1
    fg_mask_inboxes = anchor_matching_gt > 0
    num_fg = fg_mask_inboxes.sum().item()
    fg_mask[fg_mask.clone()] = fg_mask_inboxes
    matched_gt_inds = matching_matrix[:, fg_mask_inboxes].argmax(0)
    gt_matched_classes = gt_classes[matched_gt_inds]
    pred_ious_this_matching = (matching_matrix * pair_wise_ious).sum(0)[fg_mask_inboxes]
    return num_fg, gt_matched_classes, pred_ious_this_matching, matched_gt_inds


def install():
    from yolox.models.yolo_head import YOLOXHead
    YOLOXHead.simota_matching = simota_matching
