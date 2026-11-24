import { ArrowRight, Check, CircleAlert, FileCheck2, Search, Wallet } from 'lucide-react';
import { Button, Card, StatusBadge, StatusPill } from '../common';
import type { BusinessContextResponse, ConfirmedQuote, MorphosEvaluationResponse, MorphosPlan, MorphosSessionRun } from '../../types';
import type { StepId } from '../common/Stepper';
import { formatVnd } from '../../utils/formatters';

interface DecisionOverviewProps {
  opportunity?: { sku: string; name: string };
  quote?: ConfirmedQuote;
  simulation?: { plan: MorphosPlan; result: MorphosEvaluationResponse };
  simulationHistory: MorphosSessionRun[];
  businessContext?: BusinessContextResponse | null;
  minimumBalanceVnd: number | null;
  onSelectStep: (step: StepId) => void;
  onOpenFinance: () => void;
}

export function DecisionOverview({
  opportunity,
  quote,
  simulation,
  simulationHistory,
  businessContext,
  minimumBalanceVnd,
  onSelectStep,
  onOpenFinance,
}: DecisionOverviewProps) {
  const result = simulation?.result;
  const marketComplete = Boolean(opportunity || quote);
  const cashflowComplete = Boolean(result && result.status !== 'DATA_INCOMPLETE');
  const nextStep: StepId = !marketComplete ? 'step1' : !quote ? 'step2' : 'step3';
  const nextAction = !marketComplete
    ? { title: 'Bắt đầu từ phân tích ngách', detail: 'Tìm bằng chứng thị trường, xem gợi ý và xác nhận dữ liệu cho mặt hàng muốn nhập.' }
    : !quote
    ? { title: `Đối chiếu báo giá cho ${opportunity?.name ?? 'mặt hàng đã chọn'}`, detail: 'Đọc chứng từ gốc, rà các trường quan trọng rồi xác nhận báo giá trước khi tính dòng tiền.' }
    : !result
    ? { title: 'Thiết lập dòng tiền cho báo giá đã xác nhận', detail: 'Nhập vốn đầu kỳ, mức dự phòng và các khoản thu dự kiến để chạy MORPHOS.' }
    : result.status === 'DATA_INCOMPLETE'
    ? { title: 'Bổ sung dữ liệu còn thiếu', detail: result.missing_fields[0] ?? 'Kiểm tra lại dữ liệu đầu vào trước khi chạy mô phỏng.' }
    : result.status === 'REJECTED'
    ? { title: 'Rà soát phương án đang có rủi ro', detail: result.negative_milestones[0]
      ? `Dự kiến thiếu ${formatVnd(result.negative_milestones[0].shortfall_vnd)} vào ngày ${result.negative_milestones[0].day}. ${result.negative_milestones[0].cause}`
      : result.violations[0] ?? 'Mở MORPHOS để xem nguyên nhân và thử phương án khác.' }
    : { title: 'Kiểm tra các điều kiện trước khi quyết định', detail: result.conditional_notes[0] ?? 'Kết quả phụ thuộc vào các giả định đầu vào. Rà lại dữ liệu trước khi cam kết chi tiền.' };

  const steps: { id: StepId; title: string; detail: string; done: boolean; current: boolean; icon: typeof Search }[] = [
    { id: 'step1', title: 'Thị trường & ngách', detail: opportunity ? `${opportunity.name} · ${opportunity.sku}` : 'Tìm hiểu thị trường và chọn mặt hàng', done: marketComplete, current: !marketComplete, icon: Search },
    { id: 'step2', title: 'Đối chiếu báo giá', detail: quote ? `${quote.product_name} · ${quote.quote_id}` : 'Đọc, rà soát và xác nhận chứng từ', done: Boolean(quote), current: marketComplete && !quote, icon: FileCheck2 },
    { id: 'step3', title: 'Thẩm định dòng tiền', detail: result ? 'MORPHOS đã chạy trên dữ liệu hiện tại' : 'Kiểm tra khả năng thanh toán theo ngày', done: cashflowComplete, current: Boolean(quote) && !cashflowComplete, icon: Wallet },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      <Card className="overview-hero relative isolate overflow-hidden border-0 p-0 text-white shadow-lg">
        <img className="overview-hero-art absolute inset-0 h-full w-full object-cover" src="/vietbiz-pixel-landscape.svg" alt="" aria-hidden="true" />
        <div className="overview-hero-shade absolute inset-0" aria-hidden="true" />
        <div className="relative grid min-h-[23rem] items-center gap-6 p-5 sm:min-h-[21rem] sm:p-7 md:grid-cols-[minmax(0,1.15fr)_minmax(15rem,0.85fr)] md:gap-5 lg:gap-8 lg:p-8">
          <div className="overview-hero-copy min-w-0">
            <p className="overview-hero-eyebrow">VIETBIZ GENESIS <span aria-hidden="true">/</span> WORKSPACE</p>
            <div className="mt-3">
              <span className="overview-hero-state"><span className="overview-hero-state-dot" aria-hidden="true" />
                {result ? result.status === 'DATA_INCOMPLETE' ? 'Cần bổ sung dữ liệu' : result.status === 'REJECTED' ? 'Có rủi ro cần xem' : 'Cần rà điều kiện' : 'Chưa chạy MORPHOS'}
              </span>
            </div>
            <h2 className="mt-3 max-w-2xl text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl">{nextAction.title}</h2>
            <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-white/85 sm:text-base">{nextAction.detail}</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
              <Button className="overview-hero-cta" onClick={() => onSelectStep(nextStep)} rightIcon={<ArrowRight className="size-4" />}>
                {nextStep === 'step1' ? 'Phân tích ngách' : nextStep === 'step2' ? 'Mở đối chiếu báo giá' : result ? 'Mở MORPHOS' : 'Thiết lập dòng tiền'}
              </Button>
              <p className="overview-hero-human-note"><Check className="size-4 shrink-0" aria-hidden="true" /> Bạn kiểm tra và quyết định cuối cùng</p>
            </div>
          </div>
          <aside className="overview-hero-workflow" aria-label="Cách VietBiz Genesis hỗ trợ quyết định">
            <p className="overview-hero-panel-label">CÙNG MỘT QUY TRÌNH</p>
            <div className="overview-hero-workflow-row">
              <span className="overview-hero-workflow-icon"><Search className="size-4" aria-hidden="true" /></span>
              <span><strong>AI hỗ trợ phân tích</strong><small>Tra cứu và đọc thông tin đầu vào</small></span>
            </div>
            <div className="overview-hero-workflow-row">
              <span className="overview-hero-workflow-icon"><FileCheck2 className="size-4" aria-hidden="true" /></span>
              <span><strong>Người dùng xác nhận</strong><small>Đối chiếu báo giá với chứng từ gốc</small></span>
            </div>
            <div className="overview-hero-workflow-row">
              <span className="overview-hero-workflow-icon"><Wallet className="size-4" aria-hidden="true" /></span>
              <span><strong>MORPHOS tính dòng tiền</strong><small>Kiểm tra số dư theo từng mốc</small></span>
            </div>
          </aside>
        </div>
      </Card>

      <section aria-label="Tình trạng phiên phân tích" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="min-w-0 space-y-1.5">
          <p className="text-caption text-muted">Mặt hàng</p>
          <p className="break-words font-semibold text-fg">{quote?.product_name ?? opportunity?.name ?? 'Chưa chọn'}</p>
          <p className="break-words text-caption text-muted">{quote?.sku ?? opportunity?.sku ?? 'Bắt đầu từ bước phân tích ngách'}</p>
        </Card>
        <Card className="min-w-0 space-y-1.5">
          <p className="text-caption text-muted">Báo giá</p>
          <p className="break-words font-semibold text-fg">{quote ? 'Đã xác nhận' : 'Chưa xác nhận'}</p>
          <p className="break-words text-caption text-muted">{quote ? `${quote.quote_id}${quote.source === 'sample' ? ' · Dữ liệu mô phỏng' : ''}` : 'Cần đối chiếu với chứng từ gốc'}</p>
        </Card>
        <Card className="min-w-0 space-y-1.5">
          <p className="text-caption text-muted">Số dư thấp nhất</p>
          <p className="break-words font-display text-h3 font-bold tabular-nums text-fg">{minimumBalanceVnd == null ? 'Chưa có kết quả' : formatVnd(minimumBalanceVnd)}</p>
          <p className="text-caption text-muted">{simulation ? `Dự phòng ${formatVnd(simulation.plan.min_reserve_vnd)}` : 'Chạy mô phỏng để xem theo từng mốc'}</p>
        </Card>
        <Card className="min-w-0 space-y-1.5">
          <p className="text-caption text-muted">Bối cảnh tài chính</p>
          <p className="break-words font-semibold text-fg">{businessContext ? formatVnd(businessContext.initial_cash_vnd) : 'Chưa thiết lập'}</p>
          <Button variant="ghost" size="sm" className="!min-h-8 !justify-start !px-0" onClick={onOpenFinance}>Thiết lập hoặc cập nhật</Button>
        </Card>
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)]">
        <section aria-labelledby="overview-progress-title" className="space-y-3">
          <div>
            <h2 id="overview-progress-title" className="text-h3">Tiến trình thẩm định</h2>
            <p className="mt-1 text-sm text-muted">Mỗi bước dùng dữ liệu đã rà soát ở bước trước.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-1">
            {steps.map(({ id, title, detail, done, current, icon: Icon }) => (
              <Card key={id} className="flex min-w-0 items-start gap-3 p-4">
                <span className="workspace-nav-icon grid size-9 shrink-0 place-items-center rounded-control bg-primary/10 text-primary"><Icon className="size-4" aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">{title}</h3>
                    {done ? <StatusPill tone="success"><Check className="mr-1 inline size-3.5" aria-hidden="true" />Đã hoàn tất</StatusPill> : current ? <StatusPill tone="warning">Tiếp theo</StatusPill> : <StatusPill tone="neutral">Đang chờ</StatusPill>}
                  </div>
                  <p className="mt-1 break-words text-caption leading-relaxed text-muted">{detail}</p>
                  <Button variant="ghost" size="sm" className="mt-2 !min-h-8 !justify-start !px-0" onClick={() => onSelectStep(id)}>
                    Mở bước này <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>

        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <CircleAlert className="size-4 text-primary" aria-hidden="true" />
            <h2 className="text-h3">Kết quả gần nhất</h2>
          </div>
          {!result ? (
            <p className="text-sm leading-relaxed text-muted">Chưa có kết quả MORPHOS trong phiên này. Sau khi xác nhận báo giá và nhập các khoản thu dự kiến, kết quả sẽ xuất hiện tại đây.</p>
          ) : (
            <div className="space-y-3">
              <StatusBadge status={result.status} />
              {result.status === 'DATA_INCOMPLETE' && <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{result.missing_fields.map(field => <li key={field}>{field}</li>)}</ul>}
              {result.status === 'REJECTED' && <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{(result.violations.length ? result.violations : result.negative_milestones.map(item => `${item.cause} · ngày ${item.day}`)).slice(0, 3).map(item => <li key={item}>{item}</li>)}</ul>}
              {result.status === 'CONDITIONAL' && <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{result.conditional_notes.slice(0, 3).map(item => <li key={item}>{item}</li>)}</ul>}
            </div>
          )}
          <p className="border-t border-border pt-3 text-caption leading-relaxed text-muted">AI có thể hỗ trợ giải thích. Kết quả dòng tiền do MORPHOS tính từ dữ liệu người dùng nhập.</p>
        </Card>
      </div>

      <Card className="space-y-3" aria-label="Lịch sử mô phỏng trong phiên">
        <div>
          <h2 className="text-h3">Lần chạy MORPHOS gần đây</h2>
          <p className="mt-1 text-caption text-muted">Tối đa 5 kết quả trong tab hiện tại; tải lại trang sẽ xóa lịch sử này.</p>
        </div>
        {simulationHistory.length === 0 ? (
          <p className="text-sm text-muted">Chưa có lần chạy MORPHOS nào trong phiên này.</p>
        ) : (
          <ol className="divide-y divide-border">
            {simulationHistory.map((entry, index) => {
              const lowestBalanceVnd = entry.result.status === 'DATA_INCOMPLETE' || entry.result.cashflow_timeline.length === 0
                ? null
                : entry.result.cashflow_timeline.reduce(
                    (lowest, day) => Math.min(lowest, day.closing_balance_vnd),
                    entry.plan.initial_cash_vnd,
                  );
              return (
                <li key={`${entry.completed_at}-${index}`} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold">{entry.result.product_name || entry.plan.product_name}</p>
                    <p className="mt-0.5 text-caption text-muted">
                      {entry.plan.quote_id} · {new Date(entry.completed_at).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge status={entry.result.status} size="sm" />
                    <p className="text-caption text-muted">
                      Số dư thấp nhất: <span className="font-semibold tabular-nums text-fg">{lowestBalanceVnd == null ? 'Chưa đủ dữ liệu' : formatVnd(lowestBalanceVnd)}</span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </div>
  );
}
