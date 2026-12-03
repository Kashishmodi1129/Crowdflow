import type {
  SimulationStateSnapshot,
  VenueDetailResponse,
} from '../types/api';
import type { ISimulationRenderer, RendererCapabilities } from './types';

/**
 * Phase 4 placeholder for high-density Dot / Particle 2D Canvas rendering.
 */
export class ParticleRenderer implements ISimulationRenderer {
  private lastSnapshot: SimulationStateSnapshot | null = null;
  private topology: VenueDetailResponse | null = null;

  getCapabilities(): RendererCapabilities {
    return {
      mode: 'PARTICLE_2D',
      label: 'Dot / Particle 2D',
      targetPhase: 'Phase 4',
      implemented: false,
      summary: 'High-population particle simulation on HTML Canvas (planned for Phase 4).',
    };
  }

  init(_container: HTMLElement, topology: VenueDetailResponse): void {
    this.topology = topology;
  }

  render(snapshot: SimulationStateSnapshot): void {
    this.lastSnapshot = snapshot;
  }

  resize(_width: number, _height: number): void {
    // Implemented in Phase 4.
  }

  dispose(): void {
    this.lastSnapshot = null;
    this.topology = null;
  }

  getDebugState(): { hasTopology: boolean; lastTick: number | null } {
    return {
      hasTopology: this.topology !== null,
      lastTick: this.lastSnapshot ? this.lastSnapshot.elapsed_ticks : null,
    };
  }
}
