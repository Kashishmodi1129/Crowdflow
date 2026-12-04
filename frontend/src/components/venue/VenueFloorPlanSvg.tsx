import React, { useMemo } from 'react';
import type {
  PathwaySnapshot,
  VenuePathwayTemplate,
  VenueZoneTemplate,
  ZoneSnapshot,
} from '../../types/api';

export interface FloorPlanZoneItem {
  id: number;
  name: string;
  zone_type: string;
  x: number;
  y: number;
  capacity: number;
  service_rate: number;
  occupancy?: number;
  occupancy_ratio?: number;
  queue_length?: number;
  average_wait_time?: number;
  status?: string;
}

export interface FloorPlanPathwayItem {
  from: number;
  to: number;
  distance: number;
  capacity: number;
  current_load?: number;
  load_ratio?: number;
  blocked: boolean;
}

interface GroupedCorridor {
  key: string;
  a: number;
  b: number;
  forward: FloorPlanPathwayItem;
  reverse?: FloorPlanPathwayItem;
  totalLoad: number;
  maxCapacity: number;
  blocked: boolean;
}

function toSvgCoords(x: number, y: number): { cx: number; cy: number } {
  // Venue template coordinates lie in [10..96] x [10..85]. Map cleanly with padding.
  const cx = 60 + (x / 105) * 880;
  const cy = 50 + (y / 95) * 510;
  return { cx, cy };
}

