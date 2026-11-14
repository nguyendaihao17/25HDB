import React from 'react';

interface SectionHeaderProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  description,
  icon,
  action,
  className = '',
}) => {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4 ${className}`}>
      <div className="min-w-0 space-y-1">
        <div className="flex items-center space-x-2.5">
          {icon && (
            <span className="p-1.5 rounded-control bg-primary/10 text-primary border border-primary/20 shrink-0 flex items-center justify-center" aria-hidden="true">
              {icon}
            </span>
          )}
          <h2 className="text-h2 font-semibold text-fg tracking-tight">
            {title}
          </h2>
        </div>
        {description && (
          <p className="text-sm text-muted leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {action && <div className="flex max-w-full flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
};
