import React from 'react';
import { Play, RefreshCw } from 'lucide-react';
import { API_BASE_URL } from '../../config/env';
import { useSimulation } from '../../state/SimulationContext';
import type { AppRoute } from '../../types/api';
import { StatusBadge, toneForSimulationStatus } from '../common/StatusBadge';

const ROUTE_TITLES: Record<AppRoute, string> = {
  overview: 'Operational Overview',
  'venue-explorer': 'Interactive Venue Explorer',
  'simulation-studio': 'Simulation Studio',
  heatmaps: 'Density Heatmaps & Alerts',
  routing: 'Adaptive Routing & Pathways',
  'queue-management': 'Queue Management & Optimization',
  analytics: 'Analytics & Reports',
  'emergency-control': 'Emergency Evacuation Control',
};

export const TopHeader: React.FC = () => {
  const {
    route,
    setRoute,
    activeSnapshot,
    activeSession,
    refreshBackendState,
    visualizationMode,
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
          ) : (
            <StatusBadge label={`Renderer: ${visualizationMode}`} tone="neutral" />
          )}
        </div>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => void refreshBackendState()}
          title="Refresh backend health and venue templates"
        >
          <RefreshCw size={13} />
          Sync Backend
        </button>
        {route !== 'simulation-studio' ? (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => setRoute('simulation-studio')}
          >
            <Play size={13} />
            Simulation Studio
          </button>
        ) : null}
      </div>
    </header>
  );
};
