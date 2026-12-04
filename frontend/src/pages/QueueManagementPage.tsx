import React, { useMemo, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { MetricCard } from '../components/common/MetricCard';
import { Panel } from '../components/common/Panel';
import { StatusBadge, toneForZoneStatus } from '../components/common/StatusBadge';

export const QueueManagementPage: React.FC = () => {
  const {
    activeSnapshot,
    venueDetail,
    selectedVenueType,
    simulationBusy,
    configureSimulationFromZone,
    applyQueueRecommendation,
    setRoute,
  } = useSimulation();

  const [pendingConfirmId, setPendingConfirmId] = useState<string | null>(null);

  const intel = activeSnapshot?.intelligence;
  const serviceZones = useMemo(() => {
    if (activeSnapshot) {
      return activeSnapshot.zones.filter((z) => z.service_rate > 0);
    }
    return (venueDetail?.zones ?? []).filter((z) => z.service_rate > 0);
  }, [activeSnapshot, venueDetail]);

  const analyticsByZone = useMemo(() => {
    const map = new Map<number, NonNullable<typeof intel>['zone_analytics'][number]>();
    for (const za of intel?.zone_analytics ?? []) {
      map.set(za.zone_id, za);
    }
    return map;
  }, [intel]);

  const totalQueued = useMemo(() => {
    if (!activeSnapshot) return null;
    return serviceZones.reduce((sum, z) => sum + ('queue_length' in z ? z.queue_length : 0), 0);
  }, [activeSnapshot, serviceZones]);

  const recs = intel?.queue_recommendations ?? [];
  const totalOverflow = useMemo(
    () =>
      serviceZones.reduce(
        (sum, z) => sum + (analyticsByZone.get(z.id)?.queue_overflow_count ?? 0),
        0,
      ),
    [analyticsByZone, serviceZones],
  );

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
          label="Queue Overflows"
          value={activeSnapshot ? totalOverflow : '—'}
          detail={activeSnapshot ? `Global waiting: ${activeSnapshot.metrics.total_waiting}` : 'Requires active simulation'}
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
          detail="Measured from completed service dequeues"
        />
      </div>

      {activeSnapshot ? (
        <Panel
          title="Queue Optimization Recommendations"
          subtitle="Simulated queue redistribution & arrival throttling require explicit operator confirmation; counter-staffing items remain advisory only."
          actions={<Sparkles size={16} color="var(--accent-blue)" />}
        >
          {recs.length === 0 ? (
            <EmptyState
              title="No queue bottlenecks detected"
              description="All active service queues are operating within balanced waiting thresholds."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recs.map((r) => {
                const isConfirming = pendingConfirmId === r.recommendation_id;
                return (
                  <div
                    key={r.recommendation_id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                      padding: '10px 12px',
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 6,
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {r.zone_name}
                        </span>
                        <StatusBadge
                          label={r.action_type}
                          tone={r.actionable_in_engine ? 'amber' : 'neutral'}
                        />
                        {r.applied ? (
                          <StatusBadge label="APPLIED" tone="green" />
                        ) : !r.actionable_in_engine ? (
                          <StatusBadge label="ADVISORY ONLY" tone="neutral" />
                        ) : null}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{r.reason}</div>
                      {r.estimated_wait_reduction_s !== null ? (
                        <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          Simulated wait reduction est.: -{r.estimated_wait_reduction_s.toFixed(1)}s
                        </div>
                      ) : null}
                    </div>

                    <div>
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
                              <CheckCircle2 size={13} />
                              Confirm Execute
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setPendingConfirmId(null)}
                            >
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
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      ) : null}

      <Panel
        title="Service Zone Queues & Flow Analytics"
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
                  <th>Inflow / Service Rate</th>
                  <th>Queue / Cap</th>
                  <th>Est. Wait</th>
                  <th>Growth Rate</th>
                  <th>Overflows</th>
                  <th>Corridor Interf.</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {serviceZones.map((z) => {
                  const hasLive = 'queue_length' in z;
                  const za = analyticsByZone.get(z.id);
                  const waitText =
                    hasLive && za
                      ? za.estimated_wait_time_s !== null
                        ? `${za.estimated_wait_time_s.toFixed(1)}s (est)`
                        : 'Unavailable'
                      : hasLive && z.average_wait_time > 0
                        ? `${z.average_wait_time.toFixed(1)}s`
                        : 'Unavailable (no sim)';
                  const venueType = activeSnapshot?.venue_template ?? selectedVenueType;

                  return (
                    <tr key={z.id}>
                      <td>
                        <span className="mono">#{z.id}</span> {z.name}
                      </td>
                      <td className="mono">
                        {za ? `${za.inflow_rate_per_min.toFixed(1)}` : '—'} /{' '}
                        {z.service_rate.toFixed(1)} /min
                      </td>
                      <td className="mono">
                        {hasLive
                          ? `${z.queue_length}/${za?.queue_capacity ?? '?'}`
                          : `cap ${z.capacity}`}
                      </td>
                      <td className="mono">{waitText}</td>
                      <td className="mono">
                        {za ? `${za.queue_growth_rate_per_min >= 0 ? '+' : ''}${za.queue_growth_rate_per_min.toFixed(1)}/min` : '—'}
                      </td>
                      <td className="mono">{za ? za.queue_overflow_count : '—'}</td>
                      <td>
                        {za ? (
                          <StatusBadge
                            label={za.nearby_pathway_interference ? 'INTERFERENCE' : 'CLEAR'}
                            tone={za.nearby_pathway_interference ? 'orange' : 'green'}
                          />
                        ) : (
                          '—'
                        )}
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
