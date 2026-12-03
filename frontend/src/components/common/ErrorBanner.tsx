import React from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';

export const ErrorBanner: React.FC<{
  title: string;
  message: string;
  tone?: 'error' | 'warning' | 'info';
  onRetry?: () => void;
  onDismiss?: () => void;
}> = ({ title, message, tone = 'error', onRetry, onDismiss }) => {
  return (
    <div className={`banner banner-${tone}`} role="alert">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <AlertTriangle size={16} />
        <div>
          <strong>{title}: </strong>
          <span>{message}</span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {onRetry ? (
          <button type="button" className="btn btn-sm" onClick={onRetry}>
            <RefreshCw size={13} />
            Retry
          </button>
        ) : null}
        {onDismiss ? (
          <button
            type="button"
            className="btn btn-sm"
            aria-label="Dismiss alert"
            onClick={onDismiss}
          >
            <X size={13} />
          </button>
        ) : null}
      </div>
    </div>
  );
};
