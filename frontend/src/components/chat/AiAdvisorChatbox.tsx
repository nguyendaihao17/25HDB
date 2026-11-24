import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Bot,
  ChartNoAxesCombined,
  ChevronRight,
  CircleAlert,
  Columns2,
  FileCheck2,
  Layers,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { IconButton } from '@astryxdesign/core/IconButton';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { api } from '../../services/api';
import type { ChatMessage, ChatResponse, SystemHealth, AgentToolResult } from '../../types';
import { Button, StatusBadge, StatusPill } from '../common';
import { AdvisorReply } from './AdvisorReply';
import { formatVnd } from '../../utils/formatters';

export interface AiAdvisorChatboxProps {
  health: SystemHealth | null;
  stepLabel: string;
  isDocked?: boolean;
  onToggleDock?: () => void;
  isOpen?: boolean;
  onClose?: () => void;
  currentContext: {
    sku?: string;
    quote_id?: string;
    product_name?: string;
    status?: string;
    current_step: string;
    initial_cash_vnd?: number;
    min_reserve_vnd?: number;
    cashflow_timeline?: unknown;
    negative_milestones?: unknown;
    simulation_id?: string;
  };
}

interface Turn {
  question: string;
  context: AiAdvisorChatboxProps['currentContext'];
  reply?: ChatResponse;
  actionResult?: AgentToolResult | null;
  failed?: boolean;
}

interface ContextPrompt {
  icon: typeof Search;
  tag: string;
  label: string;
  prompt: string;
}

// Prompt suggestions dynamically tailored to current step (OpenAI / Perplexity pattern)
function getAdaptivePrompts(step: string, status?: string): ContextPrompt[] {
  switch (step) {
    case 'step1':
      return [
        {
          icon: Search,
          tag: 'Dung lượng',
          label: 'Đánh giá tiềm năng ngách',
          prompt: 'Làm thế nào để xác minh dung lượng thị trường và mức tăng trưởng của ngách hàng này trước khi nhập?',
        },
        {
          icon: ShieldAlert,
          tag: 'Rủi ro',
          label: 'Rủi ro cạnh tranh & sàn',
          prompt: 'Những rủi ro phổ biến về phí sàn TMĐT và tỷ lệ hoàn hàng COD tôi cần lường trước là gì?',
        },
        {
          icon: TrendingUp,
          tag: 'Chiến lược',
          label: 'Gợi ý tiêu chí chọn SKU',
          prompt: 'Với số vốn giới hạn, tôi nên ưu tiên SKU có vòng quay vốn nhanh hay biên lợi nhuận cao?',
        },
      ];
    case 'step2':
      return [
        {
          icon: FileCheck2,
          tag: 'Điều khoản',
          label: 'Rà soát bẫy hợp đồng',
          prompt: 'Những điều khoản thanh toán trả chậm hoặc phạt trễ hạn nào trong báo giá có thể gây rủi ro cao?',
        },
        {
          icon: Layers,
          tag: 'So sánh',
          label: 'So sánh chi phí về kho',
          prompt: 'Giải thích cách tính tổng chi phí về kho (landed cost) và tiêu chí xếp hạng nhà cung cấp tối ưu.',
        },
        {
          icon: ChartNoAxesCombined,
          tag: 'Chi phí vốn',
          label: 'Chi phí vốn tín dụng NCC',
          prompt: 'Lãi suất ngầm của việc trả chậm cho nhà cung cấp được tính như thế nào so với vay ngân hàng?',
        },
      ];
    case 'step3':
      return [
        {
          icon: Wallet,
          tag: 'Dòng tiền',
          label: status === 'REJECTED' ? 'Khắc phục thâm hụt tiền' : 'Giải thích điều kiện MORPHOS',
          prompt:
            status === 'REJECTED'
              ? 'Phương án dòng tiền của tôi bị REJECTED vì thiếu tiền ở các mốc nào? Tôi nên điều chỉnh gì để khắc phục?'
              : 'Giải thích ý nghĩa trạng thái CONDITIONAL và các giả định tôi cần xác minh trước khi cam kết chi tiền?',
        },
        {
          icon: Sparkles,
          tag: 'Đàm phán',
          label: 'Chiến lược hoãn thanh toán',
          prompt: 'Tôi nên đàm phán phương án lùi thanh toán đợt 2 hay chia 2 đợt giao hàng để bảo vệ dòng tiền an toàn?',
        },
        {
          icon: ChartNoAxesCombined,
          tag: 'Độ nhạy',
          label: 'Thử kịch bản bán chậm',
          prompt: 'Nếu tốc độ bán thực tế giảm 30% so với dự tính, số dư tiền mặt của tôi sẽ bị ảnh hưởng thế nào?',
        },
      ];
    case 'step4':
      return [
        {
          icon: ChartNoAxesCombined,
          tag: 'Sai lệch',
          label: 'Phân tích chênh lệch thực tế',
          prompt: 'Dựa trên các sự kiện thanh toán và nhận tiền thực tế đã ghi nhận, kế hoạch đang bị lệch ở điểm nào?',
        },
        {
          icon: Wallet,
          tag: 'Cập nhật',
          label: 'Dự báo dòng tiền cập nhật',
          prompt: 'Làm thế nào để cập nhật lại kịch bản dòng tiền tiếp theo dựa trên số tiền thực tế đã thu?',
        },
      ];
    case 'benchmark':
      return [
        {
          icon: BookOpen,
          tag: 'Kiểm chứng',
          label: 'Cách hệ thống thẩm định 20 ca',
          prompt: 'Bộ kiểm chứng 20 tình huống bao gồm những trường hợp dòng tiền và điều khoản phức tạp nào?',
        },
      ];
    case 'overview':
    default:
      return [
        {
          icon: Sparkles,
          tag: 'Tổng quan',
          label: 'Tóm tắt tình trạng hồ sơ',
          prompt: 'Hãy tóm tắt ngắn gọn tình trạng hồ sơ kinh doanh hiện tại của tôi và gợi ý bước tiếp theo cần ưu tiên.',
        },
        {
          icon: Wallet,
          tag: 'Ngân sách',
          label: 'Kiểm tra mức dự phòng vốn',
          prompt: 'Làm thế nào để xác định mức dự phòng tiền mặt an toàn trước khi quyết định đặt hàng lô mới?',
        },
        {
          icon: FileCheck2,
          tag: 'Quy trình',
          label: 'Quy trình ra quyết định chuẩn',
          prompt: 'Giải thích các bước từ khảo sát ngách, rà báo giá đến thẩm định MORPHOS theo đúng nguyên tắc VietBiz.',
        },
      ];
  }
}

