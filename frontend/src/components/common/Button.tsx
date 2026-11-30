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
  const sizes = { sm: 'min-h-9 px-3.5 py-1.5 text-caption', md: 'min-h-10 px-4 py-2 text-sm', lg: 'min-h-11 px-5 py-2.5 text-body' };
  const variants = {
    primary: 'button-primary shadow-xs hover:shadow-md',
    secondary: 'border border-border bg-surface text-fg hover:bg-surface-2 hover:border-primary/40 hover:shadow-xs',
    ghost: 'text-muted hover:bg-surface-2 hover:text-fg',
    danger: 'status-danger status-pill hover:bg-danger/20 hover:border-danger/40',
  };
  // Optical alignment per better-ui: 2px less padding on icon side
  const opticalPadding = leftIcon && !rightIcon
    ? size === 'sm' ? 'ps-2.5 pe-3.5' : size === 'lg' ? 'ps-4 pe-5' : 'ps-3 pe-4'
    : rightIcon && !leftIcon
    ? size === 'sm' ? 'ps-3.5 pe-2.5' : size === 'lg' ? 'ps-5 pe-4' : 'ps-4 pe-3'
    : sizes[size];

  const button = (
    <button {...props} type={type} disabled={unavailable} aria-busy={isLoading || undefined}
      className={'btn-press focus-ring inline-flex min-w-0 items-center justify-center gap-2 rounded-control text-center font-semibold disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted ' + (leftIcon || rightIcon ? opticalPadding + ' ' + (size === 'sm' ? 'min-h-9 py-1.5 text-caption' : size === 'lg' ? 'min-h-11 py-2.5 text-body' : 'min-h-10 py-2 text-sm') : sizes[size]) + ' ' + variants[variant] + ' ' + className}>
      {isLoading ? <Loader2 className="loading-indicator size-4 shrink-0" aria-hidden="true" /> : leftIcon && <span className="shrink-0" aria-hidden="true">{leftIcon}</span>}
      <span className="min-w-0 break-words">{children}</span>
      {!isLoading && rightIcon && <span className="shrink-0" aria-hidden="true">{rightIcon}</span>}
    </button>
  );
  return unavailable ? (
    <span tabIndex={0} aria-describedby={id} className={'group relative inline-flex max-w-full cursor-not-allowed focus-ring rounded-control ' + (className.split(/\s+/).includes('w-full') ? 'w-full' : '')}>
      {button}
      <span id={id} role="tooltip" className="pointer-events-none absolute inset-x-0 bottom-full z-30 mb-2 hidden min-w-full rounded-control bg-fg px-2 py-1 text-center text-caption text-bg shadow-lg group-hover:block group-focus:block">
        {isLoading ? 'Đang xử lý yêu cầu.' : disabledTooltip || 'Hoàn tất thông tin cần thiết để tiếp tục.'}
      </span>
    </span>
  ) : button;
}
