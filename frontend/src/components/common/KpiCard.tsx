import React from 'react';
import { Card } from './Card';

interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  caption?: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  isNegative?: boolean;
  className?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  unit,
  caption,
  badge,
  icon,
  isNegative = false,
  className = '',
}) => {
  return (
    <Card className={`flex flex-col justify-between space-y-3 ${className}`}>
      <div className="flex items-center justify-between text-caption text-muted">
        <span className="flex items-center space-x-1.5 font-medium text-fg">
          {icon && <span className="text-muted shrink-0">{icon}</span>}
          <span>{label}</span>
        </span>
        {badge && <span className="shrink-0">{badge}</span>}
      </div>

      <div className="my-1">
        <div
          className={`text-[28px] md:text-[32px] leading-tight font-semibold tabular-nums tracking-normal ${
            isNegative ? 'text-danger' : 'text-fg'
          }`}
        >
          {value}
          {unit && (
            <span className="text-body font-normal text-muted ml-1.5">
              {unit}
            </span>
          )}
        </div>
      </div>

      {caption && (
        <div className="text-caption text-muted border-t border-border/60 pt-2 leading-relaxed">
          {caption}
        </div>
      )}
    </Card>
  );
};
