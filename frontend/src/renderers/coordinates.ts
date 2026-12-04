import type { WorldBounds } from './types';

export interface CanvasCameraState {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export class ViewportCamera2D {
  scale = 8;
  offsetX = 0;
  offsetY = 0;

  fitToBounds(bounds: WorldBounds, viewportWidth: number, viewportHeight: number, paddingPx = 40): void {
    const safeW = Math.max(100, viewportWidth - paddingPx * 2);
    const safeH = Math.max(100, viewportHeight - paddingPx * 2);
    const scaleX = safeW / Math.max(10, bounds.width);
    const scaleY = safeH / Math.max(10, bounds.height);
    this.scale = Math.max(2, Math.min(28, Math.min(scaleX, scaleY)));
    this.offsetX = viewportWidth / 2 - bounds.centerX * this.scale;
    this.offsetY = viewportHeight / 2 - bounds.centerY * this.scale;
  }

  zoomAt(factor: number, anchorX: number, anchorY: number): void {
    const prevScale = this.scale;
    const nextScale = Math.max(2, Math.min(45, prevScale * factor));
    const ratio = nextScale / prevScale;
    this.offsetX = anchorX - (anchorX - this.offsetX) * ratio;
    this.offsetY = anchorY - (anchorY - this.offsetY) * ratio;
    this.scale = nextScale;
  }

  panBy(dx: number, dy: number): void {
    this.offsetX += dx;
    this.offsetY += dy;
  }

  worldToScreen(wx: number, wy: number): { sx: number; sy: number } {
    return {
      sx: wx * this.scale + this.offsetX,
      sy: wy * this.scale + this.offsetY,
    };
  }

  screenToWorld(sx: number, sy: number): { wx: number; wy: number } {
    return {
      wx: (sx - this.offsetX) / this.scale,
      wy: (sy - this.offsetY) / this.scale,
    };
  }
}

/**
 * Maps 2D venue meter coordinates (X, Y) into centered Three.js world space (X, 0, Z)
 * preserving identical top-down orientation across 2D and 3D renderers.
 */
export function toThreeWorldPosition(
  wx: number,
  wy: number,
  bounds: WorldBounds,
): { x: number; z: number } {
  return {
    x: wx - bounds.centerX,
    z: wy - bounds.centerY,
  };
}
