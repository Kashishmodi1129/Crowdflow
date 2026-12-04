import React from 'react';
import {
  Activity,
  BarChart3,
  LayoutDashboard,
  Map as MapIcon,
  ShieldAlert,
} from 'lucide-react';
import { useSimulation } from '../../state/SimulationContext';
import type { AppRoute } from '../../types/api';
import { StatusBadge, toneForSimulationStatus } from '../common/StatusBadge';

const NAV_ITEMS: Array<{
  route: AppRoute;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}> = [
  { route: 'overview', label: 'Overview', icon: LayoutDashboard },
  { route: 'venues', label: 'Venues', icon: MapIcon },
  { route: 'simulation', label: 'Simulation', icon: Activity },
  { route: 'analysis', label: 'Analysis', icon: BarChart3 },
  { route: 'evacuation', label: 'Evacuation', icon: ShieldAlert },
];

export const Sidebar: React.FC = () => {
  const {
    route,
    setRoute,
    backendOnline,
    selectedVenueType,
    activeSnapshot,
    activeSession,
  } = useSimulation();

  const simStatus = activeSnapshot?.simulation_status ?? activeSession?.simulation_status ?? null;

  return (
    <aside className="sidebar" aria-label="Primary Navigation">
      <div>
        <div className="sidebar-brand">
          <div className="brand-title">CROWDFLOW</div>
          <div className="brand-subtitle">Crowd Simulation Engine</div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                className={`nav-item ${active ? 'active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => setRoute(item.route)}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-context">
        <div className="context-row">
          <span className="context-label">Venue</span>
          <div className="context-value">
            <span className="mono">{selectedVenueType}</span>
          </div>
        </div>
        <div className="context-row">
          <span className="context-label">Backend</span>
          <div className="context-value">
            <StatusBadge
              label={backendOnline ? 'ONLINE :8010' : 'OFFLINE'}
              tone={backendOnline ? 'green' : 'red'}
            />
          </div>
        </div>
        <div className="context-row">
          <span className="context-label">Session</span>
          <div className="context-value">
            <StatusBadge
              label={simStatus ?? 'IDLE'}
              tone={toneForSimulationStatus(simStatus)}
            />
          </div>
        </div>
      </div>
    </aside>
  );
};
