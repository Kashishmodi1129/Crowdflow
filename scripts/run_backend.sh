#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export CROWDFLOW_BACKEND_HOST="${CROWDFLOW_BACKEND_HOST:-127.0.0.1}"
export CROWDFLOW_BACKEND_PORT="${CROWDFLOW_BACKEND_PORT:-8010}"

if [[ "${CROWDFLOW_BACKEND_PORT}" == "8000" ]]; then
  echo "Error: Port 8000 is occupied and forbidden. Use 8010." >&2
  exit 1
fi

PYTHON_BIN="${ROOT_DIR}/backend/.venv/bin/python"
if [[ ! -x "${PYTHON_BIN}" ]]; then
  PYTHON_BIN="python3"
fi

if [[ ! -x "${ROOT_DIR}/engine/build/crowdflow_sim_server" ]]; then
  "${ROOT_DIR}/scripts/build_engine.sh"
fi

echo "Starting Crowdflow FastAPI backend on http://${CROWDFLOW_BACKEND_HOST}:${CROWDFLOW_BACKEND_PORT}"
cd "${ROOT_DIR}/backend"
exec "${PYTHON_BIN}" -m app.main
