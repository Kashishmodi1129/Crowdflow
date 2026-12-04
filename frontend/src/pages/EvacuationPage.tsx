import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  FileText,
  Pause,
  Play,
  RotateCcw,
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
  { value: 'FIRE_HAZARD', label: 'Fire Hazard' },
  { value: 'CROWD_SURGE', label: 'Crowd Surge' },
  { value: 'CRITICAL_OVERCROWDING', label: 'Critical Overcrowding' },
  { value: 'BLOCKED_PRIMARY_EXIT', label: 'Blocked Primary Exit' },
  { value: 'MULTIPLE_BLOCKED_PATHWAYS', label: 'Multiple Blocked Pathways' },
  { value: 'CUSTOM', label: 'Custom Emergency' },
];

export const EvacuationPage: React.FC = () => {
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

  const zones = activeSnapshot?.zones ?? venueDetail?.zones ?? [];
  const pathways = activeSnapshot?.pathways ?? venueDetail?.pathways ?? [];
  const intel = activeSnapshot?.intelligence;
  const emergencyState = intel?.emergency;

  const zoneLookup = useMemo(() => {
    const m = new Map<number, string>();
    for (const z of zones) m.set(z.id, z.name);
    return m;
  }, [zones]);

  const exitZones = useMemo(
    () => zones.filter((z) => z.zone_type === 'EXIT' || z.zone_type === 'EMERGENCY_EXIT'),
    [zones],
  );

  const blockedCorridors = useMemo(() => {
    const seen = new Set<string>();
    const out: typeof pathways = [];
    for (const p of pathways) {
      if (!p.blocked) continue;
      const key = `${Math.min(p.from, p.to)}-${Math.max(p.from, p.to)}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(p);
      }
    }
    return out;
  }, [pathways]);

  const parsedAffectedZone = affectedZoneId === '' ? null : Number(affectedZoneId);

  const handleTrigger = async (beginNow: boolean) => {
    if (!activeSnapshot) {
      const ok = await createAndSelectSimulation({
        ...configDraft,
        venue_template: selectedVenueType,
        scenario: 'EMERGENCY_EVACUATION',
        total_population: Math.max(60, configDraft.total_population),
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

  const evacPct = evacuationReport?.completion_pct ?? 0;
  const evacuatedCount = evacuationReport?.evacuated_agents ?? activeSnapshot?.metrics.completed_agents ?? 0;
  const totalAgents = evacuationReport?.total_agents ?? activeSnapshot?.metrics.spawned_agents ?? 0;
  const strandedCount = emergencyState?.stranded_agents ?? 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {emergencyState && emergencyState.stranded_agents > 0 ? (
        <ErrorBanner
          title="Stranded Agents Detected"
          message={`${emergencyState.stranded_agents} agent(s) have no reachable open exit due to blocked corridors or hazardous zones.`}
          tone="error"
        />
      ) : null}

      <div className="kpi-grid">
        <MetricCard
          label="Status"
          value={
            emergencyState?.active
              ? emergencyState.paused
                ? 'PAUSED'
                : 'EVACUATING'
              : emergencyState?.triggered
                ? 'TRIGGERED'
                : 'STANDBY'
          }
          detail={emergencyState?.emergency_type ?? 'Ready'}
        />
        <MetricCard
          label="Evacuated"
          value={activeSnapshot ? `${evacuatedCount} / ${totalAgents}` : '—'}
          detail={`${evacPct.toFixed(1)}% complete`}
        />
        <MetricCard
          label="Stranded"
          value={activeSnapshot ? strandedCount : '—'}
          detail={
            strandedCount > 0 && emergencyState
              ? `IDs: ${emergencyState.stranded_agent_ids.slice(0, 6).join(', ')}`
              : 'All reachable'
          }
        />
        <MetricCard
          label="Avg Clear Time"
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
              : 'Pending completion'
          }
        />
      </div>

      {/* Evacuation progress */}
      <Panel
        title="Emergency Controls & Progress"
        subtitle={`Venue: ${activeSnapshot?.venue_template ?? selectedVenueType}`}
        actions={
          activeSnapshot ? (
            <button type="button" className="btn btn-sm" onClick={() => setRoute('simulation')}>
              View Live Movement
            </button>
          ) : undefined
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.min(100, evacPct)}%` }} />
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="emg-type">Emergency Type</label>
              <select
                id="emg-type"
                className="form-control"
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value as EmergencyTypeName)}
              >
                {EMERGENCY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="emg-zone">Affected Zone (Optional)</label>
              <select
                id="emg-zone"
                className="form-control"
                value={affectedZoneId}
                onChange={(e) => setAffectedZoneId(e.target.value)}
              >
                <option value="">Venue-Wide / Auto</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>#{z.id} {z.name}</option>
                ))}
              </select>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
            <input type="checkbox" checked={armed} onChange={(e) => setArmed(e.target.checked)} />
            <span>Confirm emergency trigger</span>
          </label>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-danger"
              disabled={!armed || simulationBusy}
              onClick={() => void handleTrigger(false)}
            >
              <AlertOctagon size={13} />
              Trigger Emergency
            </button>

            <button
              type="button"
              className="btn btn-primary"
              disabled={!activeSnapshot || simulationBusy || emergencyState?.active}
              onClick={() => void beginEvacuation()}
            >
              <Play size={13} />
              Begin Evacuation
            </button>

            {activeSnapshot?.simulation_status === 'RUNNING' ? (
              <button type="button" className="btn" disabled={simulationBusy} onClick={() => void pauseEmergency()}>
                <Pause size={13} />
                Pause
              </button>
            ) : null}

            {activeSnapshot?.simulation_status === 'PAUSED' ? (
              <button type="button" className="btn btn-primary" disabled={simulationBusy} onClick={() => void resumeEmergency()}>
                <Play size={13} />
                Resume
              </button>
            ) : null}

            {activeSnapshot && activeSnapshot.simulation_status !== 'PAUSED' ? (
              <button
                type="button"
                className="btn"
                disabled={simulationBusy}
                onClick={() => void stepActiveSimulation(15).then(() => fetchEvacuationReport())}
              >
                <StepForward size={13} />
                Step +15
              </button>
            ) : null}

            <button type="button" className="btn" disabled={!activeSnapshot || simulationBusy} onClick={() => void resetEmergency()}>
              <RotateCcw size={13} />
              Reset
            </button>

            <button type="button" className="btn" disabled={!activeSnapshot || simulationBusy} onClick={() => void fetchEvacuationReport()}>
              <FileText size={13} />
              Refresh Report
            </button>
          </div>
        </div>
      </Panel>

      {/* Exit & Blocked Pathway Info */}
      <div className="grid-2">
        <Panel title="Exit Distribution" subtitle={`${exitZones.length} designated exits`}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Exit</th>
                  <th>Assigned</th>
                  <th>Evacuated</th>
                  <th>Util</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {evacuationReport
                  ? evacuationReport.exit_distribution.map((ex) => (
                      <tr key={ex.exit_id}>
                        <td>{ex.exit_name}</td>
                        <td className="mono">{ex.assigned_agents}</td>
                        <td className="mono">{ex.evacuated_agents}</td>
                        <td className="mono">{ex.utilization_pct.toFixed(1)}%</td>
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
                        <td>{z.name}</td>
                        <td className="mono">—</td>
                        <td className="mono">—</td>
                        <td className="mono">cap {z.capacity}</td>
                        <td>
                          {'status' in z ? (
                            <StatusBadge label={z.status} tone={toneForZoneStatus(z.status)} />
                          ) : (
                            <StatusBadge label="OPEN" tone="green" />
                          )}
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Blocked Pathways" subtitle={`${blockedCorridors.length} currently closed`}>
          {blockedCorridors.length === 0 ? (
            <EmptyState
              title="No blocked pathways"
              description="All directional pathways remain open or in emergency-egress mode."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Corridor</th>
                    <th>Distance</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {blockedCorridors.map((p) => (
                    <tr key={`${p.from}-${p.to}`}>
                      <td>
                        {zoneLookup.get(p.from) ?? `#${p.from}`} ↔ {zoneLookup.get(p.to) ?? `#${p.to}`}
                      </td>
                      <td className="mono">{p.distance.toFixed(1)}m</td>
                      <td>
                        <StatusBadge label="BLOCKED" tone="red" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {/* Final Report */}
      <Panel
        title="Final Evacuation Report"
        subtitle={
          evacuationReport
            ? `${evacuationReport.simulation_id} · Route changes: ${evacuationReport.route_changes_count}`
            : 'Decision-support simulation summary'
        }
      >
        {!evacuationReport ? (
          <EmptyState
            title="Report pending"
            description="Trigger and begin an emergency evacuation above to inspect exit allocation and zone clearance times."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {evacuationReport.disclaimer} <strong>Assumptions:</strong> {evacuationReport.assumptions}
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Zone</th>
                    <th>Remaining</th>
                    <th>Cleared</th>
                    <th>Clear Time</th>
                  </tr>
                </thead>
                <tbody>
                  {evacuationReport.zone_clearance_times.map((zc) => (
                    <tr key={zc.zone_id}>
                      <td>{zc.zone_name}</td>
                      <td className="mono">{zc.remaining_agents}</td>
                      <td>
                        <StatusBadge
                          label={zc.cleared ? 'CLEARED' : 'OCCUPIED'}
                          tone={zc.cleared ? 'green' : 'amber'}
                        />
                      </td>
                      <td className="mono">
                        {zc.clear_time_s !== null ? `${zc.clear_time_s.toFixed(1)}s` : 'Pending'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
};
