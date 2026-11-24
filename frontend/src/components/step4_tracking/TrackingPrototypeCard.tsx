import { ArrowRight, BadgeInfo, CircleDashed, ClipboardCheck, WalletCards } from 'lucide-react';
import { Card, SectionHeader } from '../common';

export function TrackingPrototypeCard() {
  return (
    <Card className="space-y-4 border-dashed border-primary/30 bg-primary/[0.025]">
      <SectionHeader
        title="Đề xuất mới · Theo dõi kế hoạch so với thực tế"
        description="Bản mẫu định hướng giá trị dài hạn của bước theo dõi; chưa phải tính năng dự báo hoặc kết quả vận hành."
        icon={<WalletCards className="size-4" />}
      />
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 font-semibold text-primary">PROTOTYPE</span>
        <span className="rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 font-semibold text-warning">Minh họa · không phải dữ liệu thật</span>
        <span className="rounded-full border border-border bg-surface px-2.5 py-1 text-muted">Chưa gọi là AI dự báo</span>
      </div>

      <div className="grid gap-3 md:grid-cols-[1.1fr_auto_1fr_auto_1.1fr] md:items-stretch">
        <div className="rounded-card border border-border bg-surface p-3">
          <p className="text-xs font-semibold text-fg">Kế hoạch đã duyệt</p>
          <p className="mt-1 text-xs text-muted">Lịch thu/chi và kết quả MORPHOS</p>
        </div>
        <ArrowRight className="hidden size-4 self-center text-muted md:block" aria-hidden="true" />
        <div className="rounded-card border border-border bg-surface p-3">
          <p className="text-xs font-semibold text-fg">Sự kiện thực tế</p>
          <p className="mt-1 text-xs text-muted">Người dùng ghi nhận ngày và số tiền thực tế</p>
        </div>
        <ArrowRight className="hidden size-4 self-center text-muted md:block" aria-hidden="true" />
        <div className="rounded-card border border-primary/20 bg-primary/5 p-3">
          <p className="text-xs font-semibold text-fg">Báo cáo sai lệch</p>
          <p className="mt-1 text-xs text-muted">Chênh lệch ngày, tiền và lịch sử kiểm chứng</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-card border border-border bg-surface p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg"><CircleDashed className="size-4 text-primary" aria-hidden="true" />Giá trị sản phẩm cần kiểm chứng</div>
          <p className="mt-2 text-sm leading-relaxed text-muted">Giá trị có thể thu phí định kỳ là lưu kế hoạch, đối chiếu diễn biến thực tế và xuất báo cáo sai lệch hữu ích cho lần nhập hàng sau. Giá bán, gói dịch vụ và mức sẵn lòng trả hiện chưa được xác nhận.</p>
        </div>
        <div className="rounded-card border border-border bg-surface p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg"><ClipboardCheck className="size-4 text-primary" aria-hidden="true" />Cổng kiểm chứng pilot đề xuất</div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted">
            <li>Thử với 10 phương án và tối thiểu 30 mốc thu/chi thực tế; đây là quy mô thử đề xuất, nhóm cần xác nhận.</li>
            <li>Đối chiếu từng sai lệch ngày/tiền với phép tính độc lập; tiêu chí kỹ thuật là không có sai khác.</li>
            <li>Hỏi người tham gia liệu báo cáo có giúp họ sửa kế hoạch và liệu họ có trả phí; chưa có phản hồi hoặc kết quả pilot.</li>
            <li>Chỉ nghiên cứu dự báo sau khi có dữ liệu đủ dài, có đồng ý sử dụng và so sánh trên tập giữ lại với mốc cơ sở đơn giản.</li>
          </ul>
        </div>
      </div>
      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted"><BadgeInfo className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />Hiện tại ứng dụng ghi nhận và tính sai lệch từ dữ liệu người dùng nhập. Thẻ này chỉ mô tả hướng sản phẩm và cách kiểm chứng, không phát sinh chỉ số giả lập.</p>
    </Card>
  );
}
