"""Export a YOLOX checkpoint to ONNX with decoding inside the graph.

YOLOX's tools/export_onnx.py calls torch.onnx._export, which torch 2.6 removed; this uses the public
torch.onnx.export with the same settings: input "images" (1x3xHxW, raw 0..255), output "output"
(1 x N x (5 + classes), boxes as cx, cy, w, h in input pixels), opset 17.

Usage: python export_yolox.py EXP_FILE CKPT OUT.onnx [INPUT_SIZE]  (square; default the exp's test_size)
"""
import importlib.util
import sys

import torch


def main(exp_file, ckpt, out, size=None):
    spec = importlib.util.spec_from_file_location("exp", exp_file)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    exp = mod.Exp()
    model = exp.get_model()
    # our own checkpoint; YOLOX stores numpy scalars, which torch>=2.6 refuses under weights_only=True
    model.load_state_dict(torch.load(ckpt, map_location="cpu", weights_only=False)["model"])
    model.eval()
    model.head.decode_in_inference = True
    dummy = torch.zeros(1, 3, *((int(size), int(size)) if size else exp.test_size))
    torch.onnx.export(model, dummy, out, input_names=["images"], output_names=["output"], opset_version=17,
                      dynamo=False)
    print("exported", out, "input", tuple(dummy.shape))


if __name__ == "__main__":
    main(*sys.argv[1:5])
