import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Sliders } from 'lucide-react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { MetricCard } from '../components/common/MetricCard';
import { Panel } from '../components/common/Panel';
import { StatusBadge } from '../components/common/StatusBadge';
import { getOccupancyTier, VenueFloorPlanSvg } from '../components/venue/VenueFloorPlanSvg';
import type { AlertSeverityName, DensityLevelName } from '../types/api';

function toneForSeverity(sev: AlertSeverityName) {
  if (sev === 'CRITICAL') return 'red' as const;
  if (sev === 'HIGH') return 'orange' as const;
  if (sev === 'WARNING') return 'amber' as const;
  return 'neutral' as const;
}

function toneForDensityLevel(lvl: DensityLevelName) {
  if (lvl === 'CRITICAL') return 'red' as const;
  if (lvl === 'HIGH') return 'orange' as const;
  if (lvl === 'ELEVATED') return 'amber' as const;
  if (lvl === 'CLOSED') return 'neutral' as const;
  return 'green' as const;
}

export const HeatmapsPage: React.FC = () => {
  const { activeSnapshot, configureThresholds, simulationBusy, setRoute } = useSimulation();
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [showGridLayer, setShowGridLayer] = useState(true);

  const intel = activeSnapshot?.intelligence;
  const [elevPct, setElevPct] = useState(40);
  const [highPct, setHighPct] = useState(75);
  const [critPct, setCritPct] = useState(95);
  const [pathPct, setPathPct] = useState(65);

  useEffect(() => {
    if (!intel?.thresholds) return;
    setElevPct(Math.round(intel.thresholds.elevated_ratio * 100));
    setHighPct(Math.round(intel.thresholds.high_ratio * 100));
    setCritPct(Math.round(intel.thresholds.critical_ratio * 100));
    setPathPct(Math.round(intel.thresholds.pathway_congested_ratio * 100));
  }, [
    intel?.thresholds?.elevated_ratio,
    intel?.thresholds?.high_ratio,
    intel?.thresholds?.critical_ratio,
    intel?.thresholds?.pathway_congested_ratio,
  ]);

  const sortedAnalytics = useMemo(() => {
    if (!intel?.zone_analytics) return [];
    return [...intel.zone_analytics].sort((a, b) => b.occupancy_pct - a.occupancy_pct);
  }, [intel]);

  const hotspots = useMemo(
    () =>
      sortedAnalytics.filter(
        (z) => z.density_level === 'ELEVATED' || z.density_level === 'HIGH' || z.density_level === 'CRITICAL',
      ),
    [sortedAnalytics],
  );

  const trendPolyline = useMemo(() => {
    const trends = intel?.density_trends ?? [];
    if (trends.length < 2) return '';
    return trends
      .map((s, idx) => {
        const x = (idx / (trends.length - 1)) * 560 + 20;
        const y = 130 - Math.min(100, Math.max(0, s.peak_occupancy_pct)) * 1.1;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [intel?.density_trends]);

  const applyThresholdConfig = () => {
    if (!(elevPct > 0 && elevPct < highPct && highPct <= critPct)) return;
    void configureThresholds({
      elevated_ratio: elevPct / 100,
      high_ratio: highPct / 100,
      critical_ratio: critPct / 100,
      pathway_congested_ratio: pathPct / 100,
    });
  };

  if (!activeSnapshot) {
    return (
      <Panel title="Crowd Density Heatmap & Congestion Intelligence">
        <EmptyState
          title="No active simulation data"
          description="Create and step a simulation in Simulation Studio to compute real-time zone occupancy, spatial grid density, trends, and congestion alerts."
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setRoute('simulation-studio')}
            >
              Open Simulation Studio
            </button>
          }
        />
      </Panel>
    );
  }

  const activeAlerts = (intel?.congestion_events ?? []).filter(
    (e) => e.resolution_status === 'ACTIVE',
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="kpi-grid">
        <MetricCard
          label="Highest-Density Zone"
          value={intel?.highest_density_zone_name || '—'}
          detail={`Peak occupancy: ${(intel?.peak_zone_occupancy_pct ?? 0).toFixed(1)}%`}
        />
        <MetricCard
          label="Identified Hotspots"
          value={hotspots.length}
          detail={`Above ${elevPct}% warning threshold`}
        />
        <MetricCard
          label="Active Congestion Alerts"
          value={activeAlerts.length}
          detail={`${(intel?.congestion_events ?? []).length} total alerts recorded`}
        />
        <MetricCard
          label="Spatial Grid Cells"
          value={(intel?.density_grid ?? []).length}
          detail="Coordinate-space cells (O(A) aggregation)"
        />
      </div>

      <Panel
        title="Threshold Configuration & Legend"
        subtitle="Occupancy % uses authoritative zone counts vs template max capacity; zone area m² is unspecified (reported unavailable)."
        actions={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <StatusBadge label={`Normal (<${elevPct}%)`} tone="green" />
            <StatusBadge label={`Elevated (${elevPct}–${highPct - 1}%)`} tone="amber" />
            <StatusBadge label={`High (${highPct}–${critPct - 1}%)`} tone="orange" />
            <StatusBadge label={`Critical (>=${critPct}%)`} tone="red" />
          </div>
        }
      >
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="form-field" style={{ width: 120 }}>
            <label className="form-label" htmlFor="th-elev">
              Elevated %
            </label>
            <input
              id="th-elev"
              type="number"
              className="form-control mono"
              min={5}
              max={90}
              value={elevPct}
              onChange={(e) => setElevPct(Number(e.target.value))}
            />
          </div>
          <div className="form-field" style={{ width: 120 }}>
            <label className="form-label" htmlFor="th-high">
              High %
            </label>
            <input
              id="th-high"
              type="number"
              className="form-control mono"
              min={10}
              max={120}
              value={highPct}
              onChange={(e) => setHighPct(Number(e.target.value))}
            />
          </div>
          <div className="form-field" style={{ width: 120 }}>
            <label className="form-label" htmlFor="th-crit">
              Critical %
            </label>
            <input
              id="th-crit"
              type="number"
              className="form-control mono"
              min={15}
              max={150}
              value={critPct}
              onChange={(e) => setCritPct(Number(e.target.value))}
            />
          </div>
          <div className="form-field" style={{ width: 130 }}>
            <label className="form-label" htmlFor="th-path">
              Pathway %
            </label>
            <input
              id="th-path"
              type="number"
              className="form-control mono"
              min={10}
              max={120}
              value={pathPct}
              onChange={(e) => setPathPct(Number(e.target.value))}
            />
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={simulationBusy || !(elevPct > 0 && elevPct < highPct && highPct <= critPct)}
            onClick={applyThresholdConfig}
          >
            <Sliders size={13} />
            Apply Thresholds
          </button>
          <button
            type="button"
            className={`btn btn-sm ${showGridLayer ? 'btn-primary' : ''}`}
            onClick={() => setShowGridLayer((v) => !v)}
          >
            <Flame size={13} />
            {showGridLayer ? 'Live Heatmap Layer: ON' : 'Live Heatmap Layer: OFF'}
          </button>
        </div>
      </Panel>

      <div className="grid-2">
        <Panel
          title="Zone & Spatial Density Floor Plan"
          subtitle={`${activeSnapshot.venue_template} · t=${activeSnapshot.simulation_time.toFixed(1)}s`}
        >
          <VenueFloorPlanSvg
            zones={activeSnapshot.zones}
            pathways={activeSnapshot.pathways}
            selectedZoneId={selectedZoneId}
            selectedPathwayKey={null}
            onSelectZone={setSelectedZoneId}
            displayMode={showGridLayer ? 'heatmap' : 'topology'}
          />
        </Panel>

        <Panel
          title="Historical Peak Occupancy Trend"
          subtitle={`${(intel?.density_trends ?? []).length} recorded simulation samples`}
        >
          {!intel?.density_trends || intel.density_trends.length < 2 ? (
            <EmptyState
              title="Awaiting trend history"
              description="Step the simulation over multiple ticks to build historical density trend points."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <svg viewBox="0 0 600 150" style={{ width: '100%', height: 180, background: 'var(--bg-surface)', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
                <line x1="20" y1="20" x2="580" y2="20" stroke="#233042" strokeDasharray="3 3" />
                <line x1="20" y1="75" x2="580" y2="75" stroke="#233042" strokeDasharray="3 3" />
                <line x1="20" y1="130" x2="580" y2="130" stroke="#233042" />
                <text x="6" y="24" fill="#6c7a8c" fontSize="9" fontFamily="monospace">100%</text>
                <text x="10" y="78" fill="#6c7a8c" fontSize="9" fontFamily="monospace">50%</text>
                <text x="14" y="133" fill="#6c7a8c" fontSize="9" fontFamily="monospace">0%</text>
                <polyline
                  fill="none"
                  stroke="#f0883e"
                  strokeWidth="2.5"
                  points={trendPolyline}
                />
              </svg>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                <span className="mono">
                  Start: t={intel.density_trends[0].simulation_time.toFixed(0)}s
                </span>
                <span className="mono">
                  Latest: {intel.density_trends[intel.density_trends.length - 1].peak_occupancy_pct.toFixed(1)}% peak ·{' '}
                  {intel.density_trends[intel.density_trends.length - 1].mean_occupancy_pct.toFixed(1)}% mean
                </span>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <Panel
        title="Zone Occupancy, Flow & Congestion Indicators"
        subtitle="Note: template zone floor areas are omitted, so physical density (persons/m²) is reported as Unavailable rather than fabricated."
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Zone</th>
                <th>Occ / Cap</th>
                <th>Occ %</th>
                <th>Physical m²</th>
                <th>Avg Speed</th>
                <th>Inflow / Outflow</th>
                <th>Queue</th>
                <th>Score</th>
                <th>Time &gt; Warn</th>
                <th>Level</th>
              </tr>
            </thead>
            <tbody>
              {sortedAnalytics.map((za) => {
                const baseZone = activeSnapshot.zones.find((z) => z.id === za.zone_id);
                const tier = getOccupancyTier(za.occupancy_pct / 100, baseZone?.status ?? 'OPEN');
                return (
                  <tr key={za.zone_id}>
                    <td>
                      <span className="mono">#{za.zone_id}</span> {za.name}
                    </td>
                    <td className="mono">
                      {za.current_population}/{za.max_capacity}
                    </td>
                    <td className="mono">{za.occupancy_pct.toFixed(1)}%</td>
                    <td className="mono" style={{ color: 'var(--text-muted)' }}>
                      {za.density_available && za.density_per_sqm !== null
                        ? `${za.density_per_sqm.toFixed(2)} /m²`
                        : 'Unavailable'}
                    </td>
                    <td className="mono">{za.average_speed_mps.toFixed(2)} m/s</td>
                    <td className="mono">
                      {za.inflow_rate_per_min.toFixed(1)} / {za.outflow_rate_per_min.toFixed(1)} /min
                    </td>
                    <td className="mono">{za.queue_length}/{za.queue_capacity}</td>
                    <td className="mono">{za.congestion_score.toFixed(1)}</td>
                    <td className="mono">{za.time_above_warning_s.toFixed(0)}s</td>
                    <td>
                      <StatusBadge
                        label={za.density_level || tier.label}
                        tone={toneForDensityLevel(za.density_level)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel
        title="Congestion Detection Alerts"
        subtitle="Persistence-filtered and cooldown-debounced alerts with explanations"
      >
        {(intel?.congestion_events ?? []).length === 0 ? (
          <EmptyState
            title="No congestion alerts triggered"
            description="Current zone and corridor flow remains below warning and persistence thresholds."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID / Tick</th>
                  <th>Entity</th>
                  <th>Severity</th>
                  <th>Reason &amp; Explanation</th>
                  <th>Recommended Response</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {[...(intel?.congestion_events ?? [])].reverse().map((ev) => (
                  <tr key={ev.event_id}>
                    <td className="mono">
                      {ev.event_id} · t={ev.detection_time.toFixed(0)}s
                    </td>
                    <td>
                      <span className="mono">{ev.entity_type}</span> {ev.entity_name}
                    </td>
                    <td>
                      <StatusBadge label={ev.severity} tone={toneForSeverity(ev.severity)} />
                    </td>
                    <td style={{ fontSize: 12 }}>
                      <div className="mono">{ev.reason_code}</div>
                      <div style={{ color: 'var(--text-secondary)' }}>{ev.reason_explanation}</div>
                    </td>
                    <td style={{ fontSize: 12 }}>{ev.recommended_response}</td>
                    <td>
                      <StatusBadge
                        label={ev.resolution_status}
                        tone={ev.resolution_status === 'ACTIVE' ? 'red' : 'green'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
};
