import React, { useMemo, useState } from 'react';
import { AlertOctagon, ShieldAlert } from 'lucide-react';
import { useSimulation } from '../state/SimulationContext';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { Panel } from '../components/common/Panel';
import { StatusBadge, toneForZoneStatus } from '../components/common/StatusBadge';

export const EmergencyControlPage: React.FC = () => {
  const {
    selectedVenueType,
    venueDetail,
    activeSnapshot,
    configDraft,
    simulationBusy,
    createAndSelectSimulation,
    startActiveSimulation,
    setRoute,
  } = useSimulation();

  const [armed, setArmed] = useState(false);

  const zones = activeSnapshot?.zones ?? venueDetail?.zones ?? [];
  const pathways = activeSnapshot?.pathways ?? venueDetail?.pathways ?? [];

  const exitZones = useMemo(
    () => zones.filter((z) => z.zone_type === 'EXIT' || z.zone_type === 'EMERGENCY_EXIT'),
    [zones],
  );

  const blockedPathways = useMemo(() => pathways.filter((p) => p.blocked), [pathways]);

  const handleLaunchEvacuation = async () => {
    const ok = await createAndSelectSimulation({
      ...configDraft,
      venue_template: selectedVenueType,
      scenario: 'EMERGENCY_EVACUATION',
    });
    setArmed(false);
    if (ok) {
      await startActiveSimulation();
      setRoute('simulation-studio');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <ErrorBanner
        title="Baseline Dijkstra Evacuation (Phase 2/3)"
        message="Emergency evacuation currently routes visitors to the nearest open exit via Phase 1 Dijkstra. Adaptive congestion-aware evacuation optimization is scheduled for Phase 5."
        tone="warning"
      />

      <div className="grid-2">
        <Panel
          title="Emergency Evacuation Activation"
          subtitle={`Target venue: ${selectedVenueType}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              Creates and starts a new <span className="mono">EMERGENCY_EVACUATION</span>{' '}
              simulation session with elevated visitor priority and evacuation movement speeds
              toward open exit zones. Requires explicit arming to prevent accidental activation.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={armed}
                  onChange={(e) => setArmed(e.target.checked)}
                />
                <span>Arm Emergency Evacuation Control</span>
              </label>

              <button
                type="button"
                className="btn btn-danger"
                disabled={!armed || simulationBusy}
                onClick={() => void handleLaunchEvacuation()}
              >
                <AlertOctagon size={15} />
                Launch Emergency Evacuation
              </button>
            </div>
          </div>
        </Panel>

        <Panel
          title="Blocked Pathways"
          subtitle={`${blockedPathways.length} currently blocked`}
        >
          {blockedPathways.length === 0 ? (
            <div style={{ color: 'var(--text-secondary)' }}>
              No pathways are currently marked blocked in the active state. Use Venue Explorer or
              Simulation Studio (<span className="mono">BLOCKED_PATHWAY</span>) to configure a
              corridor closure.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {blockedPathways.map((p) => (
                <div
                  key={`${p.from}-${p.to}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '6px 10px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 4,
                  }}
                >
                  <span className="mono">
                    Zone #{p.from} → Zone #{p.to}
                  </span>
                  <StatusBadge label="BLOCKED" tone="red" />
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel
        title="Available Emergency & Exit Gates"
        subtitle={`${exitZones.length} egress points in ${selectedVenueType}`}
        actions={<ShieldAlert size={16} color="#ff7b72" />}
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Exit ID</th>
                <th>Name</th>
                <th>Type</th>
                <th>Capacity</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {exitZones.map((z) => {
                const status = 'status' in z ? z.status : 'OPEN';
                return (
                  <tr key={z.id}>
                    <td className="mono">#{z.id}</td>
                    <td>{z.name}</td>
                    <td className="mono">{z.zone_type}</td>
                    <td className="mono">{z.capacity}</td>
                    <td>
                      <StatusBadge label={status} tone={toneForZoneStatus(status)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};
