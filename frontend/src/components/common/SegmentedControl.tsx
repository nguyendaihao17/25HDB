import type { ReactNode } from 'react';
import { SegmentedControl as AstryxSegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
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
  return (
    <AstryxSegmentedControl
      label={label}
      value={value}
      onChange={id => {
        const option = options.find(item => item.id === id);
        if (option) onChange(option.id);
      }}
      size={size}
      className={`workspace-segments max-w-full ${className}`}
    >
      {options.map(option => <SegmentedControlItem key={option.id} value={option.id} label={option.label} icon={option.icon} />)}
    </AstryxSegmentedControl>
  );
}
