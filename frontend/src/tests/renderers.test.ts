import { describe, expect, it } from 'vitest';
import {
  AgentInterpolator,
  createRenderer,
  normalizeSimulationState,
  ParticleRenderer,
  StickmanRenderer,
  ThreeDRenderer,
  VISUALIZATION_MODES,
} from '../renderers';
import type { SimulationStateSnapshot, VenueDetailResponse } from '../types/api';

function makeTopology(): VenueDetailResponse {
  return {
    summary: {
      id: 'COLLEGE_FEST',
      name: 'College Festival',
      description: 'Campus venue',
      zone_count: 2,
      pathway_count: 2,
      default_population: 50,
      default_arrival_rate: 15,
      default_duration_seconds: 120,
      default_blocked_from: 1,
      default_blocked_to: 2,
      default_selected_zone_id: 1,
    },
    valid: true,
    zones: [
      {
        id: 1,
        name: 'Main Entrance',
        zone_type: 'ENTRANCE',
        x: 10,
        y: 50,
        capacity: 200,
        queue_capacity: 50,
        service_rate: 0,
      },
      {
        id: 3,
        name: 'Food Stall A',
        zone_type: 'FOOD_STALL',
        x: 50,
        y: 50,
        capacity: 100,
        queue_capacity: 50,
        service_rate: 8,
      },
    ],
    pathways: [
      { from: 1, to: 3, distance: 40, capacity: 90, blocked: false },
      { from: 3, to: 1, distance: 40, capacity: 90, blocked: false },
    ],
  };
}

function makeSnapshot(agentCount: number, tick = 10, xOverride?: number): SimulationStateSnapshot {
  const agents = Array.from({ length: agentCount }, (_, i) => ({
    id: i + 1,
    current_zone_id: 1,
    destination_zone_id: 3,
    agent_state: 'MOVING' as const,
    pathway_from: 1,
    pathway_to: 3,
    movement_progress: 0.5,
    priority: 0,
    x: xOverride ?? 25 + (i % 20) * 0.5,
    y: 48 + (i % 10) * 0.4,
    heading: 0,
  }));

  return {
    schema_version: '2.0.0',
    simulation_id: 'sim-test',
    simulation_status: 'RUNNING',
    simulation_time: tick,
    elapsed_ticks: tick,
    venue_template: 'COLLEGE_FEST',
    scenario: 'NORMAL_CROWD',
    random_seed: 42,
    agents,
    zones: [
      {
        id: 1,
        name: 'Main Entrance',
        zone_type: 'ENTRANCE',
        x: 10,
        y: 50,
        capacity: 200,
        occupancy: 0,
        occupancy_ratio: 0,
        queue_length: 0,
        average_wait_time: 0,
        service_rate: 0,
        status: 'OPEN',
      },
      {
        id: 3,
        name: 'Food Stall A',
        zone_type: 'FOOD_STALL',
        x: 50,
        y: 50,
        capacity: 100,
        occupancy: 0,
        occupancy_ratio: 0,
        queue_length: 0,
        average_wait_time: 0,
        service_rate: 8,
        status: 'OPEN',
      },
    ],
    pathways: [
      { from: 1, to: 3, distance: 40, capacity: 90, current_load: agentCount, load_ratio: 0.1, blocked: false },
      { from: 3, to: 1, distance: 40, capacity: 90, current_load: 0, load_ratio: 0, blocked: false },
    ],
    metrics: {
      total_agents: agentCount,
      spawned_agents: agentCount,
      active_agents: agentCount,
      completed_agents: 0,
      total_waiting: 0,
      average_wait_time: 0,
      maximum_zone_occupancy_ratio: 0,
      throughput: 0,
      congestion_events: 0,
    },
  };
}

describe('Phase 4 renderers, normalization, and interpolation', () => {
  it('registers all three visualization modes as implemented Phase 4 renderers', () => {
    expect(VISUALIZATION_MODES).toHaveLength(3);
    expect(VISUALIZATION_MODES.map((m) => m.mode)).toEqual([
      'STICKMAN_2D',
      'PARTICLE_2D',
      'THREE_D',
    ]);
    for (const cap of VISUALIZATION_MODES) {
      expect(cap.implemented).toBe(true);
      expect(cap.targetPhase).toBe('Phase 4');
    }
  });

  it('normalizes authoritative snapshots and handles fallback & empty crowds', () => {
    const topo = makeTopology();
    expect(normalizeSimulationState(null, null)).toBeNull();

    const emptySnap = makeSnapshot(0, 0);
    const normEmpty = normalizeSimulationState(emptySnap, topo);
    expect(normEmpty).not.toBeNull();
    expect(normEmpty!.agents).toHaveLength(0);
    expect(normEmpty!.pathways).toHaveLength(1); // Deduplicated undirected corridor.

    // Fallback when x/y are omitted
    const legacySnap = makeSnapshot(1, 5);
    delete legacySnap.agents[0].x;
    delete legacySnap.agents[0].y;
    const normLegacy = normalizeSimulationState(legacySnap, topo);
    expect(normLegacy!.agents[0].x).toBeCloseTo(30, 4);
    expect(normLegacy!.agents[0].y).toBeCloseTo(50, 4);
  });

  it('interpolates positions smoothly between snapshots and freezes walk on pause', () => {
    const topo = makeTopology();
    const interp = new AgentInterpolator(200);

    const s1 = normalizeSimulationState(makeSnapshot(1, 1, 20), topo)!;
    interp.updateSnapshot(s1, 1000);
    expect(interp.sample(1000)[0].x).toBeCloseTo(20, 4);

    const s2 = normalizeSimulationState(makeSnapshot(1, 2, 30), topo)!;
    interp.updateSnapshot(s2, 1100);
    const mid = interp.sample(1200, false)[0];
    expect(mid.x).toBeGreaterThan(20);
    expect(mid.x).toBeLessThan(30);

    const end = interp.sample(1400, false)[0];
    expect(end.x).toBeCloseTo(30, 3);

    const paused = interp.sample(1450, true)[0];
    expect(paused.isMoving).toBe(false);

    // Reset (tick drops backward) clears old state cleanly.
    const sReset = normalizeSimulationState(makeSnapshot(0, 0), topo)!;
    interp.updateSnapshot(sReset, 1500);
    expect(interp.getActiveCount()).toBe(0);
  });

  it('initializes, renders 100/500/1000 crowds, handles camera controls, and disposes cleanly', () => {
    const topo = makeTopology();

    for (const mode of ['STICKMAN_2D', 'PARTICLE_2D', 'THREE_D'] as const) {
      const renderer = createRenderer(mode);
      const container = document.createElement('div');
      renderer.init(container, topo);
      renderer.resize(900, 500);
      renderer.setOptions?.({ showLabels: false, showPathways: true, showAgentIds: true });
      renderer.applyCameraCommand?.('zoom-in');
      renderer.applyCameraCommand?.('zoom-out');
      renderer.applyCameraCommand?.('fit');
      renderer.applyCameraCommand?.('reset');

      for (const count of [0, 100, 500, 1000]) {
        const t0 = performance.now();
        renderer.render(makeSnapshot(count, 10));
        const elapsed = performance.now() - t0;
        expect(elapsed).toBeLessThan(500);
      }

      if (renderer instanceof StickmanRenderer || renderer instanceof ParticleRenderer) {
        expect(renderer.getDebugState().activeAgents).toBe(1000);
      } else if (renderer instanceof ThreeDRenderer) {
        expect(renderer.getDebugState().activeAgents).toBe(1000);
      }

      renderer.dispose();
      expect(container.querySelector('canvas')).toBeNull();
    }
  });
});
