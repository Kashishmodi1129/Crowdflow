import type {
  SimulationStateSnapshot,
  VenueDetailResponse,
} from '../types/api';
import type { ISimulationRenderer, RendererCapabilities } from './types';

/**
 * Phase 4 placeholder for HTML Canvas Stickman 2D agent rendering.
 */
export class StickmanRenderer implements ISimulationRenderer {
  private lastSnapshot: SimulationStateSnapshot | null = null;
  private topology: VenueDetailResponse | null = null;

  getCapabilities(): RendererCapabilities {
    return {
      mode: 'STICKMAN_2D',
      label: 'Stickman 2D',
      targetPhase: 'Phase 4',
      implemented: false,
      summary: 'Individual human-shaped 2D agents on HTML Canvas (planned for Phase 4).',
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
