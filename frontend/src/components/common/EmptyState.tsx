import React from 'react';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}) => {
  return (
    <div
      className={`px-5 py-9 sm:py-12 text-center rounded-card border border-dashed border-border bg-bg/50 flex flex-col items-center justify-center space-y-3 ${className}`}
    >
      <div className="w-12 h-12 rounded-[14px] bg-primary/10 text-primary flex items-center justify-center mb-1">
        {icon || <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 16l3-8h12l3 8v6H5zM5 16h6l1.5 2h3l1.5-2h6M14 3v2M5 5l2 2M23 5l-2 2" /></svg>}
      </div>
      <p className="font-display text-h3 text-fg">{title}</p>
      {description && (
        <p className="text-caption text-muted max-w-md leading-relaxed">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <div className="pt-2">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
};
