import type { AgentStateName } from '../types/api';
import type { NormalizedSimulationState } from './types';

export interface InterpolatedAgent {
  id: number;
  x: number;
  y: number;
  heading: number;
  walkPhase: number;
  opacity: number;
  isMoving: boolean;
  state: AgentStateName;
  priority: number;
  trail: Array<{ x: number; y: number }>;
}

interface TrackedAgent {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  curX: number;
  curY: number;
  fromHeading: number;
  toHeading: number;
  curHeading: number;
  walkPhase: number;
  opacity: number;
  state: AgentStateName;
  priority: number;
  isMoving: boolean;
  trail: Array<{ x: number; y: number }>;
}

function shortestAngleDiff(fromAngle: number, toAngle: number): number {
  let diff = (toAngle - fromAngle) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Visually interpolates between authoritative C++ snapshots over requestAnimationFrame
 * without fabricating extra simulation ticks or modifying underlying simulation state.
 */
export class AgentInterpolator {
  private readonly tracks = new Map<number, TrackedAgent>();
  private blendStartMs = 0;
  private readonly blendDurationMs: number;
  private lastTick = -1;
  private lastSampleMs = 0;
  private lastSimId = '';

  constructor(blendDurationMs = 260) {
    this.blendDurationMs = blendDurationMs;
  }

  reset(): void {
    this.tracks.clear();
    this.lastTick = -1;
    this.lastSimId = '';
  }

  updateSnapshot(state: NormalizedSimulationState, nowMs: number): void {
    // Snap cleanly on session switch or simulation reset (tick dropped backward).
    if (state.simulationId !== this.lastSimId || state.elapsedTicks < this.lastTick) {
      this.tracks.clear();
    }
    this.lastSimId = state.simulationId;
    this.lastTick = state.elapsedTicks;
    this.blendStartMs = nowMs;

    const seen = new Set<number>();

    for (const a of state.agents) {
      if (a.state === 'COMPLETED') {
        continue;
      }
      seen.add(a.id);

      const existing = this.tracks.get(a.id);
      if (!existing) {
        this.tracks.set(a.id, {
          id: a.id,
          fromX: a.x,
          fromY: a.y,
          toX: a.x,
          toY: a.y,
          curX: a.x,
          curY: a.y,
          fromHeading: a.heading,
          toHeading: a.heading,
          curHeading: a.heading,
          walkPhase: (a.id % 10) * 0.6,
          opacity: 0.25,
          state: a.state,
          priority: a.priority,
          isMoving: a.pathwayFrom >= 0 || a.state === 'MOVING' || a.state === 'EVACUATING',
          trail: [{ x: a.x, y: a.y }],
        });
      } else {
        const dist = Math.hypot(a.x - existing.curX, a.y - existing.curY);
        // Prevent large cross-map snaps on sudden teleport edge cases.
        if (dist > 30) {
          existing.fromX = a.x;
          existing.fromY = a.y;
          existing.curX = a.x;
          existing.curY = a.y;
          existing.trail = [{ x: a.x, y: a.y }];
        } else {
          existing.fromX = existing.curX;
          existing.fromY = existing.curY;
        }
        existing.toX = a.x;
        existing.toY = a.y;
        existing.fromHeading = existing.curHeading;
        existing.toHeading = a.heading;
        existing.state = a.state;
        existing.priority = a.priority;
        existing.isMoving =
          dist > 0.05 || a.pathwayFrom >= 0 || a.state === 'MOVING' || a.state === 'EVACUATING';
      }
    }

    for (const id of this.tracks.keys()) {
      if (!seen.has(id)) {
        this.tracks.delete(id);
      }
    }
  }

  sample(nowMs: number, paused = false): InterpolatedAgent[] {
    const dtSec =
      this.lastSampleMs > 0 ? Math.min(0.1, Math.max(0, (nowMs - this.lastSampleMs) / 1000)) : 0.016;
    this.lastSampleMs = nowMs;

    const rawT =
      this.blendDurationMs > 0
        ? Math.min(1, Math.max(0, (nowMs - this.blendStartMs) / this.blendDurationMs))
        : 1;
    // Smooth ease-out curve for crisp frame blending.
    const t = 1 - (1 - rawT) * (1 - rawT);

    const out: InterpolatedAgent[] = [];
    for (const tr of this.tracks.values()) {
      const prevX = tr.curX;
      const prevY = tr.curY;

      tr.curX = tr.fromX + (tr.toX - tr.fromX) * t;
      tr.curY = tr.fromY + (tr.toY - tr.fromY) * t;
      tr.curHeading = tr.fromHeading + shortestAngleDiff(tr.fromHeading, tr.toHeading) * t;
      tr.opacity = Math.min(1, tr.opacity + dtSec * 4.5);

      const moved = Math.hypot(tr.curX - prevX, tr.curY - prevY);
      if (!paused && (moved > 0.004 || (tr.isMoving && t < 0.99))) {
        tr.walkPhase += Math.max(dtSec * 6.5, moved * 2.4);
      }

      if (tr.isMoving && moved > 0.03) {
        const lastPt = tr.trail[tr.trail.length - 1];
        if (!lastPt || Math.hypot(tr.curX - lastPt.x, tr.curY - lastPt.y) > 0.45) {
          tr.trail.push({ x: tr.curX, y: tr.curY });
          if (tr.trail.length > 6) {
            tr.trail.shift();
          }
        }
      } else if (!tr.isMoving && tr.trail.length > 1) {
        tr.trail = [{ x: tr.curX, y: tr.curY }];
      }

      out.push({
        id: tr.id,
        x: tr.curX,
        y: tr.curY,
        heading: tr.curHeading,
        walkPhase: tr.walkPhase,
        opacity: tr.opacity,
        isMoving: tr.isMoving && !paused,
        state: tr.state,
        priority: tr.priority,
        trail: tr.trail,
      });
    }

    return out;
  }

  getActiveCount(): number {
    return this.tracks.size;
  }
}