export function getOccupancyTier(ratio: number, status?: string): {
  label: 'Low' | 'Moderate' | 'High' | 'Critical' | 'Closed';
  stroke: string;
  fill: string;
} {
  if (status === 'CLOSED') {
    return { label: 'Closed', stroke: '#6c727d', fill: 'rgba(108, 114, 125, 0.14)' };
  }
  if (status === 'OVERLOADED' || ratio >= 1.0) {
    return { label: 'Critical', stroke: '#cf524e', fill: 'rgba(207, 82, 78, 0.24)' };
  }
  if (ratio >= 0.75) {
    return { label: 'High', stroke: '#d0773b', fill: 'rgba(208, 119, 59, 0.22)' };
  }
  if (ratio >= 0.4) {
    return { label: 'Moderate', stroke: '#c79a3b', fill: 'rgba(199, 154, 59, 0.20)' };
  }
  return { label: 'Low', stroke: '#3f9f63', fill: 'rgba(63, 159, 99, 0.16)' };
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

export const VenueFloorPlanSvg: React.FC<{
  zones: Array<VenueZoneTemplate | ZoneSnapshot>;
  pathways: Array<VenuePathwayTemplate | PathwaySnapshot>;
  selectedZoneId: number | null;
  selectedPathwayKey: string | null;
  onSelectZone: (zoneId: number) => void;
  onSelectPathway?: (corridor: { from: number; to: number; key: string }) => void;
  displayMode?: 'topology' | 'heatmap';
}> = ({
  zones,
  pathways,
  selectedZoneId,
  selectedPathwayKey,
  onSelectZone,
  onSelectPathway,
  displayMode = 'topology',
}) => {
  const zoneById = useMemo(() => {
    const map = new Map<number, FloorPlanZoneItem>();
    for (const z of zones) {
      map.set(z.id, z as FloorPlanZoneItem);
    }
    return map;
  }, [zones]);

  const corridors = useMemo(() => {
    const map = new Map<string, GroupedCorridor>();
    for (const raw of pathways) {
      const p = raw as FloorPlanPathwayItem;
      const a = Math.min(p.from, p.to);
      const b = Math.max(p.from, p.to);
      const key = `${a}-${b}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          a,
          b,
          forward: p,
          totalLoad: p.current_load ?? 0,
          maxCapacity: p.capacity,
          blocked: p.blocked,
        });
      } else {
        existing.reverse = p;
        existing.totalLoad += p.current_load ?? 0;
        existing.maxCapacity = Math.max(existing.maxCapacity, p.capacity);
        existing.blocked = existing.blocked || p.blocked;
      }
    }
    return Array.from(map.values());
  }, [pathways]);

  return (
    <div className="floorplan-wrap">
      <svg
        viewBox="0 0 1000 600"
        className="floorplan-svg"
        role="img"
        aria-label="Interactive venue floor plan"
      >
        <defs>
          <pattern id="cf-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke="#20232a"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        <rect width="1000" height="600" fill="#141518" />
        <rect x="24" y="24" width="952" height="552" fill="url(#cf-grid)" stroke="#2b2f36" strokeWidth="1" />

        {/* Pathways */}
        {corridors.map((c) => {
          const zA = zoneById.get(c.a);
          const zB = zoneById.get(c.b);
          if (!zA || !zB) return null;
          const pA = toSvgCoords(zA.x, zA.y);
          const pB = toSvgCoords(zB.x, zB.y);
          const isSelected = selectedPathwayKey === c.key;
          const midX = (pA.cx + pB.cx) / 2;
          const midY = (pA.cy + pB.cy) / 2;
          const strokeColor = c.blocked
            ? '#cf524e'
            : isSelected
              ? '#c8cdd5'
              : c.totalLoad > 0
                ? '#5c83b0'
                : '#2d313a';

          return (
            <g
              key={c.key}
              className="pathway-hit"
              onClick={() => onSelectPathway?.({ from: c.forward.from, to: c.forward.to, key: c.key })}
            >
              {/* Wide transparent hit target */}
              <line
                x1={pA.cx}
                y1={pA.cy}
                x2={pB.cx}
                y2={pB.cy}
                stroke="transparent"
                strokeWidth="14"
              />
              <line
                x1={pA.cx}
                y1={pA.cy}
                x2={pB.cx}
                y2={pB.cy}
                stroke={strokeColor}
                strokeWidth={isSelected ? 4 : Math.min(4.5, Math.max(2, c.maxCapacity / 65))}
                strokeDasharray={c.blocked ? '6 5' : undefined}
              />
              {c.blocked || c.totalLoad > 0 || isSelected ? (
                <g transform={`translate(${midX}, ${midY})`}>
                  <rect
                    x="-22"
                    y="-10"
                    width="44"
                    height="20"
                    rx="3"
                    fill="#16181c"
                    stroke={c.blocked ? '#cf524e' : '#373c45'}
                    strokeWidth="1"
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={c.blocked ? '#e0726e' : '#b8bec8'}
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                  >
                    {c.blocked ? 'BLOCK' : `${c.totalLoad}`}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}

        {/* Zones */}
        {zones.map((raw) => {
          const z = raw as FloorPlanZoneItem;
          const { cx, cy } = toSvgCoords(z.x, z.y);
          const isSelected = selectedZoneId === z.id;
          const isLargeZone =
            z.zone_type === 'STAGE' ||
            z.zone_type === 'ARENA' ||
            z.zone_type === 'RELIGIOUS_CONGREGATION';
          const width = isLargeZone ? 132 : 112;
          const height = isLargeZone ? 54 : 44;

          const hasLiveOcc = typeof z.occupancy === 'number';
          const occRatio = z.occupancy_ratio ?? 0;
          const tier = getOccupancyTier(occRatio, z.status);
          const accent = displayMode === 'heatmap' && hasLiveOcc ? tier.stroke : getZoneAccent(z.zone_type);
          const fill = displayMode === 'heatmap' && hasLiveOcc ? tier.fill : '#1c1e24';

          return (
            <g
              key={z.id}
              className="zone-node"
              role="button"
              tabIndex={0}
              aria-label={`Zone ${z.id} ${z.name}`}
              transform={`translate(${cx}, ${cy})`}
              onClick={() => onSelectZone(z.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectZone(z.id);
                }
              }}
            >
              {isSelected ? (
                <rect
                  x={-width / 2 - 4}
                  y={-height / 2 - 4}
                  width={width + 8}
                  height={height + 8}
                  rx="3"
                  fill="none"
                  stroke="#d4d8df"
                  strokeWidth="2"
                />
              ) : null}

              <rect
                x={-width / 2}
                y={-height / 2}
                width={width}
                height={height}
                rx="4"
                fill={fill}
                stroke={accent}
                strokeWidth={z.status === 'CLOSED' ? 1.5 : 2}
                strokeDasharray={
                  z.zone_type === 'EMERGENCY_EXIT' || z.status === 'CLOSED' ? '4 3' : undefined
                }
              />

              {/* Header strip inside node */}
              <text
                x={-width / 2 + 6}
                y={-height / 2 + 13}
                fill="#8b98a9"
                fontSize="9.5"
                fontFamily="var(--font-mono)"
              >
                #{z.id} · {z.zone_type.slice(0, 8)}
              </text>

              <text
                x="0"
                y="2"
                textAnchor="middle"
                fill="#e6edf3"
                fontSize="10.5"
                fontWeight="600"
              >
                {z.name.length > 18 ? `${z.name.slice(0, 17)}…` : z.name}
              </text>

              <text
                x="0"
                y={height / 2 - 7}
                textAnchor="middle"
                fill={hasLiveOcc ? '#b8bec8' : '#707682'}
                fontSize="9.5"
                fontFamily="var(--font-mono)"
              >
                {hasLiveOcc
                  ? `occ ${z.occupancy}/${z.capacity}${z.queue_length ? ` · q${z.queue_length}` : ''}`
                  : `cap ${z.capacity}`}
              </text>
            </g>
          );
        })}

        {/* Architectural Scale Bar */}
        <g transform="translate(38, 558)">
          <line x1="0" y1="0" x2="84" y2="0" stroke="#454a54" strokeWidth="2" />
          <line x1="0" y1="-4" x2="0" y2="4" stroke="#454a54" strokeWidth="2" />
          <line x1="84" y1="-4" x2="84" y2="4" stroke="#454a54" strokeWidth="2" />
          <text x="92" y="4" fill="#707682" fontSize="10" fontFamily="var(--font-mono)">
            10m grid · Click any zone or pathway to inspect
          </text>
        </g>
      </svg>
    </div>
  );
};
