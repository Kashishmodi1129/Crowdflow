import React from 'react';
import {
  FileBarChart2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  StepForward,
  Trash2,
} from 'lucide-react';
import type { SimulationStatus } from '../../types/api';

export const PlaybackControls: React.FC<{
  status: SimulationStatus | null;
  busy: boolean;
  autoStepping: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStep: (ticks: number) => void;
  onReset: () => void;
  onRefreshState: () => void;
  onLoadResults: () => void;
  onDelete: () => void;
  onToggleAutoStep: () => void;
}> = ({
  status,
  busy,
  autoStepping,
  onStart,
  onPause,
  onResume,
  onStep,
  onReset,
  onRefreshState,
  onLoadResults,
  onDelete,
  onToggleAutoStep,
}) => {
  const hasSession = status !== null;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {status === 'CREATED' ? (
        <button type="button" className="btn btn-primary" disabled={busy} onClick={onStart}>
          <Play size={14} />
          Start
        </button>
      ) : null}

      {status === 'RUNNING' ? (
        <>
          <button
            type="button"
            className={`btn ${autoStepping ? 'btn-primary' : ''}`}
            disabled={busy}
            onClick={onToggleAutoStep}
          >
            <Play size={14} />
            {autoStepping ? 'Auto-Stepping (On)' : 'Auto-Step'}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={onPause}>
            <Pause size={14} />
            Pause
          </button>
        </>
      ) : null}

      {status === 'PAUSED' ? (
        <button type="button" className="btn btn-primary" disabled={busy} onClick={onResume}>
          <Play size={14} />
          Resume
        </button>
      ) : null}

      <button
        type="button"
        className="btn"
        disabled={!hasSession || busy || status === 'PAUSED' || status === 'COMPLETED'}
        onClick={() => onStep(1)}
      >
        <StepForward size={14} />
        Step +1
      </button>

      <button
        type="button"
        className="btn"
        disabled={!hasSession || busy || status === 'PAUSED' || status === 'COMPLETED'}
        onClick={() => onStep(10)}
      >
        <StepForward size={14} />
        Step +10
      </button>

      <button
        type="button"
        className="btn"
        disabled={!hasSession || busy || status === 'PAUSED' || status === 'COMPLETED'}
        onClick={() => onStep(30)}
      >
        <StepForward size={14} />
        Step +30
      </button>

      <button type="button" className="btn" disabled={!hasSession || busy} onClick={onReset}>
        <RotateCcw size={14} />
        Reset
      </button>

      <button type="button" className="btn" disabled={!hasSession || busy} onClick={onRefreshState}>
        <RefreshCw size={14} />
        Refresh State
      </button>

      <button type="button" className="btn" disabled={!hasSession || busy} onClick={onLoadResults}>
        <FileBarChart2 size={14} />
        Results
      </button>

      <button type="button" className="btn btn-danger" disabled={!hasSession || busy} onClick={onDelete}>
        <Trash2 size={14} />
        Delete Session
      </button>
    </div>
  );
};
