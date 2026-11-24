import { useState, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  DollarSign,
  Eye,
  FileCheck2,
  HeartPulse,
  Info,
  Layers,
  LayoutDashboard,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { Theme as AstryxTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { IconButton as AstryxIconButton } from '@astryxdesign/core/IconButton';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Breadcrumbs, BreadcrumbItem } from '@astryxdesign/core/Breadcrumbs';
import {
  Button,
  Card,
  EmptyState,
  KpiCard,
  SectionHeader,
  SegmentedControl,
  Skeleton,
  StatusBadge,
} from './components/common';
import { RangeControl } from './components/common/RangeControl';
import { ChartTooltip } from './components/common/ChartTooltip';
import { ToastProvider, useToast } from './context/ToastContext';
import { useTheme } from './context/ThemeContext';
import { formatNumber, formatVND } from './utils/formatters';

export function DesignShowcaseContent() {
  const { showToast } = useToast();
  const [range, setRange] = useState(45);
  const [segment, setSegment] = useState('all');
  const [buttonLoading, setButtonLoading] = useState(false);
  const [tabularActive, setTabularActive] = useState(true);
  const [cfoScore, setCfoScore] = useState(78);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Live counter for tabular numbers demonstration
  const [counter, setCounter] = useState(128450000);
  useEffect(() => {
    const timer = setInterval(() => {
      setCounter((prev) => {
        const delta = Math.floor(Math.random() * 1500000) - 700000;
        return Math.max(10000000, prev + delta);
      });
    }, 800);
    return () => clearInterval(timer);
  }, []);

  const copyToClipboard = (text: string, tokenName: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedToken(tokenName);
    showToast(`Đã sao chép token: ${tokenName}`, 'info');
    setTimeout(() => setCopiedToken(null), 2000);
  };

  return (
    <div className="space-y-10">
      {/* 1. DESIGN SPEC TOKENS SUMMARY */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="text-h2 flex items-center gap-2 font-display">
              <Sparkles className="size-5 text-primary" />
              1. Bảng màu Semantic & Thang đo Tương phản (WCAG 2.2)
            </h2>
            <p className="mt-1 text-sm text-muted">
              Định danh token theo vai trò (Role-based), đo lường độ tương phản thực tế giữa cặp màu hiển thị.
            </p>
          </div>
          <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-caption font-semibold text-primary">
            WCAG AAA / AA PASS
          </span>
        </div>

        {/* Color ramps */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Primary / Accent */}
          <div className="rounded-panel border border-border bg-surface p-4 shadow-2xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-caption font-semibold text-fg">Brand Primary (Emerald)</span>
              <span className="text-[11px] font-mono text-muted">--primary</span>
            </div>
            <div className="space-y-1.5">
              <div
                onClick={() => copyToClipboard('rgb(var(--primary))', '--primary')}
                className="group flex cursor-pointer items-center justify-between rounded-control border border-border/60 bg-primary px-3 py-2 text-white shadow-xs transition-transform active:scale-95"
              >
                <span className="text-xs font-semibold">Primary Core</span>
                <span className="text-[11px] font-mono opacity-80 group-hover:underline">#086F58 / #3DD6A8</span>
              </div>
              <div className="grid grid-cols-5 gap-1 pt-1">
                <div title="Alpha 10%" className="h-6 rounded bg-primary/10" />
                <div title="Alpha 25%" className="h-6 rounded bg-primary/25" />
                <div title="Alpha 50%" className="h-6 rounded bg-primary/50" />
                <div title="Alpha 75%" className="h-6 rounded bg-primary/75" />
                <div title="Alpha 100%" className="h-6 rounded bg-primary" />
              </div>
              <p className="text-[11px] text-muted pt-1">Tương phản chữ trắng: <strong>4.8:1 (AA)</strong></p>
            </div>
          </div>

          {/* Success */}
          <div className="rounded-panel border border-border bg-surface p-4 shadow-2xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-caption font-semibold text-fg">Thành công (Success)</span>
              <span className="text-[11px] font-mono text-muted">--success</span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between rounded-control border border-success/30 bg-success/15 px-3 py-2 text-success shadow-xs">
                <span className="text-xs font-semibold">Tín hiệu khả thi</span>
                <span className="text-[11px] font-mono">CONDITIONAL OK</span>
              </div>
              <div className="grid grid-cols-5 gap-1 pt-1">
                <div className="h-6 rounded bg-success/10" />
                <div className="h-6 rounded bg-success/25" />
                <div className="h-6 rounded bg-success/50" />
                <div className="h-6 rounded bg-success/75" />
                <div className="h-6 rounded bg-success" />
              </div>
              <p className="text-[11px] text-muted pt-1">Tương phản nhãn: <strong>8.2:1 (AAA)</strong></p>
            </div>
          </div>

          {/* Warning */}
          <div className="rounded-panel border border-border bg-surface p-4 shadow-2xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-caption font-semibold text-fg">Cảnh báo (Warning)</span>
              <span className="text-[11px] font-mono text-muted">--warning</span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between rounded-control border border-warning/30 bg-warning/15 px-3 py-2 text-warning shadow-xs">
                <span className="text-xs font-semibold">Cú sốc / Thiếu hụt</span>
                <span className="text-[11px] font-mono">SHOCK RISK</span>
              </div>
              <div className="grid grid-cols-5 gap-1 pt-1">
                <div className="h-6 rounded bg-warning/10" />
                <div className="h-6 rounded bg-warning/25" />
                <div className="h-6 rounded bg-warning/50" />
                <div className="h-6 rounded bg-warning/75" />
                <div className="h-6 rounded bg-warning" />
              </div>
              <p className="text-[11px] text-muted pt-1">Tương phản nhãn: <strong>7.4:1 (AAA)</strong></p>
            </div>
          </div>

          {/* Danger */}
          <div className="rounded-panel border border-border bg-surface p-4 shadow-2xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-caption font-semibold text-fg">Nguy hiểm (Danger)</span>
              <span className="text-[11px] font-mono text-muted">--danger</span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between rounded-control border border-danger/30 bg-danger/15 px-3 py-2 text-danger shadow-xs">
                <span className="text-xs font-semibold">Âm dòng tiền</span>
                <span className="text-[11px] font-mono">REJECTED</span>
              </div>
              <div className="grid grid-cols-5 gap-1 pt-1">
                <div className="h-6 rounded bg-danger/10" />
                <div className="h-6 rounded bg-danger/25" />
                <div className="h-6 rounded bg-danger/50" />
                <div className="h-6 rounded bg-danger/75" />
                <div className="h-6 rounded bg-danger" />
              </div>
              <p className="text-[11px] text-muted pt-1">Tương phản nhãn: <strong>8.9:1 (AAA)</strong></p>
            </div>
          </div>
        </div>

        {/* Chart Color Tokens */}
        <div className="rounded-panel border border-border bg-surface-2/60 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-caption font-semibold text-fg">6 Gam màu Biểu đồ Astryx & Recharts</span>
            <span className="text-xs text-muted">Phân định rõ ràng từng chuỗi dữ liệu dòng tiền</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {[
              { name: 'Primary Core', color: 'rgb(var(--primary))', code: '--primary' },
              { name: 'Chart Blue', color: 'var(--chart-blue)', code: '--chart-blue' },
              { name: 'Chart Amber', color: 'var(--chart-amber)', code: '--chart-amber' },
              { name: 'Chart Purple', color: 'var(--chart-purple)', code: '--chart-purple' },
              { name: 'Chart Pink', color: 'var(--chart-pink)', code: '--chart-pink' },
              { name: 'Chart Slate', color: 'var(--chart-slate)', code: '--chart-slate' },
            ].map((c) => (
              <div key={c.code} className="flex items-center gap-2 rounded-control border border-border bg-surface px-3 py-1.5 shadow-2xs">
                <span className="size-4 shrink-0 rounded-full" style={{ background: c.color }} />
                <span className="text-caption font-medium text-fg">{c.name}</span>
                <code className="text-[10px] text-muted">{c.code}</code>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. TYPOGRAPHY & TABULAR NUMBERS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="text-h2 flex items-center gap-2 font-display">
              <Activity className="size-5 text-primary" />
              2. Thang đo Typography & Bằng chứng Tabular Numbers (tnum)
            </h2>
            <p className="mt-1 text-sm text-muted">
              Kết hợp Be Vietnam Pro (Tiêu đề), Inter (Dữ liệu & UI), JetBrains Mono (Mã chứng từ & Kế toán).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTabularActive(!tabularActive)}
            className={`inline-flex items-center gap-1.5 rounded-control border px-3 py-1 text-caption font-semibold transition-colors ${
              tabularActive
                ? 'border-primary/40 bg-primary/10 text-primary'
                : 'border-border bg-surface text-muted'
            }`}
          >
            <Sliders className="size-3.5" />
            <span>Tabular Numbers: {tabularActive ? 'BẬT (Khuyên dùng)' : 'TẮT'}</span>
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Typographic ladder */}
          <Card className="space-y-4">
            <h3 className="text-caption font-semibold uppercase tracking-wider text-muted">
              Thang phân cấp cỡ chữ & Chiều cao dòng (Line-height)
            </h3>
            <div className="space-y-3">
              <div className="border-b border-border/50 pb-2">
                <div className="flex items-baseline justify-between text-xs text-muted">
                  <span>Display / H1</span>
                  <span className="font-mono">clamp(1.625rem, 2.75vw, 2.125rem) &bull; 1.28</span>
                </div>
                <h1 className="text-h1 mt-1 text-fg">Thẩm định Dòng tiền TMĐT</h1>
              </div>
              <div className="border-b border-border/50 pb-2">
                <div className="flex items-baseline justify-between text-xs text-muted">
                  <span>Heading 2</span>
                  <span className="font-mono">1.25rem (20px) &bull; 1.4</span>
                </div>
                <h2 className="text-h2 mt-1 text-fg">Radar Sinh tồn & Ma trận Cú sốc</h2>
              </div>
              <div className="border-b border-border/50 pb-2">
                <div className="flex items-baseline justify-between text-xs text-muted">
                  <span>Heading 3</span>
                  <span className="font-mono">1.0625rem (17px) &bull; 1.45</span>
                </div>
                <h3 className="text-h3 mt-1 text-fg">Đòn bẩy sinh tồn: Chia đôi lô nhập</h3>
              </div>
              <div className="border-b border-border/50 pb-2">
                <div className="flex items-baseline justify-between text-xs text-muted">
                  <span>Body Copy</span>
                  <span className="font-mono">0.9375rem (15px) &bull; 1.6 &bull; max 70ch</span>
                </div>
                <p className="mt-1 text-body text-fg">
                  Hệ thống kiểm tra khả năng thanh toán theo từng ngày bằng toán số nguyên VND. AI giải thích hành động, không can thiệp số tính.
                </p>
              </div>
              <div>
                <div className="flex items-baseline justify-between text-xs text-muted">
                  <span>Monospace / Financial ID</span>
                  <span className="font-mono">JetBrains Mono &bull; tnum</span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <code className="rounded bg-surface-2 px-2 py-1 font-mono text-xs text-primary">SKU-AOKHOAC-01</code>
                  <code className="rounded bg-surface-2 px-2 py-1 font-mono text-xs text-fg">PO-2026-0312</code>
                  <code className="rounded bg-surface-2 px-2 py-1 font-mono text-xs text-muted">TX-SHOPEE-8839</code>
                </div>
              </div>
            </div>
          </Card>

          {/* Tabular vs Non-tabular demonstration */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-caption font-semibold uppercase tracking-wider text-muted">
                Thí nghiệm Trực quan: Tabular Numbers (Zero Jitter)
              </h3>
              <span className="flex items-center gap-1.5 text-xs text-primary">
                <Clock className="size-3.5 animate-spin" /> Live Ticker
              </span>
            </div>

            <p className="text-xs text-muted">
              Khi số liệu tài chính liên tục thay đổi trong sàn giao dịch hoặc mô phỏng dòng tiền, thuộc tính{' '}
              <code className="font-mono text-primary">font-variant-numeric: tabular-nums</code> giúp mọi con số giữ cùng chiều rộng, triệt tiêu hoàn toàn hiện tượng rung lắc giao diện (Layout Shift).
            </p>

            <div className="rounded-panel border border-border bg-surface-2/70 p-4">
              <div className="mb-2 text-xs font-semibold text-muted">Số dư tiền mặt biến thiên thời gian thực:</div>
              <div className="flex items-baseline gap-2">
                <span
                  className={`text-3xl font-bold font-display text-fg ${
                    tabularActive ? 'tabular-nums' : ''
                  }`}
                >
                  {formatNumber(counter)}
                </span>
                <span className="text-sm font-semibold text-muted">VND</span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                <span className="inline-block size-2 rounded-full bg-success" />
                <span>Trạng thái: {tabularActive ? 'Không rung giật (Tabular ON)' : 'Có độ lệch glyph (Tabular OFF)'}</span>
              </div>
            </div>

            <table className="finance-table mt-2">
              <thead>
                <tr>
                  <th scope="col" className="text-left">Chỉ số tài chính</th>
                  <th scope="col" className="text-right">Giá trị chuẩn (tnum)</th>
                  <th scope="col" className="text-right">Tỷ lệ</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Dòng tiền thuần đợt 1</td>
                  <td className="text-right font-mono font-semibold tabular-nums text-success">
                    +{formatNumber(37500000)} VND
                  </td>
                  <td className="text-right font-mono tabular-nums text-muted">+12.4%</td>
                </tr>
                <tr>
                  <td>Phí sàn ước tính (-15%)</td>
                  <td className="text-right font-mono font-semibold tabular-nums text-danger">
                    -{formatNumber(11250000)} VND
                  </td>
                  <td className="text-right font-mono tabular-nums text-muted">-15.0%</td>
                </tr>
                <tr>
                  <td>Số dư khả dụng cuối kỳ</td>
                  <td className="text-right font-mono font-bold tabular-nums text-fg">
                    +{formatNumber(70250000)} VND
                  </td>
                  <td className="text-right font-mono tabular-nums text-muted">100.0%</td>
                </tr>
              </tbody>
            </table>
          </Card>
        </div>
      </section>

      {/* 3. CONCENTRIC RADII & SPACING FORMULA */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="text-h2 flex items-center gap-2 font-display">
              <Layers className="size-5 text-primary" />
              3. Bo góc Đồng tâm (Concentric Radii) & Khoảng cách 2x
            </h2>
            <p className="mt-1 text-sm text-muted">
              Công thức tiêu chuẩn: <code className="font-mono text-primary font-bold">R_outer = R_inner + padding + borderWidth</code>
            </p>
          </div>
          <span className="rounded-full border border-border bg-surface px-3 py-1 text-caption font-mono text-muted">
            BETTER-UI SPEC
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Good: Concentric */}
          <div className="rounded-[20px] border-2 border-primary/40 bg-surface p-3 shadow-card transition-all">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-caption font-bold text-success">
                <CheckCircle2 className="size-4" /> CHUẨN ĐỒNG TÂM (Concentric: 20px - 12px = 8px)
              </span>
              <code className="text-[11px] font-mono text-muted">outer=20px, p=12px, inner=8px</code>
            </div>
            <div className="rounded-lg border border-border bg-surface-2 p-3.5 text-xs text-fg">
              <p className="font-semibold text-fg">Vòng bo cong song song hoàn hảo</p>
              <p className="mt-1 text-muted">
                Khoảng hở giữa mép trong và mép ngoài đồng đều tuyệt đối tại mọi điểm cong, không có hiện tượng "nhúm góc" (optical pinch).
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted">
                <span>R_outer: 20px</span>
                <span>Padding: 12px (p-3)</span>
                <span>R_inner: 8px (rounded-lg)</span>
              </div>
            </div>
          </div>

          {/* Bad: Non-concentric */}
          <div className="rounded-[12px] border-2 border-danger/30 bg-surface p-3 shadow-2xs opacity-85">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-caption font-bold text-danger">
                <XCircle className="size-4" /> SAI QUY TẮC (Cùng bo 12px cho cả ngoài và trong)
              </span>
              <code className="text-[11px] font-mono text-muted">outer=12px, inner=12px</code>
            </div>
            <div className="rounded-[12px] border border-border bg-surface-2 p-3.5 text-xs text-muted">
              <p className="font-semibold text-fg">Lỗi kẹp góc thị giác (Pinch defect)</p>
              <p className="mt-1">
                Góc trong bị ép chật chội vào góc ngoài, tạo cảm giác thiếu tinh tế của giao diện chưa trau chuốt.
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2 text-[11px]">
                <span>R_outer: 12px</span>
                <span>Padding: 12px</span>
                <span>R_inner: 12px (Gây méo)</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. ASTRYX & VIETBIZ COMPONENT GALLERY */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="text-h2 flex items-center gap-2 font-display">
              <ShieldCheck className="size-5 text-primary" />
              4. Bộ linh kiện Tương tác (Interactive Components Gallery)
            </h2>
            <p className="mt-1 text-sm text-muted">
              Nút bấm Astryx, Trạng thái MORPHOS 3-state, Phản hồi nén đàn hồi 0.96 over 150ms.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setButtonLoading(!buttonLoading)}
            className="rounded-control border border-border bg-surface px-2.5 py-1 text-caption text-muted hover:text-fg"
          >
            {buttonLoading ? 'Tắt Loading' : 'Bật Loading trên nút'}
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Buttons & Optical alignment */}
          <Card className="space-y-4">
            <h3 className="text-caption font-semibold uppercase tracking-wider text-muted">
              Nút bấm & Căn lề Quang học (Optical Alignment -2px)
            </h3>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="primary"
                isLoading={buttonLoading}
                leftIcon={<Sparkles className="size-4" />}
                onClick={() => showToast('Thao tác Primary thành công!', 'success')}
              >
                Primary Nút chính
              </Button>
              <Button
                variant="secondary"
                rightIcon={<ArrowRight className="size-4" />}
                onClick={() => showToast('Đang mở chi tiết...', 'info')}
              >
                Secondary
              </Button>
              <Button variant="ghost">Ghost Nút phụ</Button>
              <Button variant="danger" leftIcon={<AlertTriangle className="size-4" />}>
                Hủy đơn
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Button size="sm" variant="secondary">Cỡ nhỏ (sm)</Button>
              <Button size="md" variant="secondary">Cỡ vừa (md)</Button>
              <Button size="lg" variant="secondary">Cỡ lớn (lg)</Button>
              <Button disabled disabledTooltip="Cần chọn ít nhất 1 nhà cung cấp trước.">
                Bị vô hiệu hóa
              </Button>
            </div>

            <div className="rounded-panel border border-border/80 bg-surface-2/60 p-3 text-xs text-muted">
              <strong>Ghi chú Better-UI:</strong> Nút có biểu tượng bên trái tự động giảm 2px đệm đầu (<code>ps-3 pe-4</code>) để trọng tâm thị giác của biểu tượng và chữ cân đối tuyệt đối.
            </div>
          </Card>

          {/* Morphos States & Status Badges */}
          <Card className="space-y-4">
            <h3 className="text-caption font-semibold uppercase tracking-wider text-muted">
              Huy hiệu Trạng thái (3 Trạng thái MORPHOS & Astryx Dots)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status="CONDITIONAL" />
              <StatusBadge status="REJECTED" />
              <StatusBadge status="DATA_INCOMPLETE" />
              <StatusBadge status="CONFIRMED" />
            </div>

            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold text-muted">Astryx StatusDot Trực quan:</div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-fg">
                <span className="flex items-center gap-1.5">
                  <StatusDot label="Sẵn sàng" variant="success" isPulsing={false} />
                  <span>Sẵn sàng (Success)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <StatusDot label="Đang kiểm tra" variant="neutral" isPulsing={true} />
                  <span>Đang xử lý (Pulsing)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <StatusDot label="Cảnh báo" variant="warning" isPulsing={false} />
                  <span>Cảnh báo (Warning)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <StatusDot label="Mất kết nối" variant="error" isPulsing={false} />
                  <span>Lỗi kết nối (Error)</span>
                </span>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold text-muted">Thanh trượt Tỷ lệ & Ô nhập tiền:</div>
              <RangeControl
                label="Tỷ lệ thu tiền mặt dự kiến"
                min={0}
                max={100}
                value={range}
                onChange={(e) => setRange(e.target.valueAsNumber)}
              />
              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs text-muted">Lọc phân hệ:</span>
                <SegmentedControl
                  label="Lọc theo kết quả"
                  value={segment}
                  onChange={setSegment}
                  options={[
                    { id: 'all', label: 'Tất cả đơn' },
                    { id: 'passed', label: 'Đạt điều kiện' },
                    { id: 'risk', label: 'Cần tái đàm phán' },
                  ]}
                />
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* 5. FINANCIAL SURFACES & SHOCK MATRIX CARDS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="text-h2 flex items-center gap-2 font-display">
              <HeartPulse className="size-5 text-primary" />
              5. Khung thẻ & Bảng phân tích Tài chính (Financial Surfaces)
            </h2>
            <p className="mt-1 text-sm text-muted">
              Hiệu ứng 3D Hover Lift, Đổ bóng đa tầng, Bảng số liệu căn chỉnh chuẩn kế toán.
            </p>
          </div>
          <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-caption font-semibold text-primary">
            HOVER LIFT: -4PX / 200MS
          </span>
        </div>

        {/* Shock Card & Lever Card Demo */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Shock Card */}
          <div className="rounded-panel border border-border bg-surface-2/40 p-4.5 shadow-2xs transition-all duration-200 hover:-translate-y-1 hover:border-primary/50 hover:bg-surface hover:shadow-card cursor-pointer">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-warning">
                <AlertTriangle className="size-4" /> CÚ SỐC PHÍ SÀN
              </span>
              <span className="rounded bg-warning/15 px-2 py-0.5 text-[10px] font-bold text-warning">
                RỦI RO CAO
              </span>
            </div>
            <h4 className="text-sm font-bold text-fg">Phí sàn tăng +15%</h4>
            <p className="mt-1 text-xs text-muted leading-relaxed">
              Chi phí sàn TMĐT tăng từ 12% lên 15% làm dịch ngày thâm hụt tiền sớm hơn 4 ngày.
            </p>
            <div className="mt-3 flex items-center justify-between border-t border-border/50 pt-2 text-xs">
              <span className="text-muted">Biến thiên Runway:</span>
              <span className="font-mono font-bold text-danger tabular-nums">-4 ngày</span>
            </div>
          </div>

          {/* Lever Card */}
          <div className="rounded-panel border border-border bg-surface-2/40 p-4.5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-card cursor-pointer">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-success">
                <Sparkles className="size-4" /> ĐÒN BẨY SINH TỒN #1
              </span>
              <span className="rounded bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success">
                ƯU TIÊN CAO
              </span>
            </div>
            <h4 className="text-sm font-bold text-fg">Chia đôi lô nhập thành 2 đợt giao</h4>
            <p className="mt-1 text-xs text-muted leading-relaxed">
              Giải phóng tức thì 37.500.000 VND áp lực vốn lưu động ngay tuần đầu tiên.
            </p>
            <div className="mt-3 flex items-center justify-between border-t border-border/50 pt-2 text-xs">
              <span className="text-muted">Gia hạn sống sót:</span>
              <span className="font-mono font-bold text-success tabular-nums">+55 ngày</span>
            </div>
          </div>

          {/* KPI Card */}
          <KpiCard
            label="Số dư tiền mặt thấp nhất"
            value={44000000}
            unit="VND"
            icon={<Coins className="size-4" />}
            caption="Mốc ngày thứ 42 trước khi nhận tiền đối soát sàn."
          />
        </div>

        {/* CFO Smart Banner Interactive Preview */}
        <div className="rounded-panel border border-primary/30 bg-gradient-to-r from-surface via-surface-2/90 to-surface p-4.5 shadow-card transition-all duration-200 hover:border-primary/45 hover:shadow-card-hover">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-full bg-primary/10 text-primary border border-primary/25">
                <Sparkles className="size-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-fg">Cố vấn Trưởng AI (Virtual CFO)</h3>
                  <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary font-mono tabular-nums">
                    Điểm sức khỏe: {cfoScore}/100
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  Sức khỏe tài chính tốt: Đơn hàng khả thi và rủi ro thanh toán trong tầm kiểm soát an toàn.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => showToast('Mở cửa sổ đàm phán AI...', 'info')}>
                Phòng tập đàm phán AI
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. MICRO-INTERACTIONS & MOTION LAB */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="text-h2 flex items-center gap-2 font-display">
              <RotateCcw className="size-5 text-primary" />
              6. Phòng thí nghiệm Chuyển động (Micro-motion Lab)
            </h2>
            <p className="mt-1 text-sm text-muted">
              Kiểm tra phản hồi xúc giác nén 0.96 (Scale on Press), chuyển đổi theme không giật hình.
            </p>
          </div>
          <span className="rounded-full border border-border bg-surface px-3 py-1 text-caption font-mono text-muted">
            SCALE 0.96 @ 150MS
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="space-y-2 text-center p-5">
            <span className="text-xs font-semibold text-muted">Nút nén đàn hồi</span>
            <p className="text-caption text-muted">Nhấn và giữ để cảm nhận độ co giãn vật lý:</p>
            <div className="pt-2">
              <button
                type="button"
                className="btn-press rounded-control border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-bold text-primary shadow-xs hover:bg-primary/20"
              >
                Nhấn thử nghiệm (Scale 0.96)
              </button>
            </div>
          </Card>

          <Card className="space-y-2 text-center p-5">
            <span className="text-xs font-semibold text-muted">Phản hồi siêu tốc (&le;150ms)</span>
            <p className="text-caption text-muted">Chuyển đổi tức thì giữa các phân đoạn:</p>
            <div className="pt-2 flex justify-center">
              <div className="flex rounded-control border border-border bg-surface-2 p-1">
                <button type="button" className="rounded-control bg-primary px-3 py-1 text-xs font-bold text-white shadow-2xs">
                  Tab 1
                </button>
                <button type="button" className="rounded-control px-3 py-1 text-xs font-medium text-muted hover:text-fg">
                  Tab 2
                </button>
              </div>
            </div>
          </Card>

          <Card className="space-y-2 text-center p-5">
            <span className="text-xs font-semibold text-muted">Bảo vệ mắt & Chuyển đổi</span>
            <p className="text-caption text-muted">Không nhòe màu khi chuyển chế độ Sáng / Tối:</p>
            <div className="pt-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1 text-caption font-semibold text-success">
                <Check className="size-3.5" /> Transition Suppressed
              </span>
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}

export default function DesignPage() {
  const { theme, toggleTheme } = useTheme();
  const [viewMode, setViewMode] = useState<'focused' | 'comparison'>('focused');

  return (
    <main className="workspace-width min-h-screen py-8">
      {/* Header bar */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-panel bg-primary/10 text-primary border border-primary/25">
              <Layers className="size-5" />
            </span>
            <div>
              <h1 className="text-h1 font-display font-bold text-fg">Hệ Thống Thiết Kế & Quy Chuẩn UI</h1>
              <p className="text-xs text-muted">
                Astryx Design System &bull; VietBiz Genesis Financial Engine Tokens
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* View mode toggle */}
          <div className="flex items-center rounded-control border border-border bg-surface p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('focused')}
              className={`rounded-control px-3 py-1.5 text-xs font-semibold transition-all ${
                viewMode === 'focused'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-muted hover:text-fg'
              }`}
            >
              Giao diện Tập trung
            </button>
            <button
              type="button"
              onClick={() => setViewMode('comparison')}
              className={`rounded-control px-3 py-1.5 text-xs font-semibold transition-all ${
                viewMode === 'comparison'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-muted hover:text-fg'
              }`}
            >
              Đối chiếu Song song (Sáng / Tối)
            </button>
          </div>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-fg shadow-2xs hover:border-primary/40 hover:bg-surface-2 transition-colors"
          >
            {theme === 'dark' ? <Sun className="size-4 text-warning" /> : <Moon className="size-4 text-primary" />}
            <span>{theme === 'dark' ? 'Chế độ Sáng' : 'Chế độ Tối'}</span>
          </button>

          {/* Return to workspace */}
          <a
            href="/"
            className="btn-press inline-flex items-center gap-1.5 rounded-control bg-primary px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:shadow-md"
          >
            <ArrowRight className="size-4" />
            <span>Về Workspace Thẩm định</span>
          </a>
        </div>
      </div>

      {/* Main content according to view mode */}
      {viewMode === 'focused' ? (
        <ToastProvider>
          <div className="rounded-card border border-border bg-surface/50 p-6 sm:p-8 shadow-card">
            <DesignShowcaseContent />
          </div>
        </ToastProvider>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {/* Light Theme Column */}
          <section className="design-light rounded-card border border-border bg-bg p-5 text-fg shadow-card sm:p-7">
            <div className="mb-6 flex items-center justify-between border-b border-border pb-3">
              <h2 className="flex items-center gap-2 text-h2 font-display text-fg">
                <Sun className="size-5 text-warning" /> Chế độ Sáng (Light Theme)
              </h2>
              <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-mono font-semibold text-muted border border-border">
                mode="light"
              </span>
            </div>
            <AstryxTheme theme={neutralTheme} mode="light">
              <ToastProvider>
                <DesignShowcaseContent />
              </ToastProvider>
            </AstryxTheme>
          </section>

          {/* Dark Theme Column */}
          <section className="design-dark rounded-card border border-border bg-bg p-5 text-fg shadow-card sm:p-7">
            <div className="mb-6 flex items-center justify-between border-b border-border pb-3">
              <h2 className="flex items-center gap-2 text-h2 font-display text-fg">
                <Moon className="size-5 text-primary" /> Chế độ Tối (Dark Theme)
              </h2>
              <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-mono font-semibold text-muted border border-border">
                mode="dark"
              </span>
            </div>
            <AstryxTheme theme={neutralTheme} mode="dark">
              <ToastProvider>
                <DesignShowcaseContent />
              </ToastProvider>
            </AstryxTheme>
          </section>
        </div>
      )}
    </main>
  );
}
