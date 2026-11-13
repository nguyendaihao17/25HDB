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

  return (
    <aside
      aria-label="Thanh điều hướng chuyển bước"
      className="workspace-actionbar sticky bottom-0 z-20 border-t py-2.5 transition-colors"
    >
      <div className="workspace-width flex flex-wrap items-center justify-between gap-2">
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
            <span className="tabular-nums text-caption text-muted">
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
              disabledTooltip={nextTooltip ?? "Xác nhận báo giá trước khi thẩm định."}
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
