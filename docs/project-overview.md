# Crowdflow Project Overview

## 1. Purpose

Crowdflow addresses crowd-management planning, bottleneck analysis, and emergency evacuation preparedness for large public venues. Event organizers and safety engineers need a deterministic tool to model how visitors move between entrances, service points, gathering areas, and exits under normal, peak, and failure conditions.

## 2. Target Environments (**Implemented Across All 6 Templates**)

1. **Stadiums and Sports Arenas** (`STADIUM`): concourses, turnstiles, food kiosks, seating portals, and perimeter exits (`14` zones, `44` directed pathways).
2. **College Festivals and Campus Events** (`COLLEGE_FEST`): temporary stalls, registration desks, open-air stages, and narrow campus walkways (`12` zones, `38` directed pathways).
3. **Music Concerts and Live Performances** (`CONCERT`): high-density stage fronts, security checkpoints, and sudden post-show egress waves (`12` zones, `36` directed pathways).
4. **Religious Gatherings and Processions** (`RELIGIOUS_GATHERING`): directional corridors, medical booths, hydration/food stalls, and surge management (`10` zones, `30` directed pathways).
5. **Exhibitions and Convention Centres** (`EXHIBITION_CONVENTION`): interconnected halls, exhibitor booths, ticket counters, and washroom clusters (`12` zones, `36` directed pathways).
6. **Large Public Gatherings and Temporary Event Venues** (`LARGE_PUBLIC_EVENT`): modular layouts with configurable capacities and temporary barriers (`11` zones, `34` directed pathways).

## 3. Operational Interface & Intelligence Capabilities (**Implemented**)

- **Operational software aesthetic**: clean, high-clarity command workspace modeled after engineering and control-room software (`Overview`, `Venue Explorer`, `Simulation Studio`, `Heatmaps`, `Routing & Pathways`, `Queue Management`, `Analytics & Reports`, `Emergency Control`).
- **Interactive top-down floor plans**: clickable zones (`Food Stall A`, `Ticket Counter`, `Main Entrance`, `Security Check`, `Stage`, `Washroom`, `Medical Booth`, `Emergency Exit`) and pathways opening contextual inspection, corridor blocking, and simulation configuration panels.
- **Simulation & rendering controls**: population count, arrival rate, service rate, duration, random seed, start/pause/resume/step/reset, speed multiplier, camera zoom/pan/fit, and live switching across **Stickman 2D**, **Particle 2D**, and **3D Low-Poly**.
- **Intelligence & analytics**: configurable Green/Yellow/Orange/Red thermal overlays, persistence-filtered congestion alerts, adaptive weighted-Dijkstra routing, confirmed queue optimization actions, and multi-exit emergency evacuation reports.

## 4. Implementation Status Summary (Phases 1–6 Complete)

| Capability | Status |
|---|---|
| Repository structure, CMake build, documentation | **Implemented (Phase 1)** |
| Custom Graph, Circular Queue, Min/Max Heap, Hash Table | **Implemented (Phase 1)** |
| BFS, DFS, blocked-aware `dijkstra`, and weighted `dijkstraWeighted` | **Implemented (Phase 1 & 5)** |
| Deterministic discrete-time C++20 simulation engine & 6 templates | **Implemented (Phase 2)** |
| Python FastAPI service (`:8010`, `16 MiB` IPC pipe, never `8000`) | **Implemented (Phase 2 & 4)** |
| React + TypeScript + Vite operational UI (`:5173`) | **Implemented (Phase 3)** |
| Live Stickman 2D, Particle 2D, & 3D Low-Poly Instanced renderers | **Implemented (Phase 4)** |
| $O(A)$ density heatmaps, congestion alerts, adaptive routing, queue optimization & multi-exit evacuation | **Implemented (Phase 5)** |
| E2E Chrome validation, 100–3,000 agent benchmarks, research paper, viva & documentation suite | **Implemented (Phase 6)** |
