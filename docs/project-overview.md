# Crowdflow Project Overview

## 1. Purpose

Crowdflow addresses crowd-management planning, bottleneck analysis, and emergency evacuation preparedness for large public venues. Event organizers and safety engineers need a deterministic tool to model how visitors move between entrances, service points, gathering areas, and exits under normal, peak, and failure conditions.

## 2. Target Environments (Planned)

1. **Stadiums and Sports Arenas**: concourses, turnstiles, food kiosks, seating portals, and perimeter exits.
2. **College Festivals and Campus Events**: temporary stalls, registration desks, open-air stages, and narrow campus walkways.
3. **Music Concerts and Live Performances**: high-density stage fronts, security checkpoints, and sudden post-show egress waves.
4. **Religious Gatherings and Processions**: directional corridors, medical booths, hydration/food stalls, and surge management.
5. **Exhibitions and Convention Centres**: interconnected halls, exhibitor booths, ticket counters, and washroom clusters.
6. **Large Public Gatherings and Temporary Event Venues**: modular layouts with configurable capacities and temporary barriers.

## 3. Operational Interface Design Goals (Planned — Phase 3+)

- **Operational software aesthetic**: clean, high-clarity workspace modeled after engineering and control-room software rather than decorative consumer dashboards.
- **Interactive top-down floor plans**: clickable zones (`Food Stall A`, `Ticket Counter`, `Main Entrance`, `Security Check`, `Stage`, `Washroom`, `Medical Booth`, `Emergency Exit`) opening contextual inspection and configuration panels.
- **Simulation controls**: population count, arrival rate, service rate, duration, random seed, play/pause/resume/reset, speed multiplier, and camera controls.
- **Analytics & overlays**: dynamic green/yellow/orange/red occupancy heatmap, directional flow vectors, queue wait-time metrics, congestion detection, and scenario comparison charts.

## 4. Implementation Status Boundary

| Capability | Status |
|---|---|
| Repository structure, CMake build, documentation | **Implemented (Phase 1)** |
| Custom Graph, Circular Queue, Min/Max Heap, Hash Table | **Implemented (Phase 1)** |
| BFS, DFS, and blocked-aware Dijkstra shortest path | **Implemented (Phase 1)** |
| Discrete-time/agent crowd simulation engine & 6 templates | **Implemented (Phase 2)** |
| Python FastAPI service (port 8010) & JSON Lines bridge | **Implemented (Phase 2)** |
| React + TypeScript + Vite operational UI (port 5173) | **Implemented (Phase 3)** |
| Stickman 2D, Dot/Particle 2D, 3D Human renderers | Interfaces ready (Phase 3); Rendering Planned (Phase 4) |
| Occupancy/flow heatmaps & adaptive congestion routing | Planned (Phase 5) |
| End-to-end validation, benchmarks, and final polish | Planned (Phase 6) |
