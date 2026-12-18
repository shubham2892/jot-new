#!/bin/bash
# Fetches the vendored runtime and embedding model into the extension.
#
# These are large binaries kept out of git. Run once after cloning, then load
# the extension unpacked. Re-running is safe.
set -e

EXT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TRANSFORMERS_VERSION="3.8.1"
MODEL_ID="Xenova/all-MiniLM-L6-v2"
MODEL_DIR="$EXT_DIR/models/$MODEL_ID"
VENDOR_DIR="$EXT_DIR/vendor"

echo "Fetching transformers.js $TRANSFORMERS_VERSION..."
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK"
npm init -y > /dev/null 2>&1
npm install "@huggingface/transformers@$TRANSFORMERS_VERSION" --no-audit --no-fund > /dev/null 2>&1

DIST="$WORK/node_modules/@huggingface/transformers/dist"
mkdir -p "$VENDOR_DIR"
cp "$DIST/transformers.min.js" "$VENDOR_DIR/transformers.js"
cp "$DIST/ort-wasm-simd-threaded.jsep.mjs" "$VENDOR_DIR/"
cp "$DIST/ort-wasm-simd-threaded.jsep.wasm" "$VENDOR_DIR/"

echo "Fetching $MODEL_ID..."
BASE="https://huggingface.co/$MODEL_ID/resolve/main"
mkdir -p "$MODEL_DIR/onnx"
for file in config.json tokenizer.json tokenizer_config.json special_tokens_map.json; do
  curl -sSL -o "$MODEL_DIR/$file" "$BASE/$file"
done
curl -sSL -o "$MODEL_DIR/onnx/model_quantized.onnx" "$BASE/onnx/model_quantized.onnx"

echo "Done. Total size:"
du -sh "$VENDOR_DIR" "$MODEL_DIR"