export function AiAdvisorChatbox({
  health,
  stepLabel,
  currentContext,
  isDocked = false,
  onToggleDock,
  isOpen = false,
  onClose,
}: AiAdvisorChatboxProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const requestPending = useRef(false);
  const followLatest = useRef(true);

  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasNewReply, setHasNewReply] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<{ index: number; copied: boolean }>();
  const [isInternalOpen, setIsInternalOpen] = useState(false);
  const [isContextVisible, setIsContextVisible] = useState(true);

  const effectiveOpen = isDocked ? true : isOpen || isInternalOpen;
  const lastTurn = turns[turns.length - 1];
  const lastStatus = [...turns]
    .reverse()
    .find((turn) => turn.reply && turn.reply.status !== 'BLOCKED_BY_GUARDRAIL')?.reply?.status;
  const live = lastStatus ? lastStatus === 'SUCCESS_GEMINI_LIVE' : health?.state === 'CONNECTION_VERIFIED';
  const fallback = lastStatus === 'FALLBACK_EXPERT_ENGINE';
  const connectionLabel = live ? 'Trực tuyến' : fallback ? 'Chế độ dự phòng' : 'Chưa kết nối';

  const adaptivePrompts = getAdaptivePrompts(currentContext.current_step, currentContext.status);

  function showLatest() {
    const log = transcript.current;
    if (log) log.scrollTop = log.scrollHeight;
    followLatest.current = true;
    setHasNewReply(false);
  }

  useEffect(() => {
    const log = transcript.current;
    if (effectiveOpen && log && followLatest.current) {
      log.scrollTop = log.scrollHeight;
    }
  }, [turns, isLoading, effectiveOpen]);

  // Sync dialog visibility when in floating mode
  useEffect(() => {
    if (isDocked) return;
    const dlg = dialog.current;
    if (!dlg) return;
    if (effectiveOpen && !dlg.open) {
      try {
        dlg.showModal();
        composer.current?.focus();
      } catch {
        // Fallback if showModal fails
      }
    } else if (!effectiveOpen && dlg.open) {
      dlg.close();
    }
  }, [effectiveOpen, isDocked]);

  async function send(question: string, retry?: Turn) {
    const text = question.trim();
    if (!text || requestPending.current) return;

    const turn: Turn = { question: text, context: retry?.context ?? currentContext };
    const priorTurns = retry ? turns.slice(0, -1) : turns;
    const isGreeting = (str: string) => {
      const lower = str.trim().toLowerCase();
      return (
        lower.startsWith('xin chào') ||
        lower.startsWith('chào bạn') ||
        lower.includes('tôi là cố vấn') ||
        lower.startsWith('chào anh') ||
        lower.startsWith('chào chị')
      );
    };

    const history = priorTurns
      .filter((item) => item.reply?.status !== 'BLOCKED_BY_GUARDRAIL' && (item.reply?.reply?.trim() || item.reply?.chart_spec))
      .filter((item) => !isGreeting(item.question) && !(item.reply?.reply && isGreeting(item.reply.reply)))
      .slice(-9)
      .flatMap<ChatMessage>((item) =>
        item.reply
          ? [
              { role: 'user', content: item.question },
              { role: 'assistant', content: Array.from(item.reply.reply || '').slice(0, 4000).join('') },
            ]
          : []
      );

    const messagesToSend: ChatMessage[] = [...history, { role: 'user' as const, content: text }].slice(-20);
    requestPending.current = true;
    setTurns([...priorTurns, turn]);
    setIsLoading(true);
    followLatest.current = true;
    setInput('');

    // Reset textarea height
    if (composer.current) {
      composer.current.style.height = 'auto';
    }

    // Detect Agentic Copilot Tool Invocation
    let actionPromise: Promise<AgentToolResult | null> = Promise.resolve(null);
    const qLower = text.toLowerCase();
    if (qLower.includes('cú sốc') || qLower.includes('sốc') || qLower.includes('shock') || qLower.includes('phí sàn') || qLower.includes('trễ đối soát')) {
      const stype = qLower.includes('phí') ? 'PLATFORM_FEE_INCREASE' : qLower.includes('doanh số') ? 'SALES_DECLINE' : 'SETTLEMENT_DELAY';
      actionPromise = api.executeCopilotTool('run_shock_test', { shock_type: stype, shock_magnitude: 14.0 }).catch(() => null);
    } else if (qLower.includes('đòn bẩy') || qLower.includes('lever') || qLower.includes('sống thêm') || qLower.includes('cứu')) {
      actionPromise = api.executeCopilotTool('evaluate_survival_levers').catch(() => null);
    } else if (qLower.includes('biên lợi nhuận') || qLower.includes('lãi thực') || qLower.includes('true margin')) {
      actionPromise = api.executeCopilotTool('calculate_true_margin').catch(() => null);
    }

    try {
      const [reply, actionRes] = await Promise.all([
        api.sendChatMessage(messagesToSend, turn.context),
        actionPromise,
      ]);
      setTurns((current) => {
        const next = [...current];
        const last = next[next.length - 1];
        if (last && last.question === turn.question) {
          last.reply = reply;
          last.actionResult = actionRes;
        }
        return next;
      });
      const log = transcript.current;
      const isAtBottom = log ? log.scrollHeight - log.scrollTop - log.clientHeight < 48 : true;
      if (isAtBottom) {
        followLatest.current = true;
      } else {
        followLatest.current = false;
        setHasNewReply(true);
      }
    } catch {
      setTurns((current) => {
        const next = [...current];
        const last = next[next.length - 1];
        if (last && last.question === turn.question) {
          last.failed = true;
        }
        return next;
      });
    } finally {
      requestPending.current = false;
      setIsLoading(false);
    }
  }

  async function copy(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback({ index, copied: true });
    } catch {
      setCopyFeedback({ index, copied: false });
    }
    window.setTimeout(() => setCopyFeedback(undefined), 2000);
  }

  function handleInputResize(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
  }

  function clearHistory() {
    setTurns([]);
    setInput('');
  }

  const handleClose = () => {
    setIsInternalOpen(false);
    onClose?.();
  };

  const handleOpen = () => {
    setIsInternalOpen(true);
  };

  // Chat conversation UI fragment shared between Docked and Floating
  const chatContent = (
    <div className="flex h-full flex-col min-w-0 bg-surface">
      {/* 1. Header (OpenAI / Canvas Copilot Style) */}
      <header className="flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative grid size-8 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
            <Sparkles className="size-4 animate-pulse" aria-hidden="true" />
            <span
              className={`absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-surface ${
                live ? 'bg-success' : fallback ? 'bg-warning' : 'bg-muted'
              }`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-semibold tracking-tight text-fg">Cố vấn VietBiz</h2>
              <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted">AI Canvas</span>
            </div>
            <p className="truncate text-caption text-muted">
              {connectionLabel} &bull; {stepLabel}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1">
          {turns.length > 0 && (
            <IconButton
              label="Bắt đầu phiên trò chuyện mới"
              tooltip="Xóa lịch sử trò chuyện"
              icon={<RotateCcw className="size-4" />}
              variant="ghost"
              className="size-8"
              onClick={clearHistory}
            />
          )}

          {onToggleDock && (
            <IconButton
              label={isDocked ? 'Chuyển sang cửa sổ nổi' : 'Ghim cố định cạnh bên'}
              tooltip={isDocked ? 'Cửa sổ nổi' : 'Ghim bên phải'}
              icon={isDocked ? <PanelRightClose className="size-4" /> : <Columns2 className="size-4" />}
              variant="ghost"
              className="size-8"
              onClick={onToggleDock}
            />
          )}

          {!isDocked && (
            <IconButton
              label="Đóng bảng Cố vấn"
              tooltip="Đóng"
              icon={<X className="size-4" />}
              variant="ghost"
              className="size-8"
              onClick={handleClose}
            />
          )}
        </div>
      </header>

      {/* 2. Active Context Strip (OpenAI Context Pill) */}
      {isContextVisible && (
        <div className="flex shrink-0 items-center justify-between border-b border-border/60 bg-surface-2/60 px-3 py-1.5 text-caption text-muted">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 overflow-hidden">
            <span className="font-semibold text-fg/80">Ngữ cảnh:</span>
            {currentContext.product_name && (
              <span className="inline-flex max-w-[140px] truncate rounded bg-surface px-1.5 py-0.5 font-medium text-fg shadow-2xs">
                {currentContext.product_name}
              </span>
            )}
            {currentContext.status && (
              <StatusBadge status={currentContext.status as any} size="sm" />
            )}
            {currentContext.initial_cash_vnd != null && (
              <span className="rounded bg-surface px-1.5 py-0.5 text-muted">
                Vốn: {formatVnd(currentContext.initial_cash_vnd)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsContextVisible(false)}
            className="text-subtle hover:text-muted"
            title="Ẩn thanh ngữ cảnh"
          >
            <X className="size-3" />
          </button>
        </div>
      )}

      {/* 3. Messages & Prompts Viewport */}
      <div
        ref={transcript}
        tabIndex={0}
        aria-label="Lịch sử trao đổi với Cố vấn AI"
        className="relative flex-1 space-y-4 overflow-y-auto p-4 focus:outline-none"
      >
        {/* Welcome Empty State (OpenAI Prompt Starters) */}
        {turns.length === 0 && (
          <div className="space-y-4 py-2">
            <div className="rounded-card border border-border/70 bg-surface-2/40 p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-6 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Sparkles className="size-3.5" />
                </span>
                <h3 className="text-sm font-semibold text-fg">Trợ lý tài chính & pháp lý B2B</h3>
              </div>
              <p className="mt-1.5 text-caption leading-relaxed text-muted">
                Hỏi đáp về thẩm định dòng tiền, rà soát bẫy điều khoản, chi phí về kho và đề xuất đàm phán dựa trên dữ liệu thực tế của bạn.
              </p>
            </div>

            <div>
              <p className="mb-2 text-caption font-semibold tracking-wider text-muted uppercase">
                Gợi ý cho {stepLabel}
              </p>
              <div className="space-y-2">
                {adaptivePrompts.map((item, index) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => void send(item.prompt)}
                      className="group flex w-full items-start gap-2.5 rounded-card border border-border bg-surface p-2.5 text-left transition-all hover:border-primary/40 hover:bg-surface-2 hover:shadow-2xs"
                    >
                      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-surface-2 text-primary group-hover:bg-primary/10">
                        <Icon className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-fg">{item.label}</span>
                          <span className="rounded bg-surface-2 px-1 text-[9px] font-medium text-muted">
                            {item.tag}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-caption text-muted">
                          {item.prompt}
                        </p>
                      </div>
                      <ArrowUpRight className="size-3.5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Turns Stream */}
        <div role="log" aria-label="Nội dung cuộc trò chuyện" className="space-y-5">
          {turns.map((turn, index) => (
            <div key={index} className="space-y-3">
              {/* User Bubble (OpenAI style) */}
              <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-xs bg-primary px-3.5 py-2.5 text-primary-contrast shadow-2xs">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                  {turn.question}
                </p>
              </div>

              {/* Assistant Message */}
              {turn.reply && (
                <div className="space-y-2.5 rounded-card border border-border/80 bg-surface-2/60 p-3.5">
                  <div className="flex items-center justify-between border-b border-border/40 pb-2">
                    <div className="flex items-center gap-1.5 text-caption font-semibold text-primary">
                      <Sparkles className="size-3.5" /> Cố vấn VietBiz
                    </div>
                    {turn.reply.status === 'FALLBACK_EXPERT_ENGINE' && (
                      <StatusPill tone="warning" showIcon={false}>
                        Chế độ chuyên gia dự phòng
                      </StatusPill>
                    )}
                  </div>
                  <AdvisorReply
                    reply={turn.reply}
                    copied={copyFeedback?.index === index && copyFeedback.copied}
                    onCopy={() => void copy(turn.reply?.reply ?? '', index)}
                  />

                  {/* Agentic Copilot Tool Action Card */}
                  {turn.actionResult && (
                    <div className="mt-3 rounded-control border border-primary/30 bg-surface p-3 text-xs shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-primary flex items-center gap-1.5">
                          <Zap className="size-3.5" /> Thẻ hành động Copilot ({turn.actionResult.tool_name})
                        </span>
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-2xs font-bold text-primary uppercase">
                          Tool Executed
                        </span>
                      </div>
                      <p className="text-fg font-medium leading-relaxed">{turn.actionResult.summary_for_user}</p>
                      {turn.actionResult.ui_card_type === 'shock_result' && turn.actionResult.data && (
                        <div className="rounded-control bg-danger/10 border border-danger/20 p-2 font-mono text-2xs text-danger font-bold flex items-center justify-between">
                          <span>Runway sau cú sốc: {turn.actionResult.data.shocked_runway_days} ngày</span>
                          <span>(Δ {turn.actionResult.data.days_shifted} ngày)</span>
                        </div>
                      )}
                      {turn.actionResult.ui_card_type === 'lever_card' && turn.actionResult.data.levers?.[0] && (
                        <div className="rounded-control bg-success/10 border border-success/20 p-2 font-mono text-2xs text-success font-bold">
                          Đòn bẩy tối ưu: +{turn.actionResult.data.levers[0].delta_days_survived} ngày ({turn.actionResult.data.levers[0].action_title})
                        </div>
                      )}
                    </div>
                  )}

                  {copyFeedback?.index === index && !copyFeedback.copied && (
                    <p role="status" className="text-caption text-danger">
                      Không thể sao chép tự động. Vui lòng chọn văn bản thủ công.
                    </p>
                  )}
                </div>
              )}

              {/* Failure State */}
              {turn.failed && (
                <div className="rounded-card border border-danger/30 bg-danger/5 p-3">
                  <p className="flex items-center gap-2 text-sm text-danger">
                    <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
                    Chưa nhận được phản hồi từ cố vấn.
                  </p>
                  {turn === lastTurn && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-2"
                      onClick={() => void send(turn.question, turn)}
                    >
                      Thử lại
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Loading Indicator */}
        {isLoading && (
          <div role="status" className="rounded-card border border-border bg-surface-2 px-3 py-2.5">
            <ProgressBar isIndeterminate label="Đang suy nghĩ và phân tích dữ liệu…" className="workspace-progress" />
          </div>
        )}

        {/* Jump to Latest Floating Pill */}
        {hasNewReply && (
          <button
            type="button"
            onClick={showLatest}
            className="focus-ring absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-3 py-1.5 text-caption font-semibold shadow-md transition-transform hover:scale-105"
          >
            Xem phản hồi mới <ArrowDown className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 4. Composer (OpenAI ChatGPT Input Model) */}
      <div className="shrink-0 border-t border-border bg-surface p-3 sm:px-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(input);
          }}
          className="relative flex items-end gap-2 rounded-2xl border border-border bg-surface-2/80 p-2 shadow-2xs transition-all focus-within:border-primary/50 focus-within:bg-surface focus-within:ring-2 focus-within:ring-primary/20"
        >
          <textarea
            ref={composer}
            aria-label="Câu hỏi cho Cố vấn VietBiz"
            value={input}
            onChange={handleInputResize}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing &&
                event.keyCode !== 229
              ) {
                event.preventDefault();
                void send(input);
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder={`Hỏi về ${stepLabel.toLowerCase()} hoặc nhập yêu cầu…`}
            className="max-h-36 min-h-[38px] min-w-0 flex-1 resize-none bg-transparent px-2.5 py-1.5 text-sm text-fg outline-none placeholder:text-muted"
          />

          <IconButton
            type="submit"
            variant="primary"
            isDisabled={isLoading || !input.trim()}
            label="Gửi câu hỏi (Enter)"
            icon={<ArrowUp className="size-4" />}
            className="size-8 shrink-0 rounded-full"
          />
        </form>
        <p className="mt-1.5 px-1 text-center text-[11px] text-muted">
          Nhấn <kbd className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[10px]">Enter</kbd> để gửi &bull;{' '}
          <kbd className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[10px]">Shift + Enter</kbd> xuống dòng
        </p>
      </div>
    </div>
  );

  // If in DOCKED mode: render directly as canvas container
  if (isDocked) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden rounded-card border border-border bg-surface shadow-sm">
        {chatContent}
      </div>
    );
  }

  // If in FLOATING mode: trigger button + dialog
  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-haspopup="dialog"
        aria-label={`Mở Cố vấn AI · ${connectionLabel}`}
        className="advisor-trigger focus-ring fixed bottom-20 right-4 z-30 flex items-center gap-2.5 rounded-full border border-border bg-surface px-4 py-2.5 shadow-lg transition-all hover:scale-105 active:scale-95 sm:bottom-6 sm:right-6"
      >
        <span className="relative grid size-7 place-items-center rounded-xl bg-primary/10 text-primary">
          <Sparkles className="size-4 animate-pulse" aria-hidden="true" />
          <span
            className={`absolute -bottom-0.5 -right-0.5 size-2 rounded-full ${
              live ? 'bg-success' : fallback ? 'bg-warning' : 'bg-muted'
            }`}
          />
        </span>
        <span className="advisor-trigger-label text-sm font-semibold tracking-tight text-fg">Cố vấn AI</span>
        <span className="advisor-trigger-status rounded bg-surface-2 px-1.5 py-0.5 text-caption font-medium text-muted">
          {connectionLabel}
        </span>
      </button>

      <dialog
        ref={dialog}
        aria-modal="true"
        aria-labelledby="advisor-title"
        onCancel={handleClose}
        className="advisor-dialog fixed bottom-0 right-0 z-40 m-0 h-[88vh] w-full max-w-lg overflow-hidden rounded-t-card border border-border bg-surface p-0 shadow-2xl backdrop:bg-black/40 sm:bottom-6 sm:right-6 sm:h-[650px] sm:w-[440px] sm:rounded-card"
      >
        {chatContent}
      </dialog>
    </>
  );
}
