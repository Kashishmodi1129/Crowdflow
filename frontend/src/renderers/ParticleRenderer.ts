import type { AgentStateName, SimulationStateSnapshot, VenueDetailResponse } from '../types/api';
import { drawVenueBackdrop2D, getAgentStateColor } from './canvasBackdrop';
import { ViewportCamera2D } from './coordinates';
import { AgentInterpolator, type InterpolatedAgent } from './interpolator';
import { normalizeSimulationState } from './normalizer';
import type {
  CameraCommand,
  ISimulationRenderer,
  NormalizedSimulationState,
  RenderOptions,
  RenderPerformanceStats,
  RendererCapabilities,
} from './types';

/**
 * 2D HTML Canvas Particle / Dot Renderer:
 * Batched high-density particle visualization highlighting flow vectors,
 * short motion trails, and restrained state colors without per-agent path churn.
 */
export class ParticleRenderer implements ISimulationRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private topology: VenueDetailResponse | null = null;
  private lastSnapshot: SimulationStateSnapshot | null = null;
  private normalizedState: NormalizedSimulationState | null = null;
  private readonly interpolator = new AgentInterpolator(260, {
    adaptiveCadence: true,
    trackTrails: true,
  });
  private readonly camera = new ViewportCamera2D();

  private options: RenderOptions = {
    showLabels: true,
    showPathways: true,
    showAgentIds: false,
  };

  private width = 800;
  private height = 500;
  private currentDpr = 1;
  private hasFittedOnce = false;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private isDragging = false;
  private dragMovedPx = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private downPointerX = 0;
  private downPointerY = 0;

  private lastFrameTs = 0;
  private lastPerfReportTs = 0;
  private readonly frameDeltas: number[] = [];

  private readonly stateBuckets: Record<AgentStateName, InterpolatedAgent[]> = {
    ARRIVING: [],
    WAITING: [],
    QUEUED: [],
    MOVING: [],
    SERVICING: [],
    EXITING: [],
    EVACUATING: [],
    COMPLETED: [],
  };

  getCapabilities(): RendererCapabilities {
    return {
      mode: 'PARTICLE_2D',
      label: 'Dot / Particle 2D',
      targetPhase: 'Phase 4',
      implemented: true,
      summary: 'High-density particle & cluster visualization with directional vectors and subtle trails.',
    };
  }

  init(container: HTMLElement, topology: VenueDetailResponse): void {
    this.dispose();
    this.topology = topology;

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.cursor = 'grab';
    canvas.setAttribute('aria-label', 'Particle 2D crowd visualization canvas');

    container.innerHTML = '';
    container.appendChild(canvas);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    const rect = container.getBoundingClientRect();
    this.resize(rect.width > 0 ? rect.width : 800, rect.height > 0 ? rect.height : 480);

    this.normalizedState = normalizeSimulationState(this.lastSnapshot, this.topology);
    if (this.normalizedState) {
      this.camera.fitToBounds(this.normalizedState.worldBounds, this.width, this.height);
      this.hasFittedOnce = true;
    }

    this.attachEvents(canvas);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          this.resize(entry.contentRect.width, entry.contentRect.height);
        }
      });
      this.resizeObserver.observe(container);
    }

    this.startLoop();
  }

  render(snapshot: SimulationStateSnapshot): void {
    const venueChanged =
      this.lastSnapshot !== null && this.lastSnapshot.venue_template !== snapshot.venue_template;
    this.lastSnapshot = snapshot;
    this.normalizedState = normalizeSimulationState(snapshot, this.topology);
    if (this.normalizedState) {
      this.interpolator.updateSnapshot(this.normalizedState, performance.now());
      this.updateAdaptiveResolution(this.normalizedState.agents.length);
      if (!this.hasFittedOnce || venueChanged) {
        this.camera.fitToBounds(this.normalizedState.worldBounds, this.width, this.height);
        this.hasFittedOnce = true;
      }
    }
  }

  setOptions(options: RenderOptions): void {
    this.options = { ...options };
  }

  applyCameraCommand(command: CameraCommand): void {
    if (command === 'zoom-in') {
      this.camera.zoomAt(1.25, this.width / 2, this.height / 2);
    } else if (command === 'zoom-out') {
      this.camera.zoomAt(0.8, this.width / 2, this.height / 2);
    } else if (command === 'fit' || command === 'reset') {
      if (this.normalizedState) {
        this.camera.fitToBounds(this.normalizedState.worldBounds, this.width, this.height);
      }
    }
  }

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.width = Math.round(width);
    this.height = Math.round(height);
    this.applyCanvasBufferScale(this.normalizedState?.agents.length ?? 0);
    if (!this.hasFittedOnce && this.normalizedState) {
      this.camera.fitToBounds(this.normalizedState.worldBounds, this.width, this.height);
      this.hasFittedOnce = true;
    }
  }

  dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.canvas) {
      this.detachEvents(this.canvas);
      this.canvas.remove();
      this.canvas = null;
    }
    this.ctx = null;
    this.hasFittedOnce = false;
    this.frameDeltas.length = 0;
    this.lastFrameTs = 0;
    this.interpolator.reset();
  }

  getDebugState(): { hasTopology: boolean; lastTick: number | null; activeAgents: number } {
    return {
      hasTopology: this.topology !== null,
      lastTick: this.lastSnapshot ? this.lastSnapshot.elapsed_ticks : null,
      activeAgents: this.interpolator.getActiveCount(),
    };
  }

  private targetDpr(agentCount: number): number {
    const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    if (agentCount > 650) return 1;
    if (agentCount > 300) return Math.min(1.25, raw);
    return Math.min(2, raw);
  }

  private updateAdaptiveResolution(agentCount: number): void {
    const nextDpr = this.targetDpr(agentCount);
    if (Math.abs(nextDpr - this.currentDpr) > 0.05) {
      this.applyCanvasBufferScale(agentCount);
    }
  }

  private applyCanvasBufferScale(agentCount: number): void {
    if (!this.canvas) return;
    const dpr = this.targetDpr(agentCount);
    this.currentDpr = dpr;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.isDragging = true;
    this.dragMovedPx = 0;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.downPointerX = e.clientX;
    this.downPointerY = e.clientY;
    if (this.canvas) this.canvas.style.cursor = 'grabbing';
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.dragMovedPx = Math.max(
      this.dragMovedPx,
      Math.hypot(e.clientX - this.downPointerX, e.clientY - this.downPointerY),
    );
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camera.panBy(dx, dy);
  };

  private onPointerUp = (e: PointerEvent): void => {
    const wasClick = this.isDragging && this.dragMovedPx < 5;
    this.isDragging = false;
    if (this.canvas) this.canvas.style.cursor = 'grab';

    if (wasClick && this.canvas && this.normalizedState && this.options.onSelectZone) {
      const rect = this.canvas.getBoundingClientRect();
      const { wx, wy } = this.camera.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      for (let i = 0; i < this.normalizedState.zones.length; i++) {
        const z = this.normalizedState.zones[i];
        if (Math.abs(wx - z.x) <= z.width / 2 && Math.abs(wy - z.y) <= z.height / 2) {
          this.options.onSelectZone(z.id);
          break;
        }
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const anchorX = e.clientX - rect.left;
    const anchorY = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    this.camera.zoomAt(factor, anchorX, anchorY);
  };

  private attachEvents(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private detachEvents(canvas: HTMLCanvasElement): void {
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('wheel', this.onWheel);
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (this.lastFrameTs > 0) {
        const dt = nowMs - this.lastFrameTs;
        if (dt > 0 && dt < 2000) {
          this.frameDeltas.push(dt);
          if (this.frameDeltas.length > 60) {
            this.frameDeltas.shift();
          }
        }
      }
      this.lastFrameTs = nowMs;

      this.drawFrame(nowMs);
      this.emitPerformanceStats(nowMs);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private emitPerformanceStats(nowMs: number): void {
    if (!this.options.onPerformanceUpdate || nowMs - this.lastPerfReportTs < 500 || this.frameDeltas.length < 3) {
      return;
    }
    this.lastPerfReportTs = nowMs;
    const sorted = [...this.frameDeltas].sort((a, b) => a - b);
    const p50 = sorted[Math.floor((sorted.length - 1) * 0.5)];
    const p95 = sorted[Math.floor((sorted.length - 1) * 0.95)];
    const avg = sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
    const agentCount = this.interpolator.getActiveCount();
    const qualityTier: RenderPerformanceStats['qualityTier'] =
      agentCount > 650 ? 'ADAPTIVE' : agentCount > 300 ? 'BALANCED' : 'HIGH';
    const memPerf = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const jsHeapMb = memPerf ? Math.round((memPerf.usedJSHeapSize / (1024 * 1024)) * 10) / 10 : null;

    this.options.onPerformanceUpdate({
      mode: 'PARTICLE_2D',
      fps: avg > 0 ? Math.round((1000 / avg) * 10) / 10 : 0,
      frameP50Ms: Math.round(p50 * 10) / 10,
      frameP95Ms: Math.round(p95 * 10) / 10,
      agentCount,
      qualityTier,
      jsHeapMb,
    });
  }

  private drawFrame(nowMs: number): void {
    if (!this.ctx || !this.normalizedState) return;
    const ctx = this.ctx;
    drawVenueBackdrop2D(ctx, this.width, this.height, this.camera, this.normalizedState, this.options);

    const isPaused = this.normalizedState.simulationStatus === 'PAUSED';
    const agents = this.interpolator.sample(nowMs, isPaused);
    const count = agents.length;
    if (count === 0) return;

    const dotRadius = Math.max(2.2, Math.min(4.8, this.camera.scale * 0.4));
    const scale = this.camera.scale;
    const ox = this.camera.offsetX;
    const oy = this.camera.offsetY;

    for (const k of Object.keys(this.stateBuckets) as AgentStateName[]) {
      this.stateBuckets[k].length = 0;
    }
    for (let i = 0; i < count; i++) {
      this.stateBuckets[agents[i].state].push(agents[i]);
    }

    // Pass 1: Batched short trails per state
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = Math.max(1.1, dotRadius * 0.6);
    for (const state of Object.keys(this.stateBuckets) as AgentStateName[]) {
      const bucket = this.stateBuckets[state];
      if (bucket.length === 0) continue;
      ctx.strokeStyle = getAgentStateColor(state);
      ctx.beginPath();
      for (let i = 0; i < bucket.length; i++) {
        const a = bucket[i];
        if (!a.isMoving || a.trail.length < 2) continue;
        const start = count > 650 ? Math.max(0, a.trail.length - 3) : 0;
        const p0 = a.trail[start];
        ctx.moveTo(p0.x * scale + ox, p0.y * scale + oy);
        for (let j = start + 1; j < a.trail.length; j++) {
          ctx.lineTo(a.trail[j].x * scale + ox, a.trail[j].y * scale + oy);
        }
        ctx.lineTo(a.x * scale + ox, a.y * scale + oy);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Pass 2: Batched directional velocity needles (single path pass)
    const needleLen = dotRadius * 2.0;
    ctx.strokeStyle = '#dde1e7';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const a = agents[i];
      if (!a.isMoving) continue;
      const sx = a.x * scale + ox;
      const sy = a.y * scale + oy;
      if (sx < -25 || sx > this.width + 25 || sy < -25 || sy > this.height + 25) continue;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a.heading) * needleLen, sy + Math.sin(a.heading) * needleLen);
    }
    ctx.stroke();

    // Pass 3: Chunked batched particles (<=48 arcs per path avoids Skia O(n^2) subpath slowdown)
    const CHUNK = 48;
    for (const state of Object.keys(this.stateBuckets) as AgentStateName[]) {
      const bucket = this.stateBuckets[state];
      if (bucket.length === 0) continue;
      const color = getAgentStateColor(state);
      const isQueuedBucket = state === 'QUEUED' || state === 'WAITING';

      if (isQueuedBucket) {
        ctx.fillStyle = '#141518';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.7;
        for (let start = 0; start < bucket.length; start += CHUNK) {
          const end = Math.min(bucket.length, start + CHUNK);
          ctx.beginPath();
          for (let i = start; i < end; i++) {
            const a = bucket[i];
            const sx = a.x * scale + ox;
            const sy = a.y * scale + oy;
            if (sx < -25 || sx > this.width + 25 || sy < -25 || sy > this.height + 25) continue;
            const r = dotRadius * 1.1;
            ctx.moveTo(sx + r, sy);
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
          }
          ctx.fill();
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = color;
        for (let start = 0; start < bucket.length; start += CHUNK) {
          const end = Math.min(bucket.length, start + CHUNK);
          ctx.beginPath();
          for (let i = start; i < end; i++) {
            const a = bucket[i];
            const sx = a.x * scale + ox;
            const sy = a.y * scale + oy;
            if (sx < -25 || sx > this.width + 25 || sy < -25 || sy > this.height + 25) continue;
            ctx.moveTo(sx + dotRadius, sy);
            ctx.arc(sx, sy, dotRadius, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }
    }

    if (this.options.showAgentIds && this.camera.scale >= 7 && count <= 300) {
      ctx.fillStyle = '#c8cdd5';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < count; i++) {
        const a = agents[i];
        const sx = a.x * scale + ox;
        const sy = a.y * scale + oy;
        if (sx < -25 || sx > this.width + 25 || sy < -25 || sy > this.height + 25) continue;
        ctx.fillText(`#${a.id}`, sx, sy - dotRadius - 4);
      }
    }
  }
}
