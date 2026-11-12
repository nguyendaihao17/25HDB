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
    <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4 ${className}`}>
      <div className="space-y-1">
        <div className="flex items-center space-x-2.5">
          {icon && (
            <span className="p-1.5 rounded-control bg-primary/10 text-primary border border-primary/20 shrink-0 flex items-center justify-center">
              {icon}
            </span>
          )}
          <h3 className="text-h3 font-semibold text-fg tracking-normal">
            {title}
          </h3>
        </div>
        {description && (
          <p className="text-caption text-muted leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {action && <div className="shrink-0 flex items-center space-x-2">{action}</div>}
    </div>
  );
};
