import React, { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, ArrowRight, CheckCircle2, ChevronDown, ChevronUp, MessageSquare, Sparkles } from 'lucide-react';
import { Button } from '../common';
import { api } from '../../services/api';
import type { CfoInsightsResponse, CfoInsightItem } from '../../types';

interface ProactiveCfoBannerProps {
  quoteId?: string;
  sku?: string;
  initialCashVnd?: number;
  minReserveVnd?: number;
  morphosStatus?: string;
  negativeMilestones?: any[];
  endingCashBalanceVnd?: number;
  tradeCreditImpliedAnnualRatePct?: number;
  onAskAdvisor?: (prompt: string) => void;
}

export function ProactiveCfoBanner({
  quoteId,
  sku,
  initialCashVnd,
  minReserveVnd,
  morphosStatus,
  negativeMilestones,
  endingCashBalanceVnd,
  tradeCreditImpliedAnnualRatePct,
  onAskAdvisor,
}: ProactiveCfoBannerProps) {
  const [data, setData] = useState<CfoInsightsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);

  useEffect(() => {
    void loadInsights();
  }, [quoteId, initialCashVnd, minReserveVnd, morphosStatus, negativeMilestones, tradeCreditImpliedAnnualRatePct]);

  const loadInsights = async () => {
    setIsLoading(true);
    try {
      const res = await api.getCfoInsights({
        quote_id: quoteId,
        sku,
        initial_cash_vnd: initialCashVnd,
        min_reserve_vnd: minReserveVnd,
        morphos_status: morphosStatus,
        negative_milestones: negativeMilestones || [],
        ending_cash_balance_vnd: endingCashBalanceVnd,
        trade_credit_implied_annual_rate_pct: tradeCreditImpliedAnnualRatePct,
      });
      setData(res);
    } catch {
      // Fallback local
      setData({
        headline: 'Cảnh báo CFO: Cần chú ý mốc thâm hụt tiền mặt trước khi đặt đơn.',
        overall_health_score: 75,
        insights: [
          {
            insight_id: 'CFO_FALLBACK_1',
            severity: 'WARNING',
            title: 'Lệch pha thu chi TMĐT',
            summary: 'Tiền hàng phải trả cho xưởng trước khi sàn Shopee/TikTok thanh toán.',
            detail: 'Đàm phán chia đôi lô hàng hoặc hoãn 14 ngày để số dư tiền mặt luôn dương.',
            action_label: 'Hỏi AI cách xử lý',
            action_prompt: 'Làm thế nào để tránh đứt gãy dòng tiền khi tiền sàn về trễ?',
          },
        ],
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!data || !data.insights.length) return null;

  const scoreColor =
    data.overall_health_score >= 80
      ? 'border-success/30 bg-success/10 text-success'
      : data.overall_health_score >= 50
      ? 'border-warning/30 bg-warning/10 text-warning'
      : 'border-danger/30 bg-danger/10 text-danger';

  return (
    <section className="rounded-card border border-border bg-surface p-4 shadow-card sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-primary/20 bg-gradient-to-br from-primary/15 to-primary/5 p-1">
            <img src="/mascots/mascot-megaphone.webp" alt="" className="size-full object-contain" width={40} height={40} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold tracking-wide text-fg">Cố vấn trưởng AI</h3>
              <span className="text-caption text-muted">Virtual CFO</span>
              <span aria-label={`Điểm sức khỏe ${data.overall_health_score} trên 100`} className={`rounded-control border px-2.5 py-1 font-mono text-caption font-bold ${scoreColor}`}>
                {data.overall_health_score}<span className="font-medium opacity-70"> / 100</span>
              </span>
            </div>
            <p className="mt-1 text-sm font-medium leading-relaxed text-fg">{data.headline}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
          aria-controls="cfo-insights"
          className="focus-ring inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-control border border-border px-3 text-xs font-semibold text-muted transition-colors hover:border-primary/30 hover:bg-surface-2 hover:text-fg sm:self-center"
        >
          <span>{isExpanded ? 'Thu gọn' : `Xem ${data.insights.length} cảnh báo`}</span>
          {isExpanded ? <ChevronUp className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
        </button>
      </div>

      {isExpanded && (
        <div id="cfo-insights" className={`mt-4 grid gap-3 border-t border-border pt-4 ${data.insights.length === 1 ? 'grid-cols-1' : 'sm:grid-cols-2 xl:grid-cols-3'}`}>
          {data.insights.map((ins: CfoInsightItem) => {
            const isSingleInsight = data.insights.length === 1;
            const severityStyle =
              ins.severity === 'CRITICAL'
                ? 'border-danger/25 bg-danger/10 text-danger'
                : ins.severity === 'WARNING'
                ? 'border-warning/25 bg-warning/10 text-warning'
                : ins.severity === 'OPPORTUNITY'
                ? 'border-success/25 bg-success/10 text-success'
                : 'border-primary/20 bg-primary/10 text-primary';
            const SeverityIcon = ins.severity === 'CRITICAL' ? AlertTriangle : ins.severity === 'WARNING' ? AlertCircle : CheckCircle2;

            return (
              <article
                key={ins.insight_id}
                className={`flex min-w-0 gap-4 rounded-control border border-border bg-surface-2/70 p-4 transition-colors hover:border-primary/30 ${isSingleInsight ? 'flex-col sm:flex-row sm:items-center sm:justify-between' : 'flex-col'}`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-control border ${severityStyle}`}>
                    <SeverityIcon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-control border px-2 py-0.5 text-2xs font-bold uppercase tracking-wide ${severityStyle}`}>
                        {ins.severity === 'CRITICAL'
                          ? 'NGUY CẤP'
                          : ins.severity === 'WARNING'
                          ? 'CẢNH BÁO'
                          : ins.severity === 'OPPORTUNITY'
                          ? 'CƠ HỘI'
                          : ins.severity}
                      </span>
                      <h4 className="text-sm font-semibold leading-snug text-fg">{ins.title}</h4>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-fg">{ins.summary}</p>
                    {ins.detail !== ins.summary && <p className="mt-1 text-caption leading-relaxed text-muted">{ins.detail}</p>}
                  </div>
                </div>

                {onAskAdvisor && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onAskAdvisor(ins.action_prompt)}
                    leftIcon={<MessageSquare className="size-3.5" />}
                    rightIcon={<ArrowRight className="size-3.5" />}
                    className="shrink-0 self-start sm:self-center"
                  >
                    {ins.action_label}
                  </Button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
