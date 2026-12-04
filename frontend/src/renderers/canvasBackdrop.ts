import type { AgentStateName } from '../types/api';
import type { ViewportCamera2D } from './coordinates';
import type { NormalizedSimulationState, RenderOptions } from './types';

export function getAgentStateColor(state: AgentStateName): string {
  switch (state) {
    case 'ARRIVING':
      return '#39c5cf';
    case 'MOVING':
    case 'EXITING':
      return '#58a6ff';
    case 'QUEUED':
      return '#e3b341';
    case 'WAITING':
      return '#f0883e';
    case 'SERVICING':
      return '#56d364';
    case 'EVACUATING':
      return '#ff7b72';
    case 'COMPLETED':
      return '#6c7a8c';
  }
}

function getZoneAccent(zoneType: string): string {
  switch (zoneType) {
    case 'ENTRANCE':
      return '#2ea043';
    case 'EXIT':
    case 'EMERGENCY_EXIT':
      return '#39c5cf';
    case 'FOOD_STALL':
    case 'TICKET_COUNTER':
    case 'EXHIBITION_BOOTH':
      return '#d29922';
    case 'SECURITY_CHECK':
      return '#388bfd';
    case 'MEDICAL':
      return '#f85149';
    case 'STAGE':
    case 'ARENA':
    case 'RELIGIOUS_CONGREGATION':
      return '#79c0ff';
    default:
      return '#576577';
  }
}

