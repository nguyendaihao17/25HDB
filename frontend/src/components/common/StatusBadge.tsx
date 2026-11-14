import type { ReactNode } from 'react';
import { StatusDot } from '@astryxdesign/core/StatusDot';

export type MorphosStatus = string;
type Tone = 'success' | 'warning' | 'danger' | 'neutral';

export function StatusPill({ tone, children, showIcon = true, className = '' }: { tone: Tone; children: ReactNode; showIcon?: boolean; className?: string }) {
  return (
    <span className={'status-pill status-' + tone + ' ' + className}>
      {showIcon && <span aria-hidden="true" className="inline-flex shrink-0"><StatusDot variant={tone === 'danger' ? 'error' : tone} label={tone} /></span>}
      <span>{children}</span>
    </span>
  );
}

export function StatusBadge({ status, showIcon = true, className = '', size = 'md' }: { status: MorphosStatus; showIcon?: boolean; className?: string; size?: 'sm' | 'md' }) {
  const entry = {
    CONDITIONAL: ['warning', 'Khả thi có điều kiện'],
    REJECTED: ['danger', 'Bị từ chối'],
    CONFIRMED: ['success', 'Đã xác nhận'],
  } as const;
  const [tone, label] = Object.prototype.hasOwnProperty.call(entry, status) ? entry[status as keyof typeof entry] : ['neutral', 'Thiếu dữ liệu'] as const;
  return <StatusPill tone={tone} showIcon={showIcon} className={(size === 'md' ? 'py-1 ' : '') + className}>{label}</StatusPill>;
}
