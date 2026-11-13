import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle, CircleHelp, XCircle } from 'lucide-react';

export type MorphosStatus = string;
type Tone = 'success' | 'warning' | 'danger' | 'neutral';

export function StatusPill({ tone, children, showIcon = true, className = '' }: { tone: Tone; children: ReactNode; showIcon?: boolean; className?: string }) {
  const Icon = { success: CheckCircle, warning: AlertCircle, danger: XCircle, neutral: CircleHelp }[tone];
  return <span className={'status-pill status-' + tone + ' ' + className}>{showIcon && <Icon aria-hidden="true" className="size-4 shrink-0" />}<span>{children}</span></span>;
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
