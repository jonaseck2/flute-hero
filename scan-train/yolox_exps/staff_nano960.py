"""YOLOX-Nano staff detector at 960 (v2 plan Task 2): the 960 px staff dataset with the dense synthetic pages
(build_staff_data.py), multiscale training (864-1056). Whole-photo staves are small: at 640 a 12-staff page gives each
staff about 10 px."""
import importlib.util
import os

_spec = importlib.util.spec_from_file_location("staff_nano", os.path.join(os.path.dirname(__file__), "staff_nano.py"))
_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)


class Exp(_mod.Exp):
    def __init__(self):
        super().__init__()
        self.data_dir = f"{_mod._mod.PRIVATE}/yolo/staff960"
        self.input_size = self.test_size = (960, 960)
        self.multiscale_range = 3
        self.exp_name = "staff_nano960"
