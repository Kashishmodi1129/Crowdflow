import React from 'react';
import { Play, RefreshCw } from 'lucide-react';
import { API_BASE_URL } from '../../config/env';
import { useSimulation } from '../../state/SimulationContext';
import type { AppRoute } from '../../types/api';
import { StatusBadge, toneForSimulationStatus } from '../common/StatusBadge';

const ROUTE_TITLES: Record<AppRoute, string> = {
  overview: 'Overview',
  venues: 'Venues',
  simulation: 'Simulation',
  analysis: 'Analysis',
  evacuation: 'Evacuation',
};

export const TopHeader: React.FC = () => {
  const {
    route,
    setRoute,
    activeSnapshot,
    activeSession,
    refreshBackendState,
  } = useSimulation();

  const simId = activeSnapshot?.simulation_id ?? activeSession?.simulation_id;
  const simStatus = activeSnapshot?.simulation_status ?? activeSession?.simulation_status;

  return (
    <header className="top-header">
      <div className="header-left">
        <h1 className="header-title">{ROUTE_TITLES[route]}</h1>
        <div className="header-meta">
          <span className="mono">{API_BASE_URL}</span>
          {simId ? (
            <>
              <span>·</span>
              <span className="mono">{simId}</span>
              <StatusBadge
                label={`${simStatus} · t=${(activeSnapshot?.simulation_time ?? 0).toFixed(0)}s`}
                tone={toneForSimulationStatus(simStatus)}
              />
            </>
          ) : null}
        </div>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => void refreshBackendState()}
          title="Sync backend health and venue templates"
        >
          <RefreshCw size={12} />
          Sync
        </button>
        {route !== 'simulation' ? (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => setRoute('simulation')}
          >
            <Play size={12} />
            Open Simulation
          </button>
        ) : null}
      </div>
    </header>
  );
};
