import React, { useState } from 'react';
import { ArrowRight, Play, Settings, ShieldAlert } from 'lucide-react';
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
  onLaunchTargetZone?: (
    venueType: VenueTemplateName,
    zoneId: number,
    population: number,
    arrivalRate: number,
  ) => void;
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
  onLaunchTargetZone,
  onBlockPathway,
  onToggleLivePathwayBlock,
}) => {
  const [targetPop, setTargetPop] = useState<number>(180);
  const [targetArrival, setTargetArrival] = useState<number>(120);

  if (!selectedZone && !selectedPathway) {
    return (
      <Panel
        title="Inspector"
        subtitle="Select a zone or pathway"
      >
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 12.5 }}>
          Select any zone (<span className="mono">Food Stall A</span>,{' '}
          <span className="mono">Main Entrance</span>,{' '}
          <span className="mono">Emergency Exit</span>) to view capacity, queues, and pathways, or select a pathway to block/open it.
        </p>
      </Panel>
    );
  }

  if (selectedPathway && !selectedZone) {
    const info = selectedPathway.info;
    const liveLoad =
      info && 'current_load' in info ? `${info.current_load} / ${info.capacity}` : 'No live session';
    return (
      <Panel
        title="Pathway"
        subtitle={`${zoneNameLookup.get(selectedPathway.from) ?? selectedPathway.from} ↔ ${zoneNameLookup.get(selectedPathway.to) ?? selectedPathway.to}`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="rail-row">
            <span className="rail-label">Endpoints</span>
            <span className="rail-value">
              #{selectedPathway.from} → #{selectedPathway.to}
            </span>
          </div>
          {info ? (
            <>
              <div className="rail-row">
                <span className="rail-label">Distance / Cap</span>
                <span className="rail-value">
                  {info.distance.toFixed(1)}m · {info.capacity}
                </span>
              </div>
              <div className="rail-row">
                <span className="rail-label">Load</span>
                <span className="rail-value">{liveLoad}</span>
              </div>
              <div className="rail-row">
                <span className="rail-label">Status</span>
                <StatusBadge
                  label={info.blocked ? 'BLOCKED' : 'OPEN'}
                  tone={info.blocked ? 'red' : 'green'}
                />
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
              <ShieldAlert size={14} />
              {info?.blocked ? 'Reopen Pathway' : 'Block Pathway'}
            </button>
          ) : null}
          <button
            type="button"
            className="btn"
            onClick={() => onBlockPathway(venueType, selectedPathway.from, selectedPathway.to)}
          >
            Configure Scenario with Closure
          </button>
        </div>
      </Panel>
    );
  }

  const z = selectedZone!;
  const queueCap = 'queue_capacity' in z ? z.queue_capacity : null;
  const isStallOrService =
    z.zone_type === 'FOOD_STALL' ||
    z.zone_type === 'TICKET_COUNTER' ||
    z.zone_type === 'SECURITY_CHECK' ||
    z.zone_type === 'MEDICAL' ||
    z.zone_type === 'WASHROOM';

  return (
    <Panel
      title={z.name}
      subtitle={`Zone #${z.id} · ${z.zone_type}`}
      actions={
        liveZone ? (
          <StatusBadge label={liveZone.status} tone={toneForZoneStatus(liveZone.status)} />
        ) : undefined
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="rail-row">
          <span className="rail-label">Capacity{queueCap !== null ? ` (Queue max ${queueCap})` : ''}</span>
          <span className="rail-value">{z.capacity}</span>
        </div>
        <div className="rail-row">
          <span className="rail-label">Occupancy</span>
          <span className="rail-value">
            {liveZone ? `${liveZone.occupancy} (${(liveZone.occupancy_ratio * 100).toFixed(1)}%)` : '—'}
          </span>
        </div>
        <div className="rail-row">
          <span className="rail-label">Queue / Service</span>
          <span className="rail-value">
            {liveZone ? `${liveZone.queue_length}` : '0'} · {z.service_rate > 0 ? `${z.service_rate}/min` : 'Non-service'}
          </span>
        </div>
        <div className="rail-row">
          <span className="rail-label">Avg Wait</span>
          <span className="rail-value">
            {liveZone && liveZone.average_wait_time > 0 ? `${liveZone.average_wait_time.toFixed(1)}s` : '—'}
          </span>
        </div>

        {isStallOrService && onLaunchTargetZone ? (
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div className="context-label">Target Stall Simulation</div>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="stall-pop">
                  Population
                </label>
                <input
                  id="stall-pop"
                  type="number"
                  min={10}
                  max={5000}
                  className="form-control mono"
                  value={targetPop}
                  onChange={(e) => setTargetPop(Number(e.target.value))}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="stall-arrival">
                  Arrival (/min)
                </label>
                <input
                  id="stall-arrival"
                  type="number"
                  min={5}
                  max={5000}
                  className="form-control mono"
                  value={targetArrival}
                  onChange={(e) => setTargetArrival(Number(e.target.value))}
                />
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onLaunchTargetZone(venueType, z.id, targetPop, targetArrival)}
            >
              <Play size={13} />
              Run Targeting {z.name}
            </button>
          </div>
        ) : null}

        <button
          type="button"
          className="btn"
          onClick={() => onConfigureZone(venueType, z.id)}
        >
          <Settings size={14} />
          Configure Simulation
        </button>

        <div>
          <div className="context-label" style={{ marginBottom: 6 }}>
            Connected Pathways ({connectedPathways.length})
          </div>
          {connectedPathways.length === 0 ? (
            <div className="form-hint">No outgoing pathways.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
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
                    <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <ArrowRight size={12} />
                      <span>{neighborName}</span>
                    </span>
                    <span className="mono" style={{ color: p.blocked ? '#e0726e' : 'var(--text-secondary)' }}>
                      {p.distance.toFixed(0)}m · {p.blocked ? 'BLOCKED' : loadText}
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
