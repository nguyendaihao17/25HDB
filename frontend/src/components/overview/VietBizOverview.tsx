import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  getStoredVietBizModel,
  MODEL_CHANGE_EVENT,
  setStoredVietBizModel,
  VIETBIZ_MODELS,
  type VietBizModelId,
} from '../../constants/vietbizModels';
import {
  ArrowRight,
  BarChart3,
  Calculator,
  ChevronDown,
  Code2,
  Crown,
  FileText,
  Folder,
  FolderOpen,
  Home,
  LayoutGrid,
  Lightbulb,
  MessageSquareText,
  Paperclip,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { api, isAuthRequiredError } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import type {
  BusinessContextResponse,
  ConfirmedQuote,
  MorphosEvaluationResponse,
  MorphosPlan,
  MorphosSessionRun,
  SystemHealth,
  UserProfile,
} from '../../types';
import type { StepId } from '../common/Stepper';
import { Header } from '../layout/Header';
import { AnalysisText } from '../common/AnalysisText';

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
  onSendToAi?: (prompt: string) => void;
  onOpenFinance: () => void;
  isGuest?: boolean;
  userProfile?: UserProfile;
  onRequestSignIn?: () => void;
  onSignOut?: () => void;
  pageHeadingRef: RefObject<HTMLHeadingElement | null>;
}

