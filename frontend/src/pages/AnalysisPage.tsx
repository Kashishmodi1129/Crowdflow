import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldAlert, Sliders, Unlock } from 'lucide-react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { Panel } from '../components/common/Panel';
import { StatusBadge, toneForZoneStatus } from '../components/common/StatusBadge';
import { getOccupancyTier, VenueFloorPlanSvg } from '../components/venue/VenueFloorPlanSvg';
import type { AlertSeverityName, PathwayStatusName } from '../types/api';

type AnalysisSection = 'all' | 'heatmap' | 'congestion' | 'routing' | 'queues';

function toneForSeverity(sev: AlertSeverityName) {
  if (sev === 'CRITICAL') return 'red' as const;
  if (sev === 'HIGH') return 'orange' as const;
  if (sev === 'WARNING') return 'amber' as const;
  return 'neutral' as const;
}

function toneForPathwayStatus(status: PathwayStatusName | undefined, blocked: boolean) {
  if (blocked || status === 'BLOCKED') return 'red' as const;
  if (status === 'CONGESTED') return 'orange' as const;
  if (status === 'EMERGENCY_ONLY') return 'amber' as const;
  return 'green' as const;
}

export const AnalysisPage: React.FC = () => {
  const {
    activeSnapshot,
    simulationBusy,
    configureThresholds,
    blockPathway,
    recalculateRouting,
    applyQueueRecommendation,
    configureSimulationFromZone,
    selectedVenueType,
    setRoute,
  } = useSimulation();

  const [section, setSection] = useState<AnalysisSection>('all');
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [pendingConfirmId, setPendingConfirmId] = useState<string | null>(null);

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

  const zoneLookup = useMemo(() => {
    const m = new Map<number, string>();
    for (const z of activeSnapshot?.zones ?? []) m.set(z.id, z.name);
    return m;
  }, [activeSnapshot]);

  const analyticsByZone = useMemo(() => {
    const map = new Map<number, NonNullable<typeof intel>['zone_analytics'][number]>();
    for (const za of intel?.zone_analytics ?? []) map.set(za.zone_id, za);
    return map;
  }, [intel]);

  const uniqueCorridors = useMemo(() => {
    const map = new Map<string, NonNullable<typeof activeSnapshot>['pathways'][number]>();
    for (const p of activeSnapshot?.pathways ?? []) {
      const a = Math.min(p.from, p.to);
      const b = Math.max(p.from, p.to);
      const key = `${a}-${b}`;
      const prev = map.get(key);
      if (!prev) {
        map.set(key, { ...p, from: a, to: b });
      } else {
        map.set(key, {
          ...prev,
          current_load: prev.current_load + p.current_load,
          blocked: prev.blocked || p.blocked,
          emergency_only: prev.emergency_only || p.emergency_only,
          status:
            prev.blocked || p.blocked
              ? 'BLOCKED'
              : prev.emergency_only || p.emergency_only
                ? 'EMERGENCY_ONLY'
                : prev.status === 'CONGESTED' || p.status === 'CONGESTED'
                  ? 'CONGESTED'
                  : 'OPEN',
        });
      }
    }
    return Array.from(map.values());
  }, [activeSnapshot?.pathways]);

  const serviceZones = useMemo(
    () => (activeSnapshot?.zones ?? []).filter((z) => z.service_rate > 0),
    [activeSnapshot?.zones],
  );

  const sortedZoneAnalytics = useMemo(
    () => [...(intel?.zone_analytics ?? [])].sort((a, b) => b.occupancy_pct - a.occupancy_pct),
    [intel?.zone_analytics],
  );

  const alerts = intel?.congestion_events ?? [];
  const decisions = intel?.routing_decisions ?? [];
  const obstructions = intel?.obstruction_events ?? [];
  const recs = intel?.queue_recommendations ?? [];

  if (!activeSnapshot) {
    return (
      <Panel title="Analysis">
        <EmptyState
          title="No active simulation data"
          description="Create and run a simulation on the Simulation tab to inspect heatmaps, congestion alerts, adaptive routing, and service queues."
          action={
            <button type="button" className="btn btn-primary" onClick={() => setRoute('simulation')}>
              Open Simulation
            </button>
          }
        />
      </Panel>
    );
  }

  const applyThresholdConfig = () => {
    if (!(elevPct > 0 && elevPct < highPct && highPct <= critPct)) return;
    void configureThresholds({
      elevated_ratio: elevPct / 100,
      high_ratio: highPct / 100,
      critical_ratio: critPct / 100,
      pathway_congested_ratio: pathPct / 100,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div className="segmented" role="group" aria-label="Analysis section filter">
          {(
            [
              ['all', 'All'],
              ['heatmap', 'Heatmap'],
              ['congestion', `Congestion (${alerts.length})`],
              ['routing', 'Adaptive Routing'],
              ['queues', `Queues (${serviceZones.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`segmented-btn ${section === key ? 'active' : ''}`}
              onClick={() => setSection(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          {activeSnapshot.venue_template} · t={activeSnapshot.simulation_time.toFixed(0)}s
        </span>
      </div>

      {/* 1. Heatmap */}
      {section === 'all' || section === 'heatmap' ? (
        <Panel
          title="Heatmap"
          subtitle="Green = Low · Yellow = Moderate · Orange = High · Red = Critical (zone m² unspecified; occupancy % authoritative)"
          actions={
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <StatusBadge label={`Low <${elevPct}%`} tone="green" />
              <StatusBadge label={`Mod ${elevPct}–${highPct - 1}%`} tone="amber" />
              <StatusBadge label={`High ${highPct}–${critPct - 1}%`} tone="orange" />
              <StatusBadge label={`Crit >=${critPct}%`} tone="red" />
            </div>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 }}>
              <div className="form-field" style={{ width: 105 }}>
                <label className="form-label" htmlFor="th-elev">Moderate %</label>
                <input id="th-elev" type="number" min={5} max={90} className="form-control mono" value={elevPct} onChange={(e) => setElevPct(Number(e.target.value))} />
              </div>
              <div className="form-field" style={{ width: 105 }}>
                <label className="form-label" htmlFor="th-high">High %</label>
                <input id="th-high" type="number" min={10} max={98} className="form-control mono" value={highPct} onChange={(e) => setHighPct(Number(e.target.value))} />
              </div>
              <div className="form-field" style={{ width: 105 }}>
                <label className="form-label" htmlFor="th-crit">Critical %</label>
                <input id="th-crit" type="number" min={15} max={100} className="form-control mono" value={critPct} onChange={(e) => setCritPct(Number(e.target.value))} />
              </div>
              <div className="form-field" style={{ width: 115 }}>
                <label className="form-label" htmlFor="th-path">Path Cong %</label>
                <input id="th-path" type="number" min={10} max={100} className="form-control mono" value={pathPct} onChange={(e) => setPathPct(Number(e.target.value))} />
              </div>
              <button type="button" className="btn btn-sm btn-primary" disabled={simulationBusy} onClick={applyThresholdConfig}>
                <Sliders size={12} />
                Apply Thresholds
              </button>
            </div>

            <div className="grid-explorer">
              <VenueFloorPlanSvg
                zones={activeSnapshot.zones}
                pathways={activeSnapshot.pathways}
                selectedZoneId={selectedZoneId}
                selectedPathwayKey={null}
                onSelectZone={setSelectedZoneId}
                displayMode="heatmap"
              />

              <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Zone</th>
                      <th>Occ</th>
                      <th>Tier</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedZoneAnalytics.map((za) => {
                      const tier = getOccupancyTier(za.occupancy_pct / 100, za.hazardous ? 'OVERLOADED' : undefined);
                      return (
                        <tr key={za.zone_id} onClick={() => setSelectedZoneId(za.zone_id)} style={{ cursor: 'pointer' }}>
                          <td>{za.name}</td>
                          <td className="mono">{za.occupancy_pct.toFixed(1)}%</td>
                          <td>
                            <StatusBadge
                              label={za.density_level}
                              tone={tier.label === 'Critical' ? 'red' : tier.label === 'High' ? 'orange' : tier.label === 'Moderate' ? 'amber' : 'green'}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </Panel>
      ) : null}

      {/* 2. Congestion */}
      {section === 'all' || section === 'congestion' ? (
        <Panel
          title="Congestion"
          subtitle="Persistence- and hysteresis-filtered bottlenecks across zones and pathways"
          actions={
            <StatusBadge
              label={
                intel?.highest_density_zone_name
                  ? `Peak: ${intel.highest_density_zone_name} (${(intel.peak_zone_occupancy_pct ?? 0).toFixed(1)}%)`
                  : 'Balanced'
              }
              tone={(intel?.peak_zone_occupancy_pct ?? 0) >= highPct ? 'orange' : 'neutral'}
            />
          }
        >
          {alerts.length === 0 ? (
            <div style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
              No active or historical congestion alerts detected in the current run.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Target</th>
                    <th>Condition</th>
                    <th>Severity</th>
                    <th>Status</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {alerts.slice(0, 12).map((ev) => (
                    <tr key={ev.event_id}>
                      <td>{ev.entity_name}</td>
                      <td className="mono">{ev.reason_code}</td>
                      <td>
                        <StatusBadge label={ev.severity} tone={toneForSeverity(ev.severity)} />
                      </td>
                      <td>
                        <StatusBadge
                          label={ev.resolution_status}
                          tone={ev.resolution_status === 'ACTIVE' ? 'red' : 'green'}
                        />
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{ev.reason_explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      {/* 3. Adaptive Routing */}
      {section === 'all' || section === 'routing' ? (
        <Panel
          title="Adaptive Routing"
          subtitle={
            intel
              ? `Weighted Dijkstra · hysteresis >= ${(intel.route_cost_model.reroute_improvement_threshold * 100).toFixed(0)}% · cooldown ${intel.route_cost_model.reroute_cooldown_ticks}t · ${obstructions.length} obstruction(s)`
              : 'Weighted corridor routing & pathway controls'
          }
          actions={
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={simulationBusy}
              onClick={() => void recalculateRouting('OPERATOR_RECALCULATE')}
            >
              <RefreshCw size={12} />
              Recalculate Routes
            </button>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Corridor</th>
                    <th>Distance</th>
                    <th>Load / Cap</th>
                    <th>Status</th>
                    <th>Control</th>
                  </tr>
                </thead>
                <tbody>
                  {uniqueCorridors.map((p) => (
                    <tr key={`${p.from}-${p.to}`}>
                      <td>
                        {zoneLookup.get(p.from) ?? `#${p.from}`} ↔ {zoneLookup.get(p.to) ?? `#${p.to}`}
                      </td>
                      <td className="mono">{p.distance.toFixed(1)}m</td>
                      <td className="mono">{p.current_load} / {p.capacity}</td>
                      <td>
                        <StatusBadge
                          label={p.blocked ? 'BLOCKED' : p.emergency_only ? 'EMERGENCY_ONLY' : p.status ?? 'OPEN'}
                          tone={toneForPathwayStatus(p.status, p.blocked)}
                        />
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {p.blocked ? (
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={simulationBusy}
                              onClick={() =>
                                void blockPathway({ from_zone: p.from, to_zone: p.to, blocked: false, emergency_only: false })
                              }
                            >
                              <Unlock size={12} />
                              Unblock
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              disabled={simulationBusy}
                              onClick={() =>
                                void blockPathway({ from_zone: p.from, to_zone: p.to, blocked: true })
                              }
                            >
                              <ShieldAlert size={12} />
                              Block
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={simulationBusy}
                            onClick={() =>
                              void blockPathway({
                                from_zone: p.from,
                                to_zone: p.to,
                                blocked: false,
                                emergency_only: !p.emergency_only,
                              })
                            }
                          >
                            {p.emergency_only ? 'Standard' : 'Emergency Only'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {decisions.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Tick</th>
                      <th>Reason</th>
                      <th>Rerouted</th>
                      <th>Affected Corridors / Zones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {decisions.slice(0, 8).map((d) => (
                      <tr key={d.decision_id}>
                        <td className="mono">{d.decision_id} · t={d.tick}</td>
                        <td className="mono">{d.trigger_reason}</td>
                        <td className="mono">{d.agent_count_affected}</td>
                        <td style={{ color: 'var(--text-secondary)' }}>{d.expected_congestion_relief_note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </Panel>
      ) : null}

      {/* 4. Queue Information */}
      {section === 'all' || section === 'queues' ? (
        <Panel
          title="Queue Information"
          subtitle="Service zones, waiting times, and operator-confirmed redirections (staffing notes remain advisory)"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {recs.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {recs.map((r) => {
                  const isConfirming = pendingConfirmId === r.recommendation_id;
                  return (
                    <div
                      key={r.recommendation_id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        flexWrap: 'wrap',
                        padding: '8px 10px',
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600 }}>{r.zone_name}</span>
                          <StatusBadge label={r.action_type} tone={r.actionable_in_engine ? 'amber' : 'neutral'} />
                          {r.applied ? (
                            <StatusBadge label="APPLIED" tone="green" />
                          ) : !r.actionable_in_engine ? (
                            <StatusBadge label="ADVISORY ONLY" tone="neutral" />
                          ) : null}
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{r.reason}</span>
                      </div>
                      {r.actionable_in_engine && !r.applied ? (
                        isConfirming ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              disabled={simulationBusy}
                              onClick={() => {
                                setPendingConfirmId(null);
                                void applyQueueRecommendation(r.recommendation_id);
                              }}
                            >
                              <CheckCircle2 size={12} />
                              Confirm Execute
                            </button>
                            <button type="button" className="btn btn-sm" onClick={() => setPendingConfirmId(null)}>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={simulationBusy}
                            onClick={() => setPendingConfirmId(r.recommendation_id)}
                          >
                            Apply Optimization
                          </button>
                        )
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Service Zone</th>
                    <th>Inflow / Service</th>
                    <th>Queue</th>
                    <th>Est. Wait</th>
                    <th>Growth</th>
                    <th>Status</th>
                    <th>Target</th>
                  </tr>
                </thead>
                <tbody>
                  {serviceZones.map((z) => {
                    const za = analyticsByZone.get(z.id);
                    return (
                      <tr key={z.id}>
                        <td>{z.name}</td>
                        <td className="mono">
                          {za ? `${za.inflow_rate_per_min.toFixed(1)}` : '—'} / {z.service_rate.toFixed(1)} /min
                        </td>
                        <td className="mono">
                          {z.queue_length}{za ? ` / ${za.queue_capacity}` : ''}
                        </td>
                        <td className="mono">
                          {za?.estimated_wait_time_s !== null && za?.estimated_wait_time_s !== undefined
                            ? `${za.estimated_wait_time_s.toFixed(1)}s`
                            : z.average_wait_time > 0
                              ? `${z.average_wait_time.toFixed(1)}s`
                              : '—'}
                        </td>
                        <td className="mono">{za ? `${za.queue_growth_rate_per_min.toFixed(1)}/min` : '—'}</td>
                        <td>
                          <StatusBadge label={z.status} tone={toneForZoneStatus(z.status)} />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => configureSimulationFromZone(selectedVenueType, z.id)}
                          >
                            Simulate
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>
      ) : null}
    </div>
  );
};
