import React, { useMemo } from 'react';
import { Play } from 'lucide-react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { MetricCard } from '../components/common/MetricCard';
import { Panel } from '../components/common/Panel';
import { StatusBadge, toneForSimulationStatus } from '../components/common/StatusBadge';

export const OverviewPage: React.FC = () => {
  const {
    setRoute,
    venues,
    venueDetail,
    selectedVenueType,
    activeSnapshot,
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

  const avgOccupancyPct = useMemo(() => {
    if (!activeSnapshot || activeSnapshot.zones.length === 0) return null;
    const sum = activeSnapshot.zones.reduce((acc, z) => acc + z.occupancy_ratio, 0);
    return (sum / activeSnapshot.zones.length) * 100;
  }, [activeSnapshot]);

  const activeAlerts = useMemo(
    () =>
      (activeSnapshot?.intelligence?.congestion_events ?? []).filter(
        (e) => e.resolution_status === 'ACTIVE',
      ),
    [activeSnapshot],
  );

  const selectedVenueSummary = useMemo(
    () => venues.find((v) => v.id === (activeSnapshot?.venue_template ?? selectedVenueType)),
    [venues, activeSnapshot?.venue_template, selectedVenueType],
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="kpi-grid">
        <MetricCard
          label="Current Venue"
          value={selectedVenueSummary?.name ?? (activeSnapshot?.venue_template ?? selectedVenueType)}
          detail={`${venueDetail?.zones.length ?? selectedVenueSummary?.zone_count ?? 0} zones · cap ${totalVenueCapacity}`}
        />
        <MetricCard
          label="Simulation Status"
          value={activeSnapshot ? activeSnapshot.simulation_status : 'IDLE'}
          detail={
            activeSnapshot
              ? `${activeSnapshot.scenario} · t=${activeSnapshot.simulation_time.toFixed(0)}s (${activeSnapshot.elapsed_ticks} ticks)`
              : 'Create a session in Simulation'
          }
        />
        <MetricCard
          label="Population"
          value={
            activeSnapshot
              ? `${activeSnapshot.metrics.active_agents} / ${activeSnapshot.metrics.total_agents}`
              : '—'
          }
          detail={
            activeSnapshot
              ? `Spawned: ${activeSnapshot.metrics.spawned_agents} · Exited: ${activeSnapshot.metrics.completed_agents}`
              : 'No active simulation'
          }
        />
        <MetricCard
          label="Occupancy"
          value={totalOccupancy !== null ? totalOccupancy : '—'}
          detail={
            avgOccupancyPct !== null
              ? `Mean zone occupancy: ${avgOccupancyPct.toFixed(1)}%`
              : 'Requires active simulation'
          }
        />
        <MetricCard
          label="Avg Waiting Time"
          value={
            activeSnapshot
              ? `${activeSnapshot.metrics.average_wait_time.toFixed(1)}s`
              : '—'
          }
          detail={
            activeSnapshot
              ? `Waiting / queued: ${activeSnapshot.metrics.total_waiting}`
              : 'Requires active simulation'
          }
        />
      </div>

      <Panel
        title="Activity & Operational Alerts"
        subtitle={
          activeSnapshot
            ? `${activeAlerts.length} active congestion alert(s)`
            : 'Recent operational events'
        }
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {activeSnapshot ? (
              <StatusBadge
                label={activeSnapshot.simulation_status}
                tone={toneForSimulationStatus(activeSnapshot.simulation_status)}
              />
            ) : null}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setRoute('simulation')}
            >
              <Play size={12} />
              Go to Simulation
            </button>
          </div>
        }
      >
        {activeAlerts.length === 0 && activityLog.length === 0 ? (
          <EmptyState
            title="No alerts or events recorded"
            description="Start a simulation on the Simulation tab to observe real-time crowd movement, congestion alerts, and queue logs."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {activeAlerts.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Alert</th>
                      <th>Location</th>
                      <th>Severity</th>
                      <th>Message</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeAlerts.slice(0, 6).map((a) => (
                      <tr key={a.event_id}>
                        <td className="mono">{a.reason_code}</td>
                        <td>{a.entity_name}</td>
                        <td>
                          <StatusBadge
                            label={a.severity}
                            tone={a.severity === 'CRITICAL' ? 'red' : a.severity === 'HIGH' ? 'orange' : 'amber'}
                          />
                        </td>
                        <td style={{ color: 'var(--text-secondary)' }}>{a.reason_explanation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {activityLog.length > 0 ? (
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
                    {activityLog.slice(0, 8).map((entry) => (
                      <tr key={entry.id}>
                        <td className="mono">{entry.timestamp}</td>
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
                                    : 'neutral'
                            }
                          />
                        </td>
                        <td style={{ color: 'var(--text-secondary)' }}>{entry.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        )}
      </Panel>
    </div>
  );
};
