import { useState, useCallback, useEffect } from 'react';
import { AlertCircle, CheckCircle2, ClipboardCopy, MessageSquareDiff, Users, XCircle } from 'lucide-react';
import { Card, Button, SectionHeader, Skeleton } from '../common';
import { api } from '../../services/api';
import type { NegotiationMessagesResponse, NegotiationStrategyItem, MorphosPlan } from '../../types';
import { NegotiationSimulatorModal } from '../negotiation/NegotiationSimulatorModal';

interface NegotiationAdvisorPanelProps {
  quoteId?: string;
  rawPlanRequest?: MorphosPlan;
}

const STRATEGY_LABELS: Record<string, string> = {
  DEFER_PAYMENT: 'Dãn kỳ thanh toán',
  PRICE_DISCOUNT: 'Giảm giá',
  SPLIT_SHIPMENT: 'Chia lô hàng',
  // fallback for backend IDs
  CASHFLOW_FIRST: 'Dãn kỳ thanh toán',
  DISCOUNT_TRADE: 'Giảm giá',
};

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for environments without clipboard API
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [text]);

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => void handleCopy()}
      leftIcon={copied ? <CheckCircle2 className="size-3.5 text-success" /> : <ClipboardCopy className="size-3.5" />}
      aria-label="Sao chép nội dung"
    >
      {copied ? 'Đã sao chép' : 'Sao chép nội dung'}
    </Button>
  );
}

function StrategyCard({ item }: { item: NegotiationStrategyItem }) {
  const label = STRATEGY_LABELS[item.strategy_id] ?? item.title;

  return (
    <div
      className={[
        'rounded-card border p-4 space-y-3',
        item.feasible
          ? 'border-success/30 bg-success/5'
          : 'border-border bg-surface-2 opacity-80',
      ].join(' ')}
      aria-label={`Chiến lược: ${label}`}
    >
      {/* Header row */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <h3 className="text-sm font-semibold text-fg leading-snug">{item.title || label}</h3>
          <p className="text-caption text-muted">{item.target_metric}</p>
          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${item.draft_source === 'gemini' ? 'border-primary/20 bg-primary/5 text-primary' : 'border-border bg-surface text-muted'}`}>
            {item.draft_source === 'gemini' ? 'Gemini đã trau chuốt' : 'Mẫu theo quy tắc'}
          </span>
        </div>
        {/* Feasibility badge */}
        {item.feasible ? (
          <span
            role="status"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success"
          >
            <CheckCircle2 className="size-3" aria-hidden="true" />
            Khả thi
          </span>
        ) : (
          <span
            role="status"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger"
          >
            <XCircle className="size-3" aria-hidden="true" />
            Không khả thi
          </span>
        )}
      </div>

      {/* Infeasibility reason */}
      {!item.feasible && item.infeasible_reason && (
        <p className="text-xs text-muted italic">{item.infeasible_reason}</p>
      )}

      {/* Message body */}
      <div className="space-y-1.5">
        <span className="text-caption font-medium text-muted">Nội dung đề nghị</span>
        <pre
          className="whitespace-pre-wrap break-words rounded-control border border-border bg-surface p-3 font-sans text-xs leading-relaxed text-fg"
          tabIndex={0}
        >
          {item.message_body}
        </pre>
      </div>

      {/* Copy button */}
      <div className="flex justify-end">
        <CopyButton text={item.message_body} />
      </div>
    </div>
  );
}

export function NegotiationAdvisorPanel({ quoteId, rawPlanRequest }: NegotiationAdvisorPanelProps) {
  const [data, setData] = useState<NegotiationMessagesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRoleplayOpen, setIsRoleplayOpen] = useState(false);

  useEffect(() => {
    setData(null);
    setError(null);
  }, [quoteId, rawPlanRequest?.sku, rawPlanRequest?.quantity, rawPlanRequest?.base_unit_price_vnd]);

  const generate = async () => {
    setLoading(true);
    setError(null);
    setData(null);
    try {
      // Build the payload: use rawPlanRequest if available, otherwise send quoteId wrapper
      const payload: Record<string, unknown> = rawPlanRequest
        ? { ...rawPlanRequest }
        : { quote_id: quoteId };
      const res = await api.getNegotiationMessages(payload);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi tạo đề nghị đàm phán');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="space-y-5">
      <SectionHeader
        title="Cố vấn đàm phán"
        description="MORPHOS tính và kiểm tra 3 chiến lược; Gemini có thể trau chuốt câu chữ của bản nháp."
        icon={<MessageSquareDiff className="size-4" />}
        action={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setIsRoleplayOpen(true)}
              leftIcon={<Users className="size-3.5" />}
            >
              Phòng tập đàm phán AI
            </Button>
            <Button
              size="sm"
              onClick={() => void generate()}
              isLoading={loading}
              disabled={loading}
            >
              Tạo đề nghị đàm phán
            </Button>
          </div>
        }
      />

      <p className="rounded-control border border-border bg-surface-2 px-3 py-2 text-xs leading-relaxed text-muted">
        Khi Gemini khả dụng, API nhận bản nháp có tên/mã hàng và văn cảnh; các số tiền, ngày và nguyên nhân thiếu hụt được thay bằng placeholder. Máy chủ gắn lại số liệu chính xác từ phép tính sau khi AI trả lời. Không có thư nào được tự gửi.
      </p>

      {/* Loading skeleton */}
      {loading && (
        <div role="status" aria-label="Đang tạo đề nghị đàm phán" className="space-y-3">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      )}

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-control border border-danger/20 bg-danger/10 p-3 text-sm text-danger"
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Strategy cards */}
      {data && (
        <div className="space-y-4">
          <p role="note" className="rounded-control border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed text-warning">
            Bản nháp có thể nêu ngày và số tiền thiếu so với mức dự phòng nội bộ. Hãy rà soát, cân nhắc thông tin nhạy cảm và sửa nội dung trước khi tự gửi cho nhà cung cấp.
          </p>
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-semibold text-fg">{data.product_name}</h2>
            <span className="font-mono text-xs text-muted">{data.sku}</span>
          </div>

          <div className="space-y-4">
            {data.strategies.map(item => (
              <StrategyCard key={item.strategy_id} item={item} />
            ))}
          </div>
        </div>
      )}

      {/* Empty prompt */}
      {!data && !loading && !error && (
        <div className="rounded-xl border border-dashed border-border bg-surface-2 py-8 text-center">
          <MessageSquareDiff className="mx-auto mb-2 size-8 text-muted/50" aria-hidden="true" />
          <p className="text-sm text-muted">
            Nhấn <strong>Tạo đề nghị đàm phán</strong> để sinh nháp tin nhắn gửi nhà cung cấp.
          </p>
        </div>
      )}

      {/* Disclaimer */}
      <p className="rounded-control border border-border bg-surface-2 px-3 py-2 text-xs text-muted">
        ⚠️ <strong>Bản nháp</strong> — Người dùng kiểm tra giá, số lượng, ngày và điều khoản trước khi tự gửi cho nhà cung cấp.
      </p>

      <NegotiationSimulatorModal
        isOpen={isRoleplayOpen}
        onClose={() => setIsRoleplayOpen(false)}
        quoteContext={{
          quoteId,
          productName: rawPlanRequest?.product_name || data?.product_name,
          unitPriceVnd: rawPlanRequest?.base_unit_price_vnd,
          moq: rawPlanRequest?.moq,
        }}
      />
    </Card>
  );
}
