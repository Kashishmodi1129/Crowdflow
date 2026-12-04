# Crowdflow Research & Evaluation Suite

This directory houses Crowdflow's empirical benchmarking harness, raw measurements, benchmark analysis, and capstone academic research paper.

## Contents

- [`research-paper.md`](research-paper.md) — 20-section capstone research paper covering literature review, STL-free C++20 DSA architecture, deterministic crowd simulation, congestion/routing/evacuation formulations, experimental benchmarks (`100–3,000` agents), limitations, and verified academic references.
- [`benchmark-report.md`](benchmark-report.md) — Systematic benchmark evaluation across scenarios `Tests A–E`, all 6 venue templates (`Test F`), native C++ `crowdflow_sim_server` timings & RSS memory, FastAPI `:8010` latencies, and Chrome SwiftShader WebGL/Canvas rendering timings.
- [`benchmark_results.json`](benchmark_results.json) — Machine-readable JSON benchmark measurements captured on `macOS 12.7.6` (`Intel Core i5-5350U @ 1.80GHz`, `8 GB RAM`).
- [`run_benchmarks.py`](run_benchmarks.py) — Reproducible script exercising Scenarios A–E, Multi-Venue Test F, native C++ stdin/stdout scaling (`100–3,000` agents), and live FastAPI HTTP `:8010` endpoints.

## Reproducing Benchmarks

```bash
# Terminal 1: start the FastAPI backend on port 8010
./scripts/run_backend.sh

# Terminal 2: execute the benchmark & multi-venue validation suite
python3 research/run_benchmarks.py
```
