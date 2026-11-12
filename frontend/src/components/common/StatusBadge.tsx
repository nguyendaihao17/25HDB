import React from 'react';
import { AlertCircle, XCircle, HelpCircle, CheckCircle } from 'lucide-react';

export type MorphosStatus = 'CONDITIONAL' | 'REJECTED' | 'DATA_INCOMPLETE' | 'CONFIRMED' | string;

interface StatusBadgeProps {
  status: MorphosStatus;
  showIcon?: boolean;
  className?: string;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  showIcon = true,
  className = '',
  size = 'md',
}) => {
  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-caption' : 'px-2.5 py-1 text-caption';

  switch (status) {
    case 'CONDITIONAL':
      return (
        <span
          className={`inline-flex items-center space-x-1.5 rounded-full font-medium bg-warning/15 text-warning border border-warning/30 ${sizeClasses} ${className}`}
        >
          {showIcon && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
          <span>Khả thi có điều kiện</span>
        </span>
      );

    case 'REJECTED':
      return (
        <span
          className={`inline-flex items-center space-x-1.5 rounded-full font-medium bg-danger/15 text-danger border border-danger/30 ${sizeClasses} ${className}`}
        >
          {showIcon && <XCircle className="w-3.5 h-3.5 shrink-0" />}
          <span>Bị từ chối</span>
        </span>
      );

    case 'CONFIRMED':
      return (
        <span
          className={`inline-flex items-center space-x-1.5 rounded-full font-medium bg-success/15 text-success border border-success/30 ${sizeClasses} ${className}`}
        >
          {showIcon && <CheckCircle className="w-3.5 h-3.5 shrink-0" />}
          <span>Đã xác nhận</span>
        </span>
      );

    case 'DATA_INCOMPLETE':
    default:
      return (
        <span
          className={`inline-flex items-center space-x-1.5 rounded-full font-medium bg-muted/15 text-muted border border-muted/30 ${sizeClasses} ${className}`}
        >
          {showIcon && <HelpCircle className="w-3.5 h-3.5 shrink-0" />}
          <span>Thiếu dữ liệu</span>
        </span>
      );
  }
};