export function drawVenueBackdrop2D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  camera: ViewportCamera2D,
  state: NormalizedSimulationState,
  options: RenderOptions,
): void {
  // Background
  ctx.fillStyle = '#090d12';
  ctx.fillRect(0, 0, width, height);

  // Architectural 10m grid in world space
  ctx.save();
  ctx.strokeStyle = '#141c26';
  ctx.lineWidth = 1;
  const minGridX = Math.floor(state.worldBounds.minX / 10) * 10;
  const maxGridX = Math.ceil(state.worldBounds.maxX / 10) * 10;
  const minGridY = Math.floor(state.worldBounds.minY / 10) * 10;
  const maxGridY = Math.ceil(state.worldBounds.maxY / 10) * 10;

  ctx.beginPath();
  for (let gx = minGridX; gx <= maxGridX; gx += 10) {
    const p1 = camera.worldToScreen(gx, minGridY);
    const p2 = camera.worldToScreen(gx, maxGridY);
    ctx.moveTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
  }
  for (let gy = minGridY; gy <= maxGridY; gy += 10) {
    const p1 = camera.worldToScreen(minGridX, gy);
    const p2 = camera.worldToScreen(maxGridX, gy);
    ctx.moveTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
  }
  ctx.stroke();

  // Venue perimeter border
  const tl = camera.worldToScreen(state.worldBounds.minX + 4, state.worldBounds.minY + 4);
  const br = camera.worldToScreen(state.worldBounds.maxX - 4, state.worldBounds.maxY - 4);
  ctx.strokeStyle = '#232f3f';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);
  ctx.restore();

  // Optional spatial density heatmap layer beneath corridors & zones
  if (options.showHeatmap && state.densityGrid && state.densityGrid.length > 0) {
    for (const cell of state.densityGrid) {
      const center = camera.worldToScreen(cell.x, cell.y);
      const radiusPx = Math.max(cell.width_m, cell.height_m) * camera.scale * 0.72;
      const colorRgb =
        cell.level === 'CRITICAL'
          ? '248, 81, 73'
          : cell.level === 'HIGH'
            ? '240, 136, 62'
            : cell.level === 'ELEVATED'
              ? '227, 179, 65'
              : '46, 160, 67';
      const grad = ctx.createRadialGradient(center.sx, center.sy, 2, center.sx, center.sy, radiusPx);
      const alpha = Math.min(0.42, 0.12 + cell.intensity * 0.34);
      grad.addColorStop(0, `rgba(${colorRgb}, ${alpha.toFixed(3)})`);
      grad.addColorStop(1, `rgba(${colorRgb}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(center.sx, center.sy, radiusPx, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Pathways
  if (options.showPathways) {
    for (const p of state.pathways) {
      const a = camera.worldToScreen(p.x1, p.y1);
      const b = camera.worldToScreen(p.x2, p.y2);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      const roadWidth = Math.max(2, Math.min(camera.scale * 1.4, (p.capacity / 100) * camera.scale * 0.45));
      if (p.blocked || p.status === 'BLOCKED') {
        ctx.strokeStyle = 'rgba(248, 81, 73, 0.85)';
        ctx.lineWidth = Math.max(2.5, roadWidth * 0.65);
        ctx.setLineDash([6, 5]);
        ctx.stroke();

        // Draw crisp midpoint X indicator for obstructed corridors.
        const mx = (a.sx + b.sx) / 2;
        const my = (a.sy + b.sy) / 2;
        ctx.setLineDash([]);
        ctx.strokeStyle = '#ff7b72';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx - 4, my - 4);
        ctx.lineTo(mx + 4, my + 4);
        ctx.moveTo(mx + 4, my - 4);
        ctx.lineTo(mx - 4, my + 4);
        ctx.stroke();
      } else if (p.status === 'EMERGENCY_ONLY' || p.emergencyOnly) {
        ctx.strokeStyle = 'rgba(57, 197, 207, 0.78)';
        ctx.lineWidth = Math.max(2, roadWidth * 0.6);
        ctx.setLineDash([4, 4]);
        ctx.stroke();
      } else if (p.status === 'CONGESTED') {
        ctx.strokeStyle = 'rgba(240, 136, 62, 0.72)';
        ctx.lineWidth = Math.max(3, roadWidth * 1.15);
        ctx.stroke();
      } else {
        ctx.strokeStyle = p.currentLoad > 0 ? 'rgba(56, 139, 253, 0.48)' : 'rgba(52, 68, 88, 0.55)';
        ctx.lineWidth = roadWidth;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  const elevT = state.thresholds?.elevated_ratio ?? 0.4;
  const highT = state.thresholds?.high_ratio ?? 0.75;
  const critT = state.thresholds?.critical_ratio ?? 0.95;

  // Zones
  for (const z of state.zones) {
    const pos = camera.worldToScreen(z.x, z.y);
    const w = z.width * camera.scale;
    const h = z.height * camera.scale;
    const x0 = pos.sx - w / 2;
    const y0 = pos.sy - h / 2;
    const accent = z.hazardous ? '#f85149' : z.status === 'CLOSED' ? '#6c7a8c' : getZoneAccent(z.zoneType);

    let fill =
      z.status === 'OVERLOADED'
        ? 'rgba(248, 81, 73, 0.22)'
        : z.status === 'CONGESTED'
          ? 'rgba(210, 153, 34, 0.16)'
          : 'rgba(17, 24, 34, 0.88)';
    if (options.showHeatmap && !z.hazardous && z.status !== 'CLOSED') {
      if (z.occupancyRatio >= critT) {
        fill = 'rgba(248, 81, 73, 0.34)';
      } else if (z.occupancyRatio >= highT) {
        fill = 'rgba(240, 136, 62, 0.28)';
      } else if (z.occupancyRatio >= elevT) {
        fill = 'rgba(227, 179, 65, 0.24)';
      } else {
        fill = 'rgba(46, 160, 67, 0.20)';
      }
    } else if (z.hazardous) {
      fill = 'rgba(248, 81, 73, 0.36)';
    }

    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = accent;
    ctx.lineWidth = z.hazardous ? 2.2 : 1.6;
    if (z.zoneType === 'EMERGENCY_EXIT' || z.status === 'CLOSED') {
      ctx.setLineDash([4, 3]);
    }
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeRect(x0, y0, w, h);

    if (options.showLabels && w > 38) {
      ctx.setLineDash([]);
      ctx.fillStyle = '#d7e0ea';
      ctx.font = `600 ${Math.max(9, Math.min(12, Math.round(camera.scale * 1.05)))}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const label = z.name.length > 18 ? `${z.name.slice(0, 17)}…` : z.name;
      ctx.fillText(label, pos.sx, y0 + 4);

      if (h > 28) {
        ctx.fillStyle = '#8b98a9';
        ctx.font = `500 ${Math.max(8, Math.min(10, Math.round(camera.scale * 0.9)))}px monospace`;
        ctx.textBaseline = 'bottom';
        const metricsText =
          z.queueLength > 0 ? `${z.occupancy}/${z.capacity} · q${z.queueLength}` : `${z.occupancy}/${z.capacity}`;
        ctx.fillText(metricsText, pos.sx, y0 + h - 3);
      }
    }
    ctx.restore();
  }
}
