import React, { useState } from 'react';
import { RefreshCw, RotateCcw, TrendingUp, AlertTriangle, CheckCircle, Info } from 'lucide-react';
import { Card, Button } from '../common';
import { api } from '../../services/api';
import type { CccMetrics } from '../../types';

export function CccCalculatorPanel() {
  const [dio, setDio] = useState<number>(35);
  const [dso, setDso] = useState<number>(14);
  const [dpo, setDpo] = useState<number>(20);
  const [metrics, setMetrics] = useState<CccMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleCompute = async () => {
    setIsLoading(true);
    try {
      const res = await api.computeCcc({ dio_days: dio, dso_days: dso, dpo_days: dpo });
      setMetrics(res);
    } catch {
      // Fallback local calc
      const ccc = dio + dso - dpo;
      setMetrics({
        dio_days: dio,
        dso_days: dso,
        dpo_days: dpo,
        ccc_days: ccc,
        interpretation:
          ccc <= 0
            ? 'Mô hình kinh doanh dùng vốn của nhà cung cấp để tăng trưởng.'
            : ccc <= 30
            ? 'Vòng quay tiền mặt lành mạnh.'
            : 'Cảnh báo nguy cơ đọng vốn kéo dài.',
        recommendation: 'Đàm phán tăng DPO và rút ngắn DIO để giải phóng dòng tiền.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const calculatedCcc = dio + dso - dpo;

  return (
    <Card className="border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-h3 font-semibold text-fg flex items-center gap-2">
            <RefreshCw className="size-5 text-primary" />
            Vòng quay tiền mặt (Cash Conversion Cycle - CCC)
          </h3>
          <p className="text-caption text-muted">
            Đo lường số ngày tiền mặt bị "giam cầm" từ lúc trả tiền nhà cung cấp đến lúc nhận tiền từ sàn Shopee/TikTok.
          </p>
        </div>
        <span className="font-mono text-xs text-muted">
          Công thức: <strong className="text-fg">DIO + DSO − DPO</strong>
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {/* DIO */}
        <div className="rounded-panel border border-border bg-surface-2/40 p-4">
          <label className="text-caption font-semibold text-muted block mb-1">
            1. DIO — Số ngày tồn kho (bán hết hàng)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={dio}
              onChange={(e) => setDio(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-control border border-border bg-surface px-3 py-1.5 font-mono text-base font-bold text-fg"
            />
            <span className="text-xs text-muted">ngày</span>
          </div>
          <span className="text-2xs text-muted mt-1 block">Thời gian từ lúc nhập kho đến lúc bán hết</span>
        </div>

        {/* DSO */}
        <div className="rounded-panel border border-border bg-surface-2/40 p-4">
          <label className="text-caption font-semibold text-muted block mb-1">
            2. DSO — Số ngày chờ thu tiền sàn TMĐT
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={dso}
              onChange={(e) => setDso(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-control border border-border bg-surface px-3 py-1.5 font-mono text-base font-bold text-fg"
            />
            <span className="text-xs text-muted">ngày</span>
          </div>
          <span className="text-2xs text-muted mt-1 block">Từ lúc giao đơn đến khi tiền đối soát về ví</span>
        </div>

        {/* DPO */}
        <div className="rounded-panel border border-border bg-surface-2/40 p-4">
          <label className="text-caption font-semibold text-muted block mb-1">
            3. DPO — Số ngày nợ nhà cung cấp
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={dpo}
              onChange={(e) => setDpo(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-control border border-border bg-surface px-3 py-1.5 font-mono text-base font-bold text-fg"
            />
            <span className="text-xs text-muted">ngày</span>
          </div>
          <span className="text-2xs text-muted mt-1 block">Thời gian từ lúc nhận hàng đến lúc thanh toán hết</span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
        <Button variant="secondary" onClick={handleCompute} disabled={isLoading}>
          {isLoading ? 'Đang tính toán…' : 'Phân tích vòng quay tiền'}
        </Button>

        <div className="flex items-center gap-3">
          <span className="text-sm text-muted">Chu kỳ chuyển đổi tiền mặt (CCC):</span>
          <span
            className={`font-mono text-2xl font-extrabold ${
              calculatedCcc <= 0 ? 'text-success' : calculatedCcc <= 30 ? 'text-primary' : 'text-danger'
            }`}
          >
            {calculatedCcc > 0 ? `+${calculatedCcc}` : calculatedCcc} ngày
          </span>
        </div>
      </div>

      {metrics && (
        <div className="mt-4 rounded-panel border border-border bg-surface-2/60 p-4 text-xs space-y-2">
          <div className="flex items-start gap-2 text-fg">
            <Info className="size-4 shrink-0 text-primary mt-0.5" />
            <p className="font-medium">{metrics.interpretation}</p>
          </div>
          <p className="text-muted pl-6">
            <strong>Đề xuất tài chính: </strong> {metrics.recommendation}
          </p>
        </div>
      )}
    </Card>
  );
}
