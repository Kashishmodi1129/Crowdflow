import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from '../components/layout/AppShell';
import { SimulationPage } from '../pages/SimulationPage';
import { VenuesPage } from '../pages/VenuesPage';
import { SimulationProvider, useSimulation } from '../state/SimulationContext';
import type { CrowdflowApiClient } from '../services/apiClient';

const Harness: React.FC = () => {
  const { route } = useSimulation();
  return (
    <AppShell>
      {route === 'simulation' ? <SimulationPage /> : <VenuesPage />}
    </AppShell>
  );
};

function makeMockClient(): CrowdflowApiClient {
  return {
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
          zone_count: 2,
          pathway_count: 2,
          default_population: 140,
          default_arrival_rate: 20,
          default_duration_seconds: 300,
          default_blocked_from: 1,
          default_blocked_to: 3,
          default_selected_zone_id: 3,
        },
      ],
    }),
    getVenue: vi.fn().mockResolvedValue({
      summary: {
        id: 'COLLEGE_FEST',
        name: 'College Festival and Campus Event',
        description: 'Campus venue',
        zone_count: 2,
        pathway_count: 2,
        default_population: 140,
        default_arrival_rate: 20,
        default_duration_seconds: 300,
        default_blocked_from: 1,
        default_blocked_to: 3,
        default_selected_zone_id: 3,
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
        {
          id: 3,
          name: 'Food Stall A',
          zone_type: 'FOOD_STALL',
          x: 45,
          y: 20,
          capacity: 90,
          queue_capacity: 120,
          service_rate: 8,
        },
      ],
      pathways: [
        { from: 1, to: 3, distance: 46.1, capacity: 90, blocked: false },
        { from: 3, to: 1, distance: 46.1, capacity: 90, blocked: false },
      ],
    }),
  } as unknown as CrowdflowApiClient;
}

describe('VenuesPage zone selection and stall targeting prefill', () => {
  it('opens zone drawer on click and pre-populates Simulation target zone', async () => {
    const client = makeMockClient();
    render(
      <SimulationProvider client={client} initialRoute="venues">
        <Harness />
      </SimulationProvider>,
    );

    const foodStallNode = await screen.findByRole('button', { name: /Zone 3 Food Stall A/i });
    fireEvent.click(foodStallNode);

    expect(screen.getByText(/Zone #3 · FOOD_STALL/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Configure Simulation/i }));

    const settingsBtn = await screen.findByRole('button', { name: /^Settings$/i });
    fireEvent.click(settingsBtn);

    await waitFor(() => {
      const zoneSelect = screen.getByLabelText(/Target \/ Selected Zone/i) as HTMLSelectElement;
      expect(zoneSelect.value).toBe('3');
    });
  });
});
