import React, { useMemo } from 'react';
import { GitFork, RefreshCw, ShieldAlert, Unlock } from 'lucide-react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { MetricCard } from '../components/common/MetricCard';
import { Panel } from '../components/common/Panel';
import { StatusBadge } from '../components/common/StatusBadge';
import type { PathwayStatusName } from '../types/api';

function toneForPathwayStatus(status: PathwayStatusName | undefined, blocked: boolean) {
  if (blocked || status === 'BLOCKED') return 'red' as const;
  if (status === 'CONGESTED') return 'orange' as const;
  if (status === 'EMERGENCY_ONLY') return 'amber' as const;
  return 'green' as const;
}

export const RoutingPage: React.FC = () => {
  const {
    activeSnapshot,
    simulationBusy,
    blockPathway,
    recalculateRouting,
    setRoute,
  } = useSimulation();

  const intel = activeSnapshot?.intelligence;
  const zoneLookup = useMemo(() => {
    const m = new Map<number, string>();
    for (const z of activeSnapshot?.zones ?? []) {
      m.set(z.id, z.name);
    }
    return m;
  }, [activeSnapshot]);

  const pathways = activeSnapshot?.pathways ?? [];
  const uniqueCorridors = useMemo(() => {
    const map = new Map<string, (typeof pathways)[number]>();
    for (const p of pathways) {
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
  }, [pathways]);

  const blockedCount = uniqueCorridors.filter((p) => p.blocked).length;
  const congestedCount = uniqueCorridors.filter((p) => !p.blocked && p.status === 'CONGESTED').length;
  const decisions = intel?.routing_decisions ?? [];
  const obstructions = intel?.obstruction_events ?? [];

  if (!activeSnapshot) {
    return (
      <Panel title="Adaptive Routing & Pathways">
        <EmptyState
          title="No active simulation session"
          description="Create and step a simulation in Simulation Studio to inspect live corridor loads, block/unblock pathways, and track weighted Dijkstra rerouting decisions."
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="kpi-grid">
        <MetricCard
          label="Total Corridors"
          value={uniqueCorridors.length}
          detail={activeSnapshot.venue_template}
        />
        <MetricCard
          label="Congested Corridors"
          value={congestedCount}
          detail={`Threshold ${(
            (intel?.thresholds.pathway_congested_ratio ?? 0.65) * 100
          ).toFixed(0)}% load`}
        />
        <MetricCard
          label="Blocked Corridors"
          value={blockedCount}
          detail={`${obstructions.length} obstruction event(s)`}
        />
        <MetricCard
          label="Rerouting Decisions"
          value={decisions.length}
          detail="C++ Weighted Dijkstra (MinHeap + Graph)"
        />
      </div>

      {intel ? (
        <Panel
          title="Dynamic Route-Cost Model"
          subtitle="route_cost = distance_cost + congestion_penalty + capacity_penalty + safety_penalty"
          actions={
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={simulationBusy}
              onClick={() => void recalculateRouting('OPERATOR_RECALCULATE')}
            >
              <RefreshCw size={13} />
              Recalculate Routes
            </button>
          }
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 12.5 }}>
            <StatusBadge label={`Distance w=${intel.route_cost_model.distance_weight}`} tone="neutral" />
            <StatusBadge label={`Congestion w=${intel.route_cost_model.congestion_weight}`} tone="amber" />
            <StatusBadge label={`Capacity w=${intel.route_cost_model.capacity_weight}`} tone="orange" />
            <StatusBadge label={`Zone Occ w=${intel.route_cost_model.zone_occupancy_weight}`} tone="neutral" />
            <StatusBadge label={`Safety Penalty=${intel.route_cost_model.safety_penalty}`} tone="red" />
            <StatusBadge
              label={`Hysteresis >= ${(intel.route_cost_model.reroute_improvement_threshold * 100).toFixed(0)}%`}
              tone="green"
            />
            <StatusBadge
              label={`Cooldown ${intel.route_cost_model.reroute_cooldown_ticks} ticks`}
              tone="green"
            />
          </div>
        </Panel>
      ) : null}

      <Panel
        title="Live Corridor & Obstruction Controls"
        subtitle="Block, reopen, or mark corridors emergency-only directly in the authoritative C++ graph"
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Pathway</th>
                <th>Distance</th>
                <th>Load / Capacity</th>
                <th>Status</th>
                <th>Controls</th>
              </tr>
            </thead>
            <tbody>
              {uniqueCorridors.map((p) => {
                const status = p.status ?? (p.blocked ? 'BLOCKED' : 'OPEN');
                const fromName = zoneLookup.get(p.from) ?? `#${p.from}`;
                const toName = zoneLookup.get(p.to) ?? `#${p.to}`;
                return (
                  <tr key={`${p.from}-${p.to}`}>
                    <td>
                      <span className="mono">#{p.from}</span> {fromName} ↔{' '}
                      <span className="mono">#{p.to}</span> {toName}
                    </td>
                    <td className="mono">{p.distance.toFixed(1)} m</td>
                    <td className="mono">
                      {p.current_load} / {p.capacity}
                    </td>
                    <td>
                      <StatusBadge
                        label={status}
                        tone={toneForPathwayStatus(status, p.blocked)}
                      />
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${p.blocked ? '' : 'btn-danger'}`}
                          disabled={simulationBusy}
                          onClick={() =>
                            void blockPathway({
                              from_zone: p.from,
                              to_zone: p.to,
                              blocked: !p.blocked,
                              bidirectional: true,
                              emergency_only: false,
                              source: 'MANUAL',
                            })
                          }
                        >
                          {p.blocked ? <Unlock size={12} /> : <ShieldAlert size={12} />}
                          {p.blocked ? 'Unblock' : 'Block'}
                        </button>
                        {!p.blocked ? (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={simulationBusy}
                            onClick={() =>
                              void blockPathway({
                                from_zone: p.from,
                                to_zone: p.to,
                                blocked: false,
                                bidirectional: true,
                                emergency_only: !p.emergency_only,
                                source: 'MANUAL',
                              })
                            }
                          >
                            {p.emergency_only ? 'Set Public' : 'Emergency-Only'}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid-2">
        <Panel
          title="Adaptive Rerouting Decisions"
          subtitle="Explanations include simulated distance & congestion relief estimates"
          actions={<GitFork size={16} color="var(--accent-blue)" />}
        >
          {decisions.length === 0 ? (
            <EmptyState
              title="No rerouting triggered yet"
              description="Adaptive reroutes fire automatically when corridor saturation rises or a pathway is blocked."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID / Tick</th>
                    <th>Original → New Route</th>
                    <th>Deltas (Est.)</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {[...decisions].reverse().slice(0, 20).map((d) => (
                    <tr key={d.decision_id}>
                      <td className="mono">
                        {d.decision_id} · t={d.simulation_time.toFixed(0)}s ({d.agent_count_affected} ag)
                      </td>
                      <td className="mono" style={{ fontSize: 11.5 }}>
                        [{d.original_route.join('→') || 'none'}] → [{d.new_route.join('→')}]
                      </td>
                      <td className="mono" style={{ fontSize: 11.5 }}>
                        Δd={d.distance_diff >= 0 ? '+' : ''}
                        {d.distance_diff.toFixed(1)}m · Δt={d.estimated_time_diff_s >= 0 ? '+' : ''}
                        {d.estimated_time_diff_s.toFixed(1)}s · est. relief{' '}
                        {d.expected_congestion_relief_pct.toFixed(0)}%
                      </td>
                      <td style={{ fontSize: 12 }}>
                        <div>{d.trigger_reason}</div>
                        <div style={{ color: 'var(--text-muted)' }}>
                          {d.expected_congestion_relief_note}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Obstruction Event Log" subtitle="Manual and scenario corridor closures">
          {obstructions.length === 0 ? (
            <EmptyState
              title="No corridor obstructions recorded"
              description="Block any corridor above or from Venue Explorer to inspect obstruction impact."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Corridor</th>
                    <th>Action</th>
                    <th>Impact</th>
                  </tr>
                </thead>
                <tbody>
                  {[...obstructions].reverse().map((o) => (
                    <tr key={o.event_id}>
                      <td className="mono">
                        {o.event_id} · tick {o.tick}
                      </td>
                      <td className="mono">
                        #{o.from_zone_id} ↔ #{o.to_zone_id} ({o.source})
                      </td>
                      <td>
                        <StatusBadge
                          label={o.action}
                          tone={o.action === 'BLOCKED' ? 'red' : 'green'}
                        />
                      </td>
                      <td className="mono">
                        aff={o.affected_agents} · rerouted={o.rerouted_agents} · stranded={o.stranded_agents}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
};
