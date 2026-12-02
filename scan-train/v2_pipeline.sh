#!/usr/bin/env bash
# v2 plan, overnight: CRNN with scale jitter, dense staff pages, YOLOX-Nano at 960. Resumable by step markers in
# $P/logs/steps-v2/. Start detached: setsid nohup bash v2_pipeline.sh > $P/logs/v2/pipeline.log 2>&1 < /dev/null &
set -euo pipefail
V=$HOME/scan-venv-root/.venv/bin/python
P=$HOME/flute-hero-private
HERE=$(cd "$(dirname "$0")" && pwd)
S=$P/logs/steps-v2
mkdir -p "$S" "$P/logs/v2"
step() { [ -f "$S/$1" ]; }
mark() { touch "$S/$1"; echo "=== $(date '+%F %T') done: $1"; }
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True
cd "$HERE"

# CPU work first (the GPU may still be training staff_nano at 640)
step dense-pages || { $V make_staff_pages.py "$P/data/synth_dense" 3000 --workers 10; mark dense-pages; }
step staff960-data || { $V build_staff_data.py "$P" 960 --workers 10; mark staff960-data; }

until [ -f "$P/logs/staff_nano.done" ]; do sleep 60; done
echo "=== $(date '+%F %T') staff_nano (640) done; GPU free"

step seq2-train || { $V seq_model.py train "$P" --epochs 30 --name seq2 --scale-jitter > "$P/logs/v2/seq2-train.log" 2>&1; tail -3 "$P/logs/v2/seq2-train.log"; mark seq2-train; }
step seq2-export || {
  TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1 $V seq_model.py export "$P" --name seq2
  $V -c "
from onnxruntime.quantization import QuantType, quantize_dynamic
from onnxruntime.quantization.shape_inference import quant_pre_process
m='$P/models'
quant_pre_process(f'{m}/seq2.onnx', f'{m}/seq2.pre.onnx'); quantize_dynamic(f'{m}/seq2.pre.onnx', f'{m}/seq2.u8.onnx', weight_type=QuantType.QUInt8)
import os; os.remove(f'{m}/seq2.pre.onnx'); print('seq2.u8', os.path.getsize(f'{m}/seq2.u8.onnx'))"
  mark seq2-export; }

step nano960 || {
  cd ~/tools/YOLOX
  ck=$P/yolox_out/staff_nano960/latest_ckpt.pth
  if [ -f "$ck" ]; then
    $V tools/train.py -f "$HERE/yolox_exps/staff_nano960.py" -d 1 -b 16 --fp16 -o --resume -c "$ck" > "$P/logs/v2/staff_nano960-train.log" 2>&1
  else
    $V tools/train.py -f "$HERE/yolox_exps/staff_nano960.py" -d 1 -b 16 --fp16 -o -c "$P/models/pretrained/yolox_nano.pth" > "$P/logs/v2/staff_nano960-train.log" 2>&1
  fi
  if grep -q "Exception in training" "$P/logs/v2/staff_nano960-train.log" || [ ! -f "$P/yolox_out/staff_nano960/best_ckpt.pth" ]; then
    echo "=== staff_nano960 training failed"; exit 1; fi
  cd "$HERE"; mark nano960; }
step nano960-export || {
  export TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1
  $V export_yolox.py yolox_exps/staff_nano960.py "$P/yolox_out/staff_nano960/best_ckpt.pth" "$P/models/staff_nano960.onnx"
  $V verify_export.py yolox_exps/staff_nano960.py "$P/yolox_out/staff_nano960/best_ckpt.pth" "$P/models/staff_nano960.onnx"
  mark nano960-export; }
date '+%F %T' > "$P/logs/v2/pipeline.done"
echo "=== v2 pipeline done"
