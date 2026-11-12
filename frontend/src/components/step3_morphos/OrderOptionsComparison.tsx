import React, { useState } from 'react';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { StatusBadge } from '../common/StatusBadge';
import { formatVnd, formatCompactVnd } from '../../utils/formatters';
import {
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  TrendingUp,
  ShieldCheck,
  Percent,
  Clock,
  Layers,
  Check,
} from 'lucide-react';

interface OrderOption {
  id: string;
  name: string;
  tagline: string;
  isRecommended?: boolean;
  status: 'recommended' | 'warning' | 'caution' | 'neutral';
  badgeLabel: string;
  totalCostVnd: number;
  cashRequiredDay0Vnd: number;
  cashflowRisk: string;
  impliedRate: string;
  pros: string;
  cons: string;
  scheduleDescription: string;
}

interface OrderOptionsComparisonProps {
  baseTotalVnd?: number;
  baseQuantity?: number;
  moq?: number;
  onSelectOption?: (optionId: string) => void;
}

export const OrderOptionsComparison: React.FC<OrderOptionsComparisonProps> = ({
  baseTotalVnd = 65000000,
  baseQuantity = 1000,
  moq = 1000,
  onSelectOption,
}) => {
  const [selectedOptionId, setSelectedOptionId] = useState<string>('opt_installment_3');

  const options: OrderOption[] = [
    {
      id: 'opt_spot',
      name: '1. Trả ngay 100% (Chiết khấu xưởng)',
      tagline: 'Thanh toán toàn bộ tại Ngày 0 để hưởng giá tốt nhất',
      status: 'neutral',
      badgeLabel: 'Cần vốn lớn',
      totalCostVnd: Math.round(baseTotalVnd * 0.923), // ~60.000.000 VND
      cashRequiredDay0Vnd: Math.round(baseTotalVnd * 0.923),
      cashflowRisk: 'Không âm quỹ nếu có sẵn tiền mặt; cạn kiệt dự phòng nếu vốn mỏng.',
      impliedRate: '0% (Tiết kiệm 5.000.000 ₫)',
      pros: 'Không chịu chi phí vốn ngầm từ xưởng, hưởng chiết khấu tiền mặt cao nhất.',
      cons: 'Đòi hỏi doanh nghiệp phải có sẵn toàn bộ vốn tiền mặt tại ngày ký hợp đồng.',
      scheduleDescription: '100% tại Ngày 0',
    },
    {
      id: 'opt_installment_2',
      name: '2. Trả chậm 2 đợt (Theo báo giá xưởng)',
      tagline: 'Phương án nguyên bản do xưởng đề xuất',
      status: 'warning',
      badgeLabel: 'Rủi ro âm quỹ',
      totalCostVnd: baseTotalVnd,
      cashRequiredDay0Vnd: 35000000,
      cashflowRisk: 'Nguy cơ âm quỹ cao tại Ngày 14 nếu đơn hàng TMĐT thu tiền chậm.',
      impliedRate: '121,7%/năm (Đắt gấp 8,1 lần vay bank)',
      pros: 'Giảm gánh nặng tiền mặt tại Ngày 0 xuống còn 35 triệu VND.',
      cons: 'Lãi suất vốn ngầm rất đắt, áp lực thanh toán đợt 2 rơi đúng chu kỳ trũng tiền mặt.',
      scheduleDescription: 'Đợt 1 (Ngày 0): 35 tr • Đợt 2 (Ngày 14): 30 tr',
    },
    {
      id: 'opt_installment_3',
      name: '3. Đàm phán trả 3 đợt / Lùi Ngày 17',
      tagline: 'Khớp lịch thanh toán với chu kỳ tiền về từ sàn TMĐT',
      isRecommended: true,
      status: 'recommended',
      badgeLabel: 'Khuyến nghị tối ưu',
      totalCostVnd: baseTotalVnd,
      cashRequiredDay0Vnd: 25000000,
      cashflowRisk: 'An toàn tuyệt đối — dòng tiền luôn dương trong suốt chu kỳ 30 ngày.',
      impliedRate: 'Hợp lý hóa theo chu kỳ dòng tiền',
      pros: 'Khắc phục hoàn toàn điểm nghẽn âm quỹ tại Ngày 14, không cần vay nóng ngoài.',
      cons: 'Cần thương lượng khéo léo với xưởng dựa trên bản thảo thư đàm phán.',
      scheduleDescription: 'Đợt 1 (Ngày 0): 25 tr • Đợt 2 (Ngày 17): 20 tr • Đợt 3 (Ngày 28): 20 tr',
    },
    {
      id: 'opt_reduce_qty',
      name: '4. Giảm số lượng sát hạn mức tiền mặt',
      tagline: 'Thu hẹp quy mô đơn đặt hàng để bảo toàn dòng tiền',
      status: 'caution',
      badgeLabel: 'Quy mô an toàn',
      totalCostVnd: Math.round(baseTotalVnd * 0.7), // Giảm 30%
      cashRequiredDay0Vnd: 24500000,
      cashflowRisk: 'Rất an toàn, hạn mức dự phòng luôn vượt ngưỡng yêu cầu.',
      impliedRate: 'Tương đương báo giá xưởng',
      pros: 'Chủ động 100% trong giới hạn vốn hiện có, tránh mọi rủi ro thanh khoản.',
      cons: 'Có thể bị xưởng áp đơn giá cao hơn nếu số lượng giảm xuống dưới mốc ưu đãi.',
      scheduleDescription: 'Chia 2 đợt theo tỷ lệ tương ứng trên đơn hàng giảm',
    },
  ];

  const handleSelect = (id: string) => {
    setSelectedOptionId(id);
    if (onSelectOption) onSelectOption(id);
  };

  return (
    <Card className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-primary/10 text-primary">
              <Layers className="w-4 h-4" />
            </span>
            <h3 className="text-body font-semibold text-fg uppercase tracking-wide">
              So Sánh 4 Phương Án Nhập Hàng Tối Ưu
            </h3>
          </div>
          <p className="text-caption text-muted mt-0.5">
            Phân tích đa chiều giúp chủ shop/SME chọn phương án vừa an toàn dòng tiền, vừa tối ưu chi phí vốn.
          </p>
        </div>
      </div>

      {/* Grid of 4 options */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {options.map((opt) => {
          const isSelected = selectedOptionId === opt.id;

          return (
            <div
              key={opt.id}
              onClick={() => handleSelect(opt.id)}
              className={`rounded-card p-4 border transition-all cursor-pointer flex flex-col justify-between space-y-3 relative ${
                isSelected
                  ? 'border-primary ring-2 ring-primary/20 bg-primary/5 shadow-sm'
                  : 'border-border bg-surface hover:border-primary/50'
              }`}
            >
              {/* Recommended Badge / Status Tag */}
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center space-x-1 ${
                    opt.status === 'recommended'
                      ? 'bg-success/15 text-success border border-success/30'
                      : opt.status === 'warning'
                      ? 'bg-danger/15 text-danger border border-danger/30'
                      : opt.status === 'caution'
                      ? 'bg-warning/15 text-warning border border-warning/30'
                      : 'bg-muted/10 text-muted border border-border'
                  }`}
                >
                  {opt.isRecommended && <Sparkles className="w-3 h-3 text-success shrink-0" />}
                  <span>{opt.badgeLabel}</span>
                </span>

                {isSelected && (
                  <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[2.5]" />
                  </span>
                )}
              </div>

              {/* Title & Tagline */}
              <div>
                <h4 className="text-body font-semibold text-fg leading-snug">
                  {opt.name}
                </h4>
                <p className="text-caption text-muted mt-1 leading-relaxed">
                  {opt.tagline}
                </p>
              </div>

              {/* Financial Specs */}
              <div className="p-2.5 rounded-button bg-bg border border-border space-y-1.5 text-caption font-mono">
                <div className="flex justify-between items-center">
                  <span className="text-muted font-sans text-caption">Tổng tiền hàng:</span>
                  <strong className="text-fg tabular-nums">{formatVnd(opt.totalCostVnd)}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted font-sans text-caption">Tiền mặt Ngày 0:</span>
                  <span className="text-fg tabular-nums">{formatVnd(opt.cashRequiredDay0Vnd)}</span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-border/60">
                  <span className="text-muted font-sans text-caption">Lịch thanh toán:</span>
                  <span className="text-fg font-sans text-[11px] truncate max-w-[130px]" title={opt.scheduleDescription}>
                    {opt.scheduleDescription}
                  </span>
                </div>
              </div>

              {/* Pros & Cons */}
              <div className="space-y-1 text-caption">
                <div className="text-success text-caption flex items-start space-x-1">
                  <span className="font-semibold shrink-0">+</span>
                  <span className="leading-tight">{opt.pros}</span>
                </div>
                <div className="text-muted text-caption flex items-start space-x-1">
                  <span className="font-semibold shrink-0">−</span>
                  <span className="leading-tight">{opt.cons}</span>
                </div>
              </div>

              {/* Select Button */}
              <div className="pt-2">
                <Button
                  variant={isSelected ? 'primary' : 'secondary'}
                  size="sm"
                  className="w-full"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelect(opt.id);
                  }}
                >
                  {isSelected ? 'Đang chọn' : 'Chọn phương án'}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};
