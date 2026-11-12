import React, { useState, useEffect } from 'react';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Skeleton } from '../common/Skeleton';
import { EmptyState } from '../common/EmptyState';
import { formatVnd, formatPct } from '../../utils/formatters';
import { api } from '../../services/api';
import { OrderOptionItem, OrderOptionsResponse } from '../../types';
import {
  Layers,
  Sparkles,
  Check,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

interface OrderOptionsComparisonProps {
  baseTotalVnd?: number;
  baseQuantity?: number;
  moq?: number;
  rawPlanRequest?: any;
  onSelectOption?: (optionId: string) => void;
}

export const OrderOptionsComparison: React.FC<OrderOptionsComparisonProps> = ({
  baseTotalVnd,
  baseQuantity,
  moq,
  rawPlanRequest,
  onSelectOption,
}) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<OrderOptionsResponse | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);

  const fetchOptions = async () => {
    if (!rawPlanRequest) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getOrderOptions(rawPlanRequest);
      setData(res);
      if (res.recommended_option_id) {
        setSelectedOptionId(res.recommended_option_id);
      } else if (res.options.length > 0) {
        setSelectedOptionId(res.options[0].option_id);
      }
    } catch (err: any) {
      setError(err?.message || 'Không thể tải phương án nhập hàng từ máy chủ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOptions();
  }, [
    rawPlanRequest?.sku,
    rawPlanRequest?.quantity,
    rawPlanRequest?.base_unit_price_vnd,
    rawPlanRequest?.initial_cash_vnd,
    rawPlanRequest?.min_reserve_vnd,
    JSON.stringify(rawPlanRequest?.payment_schedule),
    JSON.stringify(rawPlanRequest?.expected_inflows),
  ]);

  const handleSelect = (id: string) => {
    setSelectedOptionId(id);
    if (onSelectOption) onSelectOption(id);
  };

  if (!rawPlanRequest) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<Layers className="w-6 h-6" />}
          title="Chưa có dữ liệu so sánh phương án"
          description="Vui lòng hoàn tất trích xuất và xác nhận thông số báo giá để máy chủ tính toán 4 phương án nhập hàng."
        />
      </Card>
    );
  }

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
              So Sánh & Xếp Hạng 4 Phương Án Nhập Hàng
            </h3>
          </div>
          <p className="text-caption text-muted mt-0.5">
            Mô phỏng toán học từ máy chủ (MORPHOS): Xếp hạng tất định theo an toàn thanh khoản, số dư tiền mặt và chi phí vốn.
          </p>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={fetchOptions}
          disabled={loading}
          className="self-start sm:self-auto text-caption"
        >
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
          Tính lại
        </Button>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="p-4 rounded-card border border-border bg-surface space-y-3">
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="p-4 rounded-card bg-danger/10 border border-danger/20 text-danger text-caption flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={fetchOptions}>
            Thử lại
          </Button>
        </div>
      )}

      {/* Content when ready */}
      {!loading && !error && data && (
        <>
          {/* Recommendation Banner */}
          {data.rank_reason && (
            <div className="p-3 rounded-card bg-primary/5 border border-primary/20 flex items-start space-x-2.5 text-caption">
              <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-semibold text-fg">Kết luận xếp hạng tối ưu:</span>
                <p className="text-muted leading-relaxed">{data.rank_reason}</p>
              </div>
            </div>
          )}

          {/* Grid of 4 options */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {data.options.map((opt) => {
              const isSelected = selectedOptionId === opt.option_id;
              const isSafe = opt.status === 'CONDITIONAL';

              return (
                <div
                  key={opt.option_id}
                  onClick={() => handleSelect(opt.option_id)}
                  className={`rounded-card p-4 border transition-all cursor-pointer flex flex-col justify-between space-y-3 relative ${
                    isSelected
                      ? 'border-primary ring-2 ring-primary/20 bg-primary/5 shadow-sm'
                      : 'border-border bg-surface hover:border-primary/50'
                  }`}
                >
                  {/* Top Badges */}
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-fg/10 text-fg font-mono">
                        #{opt.rank}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center space-x-1 ${
                          opt.badge_status === 'recommended'
                            ? 'bg-success/15 text-success border border-success/30'
                            : opt.badge_status === 'warning'
                            ? 'bg-danger/15 text-danger border border-danger/30'
                            : opt.badge_status === 'caution'
                            ? 'bg-warning/15 text-warning border border-warning/30'
                            : 'bg-muted/10 text-muted border border-border'
                        }`}
                      >
                        {opt.is_recommended && <Sparkles className="w-3 h-3 text-success shrink-0" />}
                        <span>{opt.badge_label}</span>
                      </span>
                    </div>

                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      </span>
                    )}
                  </div>

                  {/* Title & Tagline */}
                  <div>
                    <h4 className="text-body font-semibold text-fg leading-snug">
                      {opt.title}
                    </h4>
                    <p className="text-caption text-muted mt-1 leading-relaxed line-clamp-2">
                      {opt.tagline}
                    </p>
                  </div>

                  {/* Financial Specs */}
                  <div className="p-2.5 rounded-button bg-bg border border-border space-y-1.5 text-caption font-mono">
                    <div className="flex justify-between items-center">
                      <span className="text-muted font-sans text-caption">Tổng tiền hàng:</span>
                      <strong className="text-fg tabular-nums">{formatVnd(opt.total_cost_vnd)}</strong>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted font-sans text-caption">Tiền mặt Ngày 0:</span>
                      <span className="text-fg tabular-nums">{formatVnd(opt.day0_cash_required_vnd)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted font-sans text-caption">Số dư thấp nhất:</span>
                      <span
                        className={`tabular-nums font-semibold ${
                          opt.min_balance_vnd < 0
                            ? 'text-danger'
                            : isSafe
                            ? 'text-success'
                            : 'text-warning'
                        }`}
                      >
                        {formatVnd(opt.min_balance_vnd)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted font-sans text-caption">Trạng thái:</span>
                      <span
                        className={`text-[11px] font-sans font-semibold px-1.5 py-0.5 rounded ${
                          isSafe
                            ? 'bg-success/10 text-success'
                            : 'bg-danger/10 text-danger'
                        }`}
                      >
                        {isSafe ? 'An toàn (CONDITIONAL)' : 'Rủi ro (REJECTED)'}
                      </span>
                    </div>
                    {opt.trade_credit_implied_annual_rate_pct != null && (
                      <div className="flex justify-between items-center">
                        <span className="text-muted font-sans text-caption">Lãi suất vốn ngầm:</span>
                        <span className="text-warning tabular-nums">
                          {formatPct(opt.trade_credit_implied_annual_rate_pct)}/năm
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-1 border-t border-border/60">
                      <span className="text-muted font-sans text-caption">Lịch chi:</span>
                      <span className="text-fg font-sans text-[11px] truncate max-w-[130px]" title={opt.schedule_description}>
                        {opt.schedule_description}
                      </span>
                    </div>
                  </div>

                  {/* Pros & Cons */}
                  <div className="space-y-1 text-caption">
                    <div className="text-success text-caption flex items-start space-x-1">
                      <span className="font-semibold shrink-0">+</span>
                      <span className="leading-tight line-clamp-2">{opt.pros}</span>
                    </div>
                    <div className="text-muted text-caption flex items-start space-x-1">
                      <span className="font-semibold shrink-0">−</span>
                      <span className="leading-tight line-clamp-2">{opt.cons}</span>
                    </div>
                  </div>

                  {/* Select Button */}
                  <div className="pt-2">
                    <Button
                      variant={isSelected ? 'primary' : 'secondary'}
                      size="sm"
                      className="w-full text-caption"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelect(opt.option_id);
                      }}
                    >
                      {isSelected ? 'Đang chọn' : 'Chọn phương án'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
};
