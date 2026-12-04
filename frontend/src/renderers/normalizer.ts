import type {
  AgentSnapshot,
  PathwaySnapshot,
  SimulationStateSnapshot,
  VenueDetailResponse,
  VenuePathwayTemplate,
  VenueZoneTemplate,
  ZoneSnapshot,
} from '../types/api';
import type {
  NormalizedAgent,
  NormalizedPathway,
  NormalizedSimulationState,
  NormalizedZone,
  WorldBounds,
} from './types';

function computeZoneDimensions(zoneType: string): { width: number; height: number } {
  if (zoneType === 'STAGE' || zoneType === 'ARENA' || zoneType === 'RELIGIOUS_CONGREGATION') {
    return { width: 12.5, height: 8.5 };
  }
  if (zoneType === 'CORRIDOR') {
    return { width: 8.5, height: 6.0 };
  }
  return { width: 9.8, height: 6.8 };
}

export function computeWorldBounds(zones: Array<{ x: number; y: number }>): WorldBounds {
  if (zones.length === 0) {
    return {
      minX: 0,
      maxX: 100,
      minY: 0,
      maxY: 100,
      centerX: 50,
      centerY: 50,
      width: 100,
      height: 100,
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const z of zones) {
    if (z.x < minX) minX = z.x;
    if (z.x > maxX) maxX = z.x;
    if (z.y < minY) minY = z.y;
    if (z.y > maxY) maxY = z.y;
  }

  const pad = 12;
  minX -= pad;
  maxX += pad;
  minY -= pad;
  maxY += pad;
  return {
    minX,
    maxX,
    minY,
    maxY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    width: Math.max(20, maxX - minX),
    height: Math.max(20, maxY - minY),
  };
}

function normalizeAgent(
  a: AgentSnapshot,
  zoneMap: Map<number, NormalizedZone>,
): NormalizedAgent {
  let x = typeof a.x === 'number' && Number.isFinite(a.x) ? a.x : NaN;
  let y = typeof a.y === 'number' && Number.isFinite(a.y) ? a.y : NaN;
  let heading = typeof a.heading === 'number' && Number.isFinite(a.heading) ? a.heading : NaN;

  if (Number.isNaN(x) || Number.isNaN(y)) {
    if (a.pathway_from >= 0 && a.pathway_to >= 0) {
      const src = zoneMap.get(a.pathway_from);
      const dst = zoneMap.get(a.pathway_to);
      if (src && dst) {
        const dx = dst.x - src.x;
        const dy = dst.y - src.y;
        const t = Math.max(0, Math.min(1, a.movement_progress));
        x = src.x + dx * t;
        y = src.y + dy * t;
        if (Number.isNaN(heading)) {
          heading = Math.atan2(dy, dx);
        }
      }
    }
    if (Number.isNaN(x) || Number.isNaN(y)) {
      const curr = zoneMap.get(a.current_zone_id);
      x = curr ? curr.x : 50;
      y = curr ? curr.y : 50;
      if (Number.isNaN(heading)) {
        heading = 0;
      }
    }
  }

  if (Number.isNaN(heading)) {
    heading = 0;
  }

  return {
    id: a.id,
    x,
    y,
    heading,
    state: a.agent_state,
    priority: a.priority,
    currentZoneId: a.current_zone_id,
    destinationZoneId: a.destination_zone_id,
    pathwayFrom: a.pathway_from,
    pathwayTo: a.pathway_to,
    movementProgress: a.movement_progress,
  };
}

export function normalizeSimulationState(
  snapshot: SimulationStateSnapshot | null,
  topology: VenueDetailResponse | null,
): NormalizedSimulationState | null {
  if (!snapshot && !topology) {
    return null;
  }

  const rawZones: Array<ZoneSnapshot | VenueZoneTemplate> = snapshot?.zones ?? topology?.zones ?? [];
  const rawPathways: Array<PathwaySnapshot | VenuePathwayTemplate> =
    snapshot?.pathways ?? topology?.pathways ?? [];

  const zones: NormalizedZone[] = rawZones.map((z) => {
    const dims = computeZoneDimensions(z.zone_type);
    const live = 'occupancy' in z;
    const zoneAnalytics = snapshot?.intelligence?.zone_analytics?.find((za) => za.zone_id === z.id);
    return {
      id: z.id,
      name: z.name,
      zoneType: z.zone_type,
      x: z.x,
      y: z.y,
      width: dims.width,
      height: dims.height,
      capacity: z.capacity,
      occupancy: live ? z.occupancy : 0,
      occupancyRatio: live ? z.occupancy_ratio : 0,
      queueLength: live ? z.queue_length : 0,
      serviceRate: z.service_rate,
      status: live ? z.status : 'OPEN',
      hazardous: zoneAnalytics?.hazardous ?? false,
      congestionScore: zoneAnalytics?.congestion_score ?? 0,
    };
  });

  const zoneMap = new Map<number, NormalizedZone>();
  for (const z of zones) {
    zoneMap.set(z.id, z);
  }

  const congestedThresh = snapshot?.intelligence?.thresholds?.pathway_congested_ratio ?? 0.65;
  const pathwayMap = new Map<string, NormalizedPathway>();
  for (const raw of rawPathways) {
    const zFrom = zoneMap.get(raw.from);
    const zTo = zoneMap.get(raw.to);
    if (!zFrom || !zTo) continue;

    const a = Math.min(raw.from, raw.to);
    const b = Math.max(raw.from, raw.to);
    const key = `${a}-${b}`;
    const load = 'current_load' in raw ? raw.current_load : 0;
    const emergencyOnly = 'emergency_only' in raw ? Boolean(raw.emergency_only) : false;

    const existing = pathwayMap.get(key);
    if (!existing) {
      const cap = raw.capacity;
      const loadRatio = cap > 0 ? load / cap : 0;
      const status = raw.blocked
        ? 'BLOCKED'
        : emergencyOnly
          ? 'EMERGENCY_ONLY'
          : loadRatio >= congestedThresh
            ? 'CONGESTED'
            : 'OPEN';
      pathwayMap.set(key, {
        key,
        from: a,
        to: b,
        x1: zFrom.id === a ? zFrom.x : zTo.x,
        y1: zFrom.id === a ? zFrom.y : zTo.y,
        x2: zFrom.id === a ? zTo.x : zFrom.x,
        y2: zFrom.id === a ? zTo.y : zFrom.y,
        distance: raw.distance,
        capacity: cap,
        currentLoad: load,
        blocked: raw.blocked,
        emergencyOnly,
        status,
      });
    } else {
      existing.currentLoad += load;
      existing.capacity = Math.max(existing.capacity, raw.capacity);
      existing.blocked = existing.blocked || raw.blocked;
      existing.emergencyOnly = existing.emergencyOnly || emergencyOnly;
      const lr = existing.capacity > 0 ? existing.currentLoad / existing.capacity : 0;
      existing.status = existing.blocked
        ? 'BLOCKED'
        : existing.emergencyOnly
          ? 'EMERGENCY_ONLY'
          : lr >= congestedThresh
            ? 'CONGESTED'
            : 'OPEN';
    }
  }

  const agents: NormalizedAgent[] = (snapshot?.agents ?? []).map((a) => normalizeAgent(a, zoneMap));
  const worldBounds = computeWorldBounds(zones);

  return {
    simulationId: snapshot?.simulation_id ?? 'preview',
    simulationStatus: snapshot?.simulation_status ?? 'CREATED',
    simulationTime: snapshot?.simulation_time ?? 0,
    elapsedTicks: snapshot?.elapsed_ticks ?? 0,
    venueTemplate: snapshot?.venue_template ?? topology?.summary.id ?? 'COLLEGE_FEST',
    worldBounds,
    zones,
    pathways: Array.from(pathwayMap.values()),
    agents,
    densityGrid: snapshot?.intelligence?.density_grid ?? [],
    thresholds: snapshot?.intelligence?.thresholds,
  };
}
