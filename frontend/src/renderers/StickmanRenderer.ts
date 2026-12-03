import type {
  SimulationStateSnapshot,
  VenueDetailResponse,
} from '../types/api';
import { drawVenueBackdrop2D, getAgentStateColor } from './canvasBackdrop';
import { ViewportCamera2D } from './coordinates';
import { AgentInterpolator, type InterpolatedAgent } from './interpolator';
import { normalizeSimulationState } from './normalizer';
import type {
  CameraCommand,
  ISimulationRenderer,
  NormalizedSimulationState,
  RenderOptions,
  RendererCapabilities,
} from './types';

/**
 * 2D HTML Canvas Stickman Renderer:
 * Renders each visitor as an articulated stick figure with circular head, torso,
 * animated arms/legs, direction-aware lean/facing, and state color coding.
 */
export class StickmanRenderer implements ISimulationRenderer {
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
      mode: 'STICKMAN_2D',
      label: 'Stickman 2D',
      targetPhase: 'Phase 4',
      implemented: true,
      summary: 'Articulated 2D human stick figures with walking gait, heading, and state coding.',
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
    canvas.setAttribute('aria-label', 'Stickman 2D crowd visualization canvas');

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
    const figScale = Math.max(0.55, Math.min(1.5, this.camera.scale / 9));

    for (let i = 0; i < agents.length; i++) {
      this.drawStickman(ctx, agents[i], figScale);
    }
  }

  private drawStickman(ctx: CanvasRenderingContext2D, agent: InterpolatedAgent, figScale: number): void {
    const { sx, sy } = this.camera.worldToScreen(agent.x, agent.y);
    if (sx < -30 || sx > this.width + 30 || sy < -30 || sy > this.height + 30) {
      return;
    }

    const color = getAgentStateColor(agent.state);
    const swing = agent.isMoving ? Math.sin(agent.walkPhase) : 0;
    const dirX = Math.cos(agent.heading);
    const dirY = Math.sin(agent.heading);
    const facing = dirX >= 0 ? 1 : -1;

    ctx.save();
    ctx.globalAlpha = agent.opacity;
    ctx.translate(sx, sy);

    // Subtle ground shadow + evacuating danger ring
    if (agent.state === 'EVACUATING') {
      ctx.beginPath();
      ctx.arc(0, 0, 9 * figScale, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(248, 81, 73, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.4, 1.8 * figScale);

    // Head
    const headR = 2.6 * figScale;
    const headY = -8.5 * figScale;
    const shoulderY = -5.4 * figScale;
    const hipY = -0.2 * figScale;
    const leanX = agent.isMoving ? facing * 0.9 * figScale : 0;

    ctx.beginPath();
    ctx.arc(leanX, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    // Torso
    ctx.beginPath();
    ctx.moveTo(leanX, shoulderY);
    ctx.lineTo(0, hipY);
    ctx.stroke();

    // Arms (counter-swing with legs)
    const armSpan = 3.2 * figScale;
    const leftArmX = leanX - swing * armSpan * 0.85 - facing * 1.1 * figScale;
    const rightArmX = leanX + swing * armSpan * 0.85 + facing * 1.1 * figScale;
    const armHandY = shoulderY + 3.8 * figScale;

    ctx.beginPath();
    ctx.moveTo(leftArmX, armHandY);
    ctx.lineTo(leanX, shoulderY + 0.6 * figScale);
    ctx.lineTo(rightArmX, armHandY);
    ctx.stroke();

    // Legs
    const legStride = 3.5 * figScale;
    const footY = hipY + 5.2 * figScale;
    ctx.beginPath();
    ctx.moveTo(-swing * legStride, footY);
    ctx.lineTo(0, hipY);
    ctx.lineTo(swing * legStride, footY);
    ctx.stroke();

    // Direction indicator dot/tick when moving
    if (agent.isMoving) {
      ctx.beginPath();
      ctx.arc(dirX * 6.5 * figScale, dirY * 6.5 * figScale, 1.2 * figScale, 0, Math.PI * 2);
      ctx.fillStyle = '#e6edf3';
      ctx.fill();
    }

    if (this.options.showAgentIds && this.camera.scale >= 7) {
      ctx.fillStyle = '#c9d1d9';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`#${agent.id}`, 0, headY - 5 * figScale);
    }

    ctx.restore();
  }
}
