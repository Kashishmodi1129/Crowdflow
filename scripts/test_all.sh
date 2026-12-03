#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

"${ROOT_DIR}/scripts/build_engine.sh"

CTEST_BIN="ctest"
if ! command -v "${CTEST_BIN}" >/dev/null 2>&1; then
  CTEST_BIN="${ROOT_DIR}/backend/.venv/bin/ctest"
fi

"${CTEST_BIN}" --test-dir "${ROOT_DIR}/engine/build" --output-on-failure

PYTHON_BIN="${ROOT_DIR}/backend/.venv/bin/python"
if [[ ! -x "${PYTHON_BIN}" ]]; then
  PYTHON_BIN="python3"
fi

(cd "${ROOT_DIR}/backend" && "${PYTHON_BIN}" -m pytest -v)

if [[ -d "${ROOT_DIR}/frontend/node_modules" ]]; then
  (cd "${ROOT_DIR}/frontend" && npm run typecheck && npm test && npm run build)
fi
