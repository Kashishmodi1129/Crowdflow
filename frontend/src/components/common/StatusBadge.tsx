import React from 'react';

export type BadgeTone = 'green' | 'amber' | 'orange' | 'red' | 'blue' | 'neutral';

export const StatusBadge: React.FC<{
  label: string;
  tone?: BadgeTone;
}> = ({ label, tone = 'neutral' }) => {
  return <span className={`badge badge-${tone}`}>{label}</span>;
};

export function toneForSimulationStatus(status?: string | null): BadgeTone {
  switch (status) {
    case 'RUNNING':
      return 'green';
    case 'PAUSED':
      return 'amber';
    case 'COMPLETED':
      return 'blue';
    case 'CREATED':
      return 'neutral';
    default:
      return 'neutral';
  }
}

export function toneForZoneStatus(status?: string | null): BadgeTone {
  switch (status) {
    case 'OPEN':
      return 'green';
    case 'CONGESTED':
      return 'amber';
    case 'OVERLOADED':
      return 'red';
    case 'CLOSED':
      return 'neutral';
    default:
      return 'neutral';
  }
}
