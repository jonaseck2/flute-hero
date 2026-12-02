"""YOLOX-S staff detector: whole deskewed page, letterboxed to 640x640, one class."""
import os

import yolox.layers
from pycocotools.cocoeval import COCOeval as _COCOeval
from yolox.exp import Exp as BaseExp

# No C++ compiler (and no sudo) on this machine: the fast JIT COCOeval cannot build and raises RuntimeError,
# which YOLOX does not catch. Use the pure-Python evaluator.
yolox.layers.COCOeval_opt = _COCOeval

PRIVATE = os.path.expanduser("~/flute-hero-private")


class Exp(BaseExp):
    def __init__(self):
        super().__init__()
        self.depth, self.width = 0.33, 0.50          # YOLOX-S
        self.num_classes = 1
        self.data_dir = f"{PRIVATE}/yolo/staff"
        self.train_ann, self.val_ann = "train.json", "val.json"
        self.input_size = self.test_size = (640, 640)
        self.multiscale_range = 0
        self.max_epoch, self.no_aug_epochs, self.warmup_epochs = 50, 5, 2
        # pages are already camera-augmented; no mosaic/mixup/colour, horizontal flip is harmless for staves
        self.mosaic_prob, self.mixup_prob, self.enable_mixup = 0.0, 0.0, False
        self.hsv_prob, self.flip_prob = 0.0, 0.5
        self.eval_interval, self.print_interval = 5, 50
        self.data_num_workers = 6
        self.test_conf, self.nmsthre = 0.3, 0.45
        self.exp_name = "staff"
        self.output_dir = f"{PRIVATE}/yolox_out"

    def get_dataset(self, cache=False, cache_type="ram"):
        from yolox.data import COCODataset, TrainTransform
        return COCODataset(data_dir=self.data_dir, json_file=self.train_ann, name="train", img_size=self.input_size,
                           preproc=TrainTransform(max_labels=20, flip_prob=self.flip_prob, hsv_prob=self.hsv_prob),
                           cache=cache, cache_type=cache_type)

    def get_eval_dataset(self, **kwargs):
        from yolox.data import COCODataset, ValTransform
        return COCODataset(data_dir=self.data_dir, json_file=self.val_ann, name="val", img_size=self.test_size,
                           preproc=ValTransform(legacy=kwargs.get("legacy", False)))
