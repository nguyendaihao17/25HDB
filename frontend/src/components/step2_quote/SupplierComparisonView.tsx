import React, { useState, useEffect, useRef } from 'react';
import { Layers, CheckCircle2, AlertTriangle, Award, RefreshCw, BarChart2 } from 'lucide-react';
import { ToggleButton } from '@astryxdesign/core/ToggleButton';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Card, Button, EmptyState, StatusBadge } from '../common';
import { api, isAuthRequiredError } from '../../services/api';
import type { ConfirmedQuoteItem, SupplierComparisonResponse } from '../../types';
import { formatCompactVnd, formatVnd } from '../../utils/formatters';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useReducedMotion } from 'framer-motion';
import { chartAxis, chartGrid, ChartTooltip } from '../common/ChartTooltip';

interface SupplierComparisonViewProps {
  currentQuoteId?: string;
  onSelectQuote?: (quoteId: string) => void;
}

export const SupplierComparisonView: React.FC<SupplierComparisonViewProps> = ({ currentQuoteId, onSelectQuote }) => {
  const [confirmedQuotes, setConfirmedQuotes] = useState<ConfirmedQuoteItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<SupplierComparisonResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingQuotes, setLoadingQuotes] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const comparisonRequest = useRef(0);
  const reduceMotion = useReducedMotion();

  const loadQuotes = async () => {
    setLoadingQuotes(true);
    setLoadError(false);
    setAuthRequired(false);
    try {
      const list = await api.listConfirmedQuotes();
      if (list.length >= 2) {
        setConfirmedQuotes(list);
        if (selectedIds.length === 0) {
          setSelectedIds(list.slice(0, Math.min(3, list.length)).map(q => q.quote_id));
        }
      } else {
        try {
          const samples = await api.listSampleQuotes();
          const combined = [...list, ...samples.filter(s => !list.some(q => q.quote_id === s.quote_id))];
          setConfirmedQuotes(combined);
          if (combined.length >= 2 && selectedIds.length === 0) {
            setSelectedIds(combined.slice(0, Math.min(3, combined.length)).map(q => q.quote_id));
          }
        } catch (sampleErr) {
          setConfirmedQuotes(list);
          if (list.length < 2) {
            if (isAuthRequiredError(sampleErr)) setAuthRequired(true);
            else setLoadError(true);
          }
        }
      }
    } catch (confirmedErr) {
      try {
        const samples = await api.listSampleQuotes();
        setConfirmedQuotes(samples);
        if (samples.length >= 2 && selectedIds.length === 0) {
          setSelectedIds(samples.slice(0, Math.min(3, samples.length)).map(q => q.quote_id));
        }
      } catch (sampleErr) {
        setConfirmedQuotes([]);
        if (isAuthRequiredError(confirmedErr) || isAuthRequiredError(sampleErr)) {
          setAuthRequired(true);
        } else {
          setLoadError(true);
        }
      }
    } finally {
      setLoadingQuotes(false);
    }
  };

  useEffect(() => {
    void loadQuotes();
  }, [currentQuoteId]);

  const toggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      if (selectedIds.length <= 2) {
        return; // Cần ít nhất 2 báo giá
      }
      setSelectedIds(selectedIds.filter(x => x !== id));
    } else {
      if (selectedIds.length >= 5) {
        return; // Tối đa 5 báo giá
      }
      setSelectedIds([...selectedIds, id]);
    }
  };

  const runComparison = async () => {
    if (selectedIds.length < 2) return;
    const request = ++comparisonRequest.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.compareSuppliers(selectedIds);
      if (request === comparisonRequest.current) setComparison(res);
    } catch (err) {
      if (request === comparisonRequest.current) setError(err instanceof Error ? err.message : 'Lỗi khi so sánh báo giá');
    } finally {
      if (request === comparisonRequest.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedIds.length >= 2) {
      void runComparison();
    }
  }, [selectedIds]);

  if (loadingQuotes || loadError || authRequired || confirmedQuotes.length < 2) {
    return (
      <Card className="quote-comparison-state border-t-2 border-t-[rgb(var(--step-accent)/.55)]">
        {loadingQuotes ? (
          <div role="status" className="mx-auto flex min-h-40 max-w-md flex-col items-center justify-center gap-3 text-center">
            <ProgressBar isIndeterminate label="Đang tải báo giá đã xác nhận…" className="workspace-progress w-full max-w-48" />
            <p className="text-sm text-muted">Đang chuẩn bị danh sách để so sánh.</p>
          </div>
        ) : authRequired ? (
          <EmptyState
            icon={<Layers className="size-5" />}
            title="Đăng nhập để so sánh báo giá đã lưu"
            description="Đăng nhập để tải danh sách báo giá đã xác nhận và bảng đối chiếu chi phí vốn. Bạn vẫn có thể dán và phân tích báo giá ở phía trên."
            className="min-h-40 border-0 bg-transparent py-5"
          />
        ) : loadError ? (
          <div className="mx-auto flex min-h-40 max-w-lg flex-col items-center justify-center gap-3 text-center" role="alert">
            <span className="grid size-11 place-items-center rounded-control bg-warning/10 text-warning">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-fg">Chưa tải được danh sách báo giá</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted">Kiểm tra kết nối máy chủ rồi thử tải lại. Bạn vẫn có thể tiếp tục nhập và xác nhận báo giá ở phía trên.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void loadQuotes()} leftIcon={<RefreshCw className="size-3.5" />}>Thử tải lại</Button>
          </div>
        ) : (
          <EmptyState icon={<Layers className="size-5" />} title="Chưa đủ báo giá để so sánh" description="Cần ít nhất hai báo giá đã xác nhận. Hãy hoàn tất báo giá hiện tại rồi thêm báo giá tiếp theo." className="min-h-40 border-0 bg-transparent py-5" />
        )}
      </Card>
    );
  }

  const chartColor = 'rgb(var(--step-accent))';
  const chartData = comparison?.items ?? [];
  const highlights = [
    { label: 'Giá về kho thấp nhất', item: chartData.find(item => item.quote_id === comparison?.best_unit_cost_quote_id), metric: 'landed_cost_per_unit_vnd' },
    { label: 'Số dư tối thiểu cao nhất', item: chartData.find(item => item.quote_id === comparison?.safest_cashflow_quote_id), metric: 'min_balance_vnd' },
  ] as const;

  return (
    <Card id="supplier-comparison" className="quote-comparison-card scroll-mt-24 space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="section-icon" aria-hidden="true"><Layers className="size-5" /></span>
            <h2>So sánh nhà cung cấp</h2>
          </div>
          <p className="text-xs text-muted mt-1">
            Đối chiếu giá về kho, số dư tiền mặt và chi phí vốn của từng báo giá.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={runComparison}
          disabled={loading || selectedIds.length < 2}
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Tính toán lại
        </Button>
      </div>

      <div role="group" aria-label="Báo giá dùng để so sánh" className="workspace-tinted-panel space-y-2 rounded-card border border-border p-3 sm:p-4">
        <div className="text-sm font-medium text-muted">Chọn 2–5 báo giá ({selectedIds.length} đã chọn)</div>
        <div className="flex flex-wrap gap-2.5">
          {confirmedQuotes.map(q => {
            const isSelected = selectedIds.includes(q.quote_id);
            const payload = q.payload || {};
            const supplier = payload.supplier_name || q.quote_id;
            const unitPrice = formatVnd(payload.base_unit_price_vnd);
            const isConfirmed = Boolean(q.content_hash || payload.confirmed !== false);
            const isSample = q.source === 'sample' || payload.source === 'sample';
            const canToggle = isSelected ? selectedIds.length > 2 : selectedIds.length < 5;

            return (
              <ToggleButton
                key={q.quote_id}
                label={`${supplier}, ${unitPrice}${isSample ? ', dữ liệu mẫu' : ''}${!isConfirmed ? ', chưa xác nhận' : ''}`}
                isPressed={isSelected}
                onPressedChange={() => toggleSelect(q.quote_id)}
                aria-disabled={!canToggle}
                tooltip={canToggle ? undefined : isSelected ? 'Giữ ít nhất 2 báo giá' : 'Chọn tối đa 5 báo giá'}
                className="quote-toggle"
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {isSelected && <CheckCircle2 className="size-3.5 shrink-0 text-primary" aria-hidden="true" />}
                  <span>{supplier}</span>
                  <span className="tabular-nums text-muted">{unitPrice}</span>
                  {isSample && <span className="rounded border border-warning/20 bg-warning/10 px-1.5 py-0.5 text-caption text-warning">Dữ liệu mẫu</span>}
                  {!isConfirmed && <span className="text-caption text-warning">Chưa xác nhận</span>}
                </span>
              </ToggleButton>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/20 bg-danger/5 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3" role="alert">
          <div className="flex items-start gap-3">
            <div className="size-8 rounded-lg bg-danger/10 grid place-items-center text-danger shrink-0">
              <AlertTriangle className="size-4" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-fg">Chưa thể so sánh báo giá</h4>
              <p className="mt-0.5 text-xs text-muted">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void runComparison()} leftIcon={<RefreshCw className="size-3.5" />}>
            Thử lại
          </Button>
        </div>
      )}

      {loading && <ProgressBar isIndeterminate label="Đang cập nhật kết quả so sánh…" className="workspace-progress" />}
      {comparison && !loading && !error && (
        <div className="advisor-reveal space-y-5">
          <div className="p-4 rounded-xl bg-surface-2 border border-border shadow-sm flex items-start gap-3">
            <Award className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-semibold text-fg">Kết quả so sánh</div>
              <p className="text-sm text-muted leading-relaxed">{comparison.comparison_summary}</p>
            </div>
          </div>

          {highlights.some(({ item }) => item) && <dl className="grid gap-3 sm:grid-cols-2">
            {highlights.map(({ label, item, metric }) => item && (
              <div key={metric} className="workspace-tinted-panel rounded-card border border-border p-4 sm:p-5">
                <dt className="text-caption text-muted">{label}</dt>
                <dd className={`my-1 break-words font-display text-h2 tabular-nums ${item[metric] < 0 ? 'text-danger' : 'text-fg'}`}>{formatVnd(item[metric])}</dd>
                <dd className="break-words text-caption text-muted">{item.supplier_name} · {item.sku}</dd>
              </div>
            ))}
          </dl>}
          <div className="focus-ring overflow-x-auto overscroll-x-contain rounded-card border border-border [scrollbar-width:thin]" tabIndex={0} role="region" aria-label="Bảng so sánh báo giá">
            <table className="finance-table min-w-[780px] text-left">
              <thead>
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Hạng</th>
                  <th className="py-2.5 px-3 font-semibold">Nhà cung cấp</th>
                  <th className="numeric font-semibold">Giá về kho / đv</th>
                  <th className="numeric font-semibold">Tổng chi phí</th>
                  <th className="py-2.5 px-3 font-semibold">Trạng thái MORPHOS</th>
                  <th className="numeric font-semibold">Số dư tối thiểu</th>
                  <th className="numeric font-semibold">Chi phí vốn ngầm</th>
                  <th className="py-2.5 px-3 font-semibold">Rủi ro điều khoản</th>
                  {onSelectQuote && <th className="text-right font-semibold">Thao tác</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {comparison.items.map(item => {
                  const isTop = item.is_recommended;
                  return (
                    <tr
                      key={item.quote_id}
                      className={isTop ? 'bg-primary/5' : ''}
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex size-6 items-center justify-center rounded-full text-caption font-semibold ${isTop ? 'bg-primary/10 text-primary' : 'bg-surface-2 text-muted'}`}
                          >
                            {item.rank}
                          </span>
                          {isTop && (
                            <span className="text-caption font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              Khuyến nghị
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-fg flex items-center gap-1.5">
                          <span>{item.supplier_name}</span>
                          {item.source === 'sample' && (
                            <span className="px-1.5 py-0.5 rounded text-caption font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              Dữ liệu mẫu
                            </span>
                          )}
                        </div>
                        <div className="text-caption text-muted">
                          {item.sku} &bull; {item.quantity.toLocaleString('vi-VN')} {item.unit}
                        </div>
                      </td>
                      <td className="numeric whitespace-nowrap font-semibold">
                        {formatVnd(item.landed_cost_per_unit_vnd)}
                      </td>
                      <td className="numeric whitespace-nowrap text-muted">
                        {formatVnd(item.total_landed_cost_vnd)}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={item.morphos_status} />
                      </td>
                      <td
                        className={`numeric whitespace-nowrap font-medium ${item.min_balance_vnd < 0 ? 'text-danger' : ''}`}
                      >
                        {formatVnd(item.min_balance_vnd)}
                      </td>
                      <td className="numeric whitespace-nowrap text-muted">
                        {formatVnd(item.implicit_capital_cost_vnd)}
                      </td>
                      <td className="py-2.5 px-3">
                        {item.clause_risks_count > 0 ? (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {item.clause_risks_count} cảnh báo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Không có cảnh báo
                          </span>
                        )}
                      </td>
                      {onSelectQuote && (
                        <td className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onSelectQuote(item.quote_id)}
                            className="text-xs h-7"
                          >
                            Chọn
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-caption text-muted lg:hidden">Vuốt ngang bảng để xem các cột còn lại.</p>

          <figure className="finance-chart min-w-0 rounded-card border border-border bg-surface-2 p-3 sm:p-4">
            <figcaption className="flex items-center gap-2 text-sm font-semibold">
              <BarChart2 className="size-4 text-primary" aria-hidden="true" /> Giá về kho mỗi đơn vị (VND)
            </figcaption>
            <div className="mt-3 h-56 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 2 }}>
                  <CartesianGrid {...chartGrid} />
                  <XAxis dataKey="rank" {...chartAxis} tickFormatter={rank => `Hạng ${rank}`} />
                  <YAxis {...chartAxis} width={72} tickFormatter={formatCompactVnd} />
                  <Tooltip cursor={{ fill: 'rgb(var(--primary) / .08)' }} content={({ active, payload }) => {
                    const item = payload?.[0]?.payload;
                    return <ChartTooltip active={active} title={item && `${item.supplier_name} · ${item.sku}`} rows={item ? [{ label: 'Giá về kho / đơn vị', color: chartColor, value: formatVnd(item.landed_cost_per_unit_vnd) }] : []} />;
                  }} />
                  <Bar dataKey="landed_cost_per_unit_vnd" name="Giá về kho / đơn vị" fill={chartColor} maxBarSize={72} radius={[5, 5, 0, 0]} isAnimationActive={!reduceMotion} animationDuration={350} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </figure>
        </div>
      )}
    </Card>
  );
};
