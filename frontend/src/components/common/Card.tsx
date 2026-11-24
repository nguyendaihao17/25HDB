import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  hoverEffect?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  padding = 'md',
  hoverEffect = false,
  ...props
}) => {
  const paddingStyles = {
    none: '',
    sm: 'p-4',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-8',
  }[padding];

  const hoverClass = hoverEffect
    ? 'hover:border-primary/35 hover:shadow-card-hover hover:-translate-y-px transition-all duration-200 ease-out cursor-pointer'
    : 'transition-colors duration-150';

  return (
    <div
      className={`workspace-panel card-reveal ${paddingStyles} ${hoverClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
