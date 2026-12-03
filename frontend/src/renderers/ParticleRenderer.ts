import type {
  SimulationStateSnapshot,
  VenueDetailResponse,
} from '../types/api';
import { drawVenueBackdrop2D, getAgentStateColor } from './canvasBackdrop';
import { ViewportCamera2D } from './coordinates';
import { AgentInterpolator } from './interpolator';
import { normalizeSimulationState } from './normalizer';
import type {
  CameraCommand,
  ISimulationRenderer,
  NormalizedSimulationState,
  RenderOptions,
  RendererCapabilities,
} from './types';

/**
 * 2D HTML Canvas Particle / Dot Renderer:
 * High-contrast particle visualization emphasizing crowd clusters, density,
 * motion trails, and directional flow vectors without stickman geometry.
 */
export class ParticleRenderer implements ISimulationRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private topology: VenueDetailResponse | null = null;
  private lastSnapshot: SimulationStateSnapshot | null = null;
  private normalizedState: NormalizedSimulationState | null = null;
  private readonly interpolator = new AgentInterpolator(260);
  private readonly camera = new ViewportCamera2D();

  private options: RenderOptions = {
    showLabels: true,
    showPathways: true,
    showAgentIds: false,
  };

  private width = 800;
  private height = 500;
  private hasFittedOnce = false;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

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
    if (this.canvas) {
      const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
      this.canvas.width = Math.round(this.width * dpr);
      this.canvas.height = Math.round(this.height * dpr);
      if (this.ctx) {
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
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
    this.interpolator.reset();
  }

  getDebugState(): { hasTopology: boolean; lastTick: number | null; activeAgents: number } {
    return {
      hasTopology: this.topology !== null,
      lastTick: this.lastSnapshot ? this.lastSnapshot.elapsed_ticks : null,
      activeAgents: this.interpolator.getActiveCount(),
    };
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.canvas) this.canvas.style.cursor = 'grabbing';
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camera.panBy(dx, dy);
  };

  private onPointerUp = (): void => {
    this.isDragging = false;
    if (this.canvas) this.canvas.style.cursor = 'grab';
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
      this.drawFrame(nowMs);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private drawFrame(nowMs: number): void {
    if (!this.ctx || !this.normalizedState) return;
    const ctx = this.ctx;
    drawVenueBackdrop2D(ctx, this.width, this.height, this.camera, this.normalizedState, this.options);

    const isPaused = this.normalizedState.simulationStatus === 'PAUSED';
    const agents = this.interpolator.sample(nowMs, isPaused);
    const dotRadius = Math.max(2.3, Math.min(5.2, this.camera.scale * 0.42));

    // Pass 1: Soft cluster density discs to highlight crowd density naturally
    ctx.save();
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const { sx, sy } = this.camera.worldToScreen(a.x, a.y);
      if (sx < -25 || sx > this.width + 25 || sy < -25 || sy > this.height + 25) continue;
      ctx.fillStyle =
        a.state === 'EVACUATING'
          ? 'rgba(248, 81, 73, 0.14)'
          : a.state === 'QUEUED' || a.state === 'WAITING'
            ? 'rgba(210, 153, 34, 0.12)'
            : 'rgba(56, 139, 253, 0.11)';
      ctx.beginPath();
      ctx.arc(sx, sy, dotRadius * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Pass 2: Trails for moving agents
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (!a.isMoving || a.trail.length < 2) continue;
      const color = getAgentStateColor(a.state);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.28 * a.opacity;
      ctx.lineWidth = Math.max(1.2, dotRadius * 0.65);
      ctx.beginPath();
      for (let j = 0; j < a.trail.length; j++) {
        const pt = this.camera.worldToScreen(a.trail[j].x, a.trail[j].y);
        if (j === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      }
      const head = this.camera.worldToScreen(a.x, a.y);
      ctx.lineTo(head.sx, head.sy);
      ctx.stroke();
    }
    ctx.restore();

    // Pass 3: Crisp particle dots & direction needles (or ringed dots when stationary)
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const { sx, sy } = this.camera.worldToScreen(a.x, a.y);
      if (sx < -25 || sx > this.width + 25 || sy < -25 || sy > this.height + 25) continue;

      const color = getAgentStateColor(a.state);
      ctx.save();
      ctx.globalAlpha = a.opacity;

      if (a.isMoving) {
        // Directional velocity needle
        const needleLen = dotRadius * 2.1;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(a.heading) * needleLen, sy + Math.sin(a.heading) * needleLen);
        ctx.strokeStyle = '#e6edf3';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx, sy, dotRadius, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      } else {
        // Stationary / queued agents appear as crisp ringed particles
        ctx.beginPath();
        ctx.arc(sx, sy, dotRadius * 1.15, 0, Math.PI * 2);
        ctx.fillStyle = '#090d12';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      if (this.options.showAgentIds && this.camera.scale >= 7) {
        ctx.fillStyle = '#c9d1d9';
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`#${a.id}`, sx, sy - dotRadius - 4);
      }
      ctx.restore();
    }
  }
}