export function VietBizOverview({
  opportunity,
  quote,
  simulation,
  businessContext,
  health,
  isVerifying,
  onVerify,
  onSelectStep,
  onSendToAi,
  onOpenFinance,
  isGuest = false,
  userProfile,
  onRequestSignIn,
  onSignOut,
  pageHeadingRef,
}: VietBizOverviewProps) {
  const { theme } = useTheme();
  const { showToast } = useToast();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState<VietBizModelId>(() => getStoredVietBizModel());
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [promptInput, setPromptInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [inlineChat, setInlineChat] = useState<{ question: string; reply: string } | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isModelMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(event.target as Node)) {
        setIsModelMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsModelMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isModelMenuOpen]);

  useEffect(() => {
    const syncModel = (event: Event) => {
      const detail = (event as CustomEvent<VietBizModelId>).detail;
      if (detail) setSelectedModel(detail);
    };
    window.addEventListener(MODEL_CHANGE_EVENT, syncModel);
    return () => window.removeEventListener(MODEL_CHANGE_EVENT, syncModel);
  }, []);

  const goTo = (step: StepId) => {
    setIsMobileSidebarOpen(false);
    onSelectStep(step);
  };

  const sendPrompt = async (text?: string) => {
    const isFromInput = text === undefined;
    const query = (text ?? promptInput).trim();
    if (!query || isSending) return;

    // Chuyển hướng sang trang Trợ lý AI kèm dữ liệu câu hỏi qua URL & state
    if (onSendToAi) {
      if (isFromInput) setPromptInput('');
      onSendToAi(query);
      return;
    }

    setIsSending(true);
    try {
      const response = await api.sendChatMessage(
        [{ role: 'user', content: query }],
        {
          sku: quote?.sku ?? opportunity?.sku,
          product_name: quote?.product_name ?? opportunity?.name,
          status: simulation?.result.status,
          quote_id: quote?.quote_id,
          current_step: 'overview',
          initial_cash_vnd: businessContext?.initial_cash_vnd,
          min_reserve_vnd: businessContext?.min_reserve_vnd,
        },
      );
      if (isFromInput) setPromptInput('');
      setInlineChat({ question: query, reply: response.reply });
    } catch (error) {
      if (isAuthRequiredError(error)) {
        showToast('Vui lòng đăng nhập để tiếp tục hỏi Cố vấn AI.', 'warning');
      } else {
        const msg = error instanceof Error ? error.message : 'Chưa thể kết nối Cố vấn AI.';
        showToast(msg, 'warning');
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendPrompt();
  };

  const handleAttachFile = async (file: File | undefined) => {
    if (!file || isUploadingFile) return;
    setIsUploadingFile(true);
    try {
      const res = await api.uploadDocument(file, undefined, 'assumption');
      showToast(`Đã đính kèm "${res.filename}" (${res.chunks_created} đoạn) vào hồ sơ AI.`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Không thể tải tệp lên.', 'error');
    } finally {
      setIsUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const quickActions = [
    {
      title: 'Tóm tắt hồ sơ & báo giá',
      desc: 'Đối chiếu đơn giá & công nợ',
      tone: 'lavender',
      icon: FileText,
      onClick: () => void sendPrompt('Hãy tóm tắt ngắn gọn tình trạng hồ sơ, thị trường và báo giá hiện tại của tôi.'),
    },
    {
      title: 'Kiểm tra Runway & dòng tiền',
      desc: 'Đo độ dài sống sót 365 ngày',
      tone: 'mint',
      icon: BarChart3,
      onClick: () => void sendPrompt('Hãy phân tích dữ liệu thị trường, báo giá và cơ cấu dòng tiền hiện có của tôi một cách ngắn gọn.'),
    },
    {
      title: 'Gợi ý ngách & đòn bẩy',
      desc: 'Tối ưu vốn & vòng quay hàng',
      tone: 'peach',
      icon: Lightbulb,
      onClick: () => void sendPrompt('Gợi ý cho tôi 3 hướng sản phẩm TMĐT tiềm năng với số vốn hiện có và cách kiểm chứng nhanh.'),
    },
    {
      title: 'Bóc tách True Margin',
      desc: 'Lãi thật & ROAS hòa vốn',
      tone: 'sky',
      icon: Code2,
      onClick: () => void sendPrompt('Hãy bóc tách biên lợi nhuận thực tế (True Margin) và điểm hòa vốn ROAS cho SKU hiện tại.'),
    },
  ] as const;

  const exploreItems = [
    {
      title: 'Công cụ phân tích thị trường',
      iconType: 'market' as const,
      onClick: () => goTo('step1'),
    },
    {
      title: 'Tra cứu báo giá thông minh',
      iconType: 'quote' as const,
      onClick: () => goTo('step2'),
    },
    {
      title: 'Quản lý dữ liệu hiệu quả',
      iconType: 'data' as const,
      onClick: () => goTo('step3'),
    },
    {
      title: 'Trợ lý AI đa năng',
      iconType: 'ai' as const,
      onClick: () => goTo('ai'),
    },
  ];

  return (
    <div className="vb-saas-shell">
      {/* Background ambient waves matching mockup */}
      <div className="vb-saas-bg-layer" aria-hidden="true">
        <svg className="vb-saas-wave-top" viewBox="0 0 1200 420" fill="none" preserveAspectRatio="none">
          <path
            d="M0,120 C260,30 480,260 820,140 C1020,70 1120,20 1200,45 L1200,0 L0,0 Z"
            fill="url(#vb-wave-top-grad)"
            opacity="0.8"
          />
          <defs>
            <linearGradient id="vb-wave-top-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EAE0FF" stopOpacity="0.65" />
              <stop offset="55%" stopColor="#F3ECFF" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#E1D4FF" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Mobile Sidebar Backdrop */}
      {isMobileSidebarOpen && (
        <div
          className="vb-sidebar-backdrop lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Fixed Sidebar */}
      <aside className={`vb-saas-sidebar${isMobileSidebarOpen ? ' is-open' : ''}`} aria-label="Thanh điều hướng nhanh">
        <div className="vb-sidebar-top">
          <button
            type="button"
            className="vb-sidebar-logo"
            onClick={() => goTo('overview')}
            aria-label="VietBiz Genesis Trang chủ"
          >
            <img
              src={theme === 'dark' ? '/vietbiz-genesis-logo-dark.webp' : '/vietbiz-genesis-logo.webp'}
              alt="VietBiz Genesis"
              width={184}
              height={72}
            />
          </button>
          <button
            type="button"
            className="vb-sidebar-close lg:hidden"
            onClick={() => setIsMobileSidebarOpen(false)}
            aria-label="Đóng thanh bên"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="vb-sidebar-nav">
          <button type="button" className="vb-sidebar-item is-active" onClick={() => goTo('overview')}>
            <span className="vb-sidebar-item-icon"><Home className="size-4" aria-hidden="true" /></span>
            <span>Trang chủ</span>
          </button>
          <button type="button" className="vb-sidebar-item" onClick={() => goTo('ai')}>
            <span className="vb-sidebar-item-icon"><MessageSquareText className="size-4" aria-hidden="true" /></span>
            <span>Trò chuyện</span>
          </button>
          <button type="button" className="vb-sidebar-item" onClick={() => goTo('step1')}>
            <span className="vb-sidebar-item-icon"><FolderOpen className="size-4" aria-hidden="true" /></span>
            <span>Thư viện</span>
          </button>
          <button type="button" className="vb-sidebar-item" onClick={() => goTo('step1')}>
            <span className="vb-sidebar-item-icon"><LayoutGrid className="size-4" aria-hidden="true" /></span>
            <span>Khám phá AI</span>
          </button>

          <button
            type="button"
            className="vb-sidebar-item"
            onClick={() => { setIsMobileSidebarOpen(false); onOpenFinance(); }}
          >
            <span className="vb-sidebar-item-icon"><Settings className="size-4" aria-hidden="true" /></span>
            <span>Cài đặt</span>
          </button>
        </nav>

        {/* Plus Upgrade Card */}
        <div className="vb-sidebar-upgrade">
          <span className="vb-upgrade-crown" aria-hidden="true">
            <Crown className="size-5" />
          </span>
          <h3>Nâng cấp ngay</h3>
          <p>Trải nghiệm nhiều tính năng mạnh mẽ hơn!</p>
          <button
            type="button"
            className="vb-upgrade-btn"
            onClick={() => goTo('pricing')}
          >
            <span>Đăng ký Plus</span>
            <Sparkles className="size-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Bottom-left pastel orbital ring */}
        <div className="vb-sidebar-orbit-decor" aria-hidden="true">
          <svg viewBox="0 0 180 120" fill="none">
            <ellipse cx="75" cy="70" rx="68" ry="26" transform="rotate(-14 75 70)" stroke="url(#vb-side-orbit)" strokeWidth="5" opacity="0.55" />
            <path d="M84 44 L87 54 L97 57 L87 60 L84 70 L81 60 L71 57 L81 54 Z" fill="#A855F7" opacity="0.65" />
            <defs>
              <linearGradient id="vb-side-orbit" x1="0" y1="0" x2="180" y2="120">
                <stop offset="0%" stopColor="#DDD6FE" />
                <stop offset="50%" stopColor="#A78BFA" />
                <stop offset="100%" stopColor="#E9D5FF" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </aside>

      {/* Main Content Column (right of sidebar) */}
      <div className="vb-saas-main-wrap">
        <Header
          activeStep="overview"
          onSelectStep={goTo}
          health={health}
          onVerify={onVerify}
          isVerifying={isVerifying}
          isOverview
          hideBrand
          isGuest={isGuest}
          userProfile={userProfile}
          onSignIn={onRequestSignIn}
          onSignOut={onSignOut}
          onOpenFinance={onOpenFinance}
        />

        <main className="vb-saas-content">
          {/* Hero Section */}
          <section className="vb-saas-hero">
            <div className="vb-saas-hero-copy">
              <h1 ref={pageHeadingRef} tabIndex={-1}>
                Xin chào,{' '}
                <span className="vb-greeting-gradient">
                  {userProfile?.isAuthenticated ? `${userProfile.displayName}!` : 'bạn!'}
                </span>{' '}
                <span className="vb-waving-hand" role="img" aria-label="Chào mừng">👋</span>
              </h1>
              <p className="vb-saas-hero-sub">
                Bạn cần gì hôm nay? Hãy để <strong>VietBiz Genesis</strong> trợ giúp bạn khám phá, sáng tạo và làm việc hiệu quả hơn!
              </p>
              <svg className="vb-hero-swoosh" viewBox="0 0 260 18" fill="none" aria-hidden="true">
                <path d="M4 13 C85 3, 175 2, 254 8" stroke="url(#vb-swoosh-grad)" strokeWidth="3.5" strokeLinecap="round" />
                <defs>
                  <linearGradient id="vb-swoosh-grad" x1="0" y1="0" x2="260" y2="0">
                    <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.2" />
                    <stop offset="45%" stopColor="#8B5CF6" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0.1" />
                  </linearGradient>
                </defs>
              </svg>
            </div>

            <div className="vb-saas-hero-mascot">
              <div className="vb-mascot-halo" aria-hidden="true" />
              <span className="vb-hero-spark vb-hero-spark-1" aria-hidden="true">✦</span>
              <span className="vb-hero-spark vb-hero-spark-2" aria-hidden="true">✦</span>
              {/* Holographic Mini Chart */}
              <div className="vb-holo-card vb-holo-chart" aria-hidden="true">
                <svg viewBox="0 0 88 54" fill="none">
                  <path d="M10 30 L28 19 L46 24 L68 10" stroke="#7C3AED" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="68" cy="10" r="3" fill="#6935D3" />
                  <rect x="14" y="37" width="8" height="10" rx="2" fill="#C4B5FD" />
                  <rect x="28" y="33" width="8" height="14" rx="2" fill="#A78BFA" />
                  <rect x="42" y="29" width="8" height="18" rx="2" fill="#8B5CF6" />
                  <rect x="56" y="22" width="8" height="25" rx="2" fill="#6935D3" />
                </svg>
              </div>
              {/* Holographic Chat Bubble */}
              <div className="vb-holo-card vb-holo-bubble" aria-hidden="true">
                <span /><span /><span />
              </div>
              {/* Holographic List Card */}
              <div className="vb-holo-card vb-holo-list" aria-hidden="true">
                <i /><i /><i />
              </div>
              <img
                src="/mascots/mascot-wave.webp"
                alt="Trợ lý AI 3D VietBiz Genesis"
                className="vb-saas-robot-img"
                width={320}
                height={358}
              />
            </div>
          </section>

          {/* AI Chat Input Card */}
          <section className="vb-chatbox-section" aria-label="Khung hỏi nhanh AI VietBiz">
            <form className="vb-chatbox-glass" onSubmit={handleSubmit}>
              <div className="vb-chatbox-top">
                <div className="relative" ref={modelMenuRef}>
                  <button
                    type="button"
                    className="vb-model-pill"
                    onClick={() => setIsModelMenuOpen(v => !v)}
                    aria-expanded={isModelMenuOpen}
                  >
                    <Sparkles className="size-3.5 text-[#6935D3] dark:text-[#DDD0FF]" aria-hidden="true" />
                    <span>{selectedModel}</span>
                    <ChevronDown className="size-3.5 opacity-70" aria-hidden="true" />
                  </button>
                  {isModelMenuOpen && (
                    <div className="vb-model-menu" role="menu">
                      {VIETBIZ_MODELS.map(model => (
                        <button
                          key={model.id}
                          type="button"
                          role="menuitem"
                          className={selectedModel === model.id ? 'is-selected' : ''}
                          onClick={() => {
                            setSelectedModel(model.id);
                            setStoredVietBizModel(model.id);
                            setIsModelMenuOpen(false);
                          }}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">{model.label}</span>
                              <span className="block truncate text-[10px] font-normal opacity-75">{model.description}</span>
                            </span>
                          </span>
                          <span className="vb-model-tier">{model.tier}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="vb-chatbox-row">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,.json,.csv,.xls,.xlsx,.png,.jpg,.jpeg"
                  className="sr-only"
                  onChange={e => void handleAttachFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  className="vb-chatbox-icon-btn"
                  disabled={isUploadingFile}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Đính kèm tài liệu vào AI"
                  title="Đính kèm tài liệu"
                >
                  <Paperclip className="size-5" aria-hidden="true" />
                </button>

                <input
                  type="text"
                  value={promptInput}
                  onChange={e => setPromptInput(e.target.value)}
                  disabled={isSending}
                  placeholder="Hỏi VietBiz AI…"
                  aria-label="Hỏi VietBiz AI"
                  className="vb-chatbox-input"
                />

                <button
                  type="button"
                  className="vb-chatbox-icon-btn"
                  onClick={onOpenFinance}
                  aria-label="Tùy chỉnh bối cảnh tài chính"
                  title="Tùy chỉnh cài đặt tài chính"
                >
                  <SlidersHorizontal className="size-5" aria-hidden="true" />
                </button>

                <button
                  type="submit"
                  disabled={!promptInput.trim() || isSending}
                  className="vb-chatbox-send"
                  aria-label="Gửi câu hỏi"
                >
                  <Send className="size-4" aria-hidden="true" />
                </button>
              </div>
            </form>

            {/* Inline interactive reply when user asks from Home */}
            {(isSending || inlineChat) && (
              <div className="vb-inline-reply-card" role="status">
                {isSending ? (
                  <div className="flex items-center gap-3">
                    <img src="/mascots/mascot-think.webp" alt="" className="size-9 shrink-0 object-contain" />
                    <p className="text-sm font-medium text-[#4B3B75]">Cố vấn VietBiz ({selectedModel}) đang phân tích dữ liệu…</p>
                  </div>
                ) : inlineChat && (
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3 border-b border-primary/15 pb-2.5">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-primary">Phản hồi từ {selectedModel}</p>
                        <p className="mt-0.5 text-sm font-semibold text-fg">{inlineChat.question}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => goTo('ai')}
                          className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/15"
                        >
                          Mở Trợ lý AI
                        </button>
                        <button
                          type="button"
                          onClick={() => setInlineChat(null)}
                          className="rounded-lg p-1 text-muted hover:bg-surface-2"
                          aria-label="Đóng phản hồi"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    </div>
                    <AnalysisText text={inlineChat.reply} />
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 4 Quick Action Cards */}
          <section className="vb-quick-actions" aria-label="Tác vụ nhanh">
            {quickActions.map(action => {
              const Icon = action.icon;
              return (
                <button
                  key={action.title}
                  type="button"
                  disabled={isSending}
                  className={`vb-quick-card is-${action.tone}`}
                  onClick={action.onClick}
                >
                  <span className="vb-quick-icon">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="vb-quick-text">
                    <strong>{action.title}</strong>
                    <small>{action.desc}</small>
                  </span>
                  <span className="vb-quick-arrow-circle" aria-hidden="true">
                    <ArrowRight className="vb-quick-arrow" />
                  </span>
                </button>
              );
            })}
          </section>

          {/* Khám phá thêm */}
          <section className="vb-explore-box" aria-labelledby="vb-explore-heading">
            <div className="vb-explore-head">
              <h2 id="vb-explore-heading">
                <Sparkles className="size-4 text-[#6935D3]" aria-hidden="true" />
                <span>Khám phá thêm</span>
              </h2>
              <button type="button" className="vb-explore-all" onClick={() => goTo('step1')}>
                <span>Xem tất cả</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="vb-explore-grid">
              {exploreItems.map(item => (
                <button
                  key={item.title}
                  type="button"
                  className="vb-explore-card"
                  onClick={item.onClick}
                >
                  <span className="vb-explore-3d-badge" aria-hidden="true">
                    {item.iconType === 'market' && <BarChart3 className="size-6" />}
                    {item.iconType === 'quote' && <Calculator className="size-6" />}
                    {item.iconType === 'data' && <Folder className="size-6" />}
                    {item.iconType === 'ai' && (
                      <img src="/mascots/mascot-peek.webp" alt="" className="size-8 object-contain" />
                    )}
                  </span>
                  <strong>{item.title}</strong>
                </button>
              ))}
            </div>
          </section>
        </main>

        {/* Bottom Footer with lavender wave */}
        <footer className="vb-saas-footer">
          <svg className="vb-footer-wave" viewBox="0 0 1200 72" fill="none" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0,42 C240,5 560,64 880,30 C1040,12 1135,28 1200,18 L1200,72 L0,72 Z" fill="url(#vb-footer-grad)" />
            <defs>
              <linearGradient id="vb-footer-grad" x1="0" y1="0" x2="1200" y2="0">
                <stop offset="0%" stopColor="#EAE0FF" />
                <stop offset="50%" stopColor="#F3ECFF" />
                <stop offset="100%" stopColor="#E1D4FF" />
              </linearGradient>
            </defs>
          </svg>
          <span className="vb-footer-spacer" aria-hidden="true" />
          <span className="vb-footer-center">
            <ShieldCheck className="size-3.5 text-[#6935D3]" aria-hidden="true" />
            <span>An toàn • Nhanh chóng • Bảo mật</span>
          </span>
          <span className="vb-footer-right">VietBiz Genesis © 2026</span>
        </footer>
      </div>
    </div>
  );
}
