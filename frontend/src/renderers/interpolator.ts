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
  outEntry: InterpolatedAgent;
}

function shortestAngleDiff(fromAngle: number, toAngle: number): number {
  let diff = (toAngle - fromAngle) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Visually interpolates between authoritative C++ snapshots over requestAnimationFrame
 * using zero per-frame allocations and adaptive cadence matching so crowd movement glides
 * continuously without altering authoritative simulation state.
 */
export class AgentInterpolator {
  private readonly tracks = new Map<number, TrackedAgent>();
  private readonly reusableOutput: InterpolatedAgent[] = [];
  private readonly seenIds = new Set<number>();

  private blendStartMs = 0;
  private blendDurationMs: number;
  private readonly baseBlendMs: number;
  private readonly adaptiveCadence: boolean;
  private readonly trackTrails: boolean;

  private lastTick = -1;
  private lastSampleMs = 0;
  private lastSnapshotTimeMs = 0;
  private lastSimId = '';
  private smoothedIntervalMs: number;

  constructor(
    blendDurationMs = 260,
    options?: { adaptiveCadence?: boolean; trackTrails?: boolean },
  ) {
    this.baseBlendMs = blendDurationMs;
    this.blendDurationMs = blendDurationMs;
    this.smoothedIntervalMs = blendDurationMs;
    this.adaptiveCadence = options?.adaptiveCadence ?? false;
    this.trackTrails = options?.trackTrails ?? true;
  }

  reset(): void {
    this.tracks.clear();
    this.reusableOutput.length = 0;
    this.lastTick = -1;
    this.lastSnapshotTimeMs = 0;
    this.blendDurationMs = this.baseBlendMs;
    this.smoothedIntervalMs = this.baseBlendMs;
    this.lastSimId = '';
  }

  updateSnapshot(state: NormalizedSimulationState, nowMs: number): void {
    // Snap cleanly on session switch or simulation reset (tick dropped backward).
    if (state.simulationId !== this.lastSimId || state.elapsedTicks < this.lastTick) {
      this.tracks.clear();
      this.lastSnapshotTimeMs = 0;
      this.blendDurationMs = this.baseBlendMs;
      this.smoothedIntervalMs = this.baseBlendMs;
    }

    if (
      this.adaptiveCadence &&
      this.lastSnapshotTimeMs > 0 &&
      state.elapsedTicks > this.lastTick &&
      state.simulationStatus === 'RUNNING'
    ) {
      const deltaMs = nowMs - this.lastSnapshotTimeMs;
      if (deltaMs >= 60 && deltaMs <= 1200) {
        this.smoothedIntervalMs = this.smoothedIntervalMs * 0.65 + deltaMs * 0.35;
        this.blendDurationMs = Math.max(120, Math.min(620, this.smoothedIntervalMs * 1.04));
      }
    }

    this.lastSnapshotTimeMs = nowMs;
    this.lastSimId = state.simulationId;
    this.lastTick = state.elapsedTicks;
    this.blendStartMs = nowMs;

    this.seenIds.clear();

    for (let i = 0; i < state.agents.length; i++) {
      const a = state.agents[i];
      if (a.state === 'COMPLETED') {
        continue;
      }
      this.seenIds.add(a.id);

      const existing = this.tracks.get(a.id);
      if (!existing) {
        const trail = this.trackTrails ? [{ x: a.x, y: a.y }] : [];
        const isMoving = a.pathwayFrom >= 0 || a.state === 'MOVING' || a.state === 'EVACUATING';
        const outEntry: InterpolatedAgent = {
          id: a.id,
          x: a.x,
          y: a.y,
          heading: a.heading,
          walkPhase: (a.id % 12) * 0.55,
          opacity: 0.3,
          isMoving,
          state: a.state,
          priority: a.priority,
          trail,
        };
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
          walkPhase: outEntry.walkPhase,
          opacity: 0.3,
          state: a.state,
          priority: a.priority,
          isMoving,
          trail,
          outEntry,
        });
      } else {
        const dist = Math.hypot(a.x - existing.curX, a.y - existing.curY);
        if (dist > 34) {
          existing.fromX = a.x;
          existing.fromY = a.y;
          existing.curX = a.x;
          existing.curY = a.y;
          if (this.trackTrails) {
            existing.trail.length = 1;
            existing.trail[0].x = a.x;
            existing.trail[0].y = a.y;
          }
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
          dist > 0.04 || a.pathwayFrom >= 0 || a.state === 'MOVING' || a.state === 'EVACUATING';
      }
    }

    for (const id of this.tracks.keys()) {
      if (!this.seenIds.has(id)) {
        this.tracks.delete(id);
      }
    }
  }

  sample(nowMs: number, paused = false): InterpolatedAgent[] {
    const dtSec =
      this.lastSampleMs > 0 ? Math.min(0.08, Math.max(0, (nowMs - this.lastSampleMs) / 1000)) : 0.016;
    this.lastSampleMs = nowMs;

    const rawT =
      this.blendDurationMs > 0
        ? Math.min(1, Math.max(0, (nowMs - this.blendStartMs) / this.blendDurationMs))
        : 1;
    // Constant-velocity glide across continuous ticks avoids per-tick stop-start lurching.
    const t = rawT;

    this.reusableOutput.length = 0;
    for (const tr of this.tracks.values()) {
      const prevX = tr.curX;
      const prevY = tr.curY;

      tr.curX = tr.fromX + (tr.toX - tr.fromX) * t;
      tr.curY = tr.fromY + (tr.toY - tr.fromY) * t;
      tr.curHeading = tr.fromHeading + shortestAngleDiff(tr.fromHeading, tr.toHeading) * t;
      tr.opacity = Math.min(1, tr.opacity + dtSec * 5.0);

      const moved = Math.hypot(tr.curX - prevX, tr.curY - prevY);
      if (!paused && (moved > 0.003 || (tr.isMoving && t < 0.995))) {
        tr.walkPhase += Math.max(dtSec * 7.2, moved * 2.5);
      }

      if (this.trackTrails) {
        if (tr.isMoving && moved > 0.025) {
          const lastPt = tr.trail[tr.trail.length - 1];
          if (!lastPt || Math.hypot(tr.curX - lastPt.x, tr.curY - lastPt.y) > 0.5) {
            if (tr.trail.length >= 6) {
              tr.trail.shift();
            }
            tr.trail.push({ x: tr.curX, y: tr.curY });
          }
        } else if (!tr.isMoving && tr.trail.length > 1) {
          tr.trail.length = 1;
          tr.trail[0].x = tr.curX;
          tr.trail[0].y = tr.curY;
        }
      }

      const out = tr.outEntry;
      out.x = tr.curX;
      out.y = tr.curY;
      out.heading = tr.curHeading;
      out.walkPhase = tr.walkPhase;
      out.opacity = tr.opacity;
      out.isMoving = tr.isMoving && !paused;
      out.state = tr.state;
      out.priority = tr.priority;
      this.reusableOutput.push(out);
    }

    return this.reusableOutput;
  }

  getActiveCount(): number {
    return this.tracks.size;
  }
}
