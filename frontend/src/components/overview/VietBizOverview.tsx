import type { RefObject } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Compass,
  FileCheck2,
  LayoutDashboard,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { BusinessContextResponse, ConfirmedQuote, MorphosEvaluationResponse, MorphosPlan, MorphosSessionRun, SystemHealth } from '../../types';
import type { StepId } from '../common/Stepper';
import { formatVnd } from '../../utils/formatters';
import { StatusBadge } from '../common';
import { Header } from '../layout/Header';

interface VietBizOverviewProps {
  opportunity?: { sku: string; name: string };
  quote?: ConfirmedQuote;
  simulation?: { plan: MorphosPlan; result: MorphosEvaluationResponse };
  simulationHistory: MorphosSessionRun[];
  businessContext?: BusinessContextResponse | null;
  minimumBalanceVnd: number | null;
  health: SystemHealth | null;
  isVerifying: boolean;
  onVerify: () => void;
  onSelectStep: (step: StepId) => void;
  onOpenFinance: () => void;
  isGuest?: boolean;
  onRequestSignIn?: () => void;
  onSignOut?: () => void;
  pageHeadingRef: RefObject<HTMLHeadingElement | null>;
}

export function VietBizOverview({
  opportunity,
  quote,
  simulation,
  simulationHistory,
  businessContext,
  minimumBalanceVnd,
  health,
  isVerifying,
  onVerify,
  onSelectStep,
  onOpenFinance,
  isGuest = false,
  onRequestSignIn,
  onSignOut,
  pageHeadingRef,
}: VietBizOverviewProps) {
  const result = simulation?.result;
  const marketComplete = Boolean(opportunity || quote);
  const cashflowComplete = Boolean(result && result.status !== 'DATA_INCOMPLETE');
  const completedSteps = Number(marketComplete) + Number(Boolean(quote)) + Number(cashflowComplete);
  const nextStep: StepId = !marketComplete ? 'step1' : !quote ? 'step2' : 'step3';
  const nextAction = !marketComplete
    ? { title: 'Bắt đầu từ phân tích ngách', detail: 'Tìm bằng chứng thị trường và chọn mặt hàng muốn thẩm định.' }
    : !quote
    ? { title: `Đối chiếu báo giá cho ${opportunity?.name ?? 'mặt hàng đã chọn'}`, detail: 'Rà chứng từ gốc và xác nhận điều khoản trước khi tính dòng tiền.' }
    : !result
    ? { title: 'Thiết lập dòng tiền cho báo giá đã xác nhận', detail: 'Nhập vốn, mức dự phòng và các mốc thu/chi để chạy MORPHOS.' }
    : result.status === 'DATA_INCOMPLETE'
    ? { title: 'Bổ sung dữ liệu còn thiếu', detail: result.missing_fields[0] ?? 'Kiểm tra đầu vào trước khi chạy lại MORPHOS.' }
    : result.status === 'REJECTED'
    ? { title: 'Rà soát phương án có rủi ro', detail: result.violations[0] ?? result.negative_milestones[0]?.cause ?? 'Mở MORPHOS để xem nguyên nhân và thử phương án khác.' }
    : { title: 'Kiểm tra điều kiện trước khi quyết định', detail: result.conditional_notes[0] ?? 'Rà lại giả định trước khi cam kết chi tiền.' };

  const steps: { id: StepId; title: string; detail: string; done: boolean; current: boolean; icon: typeof Search }[] = [
    { id: 'step1', title: 'Khảo sát thị trường & ngách', detail: opportunity ? `${opportunity.name} · ${opportunity.sku}` : 'Tìm nguồn và chọn mặt hàng cần thẩm định.', done: marketComplete, current: !marketComplete, icon: Search },
    { id: 'step2', title: 'Đối chiếu báo giá nhà cung cấp', detail: quote ? `${quote.product_name} · ${quote.quote_id}` : 'Đọc chứng từ gốc, rà điều khoản, xác nhận báo giá.', done: Boolean(quote), current: marketComplete && !quote, icon: FileCheck2 },
    { id: 'step3', title: 'Thẩm định dòng tiền bằng MORPHOS', detail: result ? 'Đã tính trên dữ liệu của phiên hiện tại.' : 'Kiểm tra số dư theo từng mốc thu và chi.', done: cashflowComplete, current: Boolean(quote) && !cashflowComplete, icon: Wallet },
  ];

  const overviewStatus = !result
    ? 'Chưa có mô phỏng'
    : result.status === 'DATA_INCOMPLETE'
      ? 'Cần bổ sung dữ liệu'
      : result.status === 'REJECTED'
        ? 'Có rủi ro cần xem'
        : 'Cần rà điều kiện';
  const reserveTarget = simulation?.plan.min_reserve_vnd ?? businessContext?.min_reserve_vnd;
  const belowReserve = minimumBalanceVnd != null && reserveTarget != null && minimumBalanceVnd < reserveTarget;
  const cashValues = result?.cashflow_timeline.map(point => point.closing_balance_vnd) ?? [];
  const chartMinimum = cashValues.length ? Math.min(...cashValues) : 0;
  const chartMaximum = cashValues.length ? Math.max(...cashValues) : 0;
  const chartRange = chartMaximum - chartMinimum || 1;
  const chartPoints = cashValues.map((value, index) => {
    const x = 20 + (index / Math.max(1, cashValues.length - 1)) * 560;
    const y = 145 - ((value - chartMinimum) / chartRange) * 112;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const ctaLabel = nextStep === 'step1'
    ? 'Bắt đầu thẩm định'
    : nextStep === 'step2'
      ? 'Tiếp tục đối chiếu báo giá'
      : result?.status === 'DATA_INCOMPLETE'
        ? 'Bổ sung dữ liệu MORPHOS'
        : 'Mở thẩm định dòng tiền';

  const goTo = (step: StepId) => {
    onSelectStep(step);
  };

  return (
    <div className="vietbiz-home">
      <Header
        activeStep="overview"
        onSelectStep={goTo}
        health={health}
        onVerify={onVerify}
        isVerifying={isVerifying}
        isOverview
        isGuest={isGuest}
        onSignIn={onRequestSignIn}
        onSignOut={onSignOut}
      />

      <main>
        <section className="vb-hero-shell">
          <div className="vb-hero-glow vb-hero-glow-one" aria-hidden="true" />
          <div className="vb-hero-glow vb-hero-glow-two" aria-hidden="true" />
          <div className="vb-hero-content">
            <div className="vb-hero-copy">
              <p className="vb-eyebrow"><Sparkles aria-hidden="true" /> NỀN TẢNG THẨM ĐỊNH THƯƠNG MẠI ĐIỆN TỬ</p>
              <h1 ref={pageHeadingRef} tabIndex={-1}>Thẩm định trước khi <span>xuống tiền nhập hàng.</span></h1>
              <p className="vb-hero-description">
                Khảo sát ngách, đối chiếu báo giá nhà cung cấp và kiểm tra dòng tiền theo từng mốc — trên cùng một hồ sơ VietBiz Genesis.
              </p>
              <div className="vb-hero-actions">
                <button type="button" className="vb-primary-button" onClick={() => goTo(nextStep)}>
                  {ctaLabel}<ArrowRight aria-hidden="true" />
                </button>
                <a href="#quy-trinh" className="vb-secondary-button"><span className="vb-play-icon" aria-hidden="true">▶</span> Xem quy trình</a>
              </div>
              <div className="vb-hero-assurances" aria-label="Nguyên tắc thẩm định VietBiz">
                <span><ShieldCheck aria-hidden="true" /> Dữ liệu có nguồn</span>
                <i aria-hidden="true" />
                <span><BarChart3 aria-hidden="true" /> MORPHOS tính toán</span>
                <i aria-hidden="true" />
                <span><Check aria-hidden="true" /> Bạn quyết định</span>
              </div>
              <div className="vb-next-action-card">
                <span className="vb-next-action-icon"><ArrowRight aria-hidden="true" /></span>
                <span><small>BƯỚC TIẾP THEO TRONG HỒ SƠ</small><strong>{nextAction.title}</strong><em>{nextAction.detail}</em></span>
              </div>
            </div>

            <div className="vb-hero-art" aria-label="Cố vấn VietBiz minh họa bằng mascot nón lá">
              <div className="vb-art-orbit vb-art-orbit-one" aria-hidden="true" />
              <div className="vb-art-orbit vb-art-orbit-two" aria-hidden="true" />
              <div className="vb-art-spark vb-art-spark-one" aria-hidden="true">✦</div>
              <div className="vb-art-spark vb-art-spark-two" aria-hidden="true">✧</div>
              <div className="vb-mascot-wrap">
                <img src="/vietbiz-genesis-ai-mascot.webp" alt="Mascot Cố vấn VietBiz đội nón lá, minh họa việc phân tích và thẩm định kinh doanh." />
                <span className="vb-mascot-brand-overlay" aria-hidden="true">VIETBIZ</span>
              </div>
              <div className="vb-floating-card vb-floating-market">
                <span className="vb-floating-icon"><Compass aria-hidden="true" /></span>
                <span><small>THỊ TRƯỜNG & NGÁCH</small><strong>{opportunity?.name ?? 'Chưa chọn mặt hàng'}</strong></span>
              </div>
              <div className="vb-floating-card vb-floating-cash">
                <span className="vb-floating-icon"><Wallet aria-hidden="true" /></span>
                <span><small>MORPHOS · DÒNG TIỀN</small><strong>{result ? overviewStatus : 'Chưa chạy mô phỏng'}</strong></span>
              </div>
            </div>
          </div>
        </section>

        <section className="vb-feature-strip" aria-label="Chức năng VietBiz Genesis">
          {[
            { icon: Search, label: 'Khảo sát thị trường', detail: 'Chọn ngách có căn cứ', step: 'step1' as StepId },
            { icon: FileCheck2, label: 'Rà báo giá nhà cung cấp', detail: 'Đối chiếu chứng từ gốc', step: 'step2' as StepId },
            { icon: Wallet, label: 'Thẩm định dòng tiền', detail: 'Tính theo từng mốc thu chi', step: 'step3' as StepId },
            { icon: ClipboardList, label: 'Theo dõi thực tế', detail: 'So sánh với kế hoạch', step: 'step4' as StepId },
          ].map(({ icon: Icon, label, detail, step }) => (
            <button key={step} type="button" className="vb-feature-item" onClick={() => goTo(step)}>
              <span className="vb-feature-icon"><Icon aria-hidden="true" /></span>
              <span><strong>{label}</strong><small>{detail}</small></span>
              <ChevronRight className="vb-feature-arrow" aria-hidden="true" />
            </button>
          ))}
        </section>

        <section id="quy-trinh" className="vb-steps-section">
          <div className="vb-section-heading">
            <p className="vb-section-kicker"><Sparkles aria-hidden="true" /> QUY TRÌNH VIETBIZ GENESIS</p>
            <h2>Từ mặt hàng đến quyết định nhập hàng</h2>
            <p>Ba bước nối dữ liệu thị trường, chứng từ nhà cung cấp và phép tính dòng tiền.</p>
          </div>
          <div className="vb-step-cards">
            {steps.map(({ id, title, detail, done, current, icon: Icon }, index) => (
              <article key={id} className={`vb-step-card ${current ? 'is-current' : ''} ${done ? 'is-done' : ''}`}>
                <div className="vb-step-card-top">
                  <span className="vb-step-number">0{index + 1}</span>
                  <span className="vb-step-icon"><Icon aria-hidden="true" /></span>
                  <span className={`vb-step-status ${done ? 'is-done' : current ? 'is-current' : ''}`}>
                    {done ? 'Đã có dữ liệu' : current ? 'Tiếp theo' : 'Đang chờ'}
                  </span>
                </div>
                <h3>{title}</h3>
                <p>{detail}</p>
                <button type="button" onClick={() => goTo(id)} className="vb-step-link">
                  Mở bước này <ArrowRight aria-hidden="true" />
                </button>
                {index < steps.length - 1 && <ChevronRight className="vb-step-connector" aria-hidden="true" />}
              </article>
            ))}
          </div>
        </section>

        <section className="vb-preview-section" aria-labelledby="vb-preview-title">
          <div className="vb-preview-copy">
            <p className="vb-section-kicker"><LayoutDashboard aria-hidden="true" /> KHÔNG GIAN LÀM VIỆC</p>
            <h2 id="vb-preview-title">Một hồ sơ, đủ góc nhìn trước khi quyết định</h2>
            <p>Trạng thái bên cạnh lấy từ hồ sơ hiện tại. Khi thiếu đầu vào, VietBiz nêu rõ phần cần bổ sung thay vì tự điền số liệu.</p>
            <ul>
              <li><Check aria-hidden="true" /> Vốn và mức dự phòng</li>
              <li><Check aria-hidden="true" /> Báo giá đã đối chiếu</li>
              <li><Check aria-hidden="true" /> Kết quả MORPHOS theo dữ liệu đang có</li>
            </ul>
            <button type="button" className="vb-preview-action" onClick={() => goTo(nextStep)}>
              {ctaLabel}<ArrowRight aria-hidden="true" />
            </button>
          </div>

          <div className="vb-dashboard-preview">
            <aside className="vb-dashboard-sidebar">
              <div className="vb-dashboard-brand"><img src="/vietbiz-genesis-logo.webp" alt="VietBiz Genesis" /></div>
              <button className="is-active" type="button" onClick={() => goTo('overview')}><LayoutDashboard aria-hidden="true" /> Tổng quan</button>
              <button type="button" onClick={() => goTo('step1')}><Compass aria-hidden="true" /> Thị trường</button>
              <button type="button" onClick={() => goTo('step2')}><FileCheck2 aria-hidden="true" /> Báo giá</button>
              <button type="button" onClick={() => goTo('step3')}><Wallet aria-hidden="true" /> MORPHOS</button>
            </aside>
            <div className="vb-dashboard-main">
              <div className="vb-dashboard-heading">
                <div><small>HỒ SƠ HIỆN TẠI</small><h3>Tổng quan thẩm định</h3></div>
                <span className="vb-progress-count">{completedSteps}<i> / 3 bước</i></span>
              </div>
              <div className="vb-dashboard-metrics">
                <article><span className="vb-mini-icon"><Wallet aria-hidden="true" /></span><small>Vốn đầu kỳ</small><strong>{businessContext ? formatVnd(businessContext.initial_cash_vnd) : 'Chưa thiết lập'}</strong><button type="button" onClick={onOpenFinance}>{businessContext ? `Dự phòng ${formatVnd(businessContext.min_reserve_vnd)}` : 'Thiết lập tài chính'} <ArrowUpRight aria-hidden="true" /></button></article>
                <article><span className="vb-mini-icon green"><Package aria-hidden="true" /></span><small>Mặt hàng</small><strong>{quote?.product_name ?? opportunity?.name ?? 'Chưa chọn'}</strong><em>{quote?.sku ?? opportunity?.sku ?? 'Chưa có trong hồ sơ'}</em></article>
                <article><span className="vb-mini-icon purple"><FileCheck2 aria-hidden="true" /></span><small>Báo giá</small><strong>{quote ? 'Đã xác nhận' : 'Chưa xác nhận'}</strong><em>{quote ? `${quote.quote_id}${quote.source === 'sample' ? ' · Dữ liệu mô phỏng' : ''}` : 'Cần đối chiếu chứng từ gốc'}</em></article>
              </div>

              <div className="vb-dashboard-lower">
                <section className="vb-cash-chart">
                  <div className="vb-chart-heading"><div><small>MORPHOS</small><h4>Số dư theo mốc thu chi</h4></div>{result && <StatusBadge status={result.status} size="sm" />}</div>
                  {cashValues.length > 0 ? (
                    <>
                      <div className="vb-chart-summary"><strong className={belowReserve ? 'is-risk' : ''}>{minimumBalanceVnd == null ? '—' : formatVnd(minimumBalanceVnd)}</strong><span>Số dư thấp nhất{reserveTarget != null ? ` · Dự phòng ${formatVnd(reserveTarget)}` : ''}</span></div>
                      <svg className="vb-chart-svg" viewBox="0 0 600 170" role="img" aria-label="Biểu đồ số dư tiền theo các mốc MORPHOS">
                        <defs><linearGradient id="vb-chart-gradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#8b4ce5" stopOpacity=".22" /><stop offset="100%" stopColor="#8b4ce5" stopOpacity="0" /></linearGradient></defs>
                        {[36, 78, 120, 160].map(y => <line key={y} x1="12" x2="588" y1={y} y2={y} className="vb-chart-grid" />)}
                        {cashValues.length > 1 && <polygon points={`20,160 ${chartPoints} 580,160`} className="vb-chart-area" />}
                        <polyline points={chartPoints} className="vb-chart-line" />
                        {chartPoints.split(' ').map((point, index) => {
                          const [cx, cy] = point.split(',');
                          return <circle key={index} cx={cx} cy={cy} r="3.5" className="vb-chart-point" />;
                        })}
                      </svg>
                    </>
                  ) : (
                    <div className="vb-chart-empty">
                      <div className="vb-empty-chart-grid" aria-hidden="true"><span /><span /><span /><span /></div>
                      <span className="vb-empty-chart-icon"><BarChart3 aria-hidden="true" /></span>
                      <strong>{result?.status === 'DATA_INCOMPLETE' ? 'Cần bổ sung đầu vào' : 'Chưa có kết quả dòng tiền'}</strong>
                      <p>{quote ? 'Mở MORPHOS để thiết lập và chạy kịch bản.' : 'Đối chiếu báo giá trước, rồi chạy MORPHOS.'}</p>
                    </div>
                  )}
                </section>
                <section className="vb-dashboard-progress">
                  <div className="vb-progress-title"><h4>Tiến độ thẩm định</h4><span>{completedSteps}/3</span></div>
                  <div className="vb-progress-track" role="progressbar" aria-label="Tiến độ hồ sơ" aria-valuemin={0} aria-valuemax={3} aria-valuenow={completedSteps}>
                    {steps.map(step => <span key={step.id} className={step.done ? 'is-done' : step.current ? 'is-current' : ''} />)}
                  </div>
                  <ol>
                    {steps.map(({ id, title, done, current, icon: Icon }) => (
                      <li key={id}>
                        <span className={`vb-progress-step-icon ${done ? 'is-done' : current ? 'is-current' : ''}`}><Icon aria-hidden="true" /></span>
                        <span><strong>{title}</strong><small>{done ? 'Đã có dữ liệu' : current ? 'Bước tiếp theo' : 'Đang chờ'}</small></span>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
              {simulationHistory.length > 0 && (
                <div className="vb-last-run"><span><CircleAlert aria-hidden="true" /> Lần chạy MORPHOS gần nhất</span><strong>{simulationHistory[0].result.product_name || simulationHistory[0].plan.product_name}</strong><StatusBadge status={simulationHistory[0].result.status} size="sm" /></div>
              )}
            </div>
          </div>
        </section>

        {result && (
          <section className="vb-result-section" aria-labelledby="vb-result-title">
            <div className="vb-result-heading"><span className="vb-result-icon"><CircleAlert aria-hidden="true" /></span><div><p className="vb-section-kicker">KẾT QUẢ TÍNH TỪ DỮ LIỆU HIỆN TẠI</p><h2 id="vb-result-title">MORPHOS: {overviewStatus}</h2></div><StatusBadge status={result.status} size="sm" /></div>
            {result.status === 'DATA_INCOMPLETE' && <ul>{result.missing_fields.map(field => <li key={field}>{field}</li>)}</ul>}
            {result.status === 'REJECTED' && <ul>{(result.violations.length ? result.violations : result.negative_milestones.map(item => `${item.cause} · ngày ${item.day}`)).slice(0, 3).map(item => <li key={item}>{item}</li>)}</ul>}
            {result.status === 'CONDITIONAL' && <ul>{result.conditional_notes.slice(0, 3).map(item => <li key={item}>{item}</li>)}</ul>}
            <p>Kết quả dòng tiền được tính từ dữ liệu người dùng nhập; cần xác minh giả định trước khi cam kết.</p>
          </section>
        )}

        <section className="vb-final-cta">
          <span className="vb-final-cta-icon"><Sparkles aria-hidden="true" /></span>
          <div><p>VIETBIZ GENESIS</p><h2>Sẵn sàng thẩm định quyết định tiếp theo?</h2><span>Bắt đầu từ dữ liệu bạn đang có; bổ sung phần còn thiếu ngay trong từng bước.</span></div>
          <button type="button" className="vb-primary-button" onClick={() => goTo(nextStep)}>{ctaLabel}<ArrowRight aria-hidden="true" /></button>
        </section>
      </main>

      <footer className="vb-footer"><span>VietBiz Genesis · Thẩm định TMĐT</span><span>AI phân tích · MORPHOS tính toán · Bạn quyết định</span></footer>
    </div>
  );
}
