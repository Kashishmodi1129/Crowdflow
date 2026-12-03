import type { VisualizationMode } from '../types/api';
import { ParticleRenderer } from './ParticleRenderer';
import { StickmanRenderer } from './StickmanRenderer';
import { ThreeDRenderer } from './ThreeDRenderer';
import type { ISimulationRenderer, RendererCapabilities } from './types';

export type { ISimulationRenderer, RendererCapabilities };
export { StickmanRenderer, ParticleRenderer, ThreeDRenderer };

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
