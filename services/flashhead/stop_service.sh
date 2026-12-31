#!/bin/bash
# Stop the FlashHead serving stack (gateway + workers). End of the peak
# window: run this, verify /health is dead, then terminate the pod.
FH_WORKDIR=${FH_WORKDIR:-/workspace/fh_jobs}
if [ -f "$FH_WORKDIR/gateway.pid" ]; then
  kill "$(cat "$FH_WORKDIR/gateway.pid")" 2>/dev/null || true
  rm -f "$FH_WORKDIR/gateway.pid"
fi
pkill -f fh_worker.py 2>/dev/null || true
pkill -f fh_gateway.py 2>/dev/null || true
sleep 2
if pgrep -f "fh_(worker|gateway).py" > /dev/null; then
  echo "still running:"; pgrep -af "fh_(worker|gateway).py"
  exit 1
fi
echo "SERVICE_STOPPED"
