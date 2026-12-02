"""Int8 copies of the ONNX models (plan Task 7: quantise if the three models exceed 30 MB, report both).

Dynamic quantisation: weights to int8, activations quantised at run time; no calibration data needed.
Writes <name>.int8.onnx next to each model and prints sizes and sha256.
Usage: python quantize.py MODELS_DIR [names...]   (default: staff symbol notetype)
"""
import hashlib
import os
import sys

from onnxruntime.quantization import QuantType, quantize_dynamic
from onnxruntime.quantization.shape_inference import quant_pre_process


def main(d, names):
    for n in names:
        src, pre, out = f"{d}/{n}.onnx", f"{d}/{n}.pre.onnx", f"{d}/{n}.int8.onnx"
        if not os.path.exists(src):
            print(n, "missing, skipped")
            continue
        quant_pre_process(src, pre)
        quantize_dynamic(pre, out, weight_type=QuantType.QUInt8)
        os.remove(pre)
        sha = hashlib.sha256(open(out, "rb").read()).hexdigest()
        print(f"{n}: {os.path.getsize(src) / 1e6:.2f} MB -> {os.path.getsize(out) / 1e6:.2f} MB int8, sha256 {sha}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:] or ["staff", "symbol", "notetype"])
