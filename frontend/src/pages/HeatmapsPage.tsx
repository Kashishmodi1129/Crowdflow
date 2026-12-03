import React, { useMemo, useState } from 'react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { Panel } from '../components/common/Panel';
import { StatusBadge, toneForZoneStatus } from '../components/common/StatusBadge';
import { getOccupancyTier, VenueFloorPlanSvg } from '../components/venue/VenueFloorPlanSvg';

export const HeatmapsPage: React.FC = () => {
  const { activeSnapshot, setRoute } = useSimulation();
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);

  const sortedZones = useMemo(() => {
    if (!activeSnapshot) return [];
    return [...activeSnapshot.zones].sort((a, b) => b.occupancy_ratio - a.occupancy_ratio);
  }, [activeSnapshot]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <ErrorBanner
        title="Phase 3 Scope"
        message="Zone-level occupancy intensity uses actual occupancy / capacity ratios from the C++ engine. Directional flow heatmaps and predictive congestion alerts are planned for Phase 5."
        tone="info"
      />

      {!activeSnapshot ? (
        <Panel title="Occupancy Heatmap">
          <EmptyState
            title="No active simulation data"
            description="Create and step a simulation in Simulation Studio to visualize live zone occupancy intensity."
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
          <Panel
            title="Zone Occupancy Intensity Map"
            subtitle={`${activeSnapshot.venue_template} · t=${activeSnapshot.simulation_time.toFixed(1)}s`}
            actions={
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <StatusBadge label="Low (<40%)" tone="green" />
                <StatusBadge label="Moderate (40-74%)" tone="amber" />
                <StatusBadge label="High (75-99%)" tone="orange" />
                <StatusBadge label="Critical (>=100%)" tone="red" />
              </div>
            }
          >
            <VenueFloorPlanSvg
              zones={activeSnapshot.zones}
              pathways={activeSnapshot.pathways}
              selectedZoneId={selectedZoneId}
              selectedPathwayKey={null}
              onSelectZone={setSelectedZoneId}
              displayMode="heatmap"
            />
          </Panel>

          <Panel
            title="Zone Occupancy Ranking"
            subtitle="Sorted by actual occupancy ratio"
          >
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Zone</th>
                    <th>Type</th>
                    <th>Occupancy / Capacity</th>
                    <th>Intensity Level</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedZones.map((z) => {
                    const tier = getOccupancyTier(z.occupancy_ratio, z.status);
                    const badgeTone =
                      tier.label === 'Critical'
                        ? 'red'
                        : tier.label === 'High'
                          ? 'orange'
                          : tier.label === 'Moderate'
                            ? 'amber'
                            : tier.label === 'Closed'
                              ? 'neutral'
                              : 'green';
                    return (
                      <tr key={z.id}>
                        <td>
                          <span className="mono">#{z.id}</span> {z.name}
                        </td>
                        <td className="mono">{z.zone_type}</td>
                        <td className="mono">
                          {z.occupancy} / {z.capacity} ({(z.occupancy_ratio * 100).toFixed(1)}%)
                        </td>
                        <td>
                          <StatusBadge label={tier.label} tone={badgeTone} />
                        </td>
                        <td>
                          <StatusBadge label={z.status} tone={toneForZoneStatus(z.status)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
};
