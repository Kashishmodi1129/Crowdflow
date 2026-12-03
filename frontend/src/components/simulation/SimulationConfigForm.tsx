import React, { useMemo, useState } from 'react';
import { VISUALIZATION_MODES } from '../../renderers';
import type {
  CreateSimulationPayload,
  ScenarioName,
  VenueDetailResponse,
  VenueSummary,
  VenueTemplateName,
  VisualizationMode,
} from '../../types/api';
import { StatusBadge } from '../common/StatusBadge';

const SCENARIOS: Array<{ value: ScenarioName; label: string }> = [
  { value: 'NORMAL_CROWD', label: 'Normal Crowd' },
  { value: 'PEAK_HOUR_RUSH', label: 'Peak Hour Rush' },
  { value: 'QUEUE_OVERLOAD', label: 'Queue Overload' },
  { value: 'STALL_CLOSURE', label: 'Stall Closure & Redistribution' },
  { value: 'SUDDEN_CROWD_SURGE', label: 'Sudden Crowd Surge' },
  { value: 'BLOCKED_PATHWAY', label: 'Blocked Pathway' },
  { value: 'EMERGENCY_EVACUATION', label: 'Emergency Evacuation' },
  { value: 'CUSTOM', label: 'Custom Scenario' },
];

export const SimulationConfigForm: React.FC<{
  venues: VenueSummary[];
  venueDetail: VenueDetailResponse | null;
  draft: CreateSimulationPayload;
  visualizationMode: VisualizationMode;
  busy: boolean;
  onSelectVenue: (venueType: VenueTemplateName) => void;
  onChangeDraft: (next: CreateSimulationPayload) => void;
  onChangeVisualizationMode: (mode: VisualizationMode) => void;
  onSubmit: (payload: CreateSimulationPayload) => void;
}> = ({
  venues,
  venueDetail,
  draft,
  visualizationMode,
  busy,
  onSelectVenue,
  onChangeDraft,
  onChangeVisualizationMode,
  onSubmit,
}) => {
  const [validationError, setValidationError] = useState<string | null>(null);

  const uniquePathwayPairs = useMemo(() => {
    if (!venueDetail) return [];
    const seen = new Set<string>();
    const pairs: Array<{ key: string; from: number; to: number; label: string }> = [];
    const names = new Map(venueDetail.zones.map((z) => [z.id, z.name]));
    for (const p of venueDetail.pathways) {
      const a = Math.min(p.from, p.to);
      const b = Math.max(p.from, p.to);
      const key = `${a}-${b}`;
      if (!seen.has(key)) {
        seen.add(key);
        pairs.push({
          key,
          from: p.from,
          to: p.to,
          label: `#${p.from} ${names.get(p.from) ?? p.from} ↔ #${p.to} ${names.get(p.to) ?? p.to}`,
        });
      }
    }
    return pairs;
  }, [venueDetail]);

  const selectedPathwayValue =
    draft.blocked_pathway_from !== null && draft.blocked_pathway_to !== null
      ? `${Math.min(draft.blocked_pathway_from, draft.blocked_pathway_to)}-${Math.max(
          draft.blocked_pathway_from,
          draft.blocked_pathway_to,
        )}`
      : '';

  const validateAndSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isInteger(draft.total_population) || draft.total_population < 0 || draft.total_population > 50000) {
      setValidationError('Total population must be an integer between 0 and 50,000.');
      return;
    }
    if (draft.arrival_rate < 0 || draft.arrival_rate > 5000) {
      setValidationError('Arrival rate must be between 0 and 5000 agents/min.');
      return;
    }
    if (draft.service_rate < 0 || draft.service_rate > 5000) {
      setValidationError('Service rate must be between 0 and 5000 agents/min.');
      return;
    }
    if (draft.duration_seconds <= 0 || draft.duration_seconds > 86400) {
      setValidationError('Duration must be > 0 and <= 86400 seconds.');
      return;
    }
    if (draft.tick_interval_seconds <= 0 || draft.tick_interval_seconds > 60) {
      setValidationError('Tick interval must be > 0 and <= 60 seconds.');
      return;
    }
    if (!Number.isInteger(draft.random_seed) || draft.random_seed < 0) {
      setValidationError('Random seed must be a non-negative integer.');
      return;
    }
    if (draft.surge_end_time < draft.surge_start_time) {
      setValidationError('Surge end time must be greater than or equal to surge start time.');
      return;
    }
    if (draft.simulation_speed <= 0 || draft.simulation_speed > 100) {
      setValidationError('Simulation speed must be > 0 and <= 100.');
      return;
    }
    setValidationError(null);
    onSubmit(draft);
  };

  return (
    <form onSubmit={validateAndSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="form-grid">
        <div className="form-field full-width">
          <label className="form-label" htmlFor="cfg-venue">
            Venue Template
          </label>
          <select
            id="cfg-venue"
            className="form-control"
            value={draft.venue_template}
            onChange={(e) => onSelectVenue(e.target.value as VenueTemplateName)}
          >
            {venues.length > 0 ? (
              venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.id})
                </option>
              ))
            ) : (
              <option value={draft.venue_template}>{draft.venue_template}</option>
            )}
          </select>
        </div>

        <div className="form-field full-width">
          <label className="form-label" htmlFor="cfg-scenario">
            Scenario
          </label>
          <select
            id="cfg-scenario"
            className="form-control"
            value={draft.scenario}
            onChange={(e) =>
              onChangeDraft({ ...draft, scenario: e.target.value as ScenarioName })
            }
          >
            {SCENARIOS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label} ({s.value})
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-pop">
            Total Population
          </label>
          <input
            id="cfg-pop"
            type="number"
            min={0}
            max={50000}
            className="form-control mono"
            value={draft.total_population}
            onChange={(e) =>
              onChangeDraft({ ...draft, total_population: Number(e.target.value) })
            }
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-arrival">
            Arrival Rate (/min)
          </label>
          <input
            id="cfg-arrival"
            type="number"
            min={0}
            max={5000}
            step="any"
            className="form-control mono"
            value={draft.arrival_rate}
            onChange={(e) =>
              onChangeDraft({ ...draft, arrival_rate: Number(e.target.value) })
            }
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-service">
            Service Rate Override (/min)
          </label>
          <input
            id="cfg-service"
            type="number"
            min={0}
            max={5000}
            step="any"
            className="form-control mono"
            value={draft.service_rate}
            onChange={(e) =>
              onChangeDraft({ ...draft, service_rate: Number(e.target.value) })
            }
          />
          <span className="form-hint">0 = use template defaults</span>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-duration">
            Duration (seconds)
          </label>
          <input
            id="cfg-duration"
            type="number"
            min={1}
            max={86400}
            className="form-control mono"
            value={draft.duration_seconds}
            onChange={(e) =>
              onChangeDraft({ ...draft, duration_seconds: Number(e.target.value) })
            }
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-tick">
            Tick Interval (s)
          </label>
          <input
            id="cfg-tick"
            type="number"
            min={0.1}
            max={60}
            step="any"
            className="form-control mono"
            value={draft.tick_interval_seconds}
            onChange={(e) =>
              onChangeDraft({ ...draft, tick_interval_seconds: Number(e.target.value) })
            }
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-seed">
            Random Seed
          </label>
          <input
            id="cfg-seed"
            type="number"
            min={0}
            className="form-control mono"
            value={draft.random_seed}
            onChange={(e) =>
              onChangeDraft({ ...draft, random_seed: Number(e.target.value) })
            }
          />
        </div>

        <div className="form-field full-width">
          <label className="form-label" htmlFor="cfg-zone">
            Selected Zone (Stall Closure / Crowd Surge)
          </label>
          <select
            id="cfg-zone"
            className="form-control"
            value={draft.selected_zone_id ?? ''}
            onChange={(e) =>
              onChangeDraft({
                ...draft,
                selected_zone_id: e.target.value === '' ? null : Number(e.target.value),
              })
            }
          >
            <option value="">Default / Auto-select for scenario</option>
            {(venueDetail?.zones ?? []).map((z) => (
              <option key={z.id} value={z.id}>
                #{z.id} {z.name} ({z.zone_type})
              </option>
            ))}
          </select>
        </div>

        <div className="form-field full-width">
          <label className="form-label" htmlFor="cfg-blocked">
            Blocked Pathway (for BLOCKED_PATHWAY / CUSTOM)
          </label>
          <select
            id="cfg-blocked"
            className="form-control"
            value={selectedPathwayValue}
            onChange={(e) => {
              if (!e.target.value) {
                onChangeDraft({
                  ...draft,
                  blocked_pathway_from: null,
                  blocked_pathway_to: null,
                });
                return;
              }
              const match = uniquePathwayPairs.find((p) => p.key === e.target.value);
              if (match) {
                onChangeDraft({
                  ...draft,
                  blocked_pathway_from: match.from,
                  blocked_pathway_to: match.to,
                });
              }
            }}
          >
            <option value="">None (or scenario default)</option>
            {uniquePathwayPairs.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-surge-mult">
            Surge Multiplier
          </label>
          <input
            id="cfg-surge-mult"
            type="number"
            min={0.1}
            max={50}
            step="any"
            className="form-control mono"
            value={draft.surge_multiplier}
            onChange={(e) =>
              onChangeDraft({ ...draft, surge_multiplier: Number(e.target.value) })
            }
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-speed">
            Playback Speed (×)
          </label>
          <input
            id="cfg-speed"
            type="number"
            min={0.5}
            max={100}
            step="any"
            className="form-control mono"
            value={draft.simulation_speed}
            onChange={(e) =>
              onChangeDraft({ ...draft, simulation_speed: Number(e.target.value) })
            }
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-surge-start">
            Surge Start (s)
          </label>
          <input
            id="cfg-surge-start"
            type="number"
            min={0}
            className="form-control mono"
            value={draft.surge_start_time}
            onChange={(e) =>
              onChangeDraft({ ...draft, surge_start_time: Number(e.target.value) })
            }
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-surge-end">
            Surge End (s)
          </label>
          <input
            id="cfg-surge-end"
            type="number"
            min={0}
            className="form-control mono"
            value={draft.surge_end_time}
            onChange={(e) =>
              onChangeDraft({ ...draft, surge_end_time: Number(e.target.value) })
            }
          />
        </div>
      </div>

      {/* Phase 4 Visualization Mode Preference */}
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 6,
          }}
        >
          <span className="form-label">Visualization Mode Preference</span>
          <StatusBadge label="PHASE 4 PLANNED" tone="blue" />
        </div>
        <div className="viz-mode-grid">
          {VISUALIZATION_MODES.map((m) => {
            const selected = visualizationMode === m.mode;
            return (
              <button
                key={m.mode}
                type="button"
                className={`viz-mode-btn ${selected ? 'selected' : ''}`}
                onClick={() => onChangeVisualizationMode(m.mode)}
              >
                <span style={{ fontWeight: 600, fontSize: 12 }}>{m.label}</span>
                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  {m.targetPhase} renderer
                </span>
              </button>
            );
          })}
        </div>
        <div className="form-hint" style={{ marginTop: 4 }}>
          Preference is stored for Phase 4 renderer integration; live agent rendering is not yet active in Phase 3.
        </div>
      </div>

      {validationError ? <div className="form-error">{validationError}</div> : null}

      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Creating Session…' : 'Create Simulation Session'}
      </button>
    </form>
  );
};
