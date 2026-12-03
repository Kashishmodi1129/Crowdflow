#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD_DIR="${ROOT_DIR}/engine/build"

CMAKE_BIN="cmake"
if ! command -v "${CMAKE_BIN}" >/dev/null 2>&1; then
  if [[ -x "${ROOT_DIR}/backend/.venv/bin/cmake" ]]; then
    CMAKE_BIN="${ROOT_DIR}/backend/.venv/bin/cmake"
  else
    echo "Error: cmake not found on PATH or in backend/.venv/bin/cmake" >&2
    exit 1
  fi
fi

SANITIZER_FLAG="OFF"
if [[ "${1:-}" == "--asan" ]]; then
  SANITIZER_FLAG="ON"
fi

"${CMAKE_BIN}" -S "${ROOT_DIR}/engine" -B "${BUILD_DIR}" -DCROWDFLOW_ENABLE_SANITIZERS="${SANITIZER_FLAG}"
"${CMAKE_BIN}" --build "${BUILD_DIR}" -j 4
echo "C++ engine built in ${BUILD_DIR}"
