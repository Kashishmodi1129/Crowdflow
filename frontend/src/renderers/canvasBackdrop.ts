import type { AgentStateName } from '../types/api';
import type { ViewportCamera2D } from './coordinates';
import type { NormalizedSimulationState, RenderOptions } from './types';

export function getAgentStateColor(state: AgentStateName): string {
  switch (state) {
    case 'ARRIVING':
      return '#6ea3b5';
    case 'MOVING':
    case 'EXITING':
      return '#7da0c4';
    case 'QUEUED':
      return '#c79a3b';
    case 'WAITING':
      return '#d0773b';
    case 'SERVICING':
      return '#4ea86d';
    case 'EVACUATING':
      return '#cf524e';
    case 'COMPLETED':
      return '#757c87';
  }
}

function getZoneAccent(zoneType: string): string {
  switch (zoneType) {
    case 'ENTRANCE':
      return '#4ea86d';
    case 'EXIT':
    case 'EMERGENCY_EXIT':
      return '#5c9cad';
    case 'FOOD_STALL':
    case 'TICKET_COUNTER':
    case 'EXHIBITION_BOOTH':
      return '#b88b3a';
    case 'SECURITY_CHECK':
      return '#6889b2';
    case 'MEDICAL':
      return '#c2524f';
    case 'STAGE':
    case 'ARENA':
    case 'RELIGIOUS_CONGREGATION':
      return '#8398b2';
    default:
      return '#555b66';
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
  // Neutral charcoal ground canvas
  ctx.fillStyle = '#141518';
  ctx.fillRect(0, 0, width, height);

  // Inner venue plaza slab
  const tl = camera.worldToScreen(state.worldBounds.minX + 3, state.worldBounds.minY + 3);
  const br = camera.worldToScreen(state.worldBounds.maxX - 3, state.worldBounds.maxY - 3);
  ctx.fillStyle = '#191b20';
  ctx.fillRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);

  // Architectural 10m grid inside plaza
  ctx.save();
  ctx.strokeStyle = '#20232a';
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

  // Venue perimeter boundary
  ctx.strokeStyle = '#31353e';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);
  ctx.restore();

  // Fast grid-tile heatmap overlay (zero gradient allocations per frame)
  if (options.showHeatmap && state.densityGrid && state.densityGrid.length > 0) {
    for (let i = 0; i < state.densityGrid.length; i++) {
      const cell = state.densityGrid[i];
      if (cell.agent_count <= 0 && cell.level === 'NORMAL') continue;
      const center = camera.worldToScreen(cell.x, cell.y);
      const cw = cell.width_m * camera.scale * 0.96;
      const ch = cell.height_m * camera.scale * 0.96;
      const alpha = Math.min(0.32, 0.08 + cell.intensity * 0.24);
      const rgb =
        cell.level === 'CRITICAL'
          ? '207, 82, 78'
          : cell.level === 'HIGH'
            ? '208, 119, 59'
            : cell.level === 'ELEVATED'
              ? '199, 154, 59'
              : '63, 159, 99';
      ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.fillRect(center.sx - cw / 2, center.sy - ch / 2, cw, ch);
    }
  }

  // Pathways
  if (options.showPathways) {
    for (let i = 0; i < state.pathways.length; i++) {
      const p = state.pathways[i];
      const a = camera.worldToScreen(p.x1, p.y1);
      const b = camera.worldToScreen(p.x2, p.y2);
      const roadWidth = Math.max(2.5, Math.min(camera.scale * 1.4, (p.capacity / 100) * camera.scale * 0.45));

      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);

      if (p.blocked || p.status === 'BLOCKED') {
        ctx.strokeStyle = 'rgba(207, 82, 78, 0.78)';
        ctx.lineWidth = Math.max(2.5, roadWidth * 0.65);
        ctx.setLineDash([6, 5]);
        ctx.stroke();
        ctx.setLineDash([]);

        const mx = (a.sx + b.sx) / 2;
        const my = (a.sy + b.sy) / 2;
        ctx.strokeStyle = '#cf524e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx - 4, my - 4);
        ctx.lineTo(mx + 4, my + 4);
        ctx.moveTo(mx + 4, my - 4);
        ctx.lineTo(mx - 4, my + 4);
        ctx.stroke();
      } else if (p.status === 'EMERGENCY_ONLY' || p.emergencyOnly) {
        ctx.strokeStyle = 'rgba(92, 156, 173, 0.65)';
        ctx.lineWidth = Math.max(2, roadWidth * 0.6);
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (p.status === 'CONGESTED') {
        ctx.strokeStyle = 'rgba(208, 119, 59, 0.72)';
        ctx.lineWidth = Math.max(3, roadWidth * 1.08);
        ctx.stroke();
      } else {
        ctx.strokeStyle = p.currentLoad > 0 ? '#313a48' : '#262930';
        ctx.lineWidth = roadWidth;
        ctx.stroke();
      }
    }
  }

  const elevT = state.thresholds?.elevated_ratio ?? 0.4;
  const highT = state.thresholds?.high_ratio ?? 0.75;
  const critT = state.thresholds?.critical_ratio ?? 0.95;

  // Zones
  for (let i = 0; i < state.zones.length; i++) {
    const z = state.zones[i];
    const pos = camera.worldToScreen(z.x, z.y);
    const w = z.width * camera.scale;
    const h = z.height * camera.scale;
    const x0 = pos.sx - w / 2;
    const y0 = pos.sy - h / 2;
    const accent = z.hazardous ? '#cf524e' : z.status === 'CLOSED' ? '#6c727d' : getZoneAccent(z.zoneType);

    let fill =
      z.status === 'OVERLOADED'
        ? 'rgba(207, 82, 78, 0.18)'
        : z.status === 'CONGESTED'
          ? 'rgba(199, 154, 59, 0.14)'
          : z.zoneType === 'GENERAL'
            ? '#1d2420'
            : z.zoneType === 'STAGE' || z.zoneType === 'ARENA' || z.zoneType === 'RELIGIOUS_CONGREGATION'
              ? '#21252d'
              : '#1f2228';
    if (options.showHeatmap && !z.hazardous && z.status !== 'CLOSED') {
      if (z.occupancyRatio >= critT) fill = 'rgba(207, 82, 78, 0.28)';
      else if (z.occupancyRatio >= highT) fill = 'rgba(208, 119, 59, 0.24)';
      else if (z.occupancyRatio >= elevT) fill = 'rgba(199, 154, 59, 0.2)';
      else fill = 'rgba(63, 159, 99, 0.15)';
    } else if (z.hazardous) {
      fill = 'rgba(207, 82, 78, 0.32)';
    }

    ctx.fillStyle = fill;
    ctx.strokeStyle = accent;
    ctx.lineWidth = z.hazardous ? 2.0 : 1.4;
    if (z.zoneType === 'EMERGENCY_EXIT' || z.status === 'CLOSED') {
      ctx.setLineDash([4, 3]);
    }
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeRect(x0, y0, w, h);
    ctx.setLineDash([]);

    // Architectural zone interior detail (counter strip, stage deck, medical cross)
    if (w > 22 && h > 16) {
      if (z.zoneType === 'FOOD_STALL' || z.zoneType === 'TICKET_COUNTER' || z.zoneType === 'EXHIBITION_BOOTH') {
        ctx.fillStyle = 'rgba(184, 139, 58, 0.35)';
        ctx.fillRect(x0 + 3, y0 + 3, w - 6, Math.max(3, h * 0.22));
      } else if (z.zoneType === 'STAGE' || z.zoneType === 'ARENA' || z.zoneType === 'RELIGIOUS_CONGREGATION') {
        ctx.fillStyle = 'rgba(131, 152, 178, 0.22)';
        ctx.fillRect(x0 + 4, y0 + 4, w - 8, h * 0.35);
      } else if (z.zoneType === 'MEDICAL') {
        ctx.fillStyle = 'rgba(194, 82, 79, 0.5)';
        ctx.fillRect(pos.sx - 4, pos.sy - 1.2, 8, 2.4);
        ctx.fillRect(pos.sx - 1.2, pos.sy - 4, 2.4, 8);
      }
    }

    if (options.showLabels && w > 34) {
      const fontSize = Math.max(9, Math.min(11, Math.round(camera.scale * 1.0)));
      ctx.font = `600 ${fontSize}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const label = z.name.length > 16 ? `${z.name.slice(0, 15)}…` : z.name;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(20, 21, 24, 0.85)';
      ctx.strokeText(label, pos.sx, y0 + 4);
      ctx.fillStyle = '#dde1e7';
      ctx.fillText(label, pos.sx, y0 + 4);

      if (h > 26) {
        ctx.font = `500 ${Math.max(8, Math.min(9.5, Math.round(camera.scale * 0.85)))}px monospace`;
        ctx.textBaseline = 'bottom';
        const metricsText =
          z.queueLength > 0 ? `${z.occupancy}/${z.capacity} q:${z.queueLength}` : `${z.occupancy}/${z.capacity}`;
        ctx.strokeText(metricsText, pos.sx, y0 + h - 3);
        ctx.fillStyle = '#9aa1ab';
        ctx.fillText(metricsText, pos.sx, y0 + h - 3);
      }
    }
  }
}
