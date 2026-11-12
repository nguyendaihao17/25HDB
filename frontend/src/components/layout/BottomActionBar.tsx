import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '../common/Button';

interface BottomActionBarProps {
  currentStep: 'step1' | 'step2' | 'step3' | 'benchmark';
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  isNextDisabled?: boolean;
  nextTooltip?: string;
  isNextLoading?: boolean;
}

export const BottomActionBar: React.FC<BottomActionBarProps> = ({
  currentStep,
  onBack,
  onNext,
  nextLabel,
  isNextDisabled = false,
  nextTooltip,
  isNextLoading = false,
}) => {
  const getDefaultNextLabel = () => {
    switch (currentStep) {
      case 'step1':
        return 'Tiếp tục: Đối chiếu báo giá';
      case 'step2':
        return 'Tiếp tục: Phân tích dòng tiền MORPHOS';
      case 'step3':
        return 'Xem 20 ca đối chứng';
      case 'benchmark':
        return 'Quay lại Bước 1';
      default:
        return 'Tiếp tục';
    }
  };

  const label = nextLabel || getDefaultNextLabel();

  return (
    <aside
      aria-label="Thanh điều hướng chuyển bước"
      className="sticky bottom-0 z-20 bg-surface/95 backdrop-blur-md border-t border-border py-3 px-4 sm:px-6 transition-colors shadow-sm"
    >
      <div className="max-w-[1200px] mx-auto flex items-center justify-between gap-4">
        {/* Nút Quay lại */}
        <div>
          {onBack && currentStep !== 'step1' ? (
            <Button
              variant="secondary"
              size="md"
              leftIcon={<ArrowLeft className="w-4 h-4" />}
              onClick={onBack}
            >
              Quay lại
            </Button>
          ) : (
            <span className="text-caption text-muted hidden sm:inline">
              Bước {currentStep === 'step1' ? '1/4' : currentStep === 'step2' ? '2/4' : currentStep === 'step3' ? '3/4' : '4/4'}
            </span>
          )}
        </div>

        {/* Nút Tiếp tục */}
        {onNext && (
          <div>
            <Button
              variant="primary"
              size="md"
              rightIcon={<ArrowRight className="w-4 h-4" />}
              onClick={onNext}
              disabled={isNextDisabled}
              disabledTooltip={nextTooltip}
              isLoading={isNextLoading}
            >
              {label}
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
};
