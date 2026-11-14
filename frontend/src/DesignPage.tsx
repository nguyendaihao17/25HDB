import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Theme as AstryxTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import { Button, Card, EmptyState, KpiCard, SectionHeader, SegmentedControl, Skeleton, StatusBadge } from './components/common';
import { RangeControl } from './components/common/RangeControl';
import { ChartTooltip } from './components/common/ChartTooltip';
import { ToastProvider, useToast } from './context/ToastContext';

function Specimens() {
  const [range, setRange] = useState(40);
  const [segment, setSegment] = useState('all');
  const { showToast } = useToast();

  return <div className="grid items-start gap-4">
    <Card className="space-y-4">
      <SectionHeader title="Chữ và số" description="Be Vietnam Pro cho tiêu đề. Inter cho văn bản và số." />
      <h3>Chi tiết báo giá</h3>
      <p className="text-body">Kiểm tra lịch thanh toán trước khi xác nhận báo giá.</p>
      <p className="text-caption text-muted">Mã báo giá <code className="font-mono">BG-01</code></p>
    </Card>
    <KpiCard className="hero-metric" label="Số dư tiền mặt thấp nhất" value={null} unit="VND" caption="Chạy mô phỏng để xem kết quả." />
    <Card className="space-y-4">
      <h3>Thao tác</h3>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => showToast('Đã lưu thay đổi.', 'success')}>Hiện thông báo</Button>
        <Button variant="secondary">Xem chi tiết</Button>
        <Button isLoading>Đang xử lý</Button>
        <Button disabled disabledTooltip="Xác nhận báo giá trước.">Thẩm định</Button>
      </div>
      <label className="grid gap-2 text-sm">Mã sản phẩm<input className="workspace-input font-mono" placeholder="SKU-01" /></label>
      <RangeControl label="Tỷ lệ thu" min={0} max={100} value={range} onChange={event => setRange(event.target.valueAsNumber)} />
      <SegmentedControl label="Lọc theo kết quả" value={segment} onChange={setSegment} options={[{id:'all', label:'Tất cả'}, {id:'passed', label:'Đạt'}]} />
    </Card>
    <Card className="space-y-4">
      <h3>Trạng thái và bảng</h3>
      <div className="flex flex-wrap gap-2">{['CONDITIONAL', 'REJECTED', 'DATA_INCOMPLETE', 'CONFIRMED'].map(status => <StatusBadge key={status} status={status} />)}</div>
      <table className="finance-table"><thead><tr><th scope="col" className="text-left">Mã ca</th><th scope="col" className="numeric">Số dư cuối</th></tr></thead><tbody><tr><td><code className="font-mono">TC-01</code></td><td className="numeric">—</td></tr></tbody></table>
      <Skeleton className="h-4 w-2/3" />
      <EmptyState title="Chưa có kết quả" description="Xác nhận báo giá để bắt đầu." />
    </Card>
    <Card className="space-y-4">
      <h3>Biểu đồ và chú giải</h3>
      <div className="flex gap-2" aria-label="Sáu màu biểu đồ">{['rgb(var(--primary))', 'var(--chart-blue)', 'var(--chart-amber)', 'var(--chart-purple)', 'var(--chart-pink)', 'var(--chart-slate)'].map(color => <span key={color} className="size-6 rounded-control" style={{ background: color }} />)}</div>
      <ChartTooltip active title="Mốc thanh toán" rows={[{ label: 'Số dư', color: 'rgb(var(--primary))', value: '—' }]} />
    </Card>
  </div>;
}

export default function DesignPage() {
  return <main className="workspace-width py-8">
    <div className="mb-6 flex items-center justify-between gap-4"><h1>Hệ thiết kế</h1><a className="text-sm font-semibold text-primary" href="/">Về workspace</a></div>
    <div className="grid gap-4 md:grid-cols-2">
      <section className="design-light rounded-2xl bg-bg p-4 text-fg sm:p-6">
        <h2 className="mb-4 flex items-center gap-2"><Sun className="size-5" /> Sáng</h2>
        <AstryxTheme theme={neutralTheme} mode="light"><ToastProvider><Specimens /></ToastProvider></AstryxTheme>
      </section>
      <section className="design-dark rounded-2xl bg-bg p-4 text-fg sm:p-6">
        <h2 className="mb-4 flex items-center gap-2"><Moon className="size-5" /> Tối</h2>
        <AstryxTheme theme={neutralTheme} mode="dark"><ToastProvider><Specimens /></ToastProvider></AstryxTheme>
      </section>
    </div>
  </main>;
}
