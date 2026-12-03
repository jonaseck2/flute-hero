"""YOLOX-Nano staff detector (v2 plan Task 2): same data and settings as staff.py, 0.9 M params instead of 9 M.

Nano is depthwise (YOLOX exps/default/yolox_nano.py); the input stays 640x640 like the S model, so findStaves is unchanged.
"""
import importlib.util
import os

import torch.nn as nn

_spec = importlib.util.spec_from_file_location("staff_s", os.path.join(os.path.dirname(__file__), "staff.py"))
_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)


class Exp(_mod.Exp):
    def __init__(self):
        super().__init__()
        self.depth, self.width = 0.33, 0.25
        self.exp_name = "staff_nano"

    def get_model(self, sublinear=False):
        def init_yolo(M):
            for m in M.modules():
                if isinstance(m, nn.BatchNorm2d):
                    m.eps = 1e-3
                    m.momentum = 0.03
        if "model" not in self.__dict__:
            from yolox.models import YOLOX, YOLOPAFPN, YOLOXHead
            in_channels = [256, 512, 1024]
            backbone = YOLOPAFPN(self.depth, self.width, in_channels=in_channels, act=self.act, depthwise=True)
            head = YOLOXHead(self.num_classes, self.width, in_channels=in_channels, act=self.act, depthwise=True)
            self.model = YOLOX(backbone, head)
        self.model.apply(init_yolo)
        self.model.head.initialize_biases(1e-2)
        return self.model
