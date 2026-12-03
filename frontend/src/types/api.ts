export type VenueTemplateName =
  | 'STADIUM'
  | 'COLLEGE_FEST'
  | 'CONCERT'
  | 'RELIGIOUS_GATHERING'
  | 'EXHIBITION_CONVENTION'
  | 'LARGE_PUBLIC_EVENT';

export type ScenarioName =
  | 'NORMAL_CROWD'
  | 'PEAK_HOUR_RUSH'
  | 'QUEUE_OVERLOAD'
  | 'STALL_CLOSURE'
  | 'SUDDEN_CROWD_SURGE'
  | 'BLOCKED_PATHWAY'
  | 'EMERGENCY_EVACUATION'
  | 'CUSTOM';

export type SimulationStatus = 'CREATED' | 'RUNNING' | 'PAUSED' | 'COMPLETED';

export type ZoneStatus = 'OPEN' | 'CONGESTED' | 'OVERLOADED' | 'CLOSED';

export type AgentStateName =
  | 'ARRIVING'
  | 'WAITING'
  | 'QUEUED'
  | 'MOVING'
  | 'SERVICING'
  | 'EXITING'
  | 'EVACUATING'
  | 'COMPLETED';

export type VisualizationMode = 'STICKMAN_2D' | 'PARTICLE_2D' | 'THREE_D';

export type AppRoute =
  | 'overview'
  | 'venue-explorer'
  | 'simulation-studio'
  | 'heatmaps'
  | 'queue-management'
  | 'analytics'
  | 'emergency-control';

export interface HealthResponse {
  status: string;
  phase: string;
  engine_available: boolean;
  active_sessions: number;
  configured_port: number;
}

export interface VenueSummary {
  id: VenueTemplateName;
  name: string;
  description: string;
  zone_count: number;
  pathway_count: number;
  default_population: number;
  default_arrival_rate: number;
  default_duration_seconds: number;
  default_blocked_from: number;
  default_blocked_to: number;
  default_selected_zone_id: number;
}

export interface VenueListResponse {
  venues: VenueSummary[];
}

export interface VenueZoneTemplate {
  id: number;
  name: string;
  zone_type: string;
  x: number;
  y: number;
  capacity: number;
  queue_capacity: number;
  service_rate: number;
}

export interface VenuePathwayTemplate {
  from: number;
  to: number;
  distance: number;
  capacity: number;
  blocked: boolean;
}

export interface VenueDetailResponse {
  summary: VenueSummary;
  valid: boolean;
  zones: VenueZoneTemplate[];
  pathways: VenuePathwayTemplate[];
}

export interface AgentSnapshot {
  id: number;
  current_zone_id: number;
  destination_zone_id: number;
  agent_state: AgentStateName;
  pathway_from: number;
  pathway_to: number;
  movement_progress: number;
  priority: number;
  x?: number;
  y?: number;
  heading?: number;
}

export interface ZoneSnapshot {
  id: number;
  name: string;
  zone_type: string;
  x: number;
  y: number;
  capacity: number;
  occupancy: number;
  occupancy_ratio: number;
  queue_length: number;
  average_wait_time: number;
  service_rate: number;
  status: ZoneStatus;
}

export interface PathwaySnapshot {
  from: number;
  to: number;
  distance: number;
  capacity: number;
  current_load: number;
  load_ratio: number;
  blocked: boolean;
}

export interface SimulationMetrics {
  total_agents: number;
  spawned_agents: number;
  active_agents: number;
  completed_agents: number;
  total_waiting: number;
  average_wait_time: number;
  maximum_zone_occupancy_ratio: number;
  throughput: number;
  congestion_events: number;
}

export interface SimulationStateSnapshot {
  schema_version: string;
  simulation_id: string;
  simulation_status: SimulationStatus;
  simulation_time: number;
  elapsed_ticks: number;
  venue_template: VenueTemplateName;
  scenario: ScenarioName;
  random_seed: number;
  agents: AgentSnapshot[];
  zones: ZoneSnapshot[];
  pathways: PathwaySnapshot[];
  metrics: SimulationMetrics;
}

export interface SimulationResults {
  schema_version: string;
  simulation_id: string;
  simulation_status: SimulationStatus;
  venue_template: VenueTemplateName;
  scenario: ScenarioName;
  random_seed: number;
  simulation_time: number;
  elapsed_ticks: number;
  completed: boolean;
  metrics: SimulationMetrics;
  zones: ZoneSnapshot[];
}

export interface CreateSimulationPayload {
  venue_template: VenueTemplateName;
  scenario: ScenarioName;
  total_population: number;
  arrival_rate: number;
  service_rate: number;
  duration_seconds: number;
  tick_interval_seconds: number;
  random_seed: number;
  selected_zone_id: number | null;
  blocked_pathway_from: number | null;
  blocked_pathway_to: number | null;
  surge_multiplier: number;
  surge_start_time: number;
  surge_end_time: number;
  simulation_speed: number;
}

export interface SimulationSessionSummary {
  simulation_id: string;
  venue_template: VenueTemplateName;
  scenario: ScenarioName;
  simulation_status: SimulationStatus;
  simulation_time: number;
  elapsed_ticks: number;
  simulation_speed: number;
  random_seed: number;
  snapshot: SimulationStateSnapshot;
}

export interface DeleteSimulationResponse {
  simulation_id: string;
  deleted: boolean;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
  level: 'info' | 'warning' | 'error' | 'success';
}

export interface RecordedRunResult {
  simulation_id: string;
  recorded_at: string;
  duration_seconds: number;
  results: SimulationResults;
}
