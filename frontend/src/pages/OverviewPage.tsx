import React, { useMemo } from 'react';
import { Activity, ArrowRight, Map as MapIcon } from 'lucide-react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { MetricCard } from '../components/common/MetricCard';
import { Panel } from '../components/common/Panel';
import { StatusBadge, toneForSimulationStatus } from '../components/common/StatusBadge';

export const OverviewPage: React.FC = () => {
  const {
    setRoute,
    backendOnline,
    health,
    venues,
    venueDetail,
    selectedVenueType,
    activeSnapshot,
    activeSession,
    configDraft,
    activityLog,
  } = useSimulation();

  const totalVenueCapacity = useMemo(() => {
    const zones = activeSnapshot?.zones ?? venueDetail?.zones ?? [];
    return zones.reduce((sum, z) => sum + z.capacity, 0);
  }, [activeSnapshot, venueDetail]);

  const totalOccupancy = useMemo(() => {
    if (!activeSnapshot) return null;
    return activeSnapshot.zones.reduce((sum, z) => sum + z.occupancy, 0);
  }, [activeSnapshot]);

  const avgOccupancyRatio = useMemo(() => {
    if (!activeSnapshot || activeSnapshot.zones.length === 0) return null;
    const sum = activeSnapshot.zones.reduce((acc, z) => acc + z.occupancy_ratio, 0);
    return sum / activeSnapshot.zones.length;
  }, [activeSnapshot]);

  const totalQueuedAcrossZones = useMemo(() => {
    if (!activeSnapshot) return null;
    return activeSnapshot.zones.reduce((sum, z) => sum + z.queue_length, 0);
  }, [activeSnapshot]);

  const congestedZonesCount = useMemo(() => {
    if (!activeSnapshot) return 0;
    return activeSnapshot.zones.filter(
      (z) => z.status === 'CONGESTED' || z.status === 'OVERLOADED',
    ).length;
  }, [activeSnapshot]);

  const progressPct = useMemo(() => {
    if (!activeSnapshot) return 0;
    const dur = configDraft.duration_seconds > 0 ? configDraft.duration_seconds : 300;
    return Math.min(100, (activeSnapshot.simulation_time / dur) * 100);
  }, [activeSnapshot, configDraft.duration_seconds]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="kpi-grid">
        <MetricCard
          label="Active Simulation"
          value={activeSnapshot ? activeSnapshot.simulation_id : 'None'}
          detail={
            activeSnapshot
              ? `${activeSnapshot.venue_template} · ${activeSnapshot.scenario}`
              : `${venues.length} templates available`
          }
        />
        <MetricCard
          label="Simulated Population"
          value={
            activeSnapshot
              ? `${activeSnapshot.metrics.spawned_agents} / ${activeSnapshot.metrics.total_agents}`
              : '—'
          }
          detail={
            activeSnapshot
              ? `Active: ${activeSnapshot.metrics.active_agents} · Completed: ${activeSnapshot.metrics.completed_agents}`
              : 'No active simulation'
          }
        />
        <MetricCard
          label="Venue Capacity"
          value={totalVenueCapacity > 0 ? totalVenueCapacity : '—'}
          detail={`Selected template: ${selectedVenueType}`}
        />
        <MetricCard
          label="Live Occupancy"
          value={totalOccupancy !== null ? totalOccupancy : '—'}
          detail={
            avgOccupancyRatio !== null
              ? `Avg zone density: ${(avgOccupancyRatio * 100).toFixed(1)}%`
              : 'Start a simulation for live density'
          }
        />
        <MetricCard
          label="Queue Waiting"
          value={activeSnapshot ? activeSnapshot.metrics.total_waiting : '—'}
          detail={
            activeSnapshot && totalQueuedAcrossZones !== null
              ? `Zone queues: ${totalQueuedAcrossZones} · Avg wait: ${activeSnapshot.metrics.average_wait_time.toFixed(1)}s`
              : 'Requires active simulation'
          }
        />
        <MetricCard
          label="Congestion Status"
          value={activeSnapshot ? activeSnapshot.metrics.congestion_events : '—'}
          detail={
            activeSnapshot
              ? `${congestedZonesCount} congested/overloaded zones`
              : 'Directional flow & AI prediction: Phase 5'
          }
        />
      </div>

      <div className="grid-2">
        <Panel
          title="Simulation Progress & Engine Health"
          subtitle={
            health
              ? `Backend ${health.phase} · C++ Engine ${health.engine_available ? 'Ready' : 'Missing'} · Active sessions: ${health.active_sessions}`
              : 'Backend status unavailable'
          }
          actions={
            activeSnapshot ? (
              <StatusBadge
                label={activeSnapshot.simulation_status}
                tone={toneForSimulationStatus(activeSnapshot.simulation_status)}
              />
            ) : (
              <StatusBadge
                label={backendOnline ? 'ENGINE READY' : 'OFFLINE'}
                tone={backendOnline ? 'green' : 'red'}
              />
            )
          }
        >
          {activeSnapshot ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                <span className="mono">
                  t = {activeSnapshot.simulation_time.toFixed(1)}s /{' '}
                  {configDraft.duration_seconds}s
                </span>
                <span className="mono">
                  {activeSnapshot.elapsed_ticks} ticks · {progressPct.toFixed(1)}%
                </span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Seed: <span className="mono">{activeSnapshot.random_seed}</span> · Speed setting:{' '}
                <span className="mono">{activeSession?.simulation_speed ?? 1}×</span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setRoute('simulation-studio')}
                >
                  <Activity size={14} />
                  Open Simulation Studio
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setRoute('venue-explorer')}
                >
                  <MapIcon size={14} />
                  Inspect Venue Floor Plan
                </button>
              </div>
            </div>
          ) : (
            <EmptyState
              title="No active simulation session"
              description="Inspect a venue template in Venue Explorer or configure a scenario in Simulation Studio."
              action={
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setRoute('venue-explorer')}
                  >
                    <MapIcon size={14} />
                    Explore Venues
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setRoute('simulation-studio')}
                  >
                    <ArrowRight size={14} />
                    Configure Simulation
                  </button>
                </div>
              }
            />
          )}
        </Panel>

        <Panel
          title="Recent Operational Activity"
          subtitle="Real actions executed during this console session"
        >
          {activityLog.length === 0 ? (
            <EmptyState
              title="No simulation activity recorded yet"
              description="Actions such as creating, starting, stepping, pausing, resetting, or deleting simulations appear here."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Action</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {activityLog.map((entry) => (
                    <tr key={entry.id}>
                      <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                        {entry.timestamp}
                      </td>
                      <td>
                        <StatusBadge
                          label={entry.action}
                          tone={
                            entry.level === 'error'
                              ? 'red'
                              : entry.level === 'warning'
                                ? 'amber'
                                : entry.level === 'success'
                                  ? 'green'
                                  : 'blue'
                          }
                        />
                      </td>
                      <td>{entry.detail}</td>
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
