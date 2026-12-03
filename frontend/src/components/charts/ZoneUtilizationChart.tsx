import React from 'react';
import type { ZoneSnapshot } from '../../types/api';

export const ZoneUtilizationChart: React.FC<{ zones: ZoneSnapshot[] }> = ({ zones }) => {
  if (zones.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {zones.map((z) => {
        const pct = Math.min(100, Math.max(0, z.occupancy_ratio * 100));
        const barColor =
          z.status === 'OVERLOADED' || pct >= 100
            ? 'var(--status-red)'
            : pct >= 75
              ? 'var(--status-orange)'
              : pct >= 40
                ? 'var(--status-amber)'
                : 'var(--status-green)';

        return (
          <div key={z.id} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12,
              }}
            >
              <span>
                <span className="mono" style={{ color: 'var(--text-muted)' }}>
                  #{z.id}
                </span>{' '}
                {z.name}
              </span>
              <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                {z.occupancy}/{z.capacity} ({pct.toFixed(1)}%) · q={z.queue_length}
              </span>
            </div>
            <div className="progress-track" style={{ height: 7 }}>
              <div
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  backgroundColor: barColor,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
