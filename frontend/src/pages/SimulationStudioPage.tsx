import React, { useMemo } from 'react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { MetricCard } from '../components/common/MetricCard';
import { Panel } from '../components/common/Panel';
import { StatusBadge, toneForSimulationStatus, toneForZoneStatus } from '../components/common/StatusBadge';
import { CrowdViewport } from '../components/simulation/CrowdViewport';
import { PlaybackControls } from '../components/simulation/PlaybackControls';
import { SimulationConfigForm } from '../components/simulation/SimulationConfigForm';

export const SimulationStudioPage: React.FC = () => {
  const {
    venues,
    venueDetail,
    selectVenue,
    configDraft,
    setConfigDraft,
    visualizationMode,
    setVisualizationMode,
    activeSession,
    activeSnapshot,
    simulationBusy,
    autoStepping,
    setAutoStepping,
    setPlaybackSpeed,
    createAndSelectSimulation,
    startActiveSimulation,
    pauseActiveSimulation,
    resumeActiveSimulation,
    stepActiveSimulation,
    resetActiveSimulation,
    refreshActiveState,
    fetchActiveResults,
    deleteActiveSimulation,
  } = useSimulation();

  const progressPct = useMemo(() => {
    if (!activeSnapshot) return 0;
    const dur = configDraft.duration_seconds > 0 ? configDraft.duration_seconds : 300;
    return Math.min(100, (activeSnapshot.simulation_time / dur) * 100);
  }, [activeSnapshot, configDraft.duration_seconds]);

  const agentStateCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of activeSnapshot?.agents ?? []) {
      counts.set(a.agent_state, (counts.get(a.agent_state) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [activeSnapshot]);

  return (
    <div className="grid-studio">
      <Panel
        title="Simulation Configuration"
        subtitle="Validated against FastAPI Pydantic schema"
      >
        <SimulationConfigForm
          venues={venues}
          venueDetail={venueDetail}
          draft={configDraft}
          visualizationMode={visualizationMode}
          busy={simulationBusy}
          onSelectVenue={(v) => void selectVenue(v)}
          onChangeDraft={setConfigDraft}
          onChangeVisualizationMode={setVisualizationMode}
          onSubmit={(payload) => void createAndSelectSimulation(payload)}
        />
      </Panel>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Panel
          title="Execution & Lifecycle Controls"
          subtitle={
            activeSnapshot
              ? `Session ${activeSnapshot.simulation_id} · ${activeSnapshot.venue_template} · ${activeSnapshot.scenario} · Seed ${activeSnapshot.random_seed}`
              : 'Create a simulation session to enable execution controls'
          }
          actions={
            activeSnapshot ? (
              <StatusBadge
                label={activeSnapshot.simulation_status}
                tone={toneForSimulationStatus(activeSnapshot.simulation_status)}
              />
            ) : undefined
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <PlaybackControls
              status={activeSnapshot?.simulation_status ?? null}
              busy={simulationBusy}
              autoStepping={autoStepping}
              onStart={() => void startActiveSimulation()}
              onPause={() => void pauseActiveSimulation()}
              onResume={() => void resumeActiveSimulation()}
              onStep={(ticks) => void stepActiveSimulation(ticks)}
              onReset={() => void resetActiveSimulation()}
              onRefreshState={() => void refreshActiveState()}
              onLoadResults={() => void fetchActiveResults()}
              onDelete={() => void deleteActiveSimulation()}
              onToggleAutoStep={() => setAutoStepping(!autoStepping)}
            />

            {activeSnapshot ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span className="mono">
                    t = {activeSnapshot.simulation_time.toFixed(1)}s · {activeSnapshot.elapsed_ticks} ticks
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <label htmlFor="live-speed-select" style={{ fontSize: 11.5 }}>
                      Speed:
                    </label>
                    <select
                      id="live-speed-select"
                      className="form-control mono"
                      style={{ width: 'auto', padding: '3px 7px', fontSize: 11.5 }}
                      value={activeSession?.simulation_speed ?? 1}
                      onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                    >
                      <option value={1}>1×</option>
                      <option value={2}>2×</option>
                      <option value={5}>5×</option>
                      <option value={10}>10×</option>
                    </select>
                    <span className="mono">{progressPct.toFixed(1)}%</span>
                  </div>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${progressPct}%` }} />
                </div>
              </div>
            ) : null}
          </div>
        </Panel>

        {!activeSnapshot ? (
          <Panel title="Live Simulation State">
            <EmptyState
              title="No active simulation session"
              description="Configure parameters on the left and click Create Simulation Session to launch an isolated C++20 engine process."
            />
          </Panel>
        ) : (
          <>
            <div className="kpi-grid">
              <MetricCard
                label="Population / Spawned"
                value={`${activeSnapshot.metrics.spawned_agents} / ${activeSnapshot.metrics.total_agents}`}
                detail={`Active: ${activeSnapshot.metrics.active_agents}`}
              />
              <MetricCard
                label="Completed Egress"
                value={activeSnapshot.metrics.completed_agents}
                detail={`Throughput: ${activeSnapshot.metrics.throughput.toFixed(1)} /min`}
              />
              <MetricCard
                label="Waiting / Queued"
                value={activeSnapshot.metrics.total_waiting}
                detail={`Avg wait: ${activeSnapshot.metrics.average_wait_time.toFixed(2)}s`}
              />
              <MetricCard
                label="Congestion Events"
                value={activeSnapshot.metrics.congestion_events}
                detail={`Max occ ratio: ${(activeSnapshot.metrics.maximum_zone_occupancy_ratio * 100).toFixed(1)}%`}
              />
            </div>

            <Panel
              title="Real-Time Crowd Visualization"
              subtitle={`Schema v${activeSnapshot.schema_version} · Active Renderer: ${visualizationMode} · Authoritative C++ State`}
            >
              <CrowdViewport
                mode={visualizationMode}
                topology={venueDetail}
                snapshot={activeSnapshot}
                onChangeMode={setVisualizationMode}
              />
            </Panel>

            <div className="grid-2">
              <Panel title="Zone Telemetry" subtitle={`${activeSnapshot.zones.length} zones`}>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Zone</th>
                        <th>Occ</th>
                        <th>Queue</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeSnapshot.zones.map((z) => (
                        <tr key={z.id}>
                          <td>
                            <span className="mono">#{z.id}</span> {z.name}
                          </td>
                          <td className="mono">
                            {z.occupancy}/{z.capacity}
                          </td>
                          <td className="mono">{z.queue_length}</td>
                          <td>
                            <StatusBadge label={z.status} tone={toneForZoneStatus(z.status)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>

              <Panel
                title="Agent State Breakdown"
                subtitle={`${activeSnapshot.agents.length} spawned agents tracked`}
              >
                {agentStateCounts.length === 0 ? (
                  <EmptyState
                    title="No agents spawned yet"
                    description="Start and step the simulation to spawn agents from entrance zones."
                  />
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Agent State</th>
                          <th>Count</th>
                        </tr>
                      </thead>
                      <tbody>
                        {agentStateCounts.map(([stateName, count]) => (
                          <tr key={stateName}>
                            <td className="mono">{stateName}</td>
                            <td className="mono">{count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
