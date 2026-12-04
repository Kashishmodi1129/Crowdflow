import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { MetricCard } from '../components/common/MetricCard';
import { Panel } from '../components/common/Panel';
import { StatusBadge, toneForSimulationStatus } from '../components/common/StatusBadge';
import { ZoneUtilizationChart } from '../components/charts/ZoneUtilizationChart';

export const AnalyticsReportsPage: React.FC = () => {
  const {
    activeResults,
    activeSnapshot,
    activeSession,
    evacuationReport,
    fetchActiveResults,
    recordedRuns,
    setRoute,
  } = useSimulation();

  const intel = activeSnapshot?.intelligence ?? activeResults?.intelligence;
  const pathways = activeSnapshot?.pathways ?? [];
  const reroutes = intel?.routing_decisions ?? [];
  const alerts = intel?.congestion_events ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {!activeResults ? (
        <Panel
          title="Simulation Results & Analytics"
          actions={
            activeSession ? (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => void fetchActiveResults()}
              >
                <RefreshCw size={13} />
                Fetch Active Results
              </button>
            ) : undefined
          }
        >
          <EmptyState
            title="No simulation results available yet"
            description="Create, start, and step a simulation in Simulation Studio to generate real zone utilization, throughput, wait-time, pathway load, and rerouting analytics."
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
      ) : (
        <>
          <div className="kpi-grid">
            <MetricCard
              label="Total / Spawned"
              value={`${activeResults.metrics.spawned_agents} / ${activeResults.metrics.total_agents}`}
              detail={`Active: ${activeResults.metrics.active_agents}`}
            />
            <MetricCard
              label="Completed Agents"
              value={activeResults.metrics.completed_agents}
              detail={`Throughput: ${activeResults.metrics.throughput.toFixed(2)} /min`}
            />
            <MetricCard
              label="Simulated Duration"
              value={`${activeResults.simulation_time.toFixed(1)}s`}
              detail={`${activeResults.elapsed_ticks} ticks · Seed ${activeResults.random_seed}`}
            />
            <MetricCard
              label="Peak Zone Density"
              value={`${(activeResults.metrics.maximum_zone_occupancy_ratio * 100).toFixed(1)}%`}
              detail={`Alerts: ${alerts.length} · Reroutes: ${reroutes.length}`}
            />
          </div>

          <div className="grid-2">
            <Panel
              title="Zone Utilization"
              subtitle={`${activeResults.venue_template} · ${activeResults.scenario}`}
              actions={
                activeSession ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void fetchActiveResults()}
                  >
                    <RefreshCw size={13} />
                    Refresh Results
                  </button>
                ) : undefined
              }
            >
              <ZoneUtilizationChart zones={activeResults.zones} />
            </Panel>

            <Panel
              title="Operational & Intelligence Summary"
              subtitle={`Simulation ${activeResults.simulation_id}`}
              actions={
                <StatusBadge
                  label={activeResults.simulation_status}
                  tone={toneForSimulationStatus(activeResults.simulation_status)}
                />
              }
            >
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Metric</th>
                      <th>Observed Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Average Wait Time</td>
                      <td className="mono">{activeResults.metrics.average_wait_time.toFixed(2)} s</td>
                    </tr>
                    <tr>
                      <td>Currently Waiting</td>
                      <td className="mono">{activeResults.metrics.total_waiting}</td>
                    </tr>
                    <tr>
                      <td>Throughput</td>
                      <td className="mono">{activeResults.metrics.throughput.toFixed(2)} agents/min</td>
                    </tr>
                    <tr>
                      <td>Congestion Alert Records</td>
                      <td className="mono">
                        {alerts.length} ({alerts.filter((a) => a.resolution_status === 'ACTIVE').length} active)
                      </td>
                    </tr>
                    <tr>
                      <td>Adaptive Route Changes</td>
                      <td className="mono">{reroutes.length} decision batches</td>
                    </tr>
                    <tr>
                      <td>Evacuation Completion</td>
                      <td className="mono">
                        {evacuationReport
                          ? `${evacuationReport.completion_pct.toFixed(1)}% (${
                              evacuationReport.average_evacuation_time_s !== null
                                ? `${evacuationReport.average_evacuation_time_s.toFixed(1)}s avg`
                                : 'avg time unavailable'
                            })`
                          : intel?.emergency.triggered
                            ? `${intel.emergency.route_changes_count} evac reroutes`
                            : 'N/A (Normal Ops)'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          {pathways.length > 0 ? (
            <Panel title="Pathway Utilization Breakdown" subtitle="Live C++ corridor loads & status">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Corridor</th>
                      <th>Load / Capacity</th>
                      <th>Load Ratio</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pathways.slice(0, 16).map((p) => (
                      <tr key={`${p.from}-${p.to}`}>
                        <td className="mono">
                          #{p.from} → #{p.to}
                        </td>
                        <td className="mono">
                          {p.current_load}/{p.capacity}
                        </td>
                        <td className="mono">{(p.load_ratio * 100).toFixed(1)}%</td>
                        <td>
                          <StatusBadge
                            label={p.status ?? (p.blocked ? 'BLOCKED' : 'OPEN')}
                            tone={p.blocked ? 'red' : p.status === 'CONGESTED' ? 'orange' : 'green'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}
        </>
      )}

      <Panel
        title="Recorded Session Comparison"
        subtitle="Comparison across actual simulation runs executed in this session"
      >
        {recordedRuns.length === 0 ? (
          <EmptyState
            title="No recorded runs to compare"
            description="Run one or more scenarios (e.g., NORMAL_CROWD vs QUEUE_OVERLOAD) in Simulation Studio to compare actual backend metrics."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Session ID</th>
                  <th>Venue</th>
                  <th>Scenario</th>
                  <th>Time (s)</th>
                  <th>Completed</th>
                  <th>Throughput</th>
                  <th>Avg Wait (s)</th>
                  <th>Max Density</th>
                  <th>Congestion</th>
                </tr>
              </thead>
              <tbody>
                {recordedRuns.map((run) => (
                  <tr key={run.simulation_id}>
                    <td className="mono">{run.simulation_id}</td>
                    <td className="mono">{run.results.venue_template}</td>
                    <td className="mono">{run.results.scenario}</td>
                    <td className="mono">{run.results.simulation_time.toFixed(1)}</td>
                    <td className="mono">
                      {run.results.metrics.completed_agents}/{run.results.metrics.total_agents}
                    </td>
                    <td className="mono">{run.results.metrics.throughput.toFixed(1)}/min</td>
                    <td className="mono">{run.results.metrics.average_wait_time.toFixed(2)}</td>
                    <td className="mono">
                      {(run.results.metrics.maximum_zone_occupancy_ratio * 100).toFixed(1)}%
                    </td>
                    <td className="mono">{run.results.metrics.congestion_events}</td>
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
