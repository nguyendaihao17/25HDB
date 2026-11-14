import React from 'react';

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (val: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className = '',
  size = 'md',
}: SegmentedControlProps<T>) {
  const sizeStyles = size === 'sm' ? 'p-0.5 text-caption' : 'p-1 text-caption';
  const itemPadding = size === 'sm' ? 'px-2.5 py-1' : 'px-3 py-1.5';

  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex flex-wrap items-center gap-1 bg-bg rounded-control border border-border ${sizeStyles} ${className}`}
    >
      {options.map((opt) => {
        const isActive = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(opt.id)}
            className={`flex min-h-9 items-center space-x-1.5 rounded-[6px] border font-medium transition-colors cursor-pointer focus-ring ${itemPadding} ${
              isActive
                ? 'border-border/50 bg-surface font-semibold text-fg shadow-sm'
                : 'border-transparent text-muted hover:bg-surface-2 hover:text-fg'
            }`}
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
