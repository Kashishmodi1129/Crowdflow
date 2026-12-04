import React from 'react';
import { ArrowRight, Settings, ShieldAlert } from 'lucide-react';
import type {
  PathwaySnapshot,
  VenuePathwayTemplate,
  VenueTemplateName,
  VenueZoneTemplate,
  ZoneSnapshot,
} from '../../types/api';
import { Panel } from '../common/Panel';
import { StatusBadge, toneForZoneStatus } from '../common/StatusBadge';

export const ZoneDetailDrawer: React.FC<{
  venueType: VenueTemplateName;
  selectedZone: VenueZoneTemplate | ZoneSnapshot | null;
  liveZone: ZoneSnapshot | null;
  connectedPathways: Array<VenuePathwayTemplate | PathwaySnapshot>;
  selectedPathway: { from: number; to: number; info?: VenuePathwayTemplate | PathwaySnapshot } | null;
  zoneNameLookup: Map<number, string>;
  hasLiveSession?: boolean;
  onSelectZone: (zoneId: number) => void;
  onConfigureZone: (venueType: VenueTemplateName, zoneId: number) => void;
  onBlockPathway: (venueType: VenueTemplateName, fromId: number, toId: number) => void;
  onToggleLivePathwayBlock?: (fromId: number, toId: number, blocked: boolean) => void;
}> = ({
  venueType,
  selectedZone,
  liveZone,
  connectedPathways,
  selectedPathway,
  zoneNameLookup,
  hasLiveSession = false,
  onSelectZone,
  onConfigureZone,
  onBlockPathway,
  onToggleLivePathwayBlock,
}) => {
  if (!selectedZone && !selectedPathway) {
    return (
      <Panel
        title="Contextual Inspector"
        subtitle="Select a zone or pathway on the floor plan"
      >
        <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
          Click any zone (such as <span className="mono">Food Stall A</span>,{' '}
          <span className="mono">Main Entrance</span>, or{' '}
          <span className="mono">Emergency Exit</span>) to view its capacity, queue metrics,
          and connected pathways, or click a corridor to configure a pathway closure.
        </p>
      </Panel>
    );
  }

  if (selectedPathway && !selectedZone) {
    const info = selectedPathway.info;
    const liveLoad =
      info && 'current_load' in info ? `${info.current_load} / ${info.capacity}` : 'Unavailable (no active sim)';
    return (
      <Panel
        title="Pathway Inspector"
        subtitle={`${zoneNameLookup.get(selectedPathway.from) ?? selectedPathway.from} ↔ ${zoneNameLookup.get(selectedPathway.to) ?? selectedPathway.to}`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="context-row">
            <span className="context-label">Endpoints</span>
            <span className="mono">
              #{selectedPathway.from} → #{selectedPathway.to}
            </span>
          </div>
          {info ? (
            <>
              <div className="context-row">
                <span className="context-label">Distance &amp; Capacity</span>
                <span className="mono">
                  {info.distance.toFixed(1)} m · cap {info.capacity}
                </span>
              </div>
              <div className="context-row">
                <span className="context-label">Current Load</span>
                <span className="mono">{liveLoad}</span>
              </div>
              <div className="context-row">
                <span className="context-label">Status</span>
                <div>
                  <StatusBadge
                    label={info.blocked ? 'BLOCKED' : 'OPEN'}
                    tone={info.blocked ? 'red' : 'green'}
                  />
                </div>
              </div>
            </>
          ) : null}
          {hasLiveSession && onToggleLivePathwayBlock ? (
            <button
              type="button"
              className={`btn ${info?.blocked ? '' : 'btn-danger'}`}
              onClick={() =>
                onToggleLivePathwayBlock(
                  selectedPathway.from,
                  selectedPathway.to,
                  !(info?.blocked ?? false),
                )
              }
            >
              <ShieldAlert size={15} />
              {info?.blocked ? 'Unblock Pathway in Live Session' : 'Block Pathway in Live Session'}
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => onBlockPathway(venueType, selectedPathway.from, selectedPathway.to)}
          >
            <ShieldAlert size={15} />
            Configure Blocked Pathway
          </button>
        </div>
      </Panel>
    );
  }

  const z = selectedZone!;
  const queueCap = 'queue_capacity' in z ? z.queue_capacity : null;

  return (
    <Panel
      title={z.name}
      subtitle={`Zone #${z.id} · ${z.zone_type}`}
      actions={
        liveZone ? (
          <StatusBadge label={liveZone.status} tone={toneForZoneStatus(liveZone.status)} />
        ) : (
          <StatusBadge label="TEMPLATE" tone="neutral" />
        )
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <div className="metric-card">
            <div className="metric-label">Capacity</div>
            <div className="metric-value">{z.capacity}</div>
            {queueCap !== null ? (
              <div className="metric-detail">Queue max: {queueCap}</div>
            ) : null}
          </div>
          <div className="metric-card">
            <div className="metric-label">Occupancy</div>
            <div className="metric-value">
              {liveZone ? `${liveZone.occupancy}` : '—'}
            </div>
            <div className="metric-detail">
              {liveZone
                ? `${(liveZone.occupancy_ratio * 100).toFixed(1)}% of capacity`
                : 'No active simulation'}
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Queue Length</div>
            <div className="metric-value">
              {liveZone ? liveZone.queue_length : '—'}
            </div>
            <div className="metric-detail">
              {z.service_rate > 0 ? `Service: ${z.service_rate}/min` : 'Non-service zone'}
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">Avg Wait Time</div>
            <div className="metric-value">
              {liveZone && liveZone.average_wait_time > 0
                ? `${liveZone.average_wait_time.toFixed(1)}s`
                : '—'}
            </div>
            <div className="metric-detail">
              Coords: ({z.x.toFixed(0)}m, {z.y.toFixed(0)}m)
            </div>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onConfigureZone(venueType, z.id)}
        >
          <Settings size={15} />
          Configure Simulation
        </button>

        <div>
          <div className="context-label" style={{ marginBottom: 6 }}>
            Connected Pathways ({connectedPathways.length})
          </div>
          {connectedPathways.length === 0 ? (
            <div className="form-hint">No outgoing pathways listed.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {connectedPathways.map((p) => {
                const neighborId = p.from === z.id ? p.to : p.from;
                const neighborName = zoneNameLookup.get(neighborId) ?? `Zone #${neighborId}`;
                const loadText =
                  'current_load' in p ? `load ${p.current_load}/${p.capacity}` : `cap ${p.capacity}`;
                return (
                  <button
                    key={`${p.from}-${p.to}`}
                    type="button"
                    className="btn btn-sm"
                    style={{ justifyContent: 'space-between', width: '100%' }}
                    onClick={() => onSelectZone(neighborId)}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <ArrowRight size={12} />
                      <span>
                        #{neighborId} {neighborName}
                      </span>
                    </span>
                    <span className="mono" style={{ color: p.blocked ? '#ff7b72' : 'var(--text-secondary)' }}>
                      {p.distance.toFixed(1)}m · {p.blocked ? 'BLOCKED' : loadText}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
};
