#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
MODEL_DIR="$BACKEND_DIR/models"
TASK_FILE="$MODEL_DIR/hand_landmarker.task"
TASK_URL="https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"

echo "=== SignBridge One-Time Setup ==="

# 1. Check Python 3.11 (3.10-3.12)
PYTHON_BIN=""
for cand in python3.11 python3 python; do
  if command -v "$cand" >/dev/null 2>&1; then
    PYTHON_BIN="$cand"
    break
  fi
done

if [ -z "$PYTHON_BIN" ]; then
  echo "ERROR: Python 3.11 is not installed. Please install Python 3.11 (64-bit) first."
  exit 1
fi

echo "Using Python: $($PYTHON_BIN --version)"

# 2. Create virtual environment & install pinned requirements
cd "$BACKEND_DIR"
if [ ! -d ".venv" ]; then
  "$PYTHON_BIN" -m venv .venv
fi
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt

# 3. Download & verify MediaPipe hand_landmarker.task
mkdir -p "$MODEL_DIR"
if [ ! -f "$TASK_FILE" ]; then
  echo "Downloading hand_landmarker.task (~7.8 MB)..."
  curl -L --fail -o "$TASK_FILE" "$TASK_URL"
fi

TASK_SIZE=$(wc -c < "$TASK_FILE")
if [ "$TASK_SIZE" -lt 1000000 ]; then
  echo "ERROR: Downloaded hand_landmarker.task looks too small ($TASK_SIZE bytes)."
  exit 1
fi
if command -v sha256sum >/dev/null 2>&1; then
  echo "hand_landmarker.task SHA-256: $(sha256sum "$TASK_FILE" | awk '{print $1}')"
fi

# 4. Check for trained model bundle (no synthetic bootstrap)
if [ ! -f "$MODEL_DIR/bundles/v0.2.0/model.pkl" ]; then
  echo "NOTE: No trained model bundle at $MODEL_DIR/bundles/v0.2.0/model.pkl."
  echo "Download INCLUDE category ZIPs (Zenodo 4010759) into backend/data/include_cache/,"
  echo "then run: python tools/collect.py && python tools/train.py"
fi

# 5. Install frontend dependencies
cd "$FRONTEND_DIR"
if [ ! -d "node_modules" ]; then
  npm install
fi

echo "=== Setup complete! Run ./run.sh to start SignBridge. ==="
