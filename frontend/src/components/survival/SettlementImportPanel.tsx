import React, { useState } from 'react';
import { UploadCloud, CheckCircle2, AlertCircle, FileSpreadsheet, ArrowRight, DollarSign } from 'lucide-react';
import { Card, Button } from '../common';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatVnd } from '../../utils/formatters';
import type { SettlementParseResponse, CurrencyConvertResponse } from '../../types';

interface SettlementImportPanelProps {
  onImportSuccess?: (count: number) => void;
}

export function SettlementImportPanel({ onImportSuccess }: SettlementImportPanelProps) {
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [cnyRate, setCnyRate] = useState<number>(3650);
  const [defaultCurrency, setDefaultCurrency] = useState<'VND' | 'CNY'>('VND');
  const [isLoading, setIsLoading] = useState(false);
  const [parseResult, setParseResult] = useState<SettlementParseResponse | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  // Currency Converter state
  const [cnyAmount, setCnyAmount] = useState<number>(10000);
  const [transferFee, setTransferFee] = useState<number>(50000);
  const [convResult, setConvResult] = useState<CurrencyConvertResponse | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setParseResult(null);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setIsLoading(true);
    try {
      const res = await api.uploadSettlement(file, cnyRate, defaultCurrency);
      setParseResult(res);
      showToast(`Đã đọc ${res.parsed_inflows.length} đơn đối soát từ ${res.platform.toUpperCase()}!`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Lỗi đọc file đối soát', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleImportToInflows = async () => {
    if (!parseResult || !parseResult.parsed_inflows.length) return;
    setIsImporting(true);
    try {
      const res = await api.importSettlementToInflows(parseResult.parsed_inflows);
      showToast(`Đã nạp thành công ${res.merged_count} khoản thu vào dòng tiền MORPHOS!`, 'success');
      onImportSuccess?.(res.merged_count);
    } catch (err: any) {
      showToast(err.message || 'Lỗi nạp khoản thu', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const handleImportProjectedInflows = async () => {
    if (!parseResult?.projected_inflows?.length) return;
    setIsImporting(true);
    try {
      const res = await api.importSettlementToInflows(parseResult.projected_inflows);
      showToast(`Đã đồng bộ ${res.merged_count} kỳ dòng thu dự phóng tương lai vào Runway!`, 'success');
      onImportSuccess?.(res.merged_count);
    } catch (err: any) {
      showToast(err.message || 'Lỗi đồng bộ dòng thu dự phóng', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const [convError, setConvError] = useState<string | null>(null);

  const handleConvert = async () => {
    if (!Number.isFinite(cnyAmount) || cnyAmount <= 0) {
      const msg = 'Số tiền ngoại tệ (CNY) phải lớn hơn 0.';
      setConvError(msg);
      setConvResult(null);
      showToast(msg, 'warning');
      return;
    }
    if (!Number.isFinite(cnyRate) || cnyRate <= 0) {
      const msg = 'Tỷ giá quy đổi (VND/CNY) phải lớn hơn 0.';
      setConvError(msg);
      setConvResult(null);
      showToast(msg, 'warning');
      return;
    }
    if (!Number.isFinite(transferFee) || transferFee < 0) {
      const msg = 'Phí chuyển tiền / trung gian không được nhỏ hơn 0.';
      setConvError(msg);
      setConvResult(null);
      showToast(msg, 'warning');
      return;
    }
    setConvError(null);
    setConvResult(null);
    try {
      const res = await api.convertCurrency({
        amount_foreign: cnyAmount,
        currency: 'CNY',
        rate_vnd_per_unit: cnyRate,
        transfer_fee_vnd: transferFee,
      });
      setConvResult(res);
    } catch (err: any) {
      const msg = err?.message || 'Lỗi quy đổi ngoại tệ';
      setConvError(msg);
      setConvResult(null);
      showToast(msg, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. File Upload Dropzone */}
      <Card className="border-border">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-h3 font-semibold text-fg flex items-center gap-2">
              <FileSpreadsheet className="size-5 text-primary" />
              Nạp dữ liệu đối soát sàn (Shopee & TikTok Shop)
            </h3>
            <p className="text-body text-muted mt-1">
              Hệ thống nhận diện mã tiền tệ từng dòng; tối đa 100 khoản thu mỗi lần. Lựa chọn bên dưới chỉ áp dụng khi file không ghi rõ tiền tệ.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            Bước 1: Nạp dòng thu thật
          </span>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_260px]">
          <div className="group relative flex flex-col items-center justify-center rounded-panel border-2 border-dashed border-border p-7 text-center transition-all duration-200 bg-surface-2/40 hover:border-primary/60 hover:bg-surface-2/70 hover:shadow-xs cursor-pointer">
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              title="Chọn file báo cáo đối soát"
            />
            <UploadCloud className="size-11 text-muted mb-2.5 transition-transform duration-200 group-hover:scale-110 group-hover:text-primary" />
            <p className="text-sm font-semibold text-fg">
              {file ? file.name : 'Kéo thả hoặc bấm để chọn file đối soát (.xlsx hoặc .csv)'}
            </p>
            <p className="text-caption text-muted mt-1 max-w-sm">
              Hỗ trợ file xuất doanh thu từ Shopee Seller Centre hoặc TikTok Shop Creator/Seller.
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-panel border border-border bg-surface p-4.5 shadow-2xs">
            <div>
              <label htmlFor="settlement-default-currency" className="text-caption font-semibold text-muted uppercase">Tiền tệ mặc định</label>
              <select
                id="settlement-default-currency"
                value={defaultCurrency}
                onChange={event => {
                  if (event.target.value === 'VND' || event.target.value === 'CNY') {
                    setDefaultCurrency(event.target.value);
                  }
                }}
                className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm text-fg"
              >
                <option value="VND">VND — Đồng Việt Nam</option>
                <option value="CNY">CNY — Nhân dân tệ</option>
              </select>

              <label htmlFor="settlement-cny-rate" className="mt-3 block text-caption font-semibold text-muted uppercase">Tỷ giá quy đổi (VND/CNY)</label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  id="settlement-cny-rate"
                  type="number"
                  min={1}
                  step="any"
                  value={cnyRate}
                  onChange={(e) => setCnyRate(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-control border border-border bg-surface-2 px-3 py-1.5 text-sm font-mono text-fg"
                />
                <span className="shrink-0 whitespace-nowrap text-xs text-muted">VND/CNY</span>
              </div>
              <p className="text-2xs text-muted mt-1">Chỉ quy đổi dòng được nhận diện là CNY; không suy đoán theo độ lớn số tiền.</p>
            </div>

            <Button
              variant="primary"
              onClick={handleUpload}
              disabled={!file || isLoading}
              className="mt-3 w-full"
            >
              {isLoading ? 'Đang phân tích…' : 'Phân tích file'}
            </Button>
          </div>
        </div>

        {/* 2. Preview Parsed Results */}
        {parseResult && (
          <div className="mt-6 border-t border-border pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-control bg-success/15 px-2.5 py-1 text-xs font-semibold text-success uppercase">
                  {parseResult.platform}
                </span>
                <span className="text-sm font-medium text-fg">
                  Đã nhận dạng <strong className="text-primary">{parseResult.parsed_inflows.length}</strong> khoản thu hợp lệ
                  {(parseResult.aggregated_count ?? 0) > 0 && (
                    <span className="ml-1 text-xs text-muted">(gom từ {parseResult.aggregated_count} dòng đơn)</span>
                  )}
                </span>
                <span className="text-sm text-muted">· Tổng giá trị: <strong className="text-fg">{formatVnd(parseResult.total_expected_vnd)}</strong></span>
                {(parseResult.estimated_daily_net_vnd ?? 0) > 0 && (
                  <span className="rounded-control border border-primary/25 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">
                    Run-rate ròng: {formatVnd(parseResult.estimated_daily_net_vnd ?? 0)}/ngày
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {parseResult.projected_inflows && parseResult.projected_inflows.length > 0 && (
                  <Button
                    variant="secondary"
                    onClick={handleImportProjectedInflows}
                    disabled={isImporting}
                    leftIcon={<ArrowRight className="size-4 text-primary" />}
                  >
                    {isImporting ? 'Đang nạp…' : `Đồng bộ ${parseResult.projected_inflows.length} kỳ dự phóng vào Runway`}
                  </Button>
                )}
                <Button
                  variant="primary"
                  onClick={handleImportToInflows}
                  disabled={isImporting}
                  leftIcon={<CheckCircle2 className="size-4" />}
                >
                  {isImporting ? 'Đang nạp…' : 'Nạp vào dòng tiền MORPHOS'}
                </Button>
              </div>
            </div>

            <div className="max-h-60 overflow-y-auto rounded-control border border-border">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-surface-2 text-muted uppercase">
                  <tr>
                    <th className="px-3 py-2">Dòng</th>
                    <th className="px-3 py-2">Mô tả / Đơn hàng</th>
                    <th className="px-3 py-2">Ngày dự kiến về</th>
                    <th className="px-3 py-2 text-right">Số tiền thực nhận (VND)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {parseResult.parsed_inflows.slice(0, 50).map((inf, idx) => (
                    <tr key={idx} className="hover:bg-surface-2/60">
                      <td className="px-3 py-2 font-mono text-muted">{inf.source_row}</td>
                      <td className="px-3 py-2 font-medium text-fg">{inf.label}</td>
                      <td className="px-3 py-2 text-muted">Ngày +{inf.day}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-success">
                        {formatVnd(inf.amount_vnd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {parseResult.rejected_rows.length > 0 && (
              <div className="mt-3 rounded-control border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertCircle className="size-3.5" /> Có {parseResult.rejected_rows.length} dòng bị bỏ qua (số tiền rỗng hoặc &le; 0):
                </p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5 text-muted">
                  {parseResult.rejected_rows.slice(0, 3).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* 3. Quick Currency Converter Widget */}
      <Card className="border-border">
        <h4 className="text-h4 font-semibold text-fg flex items-center gap-2">
          <DollarSign className="size-4 text-primary" />
          Công cụ quy đổi ngoại tệ nhập khẩu (CNY → VND)
        </h4>
        <div className="mt-3 grid gap-3 sm:grid-cols-4 items-end">
          <div>
            <label className="text-caption text-muted">Số tiền ngoại tệ (¥ CNY)</label>
            <input
              type="number"
              min={0.01}
              step="any"
              value={cnyAmount}
              onChange={(e) => {
                setCnyAmount(Number(e.target.value));
                if (convError) setConvError(null);
              }}
              className={`mt-1 w-full rounded-control border bg-surface-2 px-3 py-1.5 text-sm font-mono ${convError && (!Number.isFinite(cnyAmount) || cnyAmount <= 0) ? 'border-danger' : 'border-border'}`}
            />
          </div>
          <div>
            <label className="text-caption text-muted">Tỷ giá quy đổi (VND/CNY)</label>
            <input
              type="number"
              min={0.01}
              step="any"
              value={cnyRate}
              onChange={(e) => {
                setCnyRate(Number(e.target.value));
                if (convError) setConvError(null);
              }}
              className={`mt-1 w-full rounded-control border bg-surface-2 px-3 py-1.5 text-sm font-mono ${convError && (!Number.isFinite(cnyRate) || cnyRate <= 0) ? 'border-danger' : 'border-border'}`}
            />
          </div>
          <div>
            <label className="text-caption text-muted">Phí chuyển tiền / trung gian (VND)</label>
            <input
              type="number"
              min={0}
              value={transferFee}
              onChange={(e) => {
                setTransferFee(Number(e.target.value));
                if (convError) setConvError(null);
              }}
              className={`mt-1 w-full rounded-control border bg-surface-2 px-3 py-1.5 text-sm font-mono ${convError && (!Number.isFinite(transferFee) || transferFee < 0) ? 'border-danger' : 'border-border'}`}
            />
          </div>
          <Button variant="secondary" onClick={handleConvert} leftIcon={<ArrowRight className="size-4" />}>
            Quy đổi ngay
          </Button>
        </div>

        {convError && (
          <p role="alert" className="mt-2.5 flex items-center gap-1.5 rounded-control border border-danger/30 bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
            <AlertCircle className="size-3.5 shrink-0" />
            <span>{convError}</span>
          </p>
        )}

        {convResult && (
          <div className="mt-3 rounded-control border border-primary/20 bg-primary/10 p-3 text-sm">
            <span className="text-muted">Kết quả quy đổi: </span>
            <strong className="text-primary font-mono text-base">{formatVnd(convResult.amount_vnd)}</strong>
            <p className="text-xs text-muted mt-1 font-mono">{convResult.breakdown}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
