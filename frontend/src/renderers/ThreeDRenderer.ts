import type {
  SimulationStateSnapshot,
  VenueDetailResponse,
} from '../types/api';
import type { ISimulationRenderer, RendererCapabilities } from './types';

/**
 * Phase 4 placeholder for Three.js low-poly 3D human simulation rendering.
 */
export class ThreeDRenderer implements ISimulationRenderer {
  private lastSnapshot: SimulationStateSnapshot | null = null;
  private topology: VenueDetailResponse | null = null;

  getCapabilities(): RendererCapabilities {
    return {
      mode: 'THREE_D',
      label: '3D Human Simulation',
      targetPhase: 'Phase 4',
      implemented: false,
      summary:
        'Original low-poly 3D human characters with isometric/top-down camera (planned for Phase 4).',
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
