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

export type PathwayStatusName = 'OPEN' | 'CONGESTED' | 'BLOCKED' | 'EMERGENCY_ONLY';

export type AlertSeverityName = 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL';

export type DensityLevelName = 'NORMAL' | 'ELEVATED' | 'HIGH' | 'CRITICAL' | 'CLOSED';

export type EmergencyTypeName =
  | 'FIRE_HAZARD'
  | 'CROWD_SURGE'
  | 'CRITICAL_OVERCROWDING'
  | 'BLOCKED_PRIMARY_EXIT'
  | 'MULTIPLE_BLOCKED_PATHWAYS'
  | 'CUSTOM';

export type AppRoute =
  | 'overview'
  | 'venue-explorer'
  | 'simulation-studio'
  | 'heatmaps'
  | 'routing'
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
  emergency_only?: boolean;
  status?: PathwayStatusName;
}

export interface DensityThresholds {
  elevated_ratio: number;
  high_ratio: number;
  critical_ratio: number;
  pathway_congested_ratio: number;
}

export interface RouteCostModel {
  distance_weight: number;
  congestion_weight: number;
  capacity_weight: number;
  zone_occupancy_weight: number;
  safety_penalty: number;
  reroute_improvement_threshold: number;
  reroute_cooldown_ticks: number;
}

export interface ZoneAnalyticsSnapshot {
  zone_id: number;
  name: string;
  zone_type: string;
  current_population: number;
  max_capacity: number;
  occupancy_pct: number;
  density_available: boolean;
  density_per_sqm: number | null;
  average_speed_mps: number;
  inflow_rate_per_min: number;
  outflow_rate_per_min: number;
  queue_length: number;
  queue_capacity: number;
  estimated_wait_time_s: number | null;
  queue_growth_rate_per_min: number;
  queue_overflow_count: number;
  congestion_score: number;
  time_above_warning_s: number;
  density_level: DensityLevelName;
  hazardous: boolean;
  arrivals_restricted: boolean;
  nearby_pathway_interference: boolean;
}

export interface SpatialDensityCell {
  col: number;
  row: number;
  x: number;
  y: number;
  width_m: number;
  height_m: number;
  agent_count: number;
  avg_speed_mps: number;
  modeled_density_per_sqm: number;
  intensity: number;
  level: DensityLevelName;
}

export interface DensityTrendSample {
  tick: number;
  simulation_time: number;
  peak_occupancy_pct: number;
  mean_occupancy_pct: number;
  active_agents: number;
  total_waiting: number;
  highest_density_zone_id: number;
  highest_density_zone_name: string;
}

export interface CongestionEventRecord {
  event_id: string;
  venue_id: string;
  entity_type: 'ZONE' | 'PATHWAY';
  entity_id: number;
  pathway_from: number | null;
  pathway_to: number | null;
  entity_name: string;
  severity: AlertSeverityName;
  detection_time: number;
  detection_tick: number;
  reason_code: string;
  reason_explanation: string;
  recommended_response: string;
  resolution_status: 'ACTIVE' | 'RESOLVED';
  resolved_time: number | null;
  occupancy_pct: number;
  load_pct: number;
  queue_length: number;
  average_speed_mps: number;
  inflow_rate: number;
  outflow_rate: number;
  congestion_score: number;
}

export interface RoutingDecisionRecord {
  decision_id: string;
  tick: number;
  simulation_time: number;
  trigger_reason: string;
  agent_count_affected: number;
  from_zone_id: number;
  to_zone_id: number;
  original_route: number[];
  new_route: number[];
  original_distance: number;
  new_distance: number;
  distance_diff: number;
  original_cost: number;
  new_cost: number;
  estimated_time_diff_s: number;
  expected_congestion_relief_pct: number;
  expected_congestion_relief_note: string;
  is_estimate: boolean;
}

export interface ObstructionEventRecord {
  event_id: string;
  tick: number;
  simulation_time: number;
  from_zone_id: number;
  to_zone_id: number;
  action: 'BLOCKED' | 'UNBLOCKED' | 'EMERGENCY_ONLY';
  source: string;
  affected_agents: number;
  rerouted_agents: number;
  stranded_agents: number;
}

export interface QueueRecommendation {
  recommendation_id: string;
  zone_id: number;
  zone_name: string;
  action_type:
    | 'REDIRECT_TO_LESS_CONGESTED_POINT'
    | 'RESTRICT_NEW_ARRIVALS'
    | 'INCREASE_SERVICE_CAPACITY_ADVISORY';
  target_zone_id: number | null;
  target_zone_name: string;
  reason: string;
  estimated_wait_reduction_s: number | null;
  actionable_in_engine: boolean;
  requires_confirmation: boolean;
  applied: boolean;
}

export interface EmergencyStateSnapshot {
  triggered: boolean;
  active: boolean;
  paused: boolean;
  emergency_type: EmergencyTypeName | 'NONE';
  affected_zone_id: number | null;
  affected_zone_name: string;
  trigger_time: number;
  trigger_tick: number;
  hazardous_zone_ids: number[];
  blocked_exit_ids: number[];
  stranded_agents: number;
  stranded_agent_ids: number[];
  route_changes_count: number;
}

export interface IntelligenceSnapshot {
  thresholds: DensityThresholds;
  route_cost_model: RouteCostModel;
  highest_density_zone_id: number | null;
  highest_density_zone_name: string;
  peak_zone_occupancy_pct: number;
  zone_analytics: ZoneAnalyticsSnapshot[];
  density_grid: SpatialDensityCell[];
  density_trends: DensityTrendSample[];
  congestion_events: CongestionEventRecord[];
  routing_decisions: RoutingDecisionRecord[];
  obstruction_events: ObstructionEventRecord[];
  queue_recommendations: QueueRecommendation[];
  emergency: EmergencyStateSnapshot;
}

export interface ExitAllocationSummary {
  exit_id: number;
  exit_name: string;
  exit_type: string;
  capacity: number;
  current_occupancy: number;
  utilization_pct: number;
  assigned_agents: number;
  evacuated_agents: number;
  reachable: boolean;
  blocked: boolean;
}

export interface ZoneClearanceRecord {
  zone_id: number;
  zone_name: string;
  remaining_agents: number;
  cleared: boolean;
  clear_time_s: number | null;
}

export interface EvacuationReport {
  simulation_id: string;
  venue_template: VenueTemplateName;
  emergency: EmergencyStateSnapshot;
  total_agents: number;
  evacuated_agents: number;
  agents_remaining: number;
  stranded_agents: number;
  completion_pct: number;
  average_evacuation_time_s: number | null;
  max_evacuation_time_s: number | null;
  exit_distribution: ExitAllocationSummary[];
  congestion_hotspots: ZoneAnalyticsSnapshot[];
  blocked_pathways: PathwaySnapshot[];
  route_changes_count: number;
  zone_clearance_times: ZoneClearanceRecord[];
  disclaimer: string;
  assumptions: string;
}

export interface BlockPathwayPayload {
  from_zone: number;
  to_zone: number;
  blocked: boolean;
  bidirectional?: boolean;
  emergency_only?: boolean;
  source?: string;
}

export interface TriggerEmergencyPayload {
  emergency_type: EmergencyTypeName;
  affected_zone_id?: number | null;
  begin_immediately?: boolean;
}

export interface ConfigureIntelligencePayload {
  elevated_ratio: number;
  high_ratio: number;
  critical_ratio: number;
  pathway_congested_ratio: number;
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
  intelligence?: IntelligenceSnapshot;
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
  intelligence?: IntelligenceSnapshot;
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
