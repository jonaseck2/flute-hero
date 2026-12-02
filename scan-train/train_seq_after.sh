#!/usr/bin/env bash
# Sequence arm: wait for train_all.sh to finish (GPU free), then train and export the CRNN.
# Resumable by marker like train_all.sh. Start detached: setsid nohup bash train_seq_after.sh > LOG 2>&1 < /dev/null &
set -euo pipefail
V=$HOME/scan-venv-root/.venv/bin/python
# varying batch widths fragment the caching allocator until VRAM spills to system memory (WSL): see sheet-scan skill
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True
P=$HOME/flute-hero-private
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$P/logs/steps"
until [ -f "$P/logs/pipeline.done" ]; do sleep 60; done
cd "$HERE"
if [ ! -f "$P/logs/steps/seq-train" ]; then
  $V seq_model.py train "$P" --epochs 30 > "$P/logs/seq-train.log" 2>&1
  tail -5 "$P/logs/seq-train.log"
  touch "$P/logs/steps/seq-train"
fi
if [ ! -f "$P/logs/steps/seq-export" ]; then
  TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1 $V seq_model.py export "$P"
  sha256sum "$P/models/seq.onnx"
  touch "$P/logs/steps/seq-export"
fi
date '+%F %T' > "$P/logs/seq.done"
echo "=== seq done"
