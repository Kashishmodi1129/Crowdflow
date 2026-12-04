import type {
  AgentStateName,
  DensityThresholds,
  PathwayStatusName,
  SimulationStateSnapshot,
  SimulationStatus,
  SpatialDensityCell,
  VenueDetailResponse,
  VenueTemplateName,
  VisualizationMode,
} from '../types/api';

export interface RendererCapabilities {
  mode: VisualizationMode;
  label: string;
  targetPhase: string;
  implemented: boolean;
  summary: string;
}

export interface RenderPerformanceStats {
  mode: VisualizationMode;
  fps: number;
  frameP50Ms: number;
  frameP95Ms: number;
  agentCount: number;
  qualityTier: 'HIGH' | 'BALANCED' | 'ADAPTIVE';
  jsHeapMb: number | null;
}

export interface RenderOptions {
  showLabels: boolean;
  showPathways: boolean;
  showAgentIds: boolean;
  showHeatmap?: boolean;
  onSelectZone?: (zoneId: number) => void;
  onPerformanceUpdate?: (stats: RenderPerformanceStats) => void;
}

export type CameraCommand = 'zoom-in' | 'zoom-out' | 'reset' | 'fit';

export interface WorldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

export interface NormalizedZone {
  id: number;
  name: string;
  zoneType: string;
  x: number;
  y: number;
  width: number;
  height: number;
  capacity: number;
  occupancy: number;
  occupancyRatio: number;
  queueLength: number;
  serviceRate: number;
  status: string;
  hazardous?: boolean;
  congestionScore?: number;
}

export interface NormalizedPathway {
  key: string;
  from: number;
  to: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  distance: number;
  capacity: number;
  currentLoad: number;
  blocked: boolean;
  emergencyOnly?: boolean;
  status?: PathwayStatusName;
}

export interface NormalizedAgent {
  id: number;
  x: number;
  y: number;
  heading: number;
  state: AgentStateName;
  priority: number;
  currentZoneId: number;
  destinationZoneId: number;
  pathwayFrom: number;
  pathwayTo: number;
  movementProgress: number;
}

export interface NormalizedSimulationState {
  simulationId: string;
  simulationStatus: SimulationStatus;
  simulationTime: number;
  elapsedTicks: number;
  venueTemplate: VenueTemplateName;
  worldBounds: WorldBounds;
  zones: NormalizedZone[];
  pathways: NormalizedPathway[];
  agents: NormalizedAgent[];
  densityGrid?: SpatialDensityCell[];
  thresholds?: DensityThresholds;
}

/**
 * Shared renderer contract so Stickman 2D, Particle 2D, and
 * Three.js 3D renderers consume the exact same authoritative simulation state.
 */
export interface ISimulationRenderer {
  getCapabilities(): RendererCapabilities;
  init(container: HTMLElement, topology: VenueDetailResponse): void;
  render(snapshot: SimulationStateSnapshot): void;
  setOptions?(options: RenderOptions): void;
  applyCameraCommand?(command: CameraCommand): void;
  resize(width: number, height: number): void;
  dispose(): void;
}
