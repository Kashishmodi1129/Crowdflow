import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AnalyticsReportsPage } from '../pages/AnalyticsReportsPage';
import { EmergencyControlPage } from '../pages/EmergencyControlPage';
import { HeatmapsPage } from '../pages/HeatmapsPage';
import { QueueManagementPage } from '../pages/QueueManagementPage';
import { RoutingPage } from '../pages/RoutingPage';
import { SimulationStudioPage } from '../pages/SimulationStudioPage';
import { SimulationProvider } from '../state/SimulationContext';
import type { CrowdflowApiClient } from '../services/apiClient';
import type { EvacuationReport, SimulationStateSnapshot } from '../types/api';

function makeRichSnapshot(): SimulationStateSnapshot {
  return {
    schema_version: '2.0.0',
    simulation_id: 'sim-p5-test',
    simulation_status: 'RUNNING',
    simulation_time: 42,
    elapsed_ticks: 42,
    venue_template: 'COLLEGE_FEST',
    scenario: 'QUEUE_OVERLOAD',
    random_seed: 42,
    agents: [
      {
        id: 1,
        current_zone_id: 1,
        destination_zone_id: 3,
        agent_state: 'MOVING',
        pathway_from: 1,
        pathway_to: 3,
        movement_progress: 0.5,
        priority: 0,
        x: 25,
        y: 35,
        heading: -0.5,
      },
    ],
    zones: [
      {
        id: 1,
        name: 'Main Entrance',
        zone_type: 'ENTRANCE',
        x: 10,
        y: 50,
        capacity: 400,
        occupancy: 12,
        occupancy_ratio: 0.03,
        queue_length: 0,
        average_wait_time: 0,
        service_rate: 0,
        status: 'OPEN',
      },
      {
        id: 3,
        name: 'Food Stall A',
        zone_type: 'FOOD_STALL',
        x: 45,
        y: 20,
        capacity: 90,
        occupancy: 76,
        occupancy_ratio: 0.844,
        queue_length: 34,
        average_wait_time: 18.4,
        service_rate: 6,
        status: 'CONGESTED',
      },
      {
        id: 4,
        name: 'Food Stall B',
        zone_type: 'FOOD_STALL',
        x: 45,
        y: 50,
        capacity: 90,
        occupancy: 10,
        occupancy_ratio: 0.111,
        queue_length: 2,
        average_wait_time: 4.0,
        service_rate: 8,
        status: 'OPEN',
      },
      {
        id: 11,
        name: 'Emergency Exit West',
        zone_type: 'EMERGENCY_EXIT',
        x: 35,
        y: 8,
        capacity: 400,
        occupancy: 0,
        occupancy_ratio: 0,
        queue_length: 0,
        average_wait_time: 0,
        service_rate: 0,
        status: 'OPEN',
      },
    ],
    pathways: [
      {
        from: 1,
        to: 3,
        distance: 46.1,
        capacity: 60,
        current_load: 45,
        load_ratio: 0.75,
        blocked: false,
        emergency_only: false,
        status: 'CONGESTED',
      },
      {
        from: 1,
        to: 4,
        distance: 35.0,
        capacity: 80,
        current_load: 8,
        load_ratio: 0.1,
        blocked: false,
        emergency_only: false,
        status: 'OPEN',
      },
    ],
    metrics: {
      total_agents: 140,
      spawned_agents: 98,
      active_agents: 90,
      completed_agents: 8,
      total_waiting: 38,
      average_wait_time: 12.6,
      maximum_zone_occupancy_ratio: 0.844,
      throughput: 11.4,
      congestion_events: 4,
    },
    intelligence: {
      thresholds: {
        elevated_ratio: 0.4,
        high_ratio: 0.75,
        critical_ratio: 0.95,
        pathway_congested_ratio: 0.65,
      },
      route_cost_model: {
        distance_weight: 1,
        congestion_weight: 28,
        capacity_weight: 40,
        zone_occupancy_weight: 22,
        safety_penalty: 1000,
        reroute_improvement_threshold: 0.12,
        reroute_cooldown_ticks: 4,
      },
      highest_density_zone_id: 3,
      highest_density_zone_name: 'Food Stall A',
      peak_zone_occupancy_pct: 84.4,
      zone_analytics: [
        {
          zone_id: 1,
          name: 'Main Entrance',
          zone_type: 'ENTRANCE',
          current_population: 12,
          max_capacity: 400,
          occupancy_pct: 3.0,
          density_available: false,
          density_per_sqm: null,
          average_speed_mps: 1.35,
          inflow_rate_per_min: 18,
          outflow_rate_per_min: 16,
          queue_length: 0,
          queue_capacity: 40,
          estimated_wait_time_s: null,
          queue_growth_rate_per_min: 0,
          queue_overflow_count: 0,
          congestion_score: 2,
          time_above_warning_s: 0,
          density_level: 'NORMAL',
          hazardous: false,
          arrivals_restricted: false,
          nearby_pathway_interference: true,
        },
        {
          zone_id: 3,
          name: 'Food Stall A',
          zone_type: 'FOOD_STALL',
          current_population: 76,
          max_capacity: 90,
          occupancy_pct: 84.4,
          density_available: false,
          density_per_sqm: null,
          average_speed_mps: 0.65,
          inflow_rate_per_min: 24,
          outflow_rate_per_min: 6,
          queue_length: 34,
          queue_capacity: 40,
          estimated_wait_time_s: 340,
          queue_growth_rate_per_min: 8.5,
          queue_overflow_count: 2,
          congestion_score: 79.4,
          time_above_warning_s: 21,
          density_level: 'HIGH',
          hazardous: false,
          arrivals_restricted: false,
          nearby_pathway_interference: true,
        },
      ],
      density_grid: [
        {
          col: 2,
          row: 1,
          x: 45,
          y: 20,
          width_m: 12,
          height_m: 10,
          agent_count: 14,
          avg_speed_mps: 0.7,
          modeled_density_per_sqm: 0.12,
          intensity: 0.78,
          level: 'HIGH',
        },
      ],
      density_trends: [
        {
          tick: 0,
          simulation_time: 0,
          peak_occupancy_pct: 0,
          mean_occupancy_pct: 0,
          active_agents: 0,
          total_waiting: 0,
          highest_density_zone_id: 1,
          highest_density_zone_name: 'Main Entrance',
        },
        {
          tick: 42,
          simulation_time: 42,
          peak_occupancy_pct: 84.4,
          mean_occupancy_pct: 22.1,
          active_agents: 90,
          total_waiting: 38,
          highest_density_zone_id: 3,
          highest_density_zone_name: 'Food Stall A',
        },
      ],
      congestion_events: [
        {
          event_id: 'CE-1',
          venue_id: 'COLLEGE_FEST',
          entity_type: 'ZONE',
          entity_id: 3,
          pathway_from: null,
          pathway_to: null,
          entity_name: 'Food Stall A',
          severity: 'HIGH',
          detection_time: 30,
          detection_tick: 30,
          reason_code: 'HIGH_DENSITY',
          reason_explanation: 'Food Stall A occupancy exceeded 75% (84%).',
          recommended_response: 'Engage adaptive routing.',
          resolution_status: 'ACTIVE',
          resolved_time: null,
          occupancy_pct: 84.4,
          load_pct: 0,
          queue_length: 34,
          average_speed_mps: 0.65,
          inflow_rate: 24,
          outflow_rate: 6,
          congestion_score: 79.4,
        },
      ],
      routing_decisions: [
        {
          decision_id: 'RD-1',
          tick: 35,
          simulation_time: 35,
          trigger_reason: 'CONGESTION_TRIGGER',
          agent_count_affected: 5,
          from_zone_id: 1,
          to_zone_id: 4,
          original_route: [1, 3, 4],
          new_route: [1, 4],
          original_distance: 81.1,
          new_distance: 35.0,
          distance_diff: -46.1,
          original_cost: 120,
          new_cost: 35,
          estimated_time_diff_s: -32.9,
          expected_congestion_relief_pct: 70.8,
          expected_congestion_relief_note: 'Simulated model estimate avoids saturated corridor.',
          is_estimate: true,
        },
      ],
      obstruction_events: [],
      queue_recommendations: [
        {
          recommendation_id: 'QR-REDIR-3-4',
          zone_id: 3,
          zone_name: 'Food Stall A',
          action_type: 'REDIRECT_TO_LESS_CONGESTED_POINT',
          target_zone_id: 4,
          target_zone_name: 'Food Stall B',
          reason: 'Food Stall A queue high; Food Stall B has spare capacity.',
          estimated_wait_reduction_s: 119,
          actionable_in_engine: true,
          requires_confirmation: true,
          applied: false,
        },
        {
          recommendation_id: 'QR-STAFF-3',
          zone_id: 3,
          zone_name: 'Food Stall A',
          action_type: 'INCREASE_SERVICE_CAPACITY_ADVISORY',
          target_zone_id: null,
          target_zone_name: '',
          reason: 'Advisory only: physical counter staffing required.',
          estimated_wait_reduction_s: null,
          actionable_in_engine: false,
          requires_confirmation: false,
          applied: false,
        },
      ],
      emergency: {
        triggered: true,
        active: true,
        paused: false,
        emergency_type: 'FIRE_HAZARD',
        affected_zone_id: 3,
        affected_zone_name: 'Food Stall A',
        trigger_time: 40,
        trigger_tick: 40,
        hazardous_zone_ids: [3],
        blocked_exit_ids: [],
        stranded_agents: 2,
        stranded_agent_ids: [88, 89],
        route_changes_count: 5,
      },
    },
  };
}

