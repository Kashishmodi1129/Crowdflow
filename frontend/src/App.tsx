import React from 'react';
import { AppShell } from './components/layout/AppShell';
import { AnalyticsReportsPage } from './pages/AnalyticsReportsPage';
import { EmergencyControlPage } from './pages/EmergencyControlPage';
import { HeatmapsPage } from './pages/HeatmapsPage';
import { OverviewPage } from './pages/OverviewPage';
import { QueueManagementPage } from './pages/QueueManagementPage';
import { RoutingPage } from './pages/RoutingPage';
import { SimulationStudioPage } from './pages/SimulationStudioPage';
import { VenueExplorerPage } from './pages/VenueExplorerPage';
import { SimulationProvider, useSimulation } from './state/SimulationContext';

const ActiveRouteView: React.FC = () => {
  const { route } = useSimulation();

  switch (route) {
    case 'overview':
      return <OverviewPage />;
    case 'venue-explorer':
      return <VenueExplorerPage />;
    case 'simulation-studio':
      return <SimulationStudioPage />;
    case 'heatmaps':
      return <HeatmapsPage />;
    case 'routing':
      return <RoutingPage />;
    case 'queue-management':
      return <QueueManagementPage />;
    case 'analytics':
      return <AnalyticsReportsPage />;
    case 'emergency-control':
      return <EmergencyControlPage />;
  }
};

export const App: React.FC = () => {
  return (
    <SimulationProvider>
      <AppShell>
        <ActiveRouteView />
      </AppShell>
    </SimulationProvider>
  );
};

export default App;
