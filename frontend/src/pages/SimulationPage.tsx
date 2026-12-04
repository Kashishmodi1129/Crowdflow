import React, { useMemo, useState } from 'react';
import { Play, Sliders, X } from 'lucide-react';
import { useSimulation } from '../state/SimulationContext';
import { CrowdViewport } from '../components/simulation/CrowdViewport';
import { PlaybackControls } from '../components/simulation/PlaybackControls';
import { SimulationConfigForm } from '../components/simulation/SimulationConfigForm';
import { StatusBadge, toneForSimulationStatus } from '../components/common/StatusBadge';
import type { ScenarioName, VenueTemplateName } from '../types/api';

const SCENARIO_OPTIONS: Array<{ value: ScenarioName; label: string }> = [
  { value: 'NORMAL_CROWD', label: 'Normal Crowd' },
  { value: 'PEAK_HOUR_RUSH', label: 'Peak Hour Rush' },
  { value: 'QUEUE_OVERLOAD', label: 'Queue Overload' },
  { value: 'STALL_CLOSURE', label: 'Stall Closure' },
  { value: 'SUDDEN_CROWD_SURGE', label: 'Sudden Crowd Surge' },
  { value: 'BLOCKED_PATHWAY', label: 'Blocked Pathway' },
  { value: 'EMERGENCY_EVACUATION', label: 'Emergency Evacuation' },
  { value: 'CUSTOM', label: 'Custom' },
];

