import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  FileText,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  StepForward,
} from 'lucide-react';
import { useSimulation } from '../state/SimulationContext';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { MetricCard } from '../components/common/MetricCard';
import { Panel } from '../components/common/Panel';
import { StatusBadge, toneForZoneStatus } from '../components/common/StatusBadge';
import type { EmergencyTypeName } from '../types/api';

const EMERGENCY_TYPES: Array<{ value: EmergencyTypeName; label: string }> = [
  { value: 'FIRE_HAZARD', label: 'Fire / Hazardous Zone Event' },
  { value: 'CROWD_SURGE', label: 'Sudden Crowd Surge' },
  { value: 'CRITICAL_OVERCROWDING', label: 'Critical Overcrowding' },
  { value: 'BLOCKED_PRIMARY_EXIT', label: 'Blocked Primary Exit' },
  { value: 'MULTIPLE_BLOCKED_PATHWAYS', label: 'Multiple Blocked Pathways' },
  { value: 'CUSTOM', label: 'Custom Venue Emergency Trigger' },
];

export const EmergencyControlPage: React.FC = () => {
  const {
    selectedVenueType,
    venueDetail,
    activeSnapshot,
    configDraft,
    simulationBusy,
    evacuationReport,
    createAndSelectSimulation,
    triggerEmergency,
    beginEvacuation,
    pauseEmergency,
    resumeEmergency,
    resetEmergency,
    stepActiveSimulation,
    fetchEvacuationReport,
    setRoute,
  } = useSimulation();

  const [armed, setArmed] = useState(false);
  const [emergencyType, setEmergencyType] = useState<EmergencyTypeName>('FIRE_HAZARD');
  const [affectedZoneId, setAffectedZoneId] = useState<string>('');
  const [showReport, setShowReport] = useState(true);

  const zones = activeSnapshot?.zones ?? venueDetail?.zones ?? [];
  const pathways = activeSnapshot?.pathways ?? venueDetail?.pathways ?? [];
  const intel = activeSnapshot?.intelligence;
  const emergencyState = intel?.emergency;

  const exitZones = useMemo(
    () => zones.filter((z) => z.zone_type === 'EXIT' || z.zone_type === 'EMERGENCY_EXIT'),
    [zones],
  );
  const blockedPathways = useMemo(() => pathways.filter((p) => p.blocked), [pathways]);

  const parsedAffectedZone = affectedZoneId === '' ? null : Number(affectedZoneId);

  const handleTrigger = async (beginNow: boolean) => {
    if (!activeSnapshot) {
      const ok = await createAndSelectSimulation({
        ...configDraft,
        venue_template: selectedVenueType,
        scenario: 'EMERGENCY_EVACUATION',
        total_population: Math.max(40, configDraft.total_population),
      });
      setArmed(false);
      if (ok) {
        await triggerEmergency({
          emergency_type: emergencyType,
          affected_zone_id: parsedAffectedZone,
          begin_immediately: beginNow,
        });
      }
      return;
    }

    setArmed(false);
    await triggerEmergency({
      emergency_type: emergencyType,
      affected_zone_id: parsedAffectedZone,
      begin_immediately: beginNow,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <ErrorBanner
        title="Decision-Support Evacuation Simulation (Model Estimates Only)"
        message={
          evacuationReport?.disclaimer ??
          'Crowdflow evacuation routing balances distance, corridor congestion, capacity, and hazards in the discrete C++ engine. It is a decision-support simulation model and does not guarantee real-world life safety.'
        }
        tone="warning"
      />

      <div className="kpi-grid">
        <MetricCard
          label="Emergency Status"
          value={
            emergencyState?.active
              ? emergencyState.paused
                ? 'PAUSED EVAC'
                : 'EVACUATING'
              : emergencyState?.triggered
                ? 'ARMED / TRIGGERED'
                : 'STANDBY'
          }
          detail={emergencyState?.emergency_type ?? 'NONE'}
        />
        <MetricCard
          label="Evacuated / Total"
          value={
            evacuationReport
              ? `${evacuationReport.evacuated_agents} / ${evacuationReport.total_agents}`
              : activeSnapshot
                ? `${activeSnapshot.metrics.completed_agents} / ${activeSnapshot.metrics.spawned_agents}`
                : '—'
          }
          detail={
            evacuationReport
              ? `${evacuationReport.completion_pct.toFixed(1)}% completion`
              : 'Requires active session'
          }
        />
        <MetricCard
          label="Stranded Agents"
          value={emergencyState ? emergencyState.stranded_agents : '—'}
          detail={
            emergencyState && emergencyState.stranded_agents > 0
              ? `IDs: ${emergencyState.stranded_agent_ids.slice(0, 6).join(', ')}`
              : 'No unreachable zones reported'
          }
        />
        <MetricCard
          label="Avg Evacuation Time"
          value={
            evacuationReport?.average_evacuation_time_s !== null &&
            evacuationReport?.average_evacuation_time_s !== undefined
              ? `${evacuationReport.average_evacuation_time_s.toFixed(1)}s`
              : 'Unavailable'
          }
          detail={
            evacuationReport?.max_evacuation_time_s !== null &&
            evacuationReport?.max_evacuation_time_s !== undefined
              ? `Max: ${evacuationReport.max_evacuation_time_s.toFixed(1)}s`
              : 'Pending first completed egress'
          }
        />
      </div>

      {emergencyState && emergencyState.stranded_agents > 0 ? (
        <ErrorBanner
          title="CRITICAL: Stranded / Unreachable Agents Detected"
          message={`${emergencyState.stranded_agents} active agent(s) currently have zero safe feasible egress paths due to blocked corridors or hazardous zones. Open alternative corridors or unblock exits immediately.`}
          tone="error"
        />
      ) : null}

      <div className="grid-2">
        <Panel
          title="Emergency Incident & Evacuation Controls"
          subtitle={`Venue: ${activeSnapshot?.venue_template ?? selectedVenueType}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="emg-type">
                  Emergency Type
                </label>
                <select
                  id="emg-type"
                  className="form-control"
                  value={emergencyType}
                  onChange={(e) => setEmergencyType(e.target.value as EmergencyTypeName)}
                >
                  {EMERGENCY_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="emg-zone">
                  Affected Zone (Optional)
                </label>
                <select
                  id="emg-zone"
                  className="form-control"
                  value={affectedZoneId}
                  onChange={(e) => setAffectedZoneId(e.target.value)}
                >
                  <option value="">Auto / Venue-Wide</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      #{z.id} {z.name} ({z.zone_type})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={armed}
                onChange={(e) => setArmed(e.target.checked)}
              />
              <span>Confirm: Arm Emergency Trigger (avoid accidental mass evacuation)</span>
            </label>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-danger"
                disabled={!armed || simulationBusy}
                onClick={() => void handleTrigger(false)}
              >
                <AlertOctagon size={14} />
                Trigger Emergency
              </button>

              <button
                type="button"
                className="btn btn-primary"
                disabled={!activeSnapshot || simulationBusy || emergencyState?.active}
                onClick={() => void beginEvacuation()}
              >
                <Play size={14} />
                Begin Evacuation
              </button>

              {activeSnapshot?.simulation_status === 'RUNNING' ? (
                <button
                  type="button"
                  className="btn"
                  disabled={simulationBusy}
                  onClick={() => void pauseEmergency()}
                >
                  <Pause size={14} />
                  Pause Evacuation
                </button>
              ) : null}

              {activeSnapshot?.simulation_status === 'PAUSED' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={simulationBusy}
                  onClick={() => void resumeEmergency()}
                >
                  <Play size={14} />
                  Resume Evacuation
                </button>
              ) : null}

              {activeSnapshot && activeSnapshot.simulation_status !== 'PAUSED' ? (
                <button
                  type="button"
                  className="btn"
                  disabled={simulationBusy}
                  onClick={() =>
                    void stepActiveSimulation(15).then(() => fetchEvacuationReport())
                  }
                >
                  <StepForward size={14} />
                  Step Evacuation +15
                </button>
              ) : null}

              <button
                type="button"
                className="btn"
                disabled={!activeSnapshot || simulationBusy}
                onClick={() => void resetEmergency()}
              >
                <RotateCcw size={14} />
                Reset Emergency
              </button>

              <button
                type="button"
                className="btn"
                disabled={!activeSnapshot || simulationBusy}
                onClick={() => {
                  setShowReport(true);
                  void fetchEvacuationReport();
                }}
              >
                <FileText size={14} />
                View Evacuation Report
              </button>

              {activeSnapshot ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setRoute('simulation-studio')}
                >
                  Open Live Viewport
                </button>
              ) : null}
            </div>
          </div>
        </Panel>

        <Panel
          title="Multi-Exit Allocation & Egress Readiness"
          subtitle={`${exitZones.length} exit gates in ${selectedVenueType}`}
          actions={<ShieldAlert size={16} color="#ff7b72" />}
        >
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Exit</th>
                  <th>Assigned</th>
                  <th>Evacuated</th>
                  <th>Utilization</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {evacuationReport
                  ? evacuationReport.exit_distribution.map((ex) => (
                      <tr key={ex.exit_id}>
                        <td>
                          <span className="mono">#{ex.exit_id}</span> {ex.exit_name}
                        </td>
                        <td className="mono">{ex.assigned_agents}</td>
                        <td className="mono">{ex.evacuated_agents}</td>
                        <td className="mono">
                          {ex.utilization_pct.toFixed(1)}% (cap {ex.capacity})
                        </td>
                        <td>
                          <StatusBadge
                            label={ex.blocked ? 'BLOCKED' : ex.reachable ? 'OPEN' : 'UNREACHABLE'}
                            tone={ex.blocked ? 'red' : ex.reachable ? 'green' : 'amber'}
                          />
                        </td>
                      </tr>
                    ))
                  : exitZones.map((z) => (
                      <tr key={z.id}>
                        <td>
                          <span className="mono">#{z.id}</span> {z.name}
                        </td>
                        <td className="mono">—</td>
                        <td className="mono">—</td>
                        <td className="mono">cap {z.capacity}</td>
                        <td>
                          {'status' in z ? (
                            <StatusBadge label={z.status} tone={toneForZoneStatus(z.status)} />
                          ) : (
                            <StatusBadge label="READY" tone="green" />
                          )}
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {showReport && evacuationReport ? (
        <Panel
          title="Structured Evacuation Report"
          subtitle={`${evacuationReport.simulation_id} · Route Changes: ${evacuationReport.route_changes_count} · Blocked Corridors: ${blockedPathways.length}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              <strong>Model Assumptions:</strong> {evacuationReport.assumptions}
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Zone Clearance</th>
                    <th>Remaining Agents</th>
                    <th>Cleared Status</th>
                    <th>Clear Time</th>
                  </tr>
                </thead>
                <tbody>
                  {evacuationReport.zone_clearance_times.map((zc) => (
                    <tr key={zc.zone_id}>
                      <td>
                        <span className="mono">#{zc.zone_id}</span> {zc.zone_name}
                      </td>
                      <td className="mono">{zc.remaining_agents}</td>
                      <td>
                        <StatusBadge
                          label={zc.cleared ? 'CLEARED' : 'OCCUPIED'}
                          tone={zc.cleared ? 'green' : 'amber'}
                        />
                      </td>
                      <td className="mono">
                        {zc.clear_time_s !== null ? `${zc.clear_time_s.toFixed(1)}s` : 'Pending / Unavailable'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>
      ) : !activeSnapshot ? (
        <Panel title="Evacuation Report">
          <EmptyState
            title="No emergency session active"
            description="Arm and click Trigger Emergency above (or create a simulation in Simulation Studio) to inspect exit-wise evacuation metrics."
          />
        </Panel>
      ) : null}
    </div>
  );
};
