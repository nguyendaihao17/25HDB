import React from 'react';
import { Check, Lock } from 'lucide-react';
import { Tooltip } from './Tooltip';

export type StepId = 'overview' | 'ai' | 'step1' | 'step2' | 'step3' | 'step4' | 'survival' | 'benchmark' | 'pricing';

export interface StepItem {
  id: StepId;
  num: string;
  title: string;
  isCompleted?: boolean;
  isLocked?: boolean;
  lockReason?: string;
}

interface StepperProps {
  steps: StepItem[];
  currentStep: StepId;
  onSelectStep: (stepId: StepId) => void;
  className?: string;
}

export const Stepper: React.FC<StepperProps> = ({
  steps,
  currentStep,
  onSelectStep,
  className = '',
}) => {
  return (
    <nav
      role="tablist"
      aria-label="Quy trình 4 bước thẩm định"
      className={`flex items-center space-x-1.5 sm:space-x-2 overflow-x-auto no-scrollbar py-1 ${className}`}
    >
      {steps.map((step) => {
        const isActive = currentStep === step.id;
        const isCompleted = step.isCompleted && !isActive;
        const isLocked = step.isLocked;

        const buttonContent = (
          <button
            role="tab"
            aria-selected={isActive}
            aria-disabled={isLocked}
            disabled={isLocked}
            onClick={() => !isLocked && onSelectStep(step.id)}
            className={`flex items-center space-x-2 px-3 sm:px-3.5 py-1.5 rounded-full text-caption font-medium transition-all shrink-0 cursor-pointer focus-ring select-none ${
              isActive
                ? 'bg-primary text-white font-semibold shadow-sm'
                : isCompleted
                ? 'bg-surface text-fg hover:bg-bg border border-border'
                : isLocked
                ? 'opacity-50 cursor-not-allowed text-muted bg-surface/50 border border-border/50'
                : 'text-muted hover:text-fg hover:bg-surface border border-transparent'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full inline-flex items-center justify-center tabular-nums text-caption font-bold shrink-0 ${
                isActive
                  ? 'bg-white/20 text-white'
                  : isCompleted
                  ? 'bg-success/15 text-success'
                  : isLocked
                  ? 'bg-muted/15 text-muted'
                  : 'bg-muted/15 text-muted'
              }`}
            >
              {isLocked ? (
                <Lock className="w-3 h-3" />
              ) : isCompleted ? (
                <Check className="w-3 h-3 stroke-[2.5]" />
              ) : (
                step.num
              )}
            </span>
            <span>{step.title}</span>
          </button>
        );

        if (isLocked && step.lockReason) {
          return (
            <Tooltip key={step.id} content={step.lockReason}>
              {buttonContent}
            </Tooltip>
          );
        }

        return <React.Fragment key={step.id}>{buttonContent}</React.Fragment>;
      })}
    </nav>
  );
};
