#!/bin/bash
# Start the FlashHead serving stack on a pod (after pod_setup.sh).
#
#   bash run_service.sh [MAX_STREAMS]
#
# Detects the GPU, picks the verified stream ceiling (5090 -> 4,
# 4090 -> 3; override with $1 or FH_MAX_STREAMS), starts the gateway,
# which spawns and warms one worker per slot sequentially, and waits
# until /health reports every worker warm. Peak-window use: run this at
# the start of the window, stop_service.sh at the end, then terminate
# the pod — the service is never meant to idle always-on.
set -e
cd /workspace
SVC=${FH_SERVICE_DIR:-/workspace/services/flashhead}
export FH_STATUS_DIR=${FH_STATUS_DIR:-/workspace/fh_status}
export FH_WORKDIR=${FH_WORKDIR:-/workspace/fh_jobs}
mkdir -p "$FH_STATUS_DIR" "$FH_WORKDIR"

GPU_NAME=$(nvidia-smi --query-gpu=name --format=csv,noheader | head -1)
export FH_GPU_TYPE=${FH_GPU_TYPE:-$GPU_NAME}
if [ -n "$1" ]; then export FH_MAX_STREAMS="$1"; fi
if [ -z "${FH_MAX_STREAMS:-}" ]; then
  case "$GPU_NAME" in
    *5090*) export FH_MAX_STREAMS=4 ;;
    *4090*) export FH_MAX_STREAMS=3 ;;
    *) echo "unknown GPU '$GPU_NAME' — set FH_MAX_STREAMS explicitly" >&2; exit 1 ;;
  esac
fi
export FH_LIPSYNC_ADVANCE_FRAMES=${FH_LIPSYNC_ADVANCE_FRAMES:-0}
COND_IMAGE=${FH_COND_IMAGE:-/workspace/assets/clea2-avatar-photo.png}

echo "GPU=$GPU_NAME ceiling=$FH_MAX_STREAMS advance=$FH_LIPSYNC_ADVANCE_FRAMES"
nohup python3 "$SVC/fh_gateway.py" \
  --ckpt_dir /workspace/models/SoulX-FlashHead-1_3B \
  --wav2vec_dir /workspace/models/wav2vec2-base-960h \
  --cond_image "$COND_IMAGE" \
  --repo_dir /workspace/SoulX-FlashHead \
  --workdir "$FH_WORKDIR" \
  --status_dir "$FH_STATUS_DIR" \
  > "$FH_WORKDIR/gateway.log" 2>&1 &
echo $! > "$FH_WORKDIR/gateway.pid"

# Wait for all workers warm (compile warmup dominates: ~45 s warm-cache
# per worker, ~3 min cold — sequential by design in the gateway).
for i in $(seq 1 240); do
  if curl -sf http://127.0.0.1:8000/health > /tmp/fh_health.json 2>/dev/null; then
    if python3 -c "import json;d=json.load(open('/tmp/fh_health.json'));exit(0 if d['status']=='ok' else 1)"; then
      echo "SERVICE_WARM after ~$((i*5))s"
      cat /tmp/fh_health.json
      exit 0
    fi
  fi
  sleep 5
done
echo "service did not reach warm state — see $FH_WORKDIR/gateway.log and worker logs" >&2
exit 1
