import { useId } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  disabledTooltip?: string;
}

export function Button({ children, type = 'button', variant = 'primary', size = 'md', isLoading, leftIcon, rightIcon, disabledTooltip, disabled, className = '', ...props }: ButtonProps) {
  const id = useId();
  const unavailable = disabled || isLoading;
  const sizes = { sm: 'min-h-9 px-3 py-1 text-caption', md: 'min-h-10 px-4 py-2 text-sm', lg: 'min-h-11 px-5 py-2 text-body' };
  const variants = {
    primary: 'button-primary',
    secondary: 'border border-border bg-surface text-fg hover:bg-surface-2',
    ghost: 'text-muted hover:bg-surface-2 hover:text-fg',
    danger: 'status-danger status-pill hover:bg-danger/15',
  };
  const button = (
    <button {...props} type={type} disabled={unavailable} aria-busy={isLoading || undefined}
      className={'btn-press focus-ring inline-flex min-w-0 items-center justify-center gap-2 rounded-control text-center font-semibold disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted ' + sizes[size] + ' ' + variants[variant] + ' ' + className}>
      {isLoading ? <Loader2 className="loading-indicator size-4 shrink-0" aria-hidden="true" /> : leftIcon && <span className="shrink-0" aria-hidden="true">{leftIcon}</span>}
      <span className="min-w-0 break-words">{children}</span>
      {!isLoading && rightIcon && <span className="shrink-0" aria-hidden="true">{rightIcon}</span>}
    </button>
  );
  return unavailable ? (
    <span tabIndex={0} aria-describedby={id} className={'group relative inline-flex max-w-full focus-ring rounded-control ' + (className.split(/\s+/).includes('w-full') ? 'w-full' : '')}>
      {button}
      <span id={id} role="tooltip" className="pointer-events-none absolute inset-x-0 bottom-full z-30 mb-2 hidden min-w-full rounded-control bg-fg px-2 py-1 text-center text-caption text-bg shadow-lg group-hover:block group-focus:block">
        {isLoading ? 'Đang xử lý yêu cầu.' : disabledTooltip || 'Hoàn tất thông tin cần thiết để tiếp tục.'}
      </span>
    </span>
  ) : button;
}
