import type {
  SimulationStateSnapshot,
  VenueDetailResponse,
  VisualizationMode,
} from '../types/api';

export interface RendererCapabilities {
  mode: VisualizationMode;
  label: string;
  targetPhase: string;
  implemented: boolean;
  summary: string;
}

/**
 * Shared Phase 4 renderer contract so Stickman 2D, Dot/Particle 2D, and
 * Three.js 3D renderers consume the exact same C++ SimulationStateSnapshot.
 */
export interface ISimulationRenderer {
  getCapabilities(): RendererCapabilities;
  init(container: HTMLElement, topology: VenueDetailResponse): void;
  render(snapshot: SimulationStateSnapshot): void;
  resize(width: number, height: number): void;
  dispose(): void;
}
