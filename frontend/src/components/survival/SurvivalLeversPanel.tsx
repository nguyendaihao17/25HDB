import React, { useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, ChevronUp, Clock, Compass, ShieldCheck, Zap } from 'lucide-react';
import { Card, Button } from '../common';
import { formatVnd } from '../../utils/formatters';
import type { SurvivalLeversResponse, SurvivalLever } from '../../types';

interface SurvivalLeversPanelProps {
  leversData: SurvivalLeversResponse | null;
  isLoading?: boolean;
  onApplyLever?: (lever: SurvivalLever) => void;
  appliedLeverId?: string | null;
}

export function SurvivalLeversPanel({
  leversData,
  isLoading = false,
  onApplyLever,
  appliedLeverId = null,
}: SurvivalLeversPanelProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <Card className="border-border p-6 text-center">
        <p className="text-sm text-muted animate-pulse">Đang lượng hóa các đòn bẩy sinh tồn…</p>
      </Card>
    );
  }

  if (!leversData || !leversData.levers.length) {
    return (
      <Card className="border-border p-6 text-center">
        <p className="text-sm text-muted">Chưa có dữ liệu đòn bẩy. Vui lòng bấm "Phân tích Runway & Đòn bẩy".</p>
      </Card>
    );
  }

  const toggleExpand = (id: string) => {
    setExpandedId(prev => (prev === id ? null : id));
  };

  return (
    <Card className="survival-analysis-card border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-h3 font-semibold text-fg flex items-center gap-2">
            <Compass className="size-5 text-primary" />
            Đòn bẩy sinh tồn: Làm gì để sống thêm?
          </h3>
          <p className="text-caption text-muted">
            Xếp hạng theo số ngày ước tính từ mô phỏng lịch thu–chi; đây không phải cam kết kết quả thực tế.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <Zap className="size-3.5" aria-hidden="true" /> Mô phỏng theo quy tắc
        </span>
      </div>

      {leversData.ai_strategic_brief && (
        <div className="mb-4 flex items-start gap-3 rounded-card border border-primary/20 bg-primary/5 p-4 text-sm text-fg">
          <span className="grid size-9 shrink-0 place-items-center rounded-control border border-primary/15 bg-primary/10 text-primary">
            <Zap className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-caption font-semibold text-primary">Tóm tắt mô phỏng</p>
            <p className="mt-1 leading-relaxed">{leversData.ai_strategic_brief}</p>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {leversData.levers.map((lever: SurvivalLever, index: number) => {
          const isExpanded = expandedId === lever.lever_id;

          const diffColor =
            lever.difficulty === 'EASY'
              ? 'bg-success/15 text-success border-success/30'
              : lever.difficulty === 'MEDIUM'
              ? 'bg-warning/15 text-warning border-warning/30'
              : 'bg-danger/15 text-danger border-danger/30';

          const diffLabel =
            lever.difficulty === 'EASY' ? 'Dễ làm' : lever.difficulty === 'MEDIUM' ? 'Trung bình' : 'Khó thương lượng';

          return (
            <div
              key={lever.lever_id}
              className="rounded-panel border border-border bg-surface-2/40 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-card overflow-hidden"
            >
              <button
                type="button"
                className="flex min-h-14 w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-surface-2/70"
                onClick={() => toggleExpand(lever.lever_id)}
                aria-expanded={isExpanded}
                aria-controls={`survival-lever-details-${index}`}
              >
                <span className="flex min-w-0 items-center gap-3.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 font-mono text-xs font-bold text-primary shadow-2xs">
                    #{index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
                      {lever.action_title}
                      {lever.is_combo && (
                        <span className="rounded-full bg-primary/15 border border-primary/30 px-2 py-0.5 text-[10px] font-bold text-primary">
                          Đa đòn bẩy cộng hưởng
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-2xs text-muted">
                      Dòng tiền dịch chuyển (ước tính): <strong className="text-fg">{formatVnd(lever.cash_freed_vnd)}</strong>
                    </span>
                  </span>
                </span>

                <span className="flex shrink-0 items-center gap-2 sm:gap-3">
                  <span className="rounded-full bg-success/15 border border-success/30 px-3 py-1 font-mono text-sm font-extrabold text-success shadow-2xs">
                    Ước tính +{lever.delta_days_survived} ngày
                  </span>
                  <span className={`sr-only rounded-control border px-2.5 py-0.5 text-2xs font-semibold sm:not-sr-only sm:inline-flex ${diffColor}`}>
                    {diffLabel}
                  </span>
                  {isExpanded ? <ChevronUp className="size-4 text-muted" aria-hidden="true" /> : <ChevronDown className="size-4 text-muted" aria-hidden="true" />}
                </span>
              </button>

              <div
                id={`survival-lever-details-${index}`}
                hidden={!isExpanded}
                className="space-y-3 border-t border-border bg-surface px-4 py-3 text-xs"
              >
                  <div>
                    <span className="font-semibold text-fg block mb-1">Các bước hành động khuyến nghị:</span>
                    <ul className="space-y-1 pl-4 list-disc text-muted">
                      {lever.action_steps.map((st, i) => (
                        <li key={i}>{st}</li>
                      ))}
                    </ul>
                  </div>

                  {lever.trade_off && (
                    <div className="rounded-control bg-warning/10 border border-warning/20 p-2.5 text-2xs text-warning">
                      <strong>Điểm đánh đổi (Trade-off): </strong> {lever.trade_off}
                    </div>
                  )}

                  {onApplyLever && (
                    <div className="flex items-center justify-end pt-1">
                      <Button
                        type="button"
                        variant={appliedLeverId === lever.lever_id ? 'primary' : 'secondary'}
                        size="sm"
                        onClick={() => onApplyLever(lever)}
                        leftIcon={appliedLeverId === lever.lever_id ? <Check className="size-3.5" /> : <ArrowUpRight className="size-3.5" />}
                      >
                        {appliedLeverId === lever.lever_id ? 'Đang mô phỏng đòn bẩy này' : 'Áp dụng thử vào Runway'}
                      </Button>
                    </div>
                  )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-4 text-2xs text-muted italic">
        * {leversData.disclaimer}
      </p>
    </Card>
  );
}
