#!/usr/bin/env bash
# Fetch the sheet-scanner models (sequence arm: staff detector + CRNN) from the GitHub release into
# public/models/, where Vite copies them into the build. Weights never go into git.
# Needs gh (in CI: GH_TOKEN=${{ github.token }}). With SCAN_MODELS_DIR set, copies from that folder instead.
set -euo pipefail
TAG=sheet-scan-models-2026-12-02
DEST=public/models
mkdir -p "$DEST"
if [ -n "${SCAN_MODELS_DIR:-}" ]; then
  cp "$SCAN_MODELS_DIR"/staff.onnx "$SCAN_MODELS_DIR"/seq.onnx "$DEST"/
  gh release download "$TAG" --repo jonaseck2/flute-hero -p SHA256SUMS -D "$DEST" --clobber
else
  gh release download "$TAG" --repo jonaseck2/flute-hero -p staff.onnx -p seq.onnx -p SHA256SUMS -D "$DEST" --clobber
fi
(cd "$DEST" && sha256sum -c --ignore-missing SHA256SUMS && rm SHA256SUMS)
