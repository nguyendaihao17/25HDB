import React, { useState, useEffect } from 'react';
import { Layers, CheckCircle2, AlertTriangle, ArrowUpDown, Award, RefreshCw, BarChart2 } from 'lucide-react';
import { Card, Button, StatusBadge } from '../common';
import { api } from '../../services/api';
import type { ConfirmedQuoteItem, SupplierComparisonResponse, SupplierComparisonItem } from '../../types';
import { formatVnd } from '../../utils/formatters';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';

interface SupplierComparisonViewProps {
  currentQuoteId?: string;
  onSelectQuote?: (quoteId: string) => void;
}

export const SupplierComparisonView: React.FC<SupplierComparisonViewProps> = ({ currentQuoteId, onSelectQuote }) => {
  const [confirmedQuotes, setConfirmedQuotes] = useState<ConfirmedQuoteItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<SupplierComparisonResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQuotes = async () => {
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
        } catch {
          setConfirmedQuotes(list);
        }
      }
    } catch (err) {
      console.error('Không thể tải danh sách báo giá:', err);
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
    setLoading(true);
    setError(null);
    try {
      const res = await api.compareSuppliers(selectedIds);
      setComparison(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi so sánh báo giá');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedIds.length >= 2) {
      void runComparison();
    }
  }, [selectedIds]);

  if (confirmedQuotes.length < 2) {
    return (
      <Card className="p-6 border-dashed border-border bg-card/50">
        <div className="flex flex-col items-center justify-center text-center py-6">
          <Layers className="w-10 h-10 text-muted-foreground/60 mb-3" />
          <h4 className="text-sm font-semibold text-foreground">Chưa đủ dữ liệu để so sánh nhiều nhà cung cấp</h4>
          <p className="text-xs text-muted-foreground mt-1 max-w-md">
            Cần ít nhất 2 báo giá đã được xác nhận (Human-in-the-loop) để kích hoạt thuật toán so sánh chi phí về kho và an toàn dòng tiền.
          </p>
        </div>
      </Card>
    );
  }

  const chartData = comparison?.items.map(item => ({
    name: item.supplier_name.length > 15 ? item.supplier_name.substring(0, 15) + '...' : item.supplier_name,
    'Giá về kho/đv': item.landed_cost_per_unit_vnd,
    'Chi phí vốn ngầm': item.implicit_capital_cost_vnd,
    rank: item.rank,
    status: item.morphos_status,
  })) || [];

  return (
    <Card className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" />
            <h3 className="text-base font-semibold text-foreground">So Sánh Đa Chiều Nhà Cung Cấp</h3>
            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">
              2 – 5 Báo giá
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Xếp hạng tất định theo Giá về kho (Landed Cost), Số dư khả dụng và Chi phí vốn ngầm.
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

      {/* Quote selector pills */}
      <div className="space-y-2">
        <div className="text-caption font-medium text-muted">Chọn báo giá để đưa vào phiên so sánh:</div>
        <div className="flex flex-wrap gap-2.5">
          {confirmedQuotes.map(q => {
            const isSelected = selectedIds.includes(q.quote_id);
            const payload = (q.payload || {}) as any;
            const supplier = payload.supplier_name || 'Bao bì Carton Nam Long';
            const unitPrice = payload.base_unit_price_vnd ? formatVnd(payload.base_unit_price_vnd) : '65.000 ₫';
            const isConfirmed = Boolean(q.content_hash || payload.confirmed !== false);
            const isSample = q.source === 'sample' || payload.source === 'sample';

            return (
              <button
                key={q.quote_id}
                type="button"
                onClick={() => toggleSelect(q.quote_id)}
                title={!isConfirmed ? 'Chưa xác nhận trường trích xuất' : undefined}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-primary/10 border-primary text-primary shadow-sm font-semibold'
                    : isConfirmed
                    ? 'bg-surface border-border text-fg hover:border-border-strong hover:bg-surface-2'
                    : 'bg-surface-2/60 border-dashed border-border text-muted hover:border-border-strong opacity-80'
                }`}
              >
                {isSelected ? (
                  <CheckCircle2 className="size-3.5 text-primary shrink-0" />
                ) : (
                  <span className={`size-2 rounded-full shrink-0 ${isConfirmed ? 'bg-primary/40' : 'bg-muted/50'}`} />
                )}
                <span>{supplier}</span>
                {isSample && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    Dữ liệu mẫu
                  </span>
                )}
                <span className="text-muted font-normal">&bull;</span>
                <span className="tabular-nums font-mono">{unitPrice}</span>
                <span className="text-muted font-normal">&bull;</span>
                <span className={isConfirmed ? 'text-primary' : 'text-muted'}>
                  {isConfirmed ? 'Đã xác nhận' : 'Chưa xác nhận'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3" role="alert">
          <div className="flex items-start gap-3">
            <div className="size-8 rounded-lg bg-destructive/10 grid place-items-center text-destructive shrink-0">
              <AlertTriangle className="size-4" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-fg">Chưa thể so sánh báo giá</h4>
              <p className="text-xs text-muted mt-0.5">Vui lòng kiểm tra lại hoặc chọn tối thiểu 2 báo giá hợp lệ để tiến hành so sánh đa chiều.</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void runComparison()} leftIcon={<RefreshCw className="size-3.5" />}>
            Thử lại
          </Button>
        </div>
      )}

      {comparison && (
        <div className="space-y-6">
          {/* Summary Banner */}
          <div className="p-4 rounded-xl bg-card border border-border shadow-sm flex items-start gap-3">
            <Award className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-xs font-semibold text-foreground">Kết luận so sánh tất định</div>
              <p className="text-xs text-muted-foreground leading-relaxed">{comparison.comparison_summary}</p>
            </div>
          </div>

          {/* Comparison Table */}
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Hạng</th>
                  <th className="py-2.5 px-3 font-semibold">Nhà cung cấp</th>
                  <th className="py-2.5 px-3 font-semibold">Giá về kho / đv</th>
                  <th className="py-2.5 px-3 font-semibold">Tổng chi phí</th>
                  <th className="py-2.5 px-3 font-semibold">Trạng thái MORPHOS</th>
                  <th className="py-2.5 px-3 font-semibold">Số dư tối thiểu</th>
                  <th className="py-2.5 px-3 font-semibold">Chi phí vốn ngầm</th>
                  <th className="py-2.5 px-3 font-semibold">Rủi ro điều khoản</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {comparison.items.map(item => {
                  const isTop = item.is_recommended;
                  const isRejected = item.morphos_status === 'REJECTED';
                  return (
                    <tr
                      key={item.quote_id}
                      className={`hover:bg-muted/30 transition-colors ${
                        isTop ? 'bg-primary/5 font-medium' : isRejected ? 'opacity-80 bg-destructive/5' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold ${
                              item.rank === 1
                                ? 'bg-amber-500 text-white'
                                : item.rank === 2
                                ? 'bg-slate-400 text-white'
                                : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            {item.rank}
                          </span>
                          {isTop && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              Khuyến nghị
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-foreground flex items-center gap-1.5">
                          <span>{item.supplier_name}</span>
                          {item.source === 'sample' && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              Dữ liệu mẫu
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {item.sku} &bull; {item.quantity.toLocaleString()} {item.unit}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-foreground">
                        {formatVnd(item.landed_cost_per_unit_vnd)}
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">
                        {formatVnd(item.total_landed_cost_vnd)}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge
                          status={
                            item.morphos_status === 'CONDITIONAL'
                              ? 'CONDITIONAL'
                              : item.morphos_status === 'REJECTED'
                              ? 'REJECTED'
                              : 'DATA_INCOMPLETE'
                          }
                        />
                      </td>
                      <td
                        className={`py-2.5 px-3 font-mono font-medium ${
                          item.min_balance_vnd < 0 ? 'text-destructive font-bold' : 'text-foreground'
                        }`}
                      >
                        {formatVnd(item.min_balance_vnd)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-muted-foreground">
                        {item.implicit_capital_cost_vnd > 0 ? formatVnd(item.implicit_capital_cost_vnd) : '0 đ'}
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
                            An toàn
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {onSelectQuote && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onSelectQuote(item.quote_id)}
                            className="text-xs h-7"
                          >
                            Chọn
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Bar Chart Visualization */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <BarChart2 className="w-4 h-4 text-primary" />
              <span>Biểu đồ so sánh giá về kho đơn vị giữa các nhà cung cấp (VND)</span>
            </div>
            <div className="h-56 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 20, left: 20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={v => `${(v / 1000).toLocaleString()}k`} tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: any) => [`${Number(val).toLocaleString()} đ`, '']}
                    contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '8px', fontSize: '12px' }}
                  />
                  <Legend />
                  <Bar dataKey="Giá về kho/đv" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Chi phí vốn ngầm" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};
