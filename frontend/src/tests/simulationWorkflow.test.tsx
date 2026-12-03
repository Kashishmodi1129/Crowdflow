import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from '../components/layout/AppShell';
import { SimulationStudioPage } from '../pages/SimulationStudioPage';
import { SimulationProvider } from '../state/SimulationContext';
import { ApiClientError, type CrowdflowApiClient } from '../services/apiClient';
import type { SimulationStateSnapshot } from '../types/api';

function makeSnapshot(status: SimulationStateSnapshot['simulation_status'], ticks: number): SimulationStateSnapshot {
  return {
    schema_version: '2.0.0',
    simulation_id: 'sim-abc123',
    simulation_status: status,
    simulation_time: ticks,
    elapsed_ticks: ticks,
    venue_template: 'COLLEGE_FEST',
    scenario: 'NORMAL_CROWD',
    random_seed: 42,
    agents: [],
    zones: [
      {
        id: 1,
        name: 'Main Entrance',
        zone_type: 'ENTRANCE',
        x: 10,
        y: 50,
        capacity: 400,
        occupancy: ticks > 0 ? 5 : 0,
        occupancy_ratio: ticks > 0 ? 0.0125 : 0,
        queue_length: 0,
        average_wait_time: 0,
        service_rate: 0,
        status: 'OPEN',
      },
    ],
    pathways: [],
    metrics: {
      total_agents: 140,
      spawned_agents: ticks > 0 ? 5 : 0,
      active_agents: ticks > 0 ? 5 : 0,
      completed_agents: 0,
      total_waiting: 0,
      average_wait_time: 0,
      maximum_zone_occupancy_ratio: 0.0125,
      throughput: 0,
      congestion_events: 0,
    },
  };
}

describe('SimulationStudioPage and offline handling', () => {
  it('shows clear backend offline banner without crashing', async () => {
    const offlineClient = {
      getHealth: vi.fn().mockRejectedValue(
        new ApiClientError('Backend unreachable at http://127.0.0.1:8010', {
          status: 0,
          code: 'BACKEND_OFFLINE',
          isNetworkError: true,
        }),
      ),
      listVenues: vi.fn(),
      getVenue: vi.fn(),
    } as unknown as CrowdflowApiClient;

    render(
      <SimulationProvider client={offlineClient}>
        <AppShell>
          <SimulationStudioPage />
        </AppShell>
      </SimulationProvider>,
    );

    expect(await screen.findByText(/Backend Offline/i)).toBeInTheDocument();
    expect(screen.getByText(/No active simulation session/i)).toBeInTheDocument();
  });

  it('creates, starts, steps, pauses, and resets a simulation', async () => {
    const client = {
      getHealth: vi.fn().mockResolvedValue({
        status: 'ok',
        phase: 'phase-2',
        engine_available: true,
        active_sessions: 0,
        configured_port: 8010,
      }),
      listVenues: vi.fn().mockResolvedValue({
        venues: [
          {
            id: 'COLLEGE_FEST',
            name: 'College Festival and Campus Event',
            description: 'Campus venue',
            zone_count: 1,
            pathway_count: 0,
            default_population: 140,
            default_arrival_rate: 20,
            default_duration_seconds: 300,
            default_blocked_from: -1,
            default_blocked_to: -1,
            default_selected_zone_id: -1,
          },
        ],
      }),
      getVenue: vi.fn().mockResolvedValue({
        summary: {
          id: 'COLLEGE_FEST',
          name: 'College Festival and Campus Event',
          description: 'Campus venue',
          zone_count: 1,
          pathway_count: 0,
          default_population: 140,
          default_arrival_rate: 20,
          default_duration_seconds: 300,
          default_blocked_from: -1,
          default_blocked_to: -1,
          default_selected_zone_id: -1,
        },
        valid: true,
        zones: [
          {
            id: 1,
            name: 'Main Entrance',
            zone_type: 'ENTRANCE',
            x: 10,
            y: 50,
            capacity: 400,
            queue_capacity: 100,
            service_rate: 0,
          },
        ],
        pathways: [],
      }),
      createSimulation: vi.fn().mockResolvedValue({
        simulation_id: 'sim-abc123',
        venue_template: 'COLLEGE_FEST',
        scenario: 'NORMAL_CROWD',
        simulation_status: 'CREATED',
        simulation_time: 0,
        elapsed_ticks: 0,
        simulation_speed: 1,
        random_seed: 42,
        snapshot: makeSnapshot('CREATED', 0),
      }),
      startSimulation: vi.fn().mockResolvedValue(makeSnapshot('RUNNING', 0)),
      stepSimulation: vi.fn().mockResolvedValue(makeSnapshot('RUNNING', 10)),
      pauseSimulation: vi.fn().mockResolvedValue(makeSnapshot('PAUSED', 10)),
      resetSimulation: vi.fn().mockResolvedValue(makeSnapshot('CREATED', 0)),
    } as unknown as CrowdflowApiClient;

    render(
      <SimulationProvider client={client}>
        <AppShell>
          <SimulationStudioPage />
        </AppShell>
      </SimulationProvider>,
    );

    const createBtn = await screen.findByRole('button', { name: /Create Simulation Session/i });
    fireEvent.click(createBtn);

    const startBtn = await screen.findByRole('button', { name: /^Start$/i });
    fireEvent.click(startBtn);

    const step10Btn = await screen.findByRole('button', { name: /Step \+10/i });
    fireEvent.click(step10Btn);

    await waitFor(() => {
      expect(screen.getByText(/10 ticks/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Pause$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Resume$/i })).toBeInTheDocument();
    });

    // Switching renderers preserves session, ticks, and paused state without resetting.
    fireEvent.click(screen.getByRole('button', { name: /^Particle 2D$/i }));
    expect(screen.getByText(/10 ticks/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Resume$/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^3D Low-Poly$/i }));
    expect(screen.getByText(/10 ticks/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));
    await waitFor(() => {
      expect(screen.getByText(/0 ticks/i)).toBeInTheDocument();
    });
  });
});
