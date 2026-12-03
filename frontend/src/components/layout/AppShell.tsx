import React from 'react';
import { useSimulation } from '../../state/SimulationContext';
import { ErrorBanner } from '../common/ErrorBanner';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { connectionError, actionError, clearActionError, refreshBackendState } = useSimulation();

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-area">
        <TopHeader />
        <main className="page-content">
          {connectionError ? (
            <ErrorBanner
              title="Backend Offline"
              message={`${connectionError}. Start FastAPI on port 8010 via ./scripts/run_backend.sh.`}
              tone="error"
              onRetry={() => void refreshBackendState()}
            />
          ) : null}
          {actionError ? (
            <ErrorBanner
              title="Action Error"
              message={actionError}
              tone="warning"
              onDismiss={clearActionError}
            />
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
};
