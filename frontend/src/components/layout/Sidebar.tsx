import React from 'react';
import {
  Activity,
  BarChart3,
  Flame,
  LayoutDashboard,
  ListOrdered,
  Map as MapIcon,
  Route,
  ShieldAlert,
  UserCheck,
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
  { route: 'venue-explorer', label: 'Venue Explorer', icon: MapIcon },
  { route: 'simulation-studio', label: 'Simulation Studio', icon: Activity },
  { route: 'heatmaps', label: 'Heatmaps', icon: Flame },
  { route: 'routing', label: 'Routing & Pathways', icon: Route },
  { route: 'queue-management', label: 'Queue Management', icon: ListOrdered },
  { route: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { route: 'emergency-control', label: 'Emergency Control', icon: ShieldAlert },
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
          <div className="brand-row">
            <div className="brand-mark">
              <Activity size={16} />
            </div>
            <div>
              <div className="brand-title">CROWDFLOW</div>
              <div className="brand-subtitle">Operations &amp; Egress Console</div>
            </div>
          </div>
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
                <Icon size={16} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div>
        <div className="sidebar-context">
          <div className="context-row">
            <span className="context-label">Venue Context</span>
            <div className="context-value">
              <span className="mono">{selectedVenueType}</span>
            </div>
          </div>
          <div className="context-row">
            <span className="context-label">Backend API</span>
            <div className="context-value">
              <StatusBadge
                label={backendOnline ? 'CONNECTED :8010' : 'OFFLINE'}
                tone={backendOnline ? 'green' : 'red'}
              />
            </div>
          </div>
          <div className="context-row">
            <span className="context-label">Simulation State</span>
            <div className="context-value">
              <StatusBadge
                label={simStatus ?? 'NO SESSION'}
                tone={toneForSimulationStatus(simStatus)}
              />
            </div>
          </div>
        </div>

        <div className="operator-footer">
          <div className="operator-avatar">
            <UserCheck size={15} />
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600 }}>Operations Console</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Phase 3 · Local Operator
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
