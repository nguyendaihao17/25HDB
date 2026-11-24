import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Card } from './Card';
import { formatNumber } from '../../utils/formatters';

interface KpiCardProps {
  label: string;
  value: number | null;
  unit?: string;
  caption?: ReactNode;
  icon?: ReactNode;
  isNegative?: boolean;
  className?: string;
}

export function KpiCard({ label, value, unit, caption, icon, isNegative = false, className = '' }: KpiCardProps) {
  const reducedMotion = useReducedMotion();
  const [frame, setFrame] = useState<{ target: number; value: number }>();
  useEffect(() => {
    if (reducedMotion || value == null) return;
    const start = performance.now();
    let id = 0;
    const update = (now: number) => {
      const progress = Math.min((now - start) / 600, 1);
      setFrame({ target: value, value: progress === 1 ? value : value * (1 - (1 - progress) ** 3) });
      if (progress < 1) id = requestAnimationFrame(update);
    };
    id = requestAnimationFrame(update);
    return () => cancelAnimationFrame(id);
  }, [value, reducedMotion]);

  return (
    <Card hoverEffect className={'flex flex-col justify-between gap-3 transition-all duration-200 ' + className}>
      <div className="flex items-center gap-2.5 text-caption font-medium text-muted">
        {icon && (
          <span className="grid size-7 shrink-0 place-items-center rounded-control bg-primary/10 text-primary">
            {icon}
          </span>
        )}
        <span>{label}</span>
      </div>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2" aria-label={formatNumber(value) + (unit && value != null ? ' ' + unit : '')}>
        <span aria-hidden="true" className={'workspace-kpi-value min-w-0 break-words [overflow-wrap:anywhere] font-display leading-tight font-bold tabular-nums ' + (isNegative ? 'text-danger' : 'text-fg')}>
          {formatNumber(!reducedMotion && frame && frame.target === value ? frame.value : value)}
        </span>
        {unit && value != null && <span aria-hidden="true" className="text-caption text-muted">{unit}</span>}
      </div>
      {caption && <div className="text-caption text-muted">{caption}</div>}
    </Card>
  );
}
