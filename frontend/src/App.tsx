import React from 'react';
import { AppShell } from './components/layout/AppShell';
import { AnalysisPage } from './pages/AnalysisPage';
import { EvacuationPage } from './pages/EvacuationPage';
import { OverviewPage } from './pages/OverviewPage';
import { SimulationPage } from './pages/SimulationPage';
import { VenuesPage } from './pages/VenuesPage';
import { SimulationProvider, useSimulation } from './state/SimulationContext';

const ActiveRouteView: React.FC = () => {
  const { route } = useSimulation();

  switch (route) {
    case 'overview':
      return <OverviewPage />;
    case 'venues':
      return <VenuesPage />;
    case 'simulation':
      return <SimulationPage />;
    case 'analysis':
      return <AnalysisPage />;
    case 'evacuation':
      return <EvacuationPage />;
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
