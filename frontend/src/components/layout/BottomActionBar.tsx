import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Button } from '../common/Button';

interface BottomActionBarProps {
  currentStep: 'step1' | 'step2' | 'step3' | 'benchmark';
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  isNextDisabled?: boolean;
  nextTooltip?: string;
  isNextLoading?: boolean;
  children?: React.ReactNode;
}

export const BottomActionBar: React.FC<BottomActionBarProps> = ({
  currentStep,
  onBack,
  onNext,
  nextLabel,
  isNextDisabled = false,
  nextTooltip,
  isNextLoading = false,
  children,
}) => {
  const getDefaultNextLabel = () => {
    switch (currentStep) {
      case 'step1':
        return 'Đối chiếu báo giá';
      case 'step2':
        return 'Thẩm định dòng tiền';
      case 'step3':
        return 'Xem bộ kiểm chứng';
      case 'benchmark':
        return 'Về thị trường';
      default:
        return 'Tiếp tục';
    }
  };

  const label = nextLabel || getDefaultNextLabel();
  const stepNumber = { step1: 1, step2: 2, step3: 3, benchmark: 4 }[currentStep];

  return (
    <aside
      aria-label="Thanh điều hướng chuyển bước"
      className="workspace-actionbar sticky bottom-0 z-20 border-t py-2.5 transition-colors"
    >
      <div className="workspace-width flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-4">
          {onBack && currentStep !== 'step1' ? (
            <Button
              variant="secondary"
              size="md"
              leftIcon={<ArrowLeft className="w-4 h-4" />}
              onClick={onBack}
            >
              Quay lại
            </Button>
          ) : null}
          <div className={onBack ? 'hidden w-28 sm:block' : 'w-[4.5rem] sm:w-28'}>
            <span className="mb-1 block tabular-nums text-caption text-muted">Bước {stepNumber}/4</span>
            <ProgressBar label="Vị trí trong quy trình" value={stepNumber} max={4} formatValueLabel={(step, total) => `Bước ${step} trên ${total}`} isLabelHidden className="workspace-progress" />
          </div>
        </div>

        {onNext && (
          <div>
            <Button
              variant="primary"
              size="md"
              rightIcon={<ArrowRight className="w-4 h-4" />}
              onClick={onNext}
              disabled={isNextDisabled}
              disabledTooltip={nextTooltip ?? "Xác nhận báo giá trước khi thẩm định."}
              isLoading={isNextLoading}
            >
              {label}
            </Button>
          </div>
        )}
      </div>
      {children}
    </aside>
  );
};
