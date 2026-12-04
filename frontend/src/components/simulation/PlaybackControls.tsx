import React from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Trash2,
} from 'lucide-react';
import type { SimulationStatus } from '../../types/api';

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10];

export const PlaybackControls: React.FC<{
  status: SimulationStatus | null;
  busy: boolean;
  autoStepping: boolean;
  speed: number;
  simulationTime: number;
  durationSeconds: number;
  elapsedTicks: number;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStep: (ticks: number) => void;
  onReset: () => void;
  onDelete: () => void;
  onToggleAutoStep: () => void;
  onChangeSpeed: (speed: number) => void;
}> = ({
  status,
  busy,
  autoStepping,
  speed,
  simulationTime,
  durationSeconds,
  elapsedTicks,
  onStart,
  onPause,
  onResume,
  onStep,
  onReset,
  onDelete,
  onToggleAutoStep,
  onChangeSpeed,
}) => {
  const hasSession = status !== null;
  const pct = durationSeconds > 0 ? Math.min(100, (simulationTime / durationSeconds) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          {status === 'CREATED' ? (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={onStart}>
              <Play size={13} />
              Start
            </button>
          ) : null}

          {status === 'RUNNING' ? (
            <>
              <button
                type="button"
                className={`btn ${autoStepping ? 'btn-active' : 'btn-primary'}`}
                disabled={busy}
                onClick={onToggleAutoStep}
              >
                <Play size={13} />
                {autoStepping ? 'Playing' : 'Play'}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={onPause}>
                <Pause size={13} />
                Pause
              </button>
            </>
          ) : null}

          {status === 'PAUSED' ? (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={onResume}>
              <Play size={13} />
              Resume
            </button>
          ) : null}

          <button
            type="button"
            className="btn"
            disabled={!hasSession || busy || status === 'PAUSED' || status === 'COMPLETED'}
            onClick={() => onStep(1)}
          >
            <StepForward size={13} />
            Step +1
          </button>

          <button
            type="button"
            className="btn"
            disabled={!hasSession || busy || status === 'PAUSED' || status === 'COMPLETED'}
            onClick={() => onStep(10)}
          >
            <StepForward size={13} />
            Step +10
          </button>

          <button type="button" className="btn" disabled={!hasSession || busy} onClick={onReset}>
            <RotateCcw size={13} />
            Reset
          </button>

          {hasSession ? (
            <button type="button" className="btn btn-danger" disabled={busy} onClick={onDelete}>
              <Trash2 size={13} />
              Clear
            </button>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="sim-select-label">Speed</span>
          <div className="segmented" role="group" aria-label="Simulation speed">
            {SPEED_OPTIONS.map((sp) => (
              <button
                key={sp}
                type="button"
                className={`segmented-btn ${Math.abs(speed - sp) < 0.05 ? 'active' : ''}`}
                onClick={() => onChangeSpeed(sp)}
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div className="progress-track" style={{ flex: 1 }}>
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', minWidth: 165, textAlign: 'right' }}>
          t = {simulationTime.toFixed(1)}s / {durationSeconds.toFixed(0)}s · {elapsedTicks} ticks
        </span>
      </div>
    </div>
  );
};
