#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cleanup() {
  echo ""
  echo "Stopping SignBridge..."
  kill "${BACKEND_PID:-}" "${FRONTEND_PID:-}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Starting SignBridge FastAPI backend on http://127.0.0.1:8000 ..."
cd "$ROOT_DIR/backend"
if [ -f ".venv/bin/activate" ]; then
  source .venv/bin/activate
fi
uvicorn app:app --host 127.0.0.1 --port 8000 &
BACKEND_PID=$!

echo "Starting SignBridge Vite frontend on http://127.0.0.1:5174 ..."
cd "$ROOT_DIR/frontend"
npm run dev &
FRONTEND_PID=$!

wait "$BACKEND_PID" "$FRONTEND_PID"
