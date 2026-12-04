import React, { useMemo, useState } from 'react';
import type {
  CreateSimulationPayload,
  ScenarioName,
  VenueDetailResponse,
  VenueSummary,
  VenueTemplateName,
} from '../../types/api';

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
  busy: boolean;
  onSelectVenue: (venueType: VenueTemplateName) => void;
  onChangeDraft: (next: CreateSimulationPayload) => void;
  onSubmit: (payload: CreateSimulationPayload) => void;
}> = ({
  venues,
  venueDetail,
  draft,
  busy,
  onSelectVenue,
  onChangeDraft,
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
      setValidationError('Population must be 0 to 50,000.');
      return;
    }
    if (draft.arrival_rate < 0 || draft.arrival_rate > 5000) {
      setValidationError('Arrival rate must be 0 to 5000 /min.');
      return;
    }
    if (draft.service_rate < 0 || draft.service_rate > 5000) {
      setValidationError('Service rate must be 0 to 5000 /min.');
      return;
    }
    if (draft.duration_seconds <= 0 || draft.duration_seconds > 86400) {
      setValidationError('Duration must be 1 to 86400 s.');
      return;
    }
    if (draft.tick_interval_seconds <= 0 || draft.tick_interval_seconds > 60) {
      setValidationError('Tick interval must be > 0 and <= 60 s.');
      return;
    }
    if (!Number.isInteger(draft.random_seed) || draft.random_seed < 0) {
      setValidationError('Seed must be >= 0.');
      return;
    }
    if (draft.surge_end_time < draft.surge_start_time) {
      setValidationError('Surge end time must be >= start time.');
      return;
    }
    setValidationError(null);
    onSubmit(draft);
  };

  return (
    <form onSubmit={validateAndSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="form-grid">
        <div className="form-field full-width">
          <label className="form-label" htmlFor="cfg-venue">
            Venue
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
                  {v.name}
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
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-pop">
            Population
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
            Arrival (/min)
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
            Service (/min)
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
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-duration">
            Duration (s)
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
            Tick (s)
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
            Target / Selected Zone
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
            <option value="">Distributed across venue</option>
            {(venueDetail?.zones ?? []).map((z) => (
              <option key={z.id} value={z.id}>
                #{z.id} {z.name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field full-width">
          <label className="form-label" htmlFor="cfg-blocked">
            Blocked Pathway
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
            <option value="">None (scenario default)</option>
            {uniquePathwayPairs.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="cfg-surge-mult">
            Surge Mult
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

        <div className="form-field full-width">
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

      {validationError ? <div className="form-error">{validationError}</div> : null}

      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Creating…' : 'Create Session'}
      </button>
    </form>
  );
};
