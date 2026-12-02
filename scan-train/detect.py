"""ONNX detector helpers in numpy, mirroring src/scan2/detect.ts (YOLOX exported with --decode_in_inference).

letterbox: grey -> 1x3xHxW float32, raw 0..255, resized by r = min(H/h, W/w) with INTER_LINEAR, top-left,
pad 114. decode: rows [cx, cy, w, h, obj, cls...] in input pixels -> boxes / r, score = obj * max cls,
class-aware NMS.
"""
import cv2
import numpy as np


def letterbox(img, in_h, in_w):
    h, w = img.shape
    r = min(in_h / h, in_w / w)
    out = np.full((in_h, in_w), 114, np.float32)
    rs = cv2.resize(img, (int(w * r), int(h * r)), interpolation=cv2.INTER_LINEAR).astype(np.float32)
    out[:rs.shape[0], :rs.shape[1]] = rs
    return np.repeat(out[None, None], 3, axis=1), r


def nms(boxes, scores, iou):
    order = np.argsort(-scores)
    keep = []
    while len(order):
        i = order[0]
        keep.append(i)
        if len(order) == 1:
            break
        rest = order[1:]
        xx0 = np.maximum(boxes[i, 0], boxes[rest, 0]); yy0 = np.maximum(boxes[i, 1], boxes[rest, 1])
        xx1 = np.minimum(boxes[i, 2], boxes[rest, 2]); yy1 = np.minimum(boxes[i, 3], boxes[rest, 3])
        inter = np.clip(xx1 - xx0, 0, None) * np.clip(yy1 - yy0, 0, None)
        a = (boxes[i, 2] - boxes[i, 0]) * (boxes[i, 3] - boxes[i, 1])
        b = (boxes[rest, 2] - boxes[rest, 0]) * (boxes[rest, 3] - boxes[rest, 1])
        order = rest[inter / (a + b - inter + 1e-9) <= iou]
    return np.array(keep, np.int64)


def decode(out, r, conf=0.3, iou=0.45):
    """out: (N, 5 + C). -> (M, 6) [x0, y0, x1, y1, cls, score] in original-image pixels."""
    out = np.asarray(out).reshape(-1, out.shape[-1])
    cls = out[:, 5:].argmax(1)
    score = out[:, 4] * out[np.arange(len(out)), 5 + cls]
    m = score >= conf
    out, cls, score = out[m], cls[m], score[m]
    b = np.stack([out[:, 0] - out[:, 2] / 2, out[:, 1] - out[:, 3] / 2,
                  out[:, 0] + out[:, 2] / 2, out[:, 1] + out[:, 3] / 2], 1) / r
    keep = []
    for c in np.unique(cls):
        idx = np.flatnonzero(cls == c)
        keep.extend(idx[nms(b[idx], score[idx], iou)])
    keep = np.array(sorted(keep), np.int64)
    return np.concatenate([b[keep], cls[keep, None], score[keep, None]], 1) if len(keep) else np.zeros((0, 6))


class Detector:
    def __init__(self, path, in_h, in_w, conf, iou):
        import onnxruntime as ort
        self.s = ort.InferenceSession(path, providers=["CUDAExecutionProvider", "CPUExecutionProvider"])
        self.name = self.s.get_inputs()[0].name
        self.in_h, self.in_w, self.conf, self.iou = in_h, in_w, conf, iou

    def __call__(self, img):
        x, r = letterbox(img, self.in_h, self.in_w)
        return decode(self.s.run(None, {self.name: x})[0][0], r, self.conf, self.iou)
