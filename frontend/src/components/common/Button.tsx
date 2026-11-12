import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  disabledTooltip?: string;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  disabledTooltip,
  disabled,
  className = '',
  ...props
}) => {
  const baseStyles = 'inline-flex items-center justify-center font-medium rounded-control transition-all cursor-pointer focus-ring select-none';

  const sizeStyles = {
    sm: 'min-h-[36px] px-3 py-1.5 text-caption space-x-1.5',
    md: 'min-h-[40px] px-4 py-2 text-body space-x-2',
    lg: 'min-h-[44px] px-5 py-2.5 text-body font-semibold space-x-2.5',
  }[size];

  const variantStyles = {
    primary: 'bg-primary hover:bg-primary-hover text-white shadow-sm disabled:bg-primary/50 disabled:cursor-not-allowed',
    secondary: 'bg-surface hover:bg-bg text-fg border border-border shadow-sm disabled:opacity-50 disabled:cursor-not-allowed',
    ghost: 'bg-transparent hover:bg-bg text-muted hover:text-fg disabled:opacity-40 disabled:cursor-not-allowed',
    danger: 'bg-danger hover:bg-danger/90 text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed',
  }[variant];

  const buttonElement = (
    <button
      disabled={disabled || isLoading}
      className={`${baseStyles} ${sizeStyles} ${variantStyles} ${!disabled && !isLoading ? 'btn-press' : ''} ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : (
        leftIcon && <span className="shrink-0">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </button>
  );

  if (disabled && disabledTooltip) {
    return (
      <div className="relative group inline-block">
        {buttonElement}
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-50 pointer-events-none">
          <div className="bg-fg text-surface text-caption px-2.5 py-1.5 rounded-control shadow-md whitespace-nowrap">
            {disabledTooltip}
          </div>
        </div>
      </div>
    );
  }

  return buttonElement;
};