export const SimulationPage: React.FC = () => {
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
    launchZoneTargetedSimulation,
    startActiveSimulation,
    pauseActiveSimulation,
    resumeActiveSimulation,
    stepActiveSimulation,
    resetActiveSimulation,
    deleteActiveSimulation,
  } = useSimulation();

  const [showSettings, setShowSettings] = useState(false);
  const [clickedZoneId, setClickedZoneId] = useState<number | null>(null);
  const [stallPop, setStallPop] = useState<number>(180);
  const [stallArrival, setStallArrival] = useState<number>(140);

  const liveZones = activeSnapshot?.zones ?? [];
  const clickedZone = useMemo(() => {
    const id = clickedZoneId ?? configDraft.selected_zone_id;
    if (id === null || id === undefined) return null;
    const fromSnap = liveZones.find((z) => z.id === id);
    if (fromSnap) return fromSnap;
    return venueDetail?.zones.find((z) => z.id === id) ?? null;
  }, [clickedZoneId, configDraft.selected_zone_id, liveZones, venueDetail]);

  const handleRunSetup = async () => {
    const ok = await createAndSelectSimulation(configDraft);
    if (ok) {
      await startActiveSimulation();
    }
  };

  const activeAlertsCount = useMemo(
    () =>
      (activeSnapshot?.intelligence?.congestion_events ?? []).filter(
        (e) => e.resolution_status === 'ACTIVE',
      ).length,
    [activeSnapshot],
  );

  const blockedCorridorsCount = useMemo(() => {
    if (!activeSnapshot) return 0;
    const seen = new Set<string>();
    for (const p of activeSnapshot.pathways) {
      if (p.blocked) {
        seen.add(`${Math.min(p.from, p.to)}-${Math.max(p.from, p.to)}`);
      }
    }
    return seen.size;
  }, [activeSnapshot]);

  const effectiveSpeed = activeSession?.simulation_speed ?? configDraft.simulation_speed;

  return (
    <div className="sim-page">
      {/* Compact top control bar */}
      <div className="sim-topbar">
        <div className="sim-selectors">
          <div className="sim-select-group">
            <label className="sim-select-label" htmlFor="sim-venue-select">
              Venue
            </label>
            <select
              id="sim-venue-select"
              className="form-control"
              style={{ width: 'auto', minWidth: 185 }}
              value={configDraft.venue_template}
              onChange={(e) => void selectVenue(e.target.value as VenueTemplateName)}
            >
              {venues.length > 0 ? (
                venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))
              ) : (
                <option value={configDraft.venue_template}>{configDraft.venue_template}</option>
              )}
            </select>
          </div>

          <div className="sim-select-group">
            <label className="sim-select-label" htmlFor="sim-scenario-select">
              Scenario
            </label>
            <select
              id="sim-scenario-select"
              className="form-control"
              style={{ width: 'auto', minWidth: 165 }}
              value={configDraft.scenario}
              onChange={(e) =>
                setConfigDraft({ ...configDraft, scenario: e.target.value as ScenarioName })
              }
            >
              {SCENARIO_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={simulationBusy}
            onClick={() => void handleRunSetup()}
          >
            <Play size={13} />
            {activeSession ? 'New Run' : 'Create & Run'}
          </button>

          <button
            type="button"
            className={`btn ${showSettings ? 'btn-active' : ''}`}
            onClick={() => setShowSettings((prev) => !prev)}
          >
            <Sliders size={13} />
            Settings
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {activeSnapshot ? (
            <StatusBadge
              label={`${activeSnapshot.simulation_status} · ${activeSnapshot.venue_template}`}
              tone={toneForSimulationStatus(activeSnapshot.simulation_status)}
            />
          ) : (
            <StatusBadge label="READY TO SIMULATE" tone="neutral" />
          )}
        </div>
      </div>

      {/* Main viewport + optional collapsible settings + compact metrics rail */}
      <div className={`sim-body-grid ${showSettings ? 'has-settings' : ''}`}>
        {showSettings ? (
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Parameters</h2>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowSettings(false)}
                title="Close parameters"
              >
                <X size={12} />
              </button>
            </div>
            <div className="panel-body">
              <SimulationConfigForm
                venues={venues}
                venueDetail={venueDetail}
                draft={configDraft}
                busy={simulationBusy}
                onSelectVenue={(v) => void selectVenue(v)}
                onChangeDraft={setConfigDraft}
                onSubmit={(payload) => void createAndSelectSimulation(payload)}
              />
            </div>
          </div>
        ) : null}

        {/* Large Central Simulation Viewport + Playback Controls directly below */}
        <div className="sim-viewport-stage">
          <CrowdViewport
            mode={visualizationMode}
            topology={venueDetail}
            snapshot={activeSnapshot}
            onChangeMode={setVisualizationMode}
            onSelectZone={(zoneId) => {
              setClickedZoneId(zoneId);
              setConfigDraft((prev) => ({ ...prev, selected_zone_id: zoneId }));
            }}
          />

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
            <PlaybackControls
              status={activeSnapshot?.simulation_status ?? null}
              busy={simulationBusy}
              autoStepping={autoStepping}
              speed={effectiveSpeed}
              simulationTime={activeSnapshot?.simulation_time ?? 0}
              durationSeconds={configDraft.duration_seconds}
              elapsedTicks={activeSnapshot?.elapsed_ticks ?? 0}
              onStart={() => void startActiveSimulation()}
              onPause={() => void pauseActiveSimulation()}
              onResume={() => void resumeActiveSimulation()}
              onStep={(ticks) => void stepActiveSimulation(ticks)}
              onReset={() => void resetActiveSimulation()}
              onDelete={() => void deleteActiveSimulation()}
              onToggleAutoStep={() => setAutoStepping(!autoStepping)}
              onChangeSpeed={setPlaybackSpeed}
            />
          </div>
        </div>

        {/* Small Live Metrics & Clicked-Stall Targeting Rail */}
        <aside className="sim-metrics-rail" aria-label="Live simulation metrics">
          <div className="context-label" style={{ marginBottom: 2 }}>
            Live Metrics
          </div>
          <div className="rail-row">
            <span className="rail-label">Active / Total</span>
            <span className="rail-value">
              {activeSnapshot ? `${activeSnapshot.metrics.active_agents} / ${activeSnapshot.metrics.total_agents}` : '—'}
            </span>
          </div>
          <div className="rail-row">
            <span className="rail-label">Spawned / Exited</span>
            <span className="rail-value">
              {activeSnapshot
                ? `${activeSnapshot.metrics.spawned_agents} / ${activeSnapshot.metrics.completed_agents}`
                : '—'}
            </span>
          </div>
          <div className="rail-row">
            <span className="rail-label">Waiting / Queued</span>
            <span className="rail-value">
              {activeSnapshot ? activeSnapshot.metrics.total_waiting : '—'}
            </span>
          </div>
          <div className="rail-row">
            <span className="rail-label">Avg Wait</span>
            <span className="rail-value">
              {activeSnapshot ? `${activeSnapshot.metrics.average_wait_time.toFixed(1)}s` : '—'}
            </span>
          </div>
          <div className="rail-row">
            <span className="rail-label">Peak Density</span>
            <span className="rail-value">
              {activeSnapshot
                ? `${(activeSnapshot.metrics.maximum_zone_occupancy_ratio * 100).toFixed(1)}%`
                : '—'}
            </span>
          </div>
          <div className="rail-row">
            <span className="rail-label">Throughput</span>
            <span className="rail-value">
              {activeSnapshot ? `${activeSnapshot.metrics.throughput.toFixed(1)}/min` : '—'}
            </span>
          </div>
          <div className="rail-row">
            <span className="rail-label">Alerts / Blocked</span>
            <span className="rail-value">
              {activeSnapshot ? `${activeAlertsCount} / ${blockedCorridorsCount}` : '—'}
            </span>
          </div>

          {clickedZone ? (
            <div
              style={{
                marginTop: 6,
                padding: 9,
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600, fontSize: 12 }}>{clickedZone.name}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '2px 5px' }}
                  onClick={() => setClickedZoneId(null)}
                >
                  <X size={11} />
                </button>
              </div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                {'occupancy' in clickedZone
                  ? `occ ${clickedZone.occupancy}/${clickedZone.capacity} · q ${clickedZone.queue_length}`
                  : `cap ${clickedZone.capacity} · ${clickedZone.zone_type}`}
              </div>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label" htmlFor="quick-pop">
                    Pop
                  </label>
                  <input
                    id="quick-pop"
                    type="number"
                    min={10}
                    max={5000}
                    className="form-control mono"
                    value={stallPop}
                    onChange={(e) => setStallPop(Number(e.target.value))}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="quick-arr">
                    Arr/min
                  </label>
                  <input
                    id="quick-arr"
                    type="number"
                    min={5}
                    max={5000}
                    className="form-control mono"
                    value={stallArrival}
                    onChange={(e) => setStallArrival(Number(e.target.value))}
                  />
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={simulationBusy}
                onClick={() =>
                  void launchZoneTargetedSimulation(
                    configDraft.venue_template,
                    clickedZone.id,
                    stallPop,
                    stallArrival,
                  )
                }
              >
                <Play size={12} />
                Target {clickedZone.name}
              </button>
            </div>
          ) : (
            <div className="form-hint" style={{ marginTop: 4 }}>
              Click any stall or zone inside the viewport to target visitor flow directly.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
