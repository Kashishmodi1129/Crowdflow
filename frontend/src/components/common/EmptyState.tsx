import React from 'react';
import { Inbox, Loader2 } from 'lucide-react';

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => {
  return (
    <div className="empty-state">
      <Inbox size={26} />
      <strong style={{ color: 'var(--text-primary)' }}>{title}</strong>
      <span style={{ maxWidth: 460 }}>{description}</span>
      {action}
    </div>
  );
};

export const LoadingState: React.FC<{ message?: string }> = ({
  message = 'Loading operational data...',
}) => {
  return (
    <div className="empty-state">
      <Loader2 size={22} />
      <span>{message}</span>
    </div>
  );
};
