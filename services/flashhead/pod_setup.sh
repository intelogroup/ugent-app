#!/bin/bash
# FlashHead pod setup — idempotent. Safe to re-run: completed steps are
# skipped via markers under /workspace/.fh_setup/.
#
# This is the Dec 30 "v3" recipe (the one that survived the 4090, 5090,
# H100 and L4 runs) with the serving stack added:
#   - purge-then-pin install order (a naive requirements pass overwrites
#     the pinned torch with a stray cu13 stack — the failures are named
#     in ugent-avatar-test/latency/RESULTS.md and the RunPod connector
#     notes; do not "simplify" the order)
#   - PIP_NO_CACHE_DIR everywhere (pip cache cost GBs on small disks)
#   - preventive purge of the stray -cu13 stack + force-reinstall of
#     cudnn-cu12 / nccl-cu12 (repairs the 4090/5090 runs needed reactively)
#   - checkpoint byte-size gates (an incomplete HF download fails here,
#     not at first generation)
#   - `websockets` for the serving worker
#
# Run inside the pod as root:  bash pod_setup.sh
# Expects: a CUDA PyTorch base image (runpod/pytorch), >= 40 GB disk.
set -x
export PIP_NO_CACHE_DIR=1
MARKERS=/workspace/.fh_setup
mkdir -p "$MARKERS"
cd /workspace || exit 1

step() { # step <name> <cmd...>
  local name="$1"; shift
  if [ -f "$MARKERS/$name" ]; then echo "SETUP_SKIP $name"; return 0; fi
  echo "SETUP_STEP $name"
  "$@" || exit 1
  touch "$MARKERS/$name"
}

clone_repo() {
  if [ ! -d SoulX-FlashHead ]; then
    git clone --depth 1 https://github.com/Soul-AILab/SoulX-FlashHead.git || return 1
  fi
}
step clone clone_repo
cd /workspace/SoulX-FlashHead || exit 1

filtered_requirements() {
  grep -v -E '^(xfuser|mediapipe|xformers|nvidia-nccl)' requirements.txt > /tmp/req_filtered.txt
  pip install --no-cache-dir -r /tmp/req_filtered.txt --ignore-installed blinker
}
step filtered_requirements filtered_requirements

cleanup_stray_stack() {
  pip cache purge
  pip list 2>/dev/null | awk '$1 ~ /-cu13/ {print $1}' | xargs -r pip uninstall -y
  pip list 2>/dev/null | grep -E '^torch ' | grep -v '2\.7\.1' && pip uninstall -y torch torchvision
  df -h / | tail -1
  return 0
}
step cleanup_stray_stack cleanup_stray_stack

torch_stack_last() {
  pip install --no-cache-dir torch==2.7.1 torchvision==0.22.1 \
    --index-url https://download.pytorch.org/whl/cu128
}
step torch_stack_last torch_stack_last

accel_stack() {
  pip install --no-cache-dir "https://github.com/Dao-AILab/flash-attention/releases/download/v2.8.0.post2/flash_attn-2.8.0.post2+cu12torch2.7cxx11abiTRUE-cp311-cp311-linux_x86_64.whl" || return 1
  pip install --no-cache-dir xfuser==0.4.3 mediapipe==0.10.21 || return 1
  pip install --no-cache-dir tokenizers==0.22.2 huggingface_hub==0.36.2 || return 1
  pip install --no-cache-dir --force-reinstall nvidia-cudnn-cu12==9.7.1.26 nvidia-nccl-cu12==2.27.3 || return 1
  pip install --no-cache-dir "websockets>=13" || return 1
  pip cache purge
}
step accel_stack accel_stack

ffmpeg_link() {
  FF=$(python3 -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())")
  ln -sf "$FF" /usr/local/bin/ffmpeg
  ffmpeg -version | head -1
}
step ffmpeg ffmpeg_link

gates() {
  python3 -c "import torch; print('torch', torch.__version__); assert torch.__version__.startswith('2.7.1'), torch.__version__; assert torch.cuda.is_available(); print('CUDA_OK', torch.cuda.get_device_name(0))" || return 1
  python3 -c "import flash_head.inference; print('IMPORT_OK')" || return 1
  python3 -c "import websockets, PIL, soundfile; print('SERVING_IMPORTS_OK')" || return 1
}
step gates gates

weights() {
  mkdir -p /workspace/models
  hf download Soul-AILab/SoulX-FlashHead-1_3B --include "Model_Lite/*" "VAE_LTX/*" \
    --local-dir /workspace/models/SoulX-FlashHead-1_3B || return 1
  hf download facebook/wav2vec2-base-960h \
    --local-dir /workspace/models/wav2vec2-base-960h || return 1
}
step weights weights

weight_sizes() {
  # Byte-exact gates (measured on verified-complete downloads, Dec 30).
  local lite=/workspace/models/SoulX-FlashHead-1_3B/Model_Lite/diffusion_pytorch_model.safetensors
  local vae=/workspace/models/SoulX-FlashHead-1_3B/VAE_LTX/diffusion_pytorch_model.safetensors
  local w2v=/workspace/models/wav2vec2-base-960h/model.safetensors
  [ "$(stat -c '%s' "$lite")" = "6107542048" ] || { echo "Model_Lite size mismatch"; return 1; }
  [ "$(stat -c '%s' "$vae")" = "1676798532" ] || { echo "VAE_LTX size mismatch"; return 1; }
  [ "$(stat -c '%s' "$w2v")" = "377607901" ] || { echo "wav2vec size mismatch"; return 1; }
  echo "WEIGHT_SIZES_OK"
}
step weight_sizes weight_sizes

echo "SETUP_DONE"
