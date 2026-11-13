import type { CSSProperties, InputHTMLAttributes } from 'react';

export function RangeControl({ value, min, max, label, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'min' | 'max' | 'value'> & { value: number; min: number; max: number; label: string }) {
  return <label className="grid gap-2 text-sm"><span className="flex items-center justify-between gap-2">{label}<output className="tabular-nums text-muted">{value}</output></span><input {...props} type="range" min={min} max={max} value={value} className="range-control" style={{ '--range-fill': ((value - min) / (max - min)) * 100 + '%' } as CSSProperties} /></label>;
}
