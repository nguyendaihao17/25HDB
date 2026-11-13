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
  className?: string;
  size?: 'sm' | 'md';
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
  size = 'md',
}: SegmentedControlProps<T>) {
  const sizeStyles = size === 'sm' ? 'p-0.5 text-caption' : 'p-1 text-caption';
  const itemPadding = size === 'sm' ? 'px-2.5 py-1' : 'px-3 py-1.5';

  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 bg-bg rounded-control border border-border ${sizeStyles} ${className}`}
    >
      {options.map((opt) => {
        const isActive = value === opt.id;
        return (
          <button
            key={opt.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.id)}
            className={`flex items-center space-x-1.5 rounded-[6px] font-medium transition-all cursor-pointer focus-ring ${itemPadding} ${
              isActive
                ? 'bg-surface text-fg font-semibold shadow-sm border border-border/50'
                : 'text-muted hover:text-fg'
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
