"""YOLOX-S symbol detector on staff strips (12 px line spacing), input 160x1024, SYMBOL_CLASSES."""
import os
import sys

import yolox.layers
from pycocotools.cocoeval import COCOeval as _COCOeval
from yolox.exp import Exp as BaseExp

# No C++ compiler (and no sudo) on this machine: the fast JIT COCOeval cannot build and raises RuntimeError,
# which YOLOX does not catch. Use the pure-Python evaluator.
yolox.layers.COCOeval_opt = _COCOeval

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from classes import SYMBOL_CLASSES  # noqa: E402
from fast_simota import install as _fast_simota  # noqa: E402

_fast_simota()  # vectorised SimOTA: the per-box Python loop made training CPU-bound (see fast_simota.py)

PRIVATE = os.path.expanduser("~/flute-hero-private")


class Exp(BaseExp):
    def __init__(self):
        super().__init__()
        self.depth, self.width = 0.33, 0.50          # YOLOX-S
        self.num_classes = len(SYMBOL_CLASSES)
        self.data_dir = f"{PRIVATE}/yolo/symbol"
        self.train_ann, self.val_ann = "train.json", "val.json"
        self.input_size = self.test_size = (160, 1024)  # (h, w); strips are never rescaled (r = 1)
        self.multiscale_range = 0
        self.max_epoch, self.no_aug_epochs, self.warmup_epochs = 100, 10, 2
        # no flip: a mirrored sharp, rest or digit is a different symbol; no mosaic: it would rescale strips
        self.mosaic_prob, self.mixup_prob, self.enable_mixup = 0.0, 0.0, False
        self.hsv_prob, self.flip_prob = 0.0, 0.0
        self.eval_interval, self.print_interval = 10, 100
        self.data_num_workers = 6
        self.test_conf, self.nmsthre = 0.25, 0.5
        self.exp_name = "symbol"
        self.output_dir = f"{PRIVATE}/yolox_out"

    def get_dataset(self, cache=False, cache_type="ram"):
        from yolox.data import COCODataset, TrainTransform
        return COCODataset(data_dir=self.data_dir, json_file=self.train_ann, name="train", img_size=self.input_size,
                           preproc=TrainTransform(max_labels=200, flip_prob=0.0, hsv_prob=0.0),
                           cache=cache, cache_type=cache_type)

    def get_eval_dataset(self, **kwargs):
        from yolox.data import COCODataset, ValTransform
        return COCODataset(data_dir=self.data_dir, json_file=self.val_ann, name="val", img_size=self.test_size,
                           preproc=ValTransform(legacy=kwargs.get("legacy", False)))
