#!/usr/bin/env bash
# v2 plan Task 2: train a smaller staff detector (default nano) on the existing staff data, export, verify.
# Resumable like train_all.sh. Start detached: setsid nohup bash train_staff_small.sh nano > LOG 2>&1 < /dev/null &
set -euo pipefail
V=$HOME/scan-venv-root/.venv/bin/python
P=$HOME/flute-hero-private
HERE=$(cd "$(dirname "$0")" && pwd)
SIZE=${1:-nano}
NAME=staff_$SIZE
M=$P/models
OUT=$P/yolox_out
PRE=$M/pretrained/yolox_$SIZE.pth
[ -f "$PRE" ] || curl -sSL -o "$PRE" "https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_$SIZE.pth"
cd ~/tools/YOLOX
ck=$OUT/$NAME/latest_ckpt.pth
if [ -f "$ck" ]; then
  $V tools/train.py -f "$HERE/yolox_exps/$NAME.py" -d 1 -b 32 --fp16 -o --resume -c "$ck" > "$P/logs/$NAME-train.log" 2>&1
else
  $V tools/train.py -f "$HERE/yolox_exps/$NAME.py" -d 1 -b 32 --fp16 -o -c "$PRE" > "$P/logs/$NAME-train.log" 2>&1
fi
if grep -q "Exception in training" "$P/logs/$NAME-train.log" || [ ! -f "$OUT/$NAME/best_ckpt.pth" ]; then
  echo "=== $NAME training failed"; exit 1
fi
grep -E "Average Precision  \(AP\) @\[ IoU=0.50 " "$P/logs/$NAME-train.log" | tail -1 || true
export TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1
cd "$HERE"
$V export_yolox.py "$HERE/yolox_exps/$NAME.py" "$OUT/$NAME/best_ckpt.pth" "$M/$NAME.onnx" > "$P/logs/$NAME-export.log" 2>&1
$V verify_export.py "$HERE/yolox_exps/$NAME.py" "$OUT/$NAME/best_ckpt.pth" "$M/$NAME.onnx"
sha256sum "$M/$NAME.onnx"; stat -c '%s bytes' "$M/$NAME.onnx"
touch "$P/logs/$NAME.done"
