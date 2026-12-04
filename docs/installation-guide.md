# Crowdflow Installation & Quick-Start Guide

This guide covers building and launching the complete Crowdflow three-tier stack locally: the **C++20 simulation engine**, **Python FastAPI backend** (port `8010`), and **React + TypeScript + Vite frontend** (port `5173`).

> [!IMPORTANT]
> **Port Policy:** Crowdflow **strictly forbids port `8000`**. The FastAPI backend binds to **`127.0.0.1:8010`** by default and rejects `8000` at both wrapper and application startup. The frontend defaults to **`127.0.0.1:5173`**.

---

## 1. Prerequisites

| Component | Verified Version / Requirement | Purpose |
|---|---|---|
| **C++ Compiler** | C++20-capable compiler (`clang++` 14+ / `g++` 11+ / MSVC 19.3+) | Compiles custom DSA & `crowdflow_sim_server` |
| **CMake** | `>= 3.20` | Configures and builds `engine/` targets |
| **Python** | `>= 3.10` (`3.11.7` / `3.13` verified) | Runs FastAPI orchestration service & benchmarks |
| **Node.js & npm** | Node `18+` / `20+` LTS | Builds & serves React + TypeScript + Three.js UI |
| **Network (First CMake Configure Only)** | Internet access or pre-cached `nlohmann_json` `v3.11.3` | Fetched automatically via CMake `FetchContent` if not system-installed |

---

## 2. Step-by-Step Setup

### Step 1: Clone the Repository

```bash
git clone https://github.com/Kashishmodi1129/Crowdflow.git
cd Crowdflow
```

### Step 2: Build the C++20 Simulation Engine

```bash
./scripts/build_engine.sh
```

To build with AddressSanitizer + UndefinedBehaviorSanitizer enabled:

```bash
./scripts/build_engine.sh --asan
```

#### Offline CMake Configuration Note

CMake checks `find_package(nlohmann_json 3.11.3 QUIET)` first, falling back to `FetchContent` (`v3.11.3`). On an offline workstation where `engine/build/_deps/nlohmann_json-src` was already fetched once, re-configure offline with:

```bash
cmake -S engine -B engine/build -DFETCHCONTENT_SOURCE_DIR_NLOHMANN_JSON=engine/build/_deps/nlohmann_json-src
cmake --build engine/build -j 4
```

### Step 3: Set Up the Python FastAPI Environment (`backend/requirements.txt`)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cd ..
```

`backend/requirements.txt` installs:
- `fastapi>=0.110.0`
- `uvicorn[standard]>=0.27.0`
- `pydantic>=2.6.0`
- `pytest>=8.0.0`
- `httpx>=0.27.0`

### Step 4: Set Up the React + TypeScript Frontend (`frontend/package.json`)

```bash
cd frontend
cp .env.example .env
npm install
cd ..
```

`frontend/.env.example` configures:
```env
VITE_API_BASE_URL=http://127.0.0.1:8010
```

Key frontend packages in `frontend/package.json`: `react` (`^19.0.0`), `react-dom` (`^19.0.0`), `three` (`^0.187.0`), `@types/three` (`^0.187.0`), `lucide-react` (`^0.475.0`), `typescript` (`^5.7.3`), `vite` (`^6.1.0`), `vitest` (`^3.0.5`), and `@testing-library/react` (`^16.2.0`).

---

## 3. Running Crowdflow Locally

Open two terminals from the repository root (`Crowdflow/`):

**Terminal 1 — FastAPI Backend (`http://127.0.0.1:8010`):**
```bash
./scripts/run_backend.sh
```

**Terminal 2 — React + Vite Frontend (`http://127.0.0.1:5173`):**
```bash
cd frontend
npm run dev
```

Navigate to **`http://127.0.0.1:5173`** in Chrome/Edge/Safari/Firefox. Verify the sidebar displays **`CONNECTED :8010`**.

---

## 4. Environment Variables

| Variable | Default | Scope | Description |
|---|---|---|---|
| `CROWDFLOW_BACKEND_HOST` | `127.0.0.1` | Backend | Interface address bound by Uvicorn |
| `CROWDFLOW_BACKEND_PORT` | `8010` | Backend | Backend port (values `8000` are rejected) |
| `CROWDFLOW_ENGINE_BIN` | `engine/build/crowdflow_sim_server` | Backend | Optional override path to C++ engine binary |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8010` | Frontend | Target FastAPI server base URL |

---

## 5. Troubleshooting

- **`Error: Port 8000 is occupied and forbidden. Use 8010.`**: Unset or update `CROWDFLOW_BACKEND_PORT=8010`.
- **WebGL warning in 3D Low-Poly mode**: Crowdflow's `ThreeDRenderer` detects missing WebGL hardware/software support and reports explicit fallback diagnostics. Ensure hardware acceleration (or Chromium `--use-angle=swiftshader` in headless environments) is active, or switch seamlessly to **Stickman 2D** or **Particle 2D** without losing session state.
- **Port `8010` or `5173` already in use**: Terminate lingering background processes on `8010`/`5173` or override `CROWDFLOW_BACKEND_PORT` + `VITE_API_BASE_URL` cleanly (never `8000`).
