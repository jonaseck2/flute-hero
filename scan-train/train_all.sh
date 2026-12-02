#!/usr/bin/env bash
# Train and export every scan model in order. Resumable: a finished step is skipped (marker files),
# an interrupted YOLOX run resumes from its latest checkpoint. Survives the controlling session ending
# when started with `setsid nohup bash train_all.sh > LOG 2>&1 &`. Writes $P/logs/pipeline.done at the end.
set -euo pipefail
V=$HOME/scan-venv-root/.venv/bin/python
P=$HOME/flute-hero-private
HERE=$(cd "$(dirname "$0")" && pwd)
M=$P/models
OUT=$P/yolox_out
mkdir -p "$M" "$P/logs" "$P/logs/steps"
rm -f "$P/logs/pipeline.done"
step() { [ -f "$P/logs/steps/$1" ]; }
mark() { touch "$P/logs/steps/$1"; echo "=== $(date '+%F %T') done: $1"; }

yolox_train() {  # name batch
  local name=$1 bs=$2 exp=$HERE/yolox_exps/$1.py ck=$OUT/$1/latest_ckpt.pth
  cd ~/tools/YOLOX
  if [ -f "$ck" ]; then
    echo "=== resume $name from $ck"
    [ -f "$P/logs/$name-train.log" ] && mv "$P/logs/$name-train.log" "$P/logs/$name-train.$(date +%s).log"
    $V tools/train.py -f "$exp" -d 1 -b "$bs" --fp16 -o --resume -c "$ck" > "$P/logs/$name-train.log" 2>&1
  else
    $V tools/train.py -f "$exp" -d 1 -b "$bs" --fp16 -o -c "$M/pretrained/yolox_s.pth" > "$P/logs/$name-train.log" 2>&1
  fi
  if grep -q "Exception in training" "$P/logs/$name-train.log" || [ ! -f "$OUT/$name/best_ckpt.pth" ]; then
    echo "=== $name training failed (see $P/logs/$name-train.log)"; return 1
  fi
  grep -E "Average Precision  \(AP\) @\[ IoU=0.50 " "$P/logs/$name-train.log" | tail -1 || true
}

yolox_export() {  # name  (our own checkpoints: YOLOX stores numpy scalars, refused by torch>=2.6 weights_only)
  export TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1
  local name=$1 exp=$HERE/yolox_exps/$1.py
  cd "$HERE"
  $V export_yolox.py "$exp" "$OUT/$name/best_ckpt.pth" "$M/$name.onnx" > "$P/logs/$name-export.log" 2>&1
  cd "$HERE" && $V verify_export.py "$exp" "$OUT/$name/best_ckpt.pth" "$M/$name.onnx"
  sha256sum "$M/$name.onnx"; stat -c '%s bytes' "$M/$name.onnx"
}

step staff-train || { yolox_train staff 32; mark staff-train; }
step staff-export || { yolox_export staff; mark staff-export; }
step notetype || { cd "$HERE"; $V notetype.py train "$P" > "$P/logs/notetype-train.log" 2>&1;
                   tail -8 "$P/logs/notetype-train.log"; $V notetype.py export "$P";
                   sha256sum "$M/notetype.onnx"; stat -c '%s bytes' "$M/notetype.onnx"; mark notetype; }
step symbol-train || { yolox_train symbol 64; mark symbol-train; }
step symbol-export || { yolox_export symbol; mark symbol-export; }
date '+%F %T' > "$P/logs/pipeline.done"
echo "=== pipeline done"
