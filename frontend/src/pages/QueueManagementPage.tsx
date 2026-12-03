import React, { useMemo } from 'react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { MetricCard } from '../components/common/MetricCard';
import { Panel } from '../components/common/Panel';
import { StatusBadge, toneForZoneStatus } from '../components/common/StatusBadge';

export const QueueManagementPage: React.FC = () => {
  const { activeSnapshot, venueDetail, selectedVenueType, configureSimulationFromZone, setRoute } =
    useSimulation();

  const serviceZones = useMemo(() => {
    if (activeSnapshot) {
      return activeSnapshot.zones.filter((z) => z.service_rate > 0);
    }
    return (venueDetail?.zones ?? []).filter((z) => z.service_rate > 0);
  }, [activeSnapshot, venueDetail]);

  const totalQueued = useMemo(() => {
    if (!activeSnapshot) return null;
    return serviceZones.reduce(
      (sum, z) => sum + ('queue_length' in z ? z.queue_length : 0),
      0,
    );
  }, [activeSnapshot, serviceZones]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="kpi-grid">
        <MetricCard
          label="Service Zones"
          value={serviceZones.length}
          detail={activeSnapshot ? activeSnapshot.venue_template : selectedVenueType}
        />
        <MetricCard
          label="Total Queued"
          value={totalQueued !== null ? totalQueued : '—'}
          detail={activeSnapshot ? 'Live CircularQueue totals' : 'Requires active simulation'}
        />
        <MetricCard
          label="Global Waiting"
          value={activeSnapshot ? activeSnapshot.metrics.total_waiting : '—'}
          detail={activeSnapshot ? 'Includes spillover waiting agents' : 'Requires active simulation'}
        />
        <MetricCard
          label="Average Wait Time"
          value={
            activeSnapshot
              ? activeSnapshot.metrics.average_wait_time > 0
                ? `${activeSnapshot.metrics.average_wait_time.toFixed(2)}s`
                : '0.00s'
              : '—'
          }
          detail="Computed from completed service dequeues"
        />
      </div>

      <Panel
        title="Service Zone Queues"
        subtitle="Food stalls, ticket counters, security checks, washrooms, and medical points"
        actions={
          !activeSnapshot ? (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setRoute('simulation-studio')}
            >
              Launch Simulation
            </button>
          ) : undefined
        }
      >
        {serviceZones.length === 0 ? (
          <EmptyState
            title="No service zones available"
            description="Select a venue template or connect to the backend to inspect service queues."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Zone</th>
                  <th>Type</th>
                  <th>Service Rate</th>
                  <th>Queue Length</th>
                  <th>Avg Wait Time</th>
                  <th>Occupancy</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {serviceZones.map((z) => {
                  const hasLive = 'queue_length' in z;
                  const waitText = hasLive
                    ? z.average_wait_time > 0
                      ? `${z.average_wait_time.toFixed(2)}s`
                      : 'No completed waits yet'
                    : 'Unavailable (no active sim)';
                  const venueType = activeSnapshot?.venue_template ?? selectedVenueType;

                  return (
                    <tr key={z.id}>
                      <td>
                        <span className="mono">#{z.id}</span> {z.name}
                      </td>
                      <td className="mono">{z.zone_type}</td>
                      <td className="mono">{z.service_rate.toFixed(1)} /min</td>
                      <td className="mono">
                        {hasLive ? z.queue_length : 'Unavailable'}
                      </td>
                      <td className="mono">{waitText}</td>
                      <td className="mono">
                        {hasLive ? `${z.occupancy}/${z.capacity}` : `cap ${z.capacity}`}
                      </td>
                      <td>
                        {hasLive ? (
                          <StatusBadge label={z.status} tone={toneForZoneStatus(z.status)} />
                        ) : (
                          <StatusBadge label="TEMPLATE" tone="neutral" />
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => configureSimulationFromZone(venueType, z.id)}
                        >
                          Configure Zone
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
};
