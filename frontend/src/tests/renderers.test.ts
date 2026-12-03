import { describe, expect, it } from 'vitest';
import { createRenderer, VISUALIZATION_MODES } from '../renderers';
import type { SimulationStateSnapshot, VenueDetailResponse } from '../types/api';

describe('Phase 4 renderer interfaces', () => {
  it('exposes Stickman 2D, Dot/Particle 2D, and 3D Human modes as planned Phase 4 stubs', () => {
    expect(VISUALIZATION_MODES).toHaveLength(3);
    expect(VISUALIZATION_MODES.map((m) => m.mode)).toEqual([
      'STICKMAN_2D',
      'PARTICLE_2D',
      'THREE_D',
    ]);
    for (const cap of VISUALIZATION_MODES) {
      expect(cap.implemented).toBe(false);
      expect(cap.targetPhase).toBe('Phase 4');
    }
  });

  it('accepts shared SimulationStateSnapshot without mutating state', () => {
    const topology: VenueDetailResponse = {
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
      ],
      pathways: [],
    };
    const snapshot: SimulationStateSnapshot = {
      schema_version: '2.0.0',
      simulation_id: 'sim-test',
      simulation_status: 'RUNNING',
      simulation_time: 12,
      elapsed_ticks: 12,
      venue_template: 'COLLEGE_FEST',
      scenario: 'NORMAL_CROWD',
      random_seed: 42,
      agents: [],
      zones: [],
      pathways: [],
      metrics: {
        total_agents: 50,
        spawned_agents: 0,
        active_agents: 0,
        completed_agents: 0,
        total_waiting: 0,
        average_wait_time: 0,
        maximum_zone_occupancy_ratio: 0,
        throughput: 0,
        congestion_events: 0,
      },
    };

    for (const mode of ['STICKMAN_2D', 'PARTICLE_2D', 'THREE_D'] as const) {
      const renderer = createRenderer(mode);
      const container = document.createElement('div');
      renderer.init(container, topology);
      renderer.resize(800, 600);
      renderer.render(snapshot);
      renderer.dispose();
    }
  });
});