function makeReport(): EvacuationReport {
  const snap = makeRichSnapshot();
  return {
    simulation_id: 'sim-p5-test',
    venue_template: 'COLLEGE_FEST',
    emergency: snap.intelligence!.emergency,
    total_agents: 98,
    evacuated_agents: 8,
    agents_remaining: 90,
    stranded_agents: 2,
    completion_pct: 8.16,
    average_evacuation_time_s: null,
    max_evacuation_time_s: null,
    exit_distribution: [
      {
        exit_id: 11,
        exit_name: 'Emergency Exit West',
        exit_type: 'EMERGENCY_EXIT',
        capacity: 400,
        current_occupancy: 0,
        utilization_pct: 12.5,
        assigned_agents: 42,
        evacuated_agents: 8,
        reachable: true,
        blocked: false,
      },
    ],
    congestion_hotspots: [],
    blocked_pathways: [],
    route_changes_count: 5,
    zone_clearance_times: [
      {
        zone_id: 1,
        zone_name: 'Main Entrance',
        remaining_agents: 12,
        cleared: false,
        clear_time_s: null,
      },
    ],
    disclaimer: 'Decision-support simulation model only; does not guarantee real-world life safety.',
    assumptions: 'Nominal capacities and discrete ticks.',
  };
}

function createMockClient(snapshot: SimulationStateSnapshot) {
  return {
    getHealth: vi.fn().mockResolvedValue({
      status: 'ok',
      phase: 'phase-2',
      engine_available: true,
      active_sessions: 1,
      configured_port: 8010,
    }),
    listVenues: vi.fn().mockResolvedValue({
      venues: [
        {
          id: 'COLLEGE_FEST',
          name: 'College Festival and Campus Event',
          description: 'Campus venue',
          zone_count: 4,
          pathway_count: 2,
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
        zone_count: 4,
        pathway_count: 2,
        default_population: 140,
        default_arrival_rate: 20,
        default_duration_seconds: 300,
        default_blocked_from: -1,
        default_blocked_to: -1,
        default_selected_zone_id: -1,
      },
      valid: true,
      zones: snapshot.zones.map((z) => ({ ...z, queue_capacity: 40 })),
      pathways: snapshot.pathways.map((p) => ({
        from: p.from,
        to: p.to,
        distance: p.distance,
        capacity: p.capacity,
        blocked: p.blocked,
      })),
    }),
    createSimulation: vi.fn().mockResolvedValue({
      simulation_id: snapshot.simulation_id,
      venue_template: snapshot.venue_template,
      scenario: snapshot.scenario,
      simulation_status: snapshot.simulation_status,
      simulation_time: snapshot.simulation_time,
      elapsed_ticks: snapshot.elapsed_ticks,
      simulation_speed: 1,
      random_seed: 42,
      snapshot,
    }),
    blockPathway: vi.fn().mockResolvedValue(snapshot),
    recalculateRouting: vi.fn().mockResolvedValue(snapshot),
    applyQueueRecommendation: vi.fn().mockResolvedValue(snapshot),
    triggerEmergency: vi.fn().mockResolvedValue(snapshot),
    getEvacuationReport: vi.fn().mockResolvedValue(makeReport()),
    configureThresholds: vi.fn().mockResolvedValue(snapshot),
    getSimulationResults: vi.fn().mockResolvedValue({
      schema_version: '2.0.0',
      simulation_id: snapshot.simulation_id,
      simulation_status: 'RUNNING',
      venue_template: 'COLLEGE_FEST',
      scenario: 'QUEUE_OVERLOAD',
      random_seed: 42,
      simulation_time: 42,
      elapsed_ticks: 42,
      completed: false,
      metrics: snapshot.metrics,
      zones: snapshot.zones,
      intelligence: snapshot.intelligence,
    }),
  } as unknown as CrowdflowApiClient;
}

describe('Phase 5 frontend intelligence dashboards', () => {
  it('shows honest empty states before any simulation session is created', async () => {
    const client = createMockClient(makeRichSnapshot());
    render(
      <SimulationProvider client={client}>
        <HeatmapsPage />
        <RoutingPage />
        <EmergencyControlPage />
        <AnalyticsReportsPage />
      </SimulationProvider>,
    );

    expect(await screen.findByText(/No active simulation data/i)).toBeInTheDocument();
    expect(screen.getByText(/No active simulation session/i)).toBeInTheDocument();
    expect(screen.getByText(/No emergency session active/i)).toBeInTheDocument();
    expect(screen.getByText(/No simulation results available yet/i)).toBeInTheDocument();
  });

  it('renders heatmap alerts, routing explanations, queue confirmation, emergency stranded warnings, and analytics', async () => {
    const snap = makeRichSnapshot();
    const client = createMockClient(snap);

    render(
      <SimulationProvider client={client}>
        <SimulationStudioPage />
        <HeatmapsPage />
        <RoutingPage />
        <QueueManagementPage />
        <EmergencyControlPage />
        <AnalyticsReportsPage />
      </SimulationProvider>,
    );

    const createBtn = await screen.findByRole('button', { name: /Create Simulation Session/i });
    fireEvent.click(createBtn);

    // Heatmap & congestion assertions
    expect(await screen.findByText(/HIGH_DENSITY/i)).toBeInTheDocument();
    expect(screen.getByText(/Food Stall A occupancy exceeded 75%/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Unavailable/i).length).toBeGreaterThan(0);

    // Routing page actions & explanations
    expect(screen.getByText(/RD-1/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Recalculate Routes/i }));
    await waitFor(() => expect(client.recalculateRouting).toHaveBeenCalled());

    fireEvent.click(screen.getAllByRole('button', { name: /^Block$/i })[0]);
    await waitFor(() => expect(client.blockPathway).toHaveBeenCalled());

    // Queue confirmation gate
    expect(screen.getByText('ADVISORY ONLY')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Apply Optimization/i }));
    expect(screen.getByRole('button', { name: /Confirm Execute/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Execute/i }));
    await waitFor(() =>
      expect(client.applyQueueRecommendation).toHaveBeenCalledWith('sim-p5-test', 'QR-REDIR-3-4'),
    );

    // Emergency confirmation gate + report + stranded notice
    expect(screen.getByText(/CRITICAL: Stranded \/ Unreachable Agents Detected/i)).toBeInTheDocument();
    const triggerBtn = screen.getByRole('button', { name: /Trigger Emergency/i });
    expect(triggerBtn).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /Confirm: Arm Emergency Trigger/i }));
    expect(triggerBtn).not.toBeDisabled();
    fireEvent.click(triggerBtn);
    await waitFor(() => expect(client.triggerEmergency).toHaveBeenCalled());
    const exitMatches = await screen.findAllByText(/Emergency Exit West/i);
    expect(exitMatches.length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Unavailable/i).length).toBeGreaterThan(0);
  });
});
