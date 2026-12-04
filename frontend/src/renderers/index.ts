import type { VisualizationMode } from '../types/api';
import { ParticleRenderer } from './ParticleRenderer';
import { StickmanRenderer } from './StickmanRenderer';
import { ThreeDRenderer } from './ThreeDRenderer';
import type {
  ISimulationRenderer,
  RendererCapabilities,
} from './types';

export type {
  CameraCommand,
  ISimulationRenderer,
  NormalizedAgent,
  NormalizedPathway,
  NormalizedSimulationState,
  NormalizedZone,
  RenderOptions,
  RenderPerformanceStats,
  RendererCapabilities,
  WorldBounds,
} from './types';
export { StickmanRenderer, ParticleRenderer, ThreeDRenderer };
export { normalizeSimulationState, computeWorldBounds } from './normalizer';
export { AgentInterpolator } from './interpolator';
export { ViewportCamera2D, toThreeWorldPosition } from './coordinates';

export function createRenderer(mode: VisualizationMode): ISimulationRenderer {
  switch (mode) {
    case 'STICKMAN_2D':
      return new StickmanRenderer();
    case 'PARTICLE_2D':
      return new ParticleRenderer();
    case 'THREE_D':
      return new ThreeDRenderer();
  }
}

export const VISUALIZATION_MODES: RendererCapabilities[] = [
  new StickmanRenderer().getCapabilities(),
  new ParticleRenderer().getCapabilities(),
  new ThreeDRenderer().getCapabilities(),
];
