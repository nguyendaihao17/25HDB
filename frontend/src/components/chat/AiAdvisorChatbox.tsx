import { useEffect, useRef, useState } from 'react';
import { type RefObject } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Bot,
  ChartNoAxesCombined,
  CircleAlert,
  Columns2,
  FileCheck2,
  Layers,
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
import { api } from '../../services/api';
import type { ChatMessage, ChatResponse, SystemHealth, AgentToolResult } from '../../types';
import { Button, StatusBadge, StatusPill } from '../common';
import { AdvisorReply } from './AdvisorReply';
import { formatVnd } from '../../utils/formatters';

export interface AiAdvisorChatboxProps {
  health: SystemHealth | null;
  stepLabel: string;
  isDocked?: boolean;
  isStandalone?: boolean;
  isGuest?: boolean;
  onToggleDock?: () => void;
  onOpenFinance?: () => void;
  pageHeadingRef?: RefObject<HTMLHeadingElement | null>;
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
  context: Record<string, unknown>;
  reply?: ChatResponse;
  actionResult?: AgentToolResult | null;
  failed?: boolean;
  error?: string;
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
    case 'ai':
      return [
        {
          icon: Wallet,
          tag: 'Dòng tiền',
          label: 'Dòng tiền',
          prompt: 'Dựa trên dữ liệu doanh nghiệp đã lưu, hãy phân tích dòng tiền và chỉ rõ thông tin nào còn thiếu.',
        },
        {
          icon: FileCheck2,
          tag: 'Báo giá',
          label: 'Báo giá',
          prompt: 'Tóm tắt các báo giá đã xác nhận trong workspace và chỉ ra điểm cần kiểm tra trước khi quyết định.',
        },
        {
          icon: Search,
          tag: 'Thị trường',
          label: 'Thị trường',
          prompt: 'Tìm dữ liệu trong kho tri thức về thị trường liên quan đến sản phẩm của tôi và nêu rõ nguồn.',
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
  isStandalone = false,
  isGuest = false,
  onToggleDock,
  onOpenFinance,
  pageHeadingRef,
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
  const [isLoadingHistory, setIsLoadingHistory] = useState(!isGuest);
  const [isClearingHistory, setIsClearingHistory] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [historyLoadError, setHistoryLoadError] = useState('');
  const [historyActionError, setHistoryActionError] = useState('');
  const [historyReloadKey, setHistoryReloadKey] = useState(0);
  const [hasNewReply, setHasNewReply] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<{ index: number; copied: boolean }>();
  const [isInternalOpen, setIsInternalOpen] = useState(false);
  const [isContextVisible, setIsContextVisible] = useState(true);

  useEffect(() => {
    if (isGuest) {
      setTurns([]);
      setHistoryLoadError('');
      setIsLoadingHistory(false);
      return;
    }

    let cancelled = false;
    setIsLoadingHistory(true);
    setHistoryLoadError('');

    api.getChatHistory()
      .then(({ turns: savedTurns }) => {
        if (cancelled) return;
        setTurns(savedTurns.map((turn) => ({
          question: turn.question,
          context: turn.context,
          reply: turn.reply,
          actionResult: turn.reply.tool_result ?? null,
        })));
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setHistoryLoadError(error instanceof Error ? error.message : 'Không thể tải nhật ký chat.');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isGuest, historyReloadKey]);

  const effectiveOpen = isDocked ? true : isOpen || isInternalOpen;
  const lastTurn = turns[turns.length - 1];
  const lastStatus = [...turns]
    .reverse()
    .find((turn) => turn.reply && !turn.reply.status.startsWith('BLOCKED_BY'))?.reply?.status;
  const live = lastStatus ? lastStatus === 'SUCCESS_GEMINI_LIVE' : health?.state === 'CONNECTION_VERIFIED';
  const fallback = lastStatus === 'FALLBACK_EXPERT_ENGINE';
  const demo = lastStatus === 'DEMO_EXPERT_ENGINE';
  const connectionLabel = live ? 'Trực tuyến' : demo ? 'Chế độ mẫu' : fallback ? 'Chế độ dự phòng' : 'Chưa kết nối';
  const hasContext = Boolean(
    currentContext.product_name || currentContext.status || currentContext.initial_cash_vnd != null,
  );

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
      log.scrollTop = turns.length ? log.scrollHeight : 0;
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
    if (!text || requestPending.current || isLoadingHistory || isClearingHistory) return;

    const turn: Turn = { question: text, context: retry?.context ?? { ...currentContext } };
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
      .filter((item) => !item.reply?.status.startsWith('BLOCKED_BY') && (item.reply?.reply?.trim() || item.reply?.chart_spec))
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

    try {
      const reply = await api.sendChatMessage(messagesToSend, turn.context);
      setTurns((current) => {
        const next = [...current];
        const last = next[next.length - 1];
        if (last && last.question === turn.question) {
          last.reply = reply;
          last.actionResult = reply.tool_result ?? null;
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
    } catch (error: unknown) {
      setTurns((current) => {
        const next = [...current];
        const last = next[next.length - 1];
        if (last && last.question === turn.question) {
          last.failed = true;
          last.error = error instanceof Error ? error.message : 'Không thể gửi câu hỏi.';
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

  async function clearHistory() {
    if (requestPending.current || isLoadingHistory || isClearingHistory) return;

    setIsClearingHistory(true);
    setHistoryActionError('');
    try {
      if (!isGuest) await api.clearChatHistory();
      setTurns([]);
      setInput('');
      setHistoryLoadError('');
      setConfirmingClear(false);
    } catch (error: unknown) {
      setHistoryActionError(error instanceof Error ? error.message : 'Không thể xóa nhật ký chat.');
    } finally {
      setIsClearingHistory(false);
    }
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
    <div className={`flex h-full min-w-0 flex-col ${isStandalone ? 'bg-transparent' : 'bg-surface'}`}>
      {/* Header */}
      <header className={`flex shrink-0 items-center justify-between gap-3 border-b border-border ${isStandalone ? 'bg-transparent px-4 py-3 sm:px-6' : 'bg-surface px-4 py-3.5'}`}>
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-surface shadow-2xs">
            <img src="/vietbiz-advisor-avatar.webp" alt="" className="size-full object-cover" width={36} height={36} />
            <span
              className={`absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-surface ${
                live ? 'bg-success' : fallback || demo ? 'bg-warning' : 'bg-muted'
              }`}
            />
          </div>
          <div className="min-w-0">
            {isStandalone ? (
              <h1 ref={pageHeadingRef} id="advisor-title" tabIndex={-1} className="truncate text-sm font-semibold tracking-tight text-fg outline-none">Trợ lý AI VietBiz</h1>
            ) : (
              <h2 id="advisor-title" className="truncate text-sm font-semibold tracking-tight text-fg">Cố vấn VietBiz</h2>
            )}
            <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-caption text-muted">
              <span className={`size-1.5 shrink-0 rounded-full ${live ? 'bg-success' : fallback || demo ? 'bg-warning' : 'bg-muted'}`} />
              <span className="shrink-0">{connectionLabel}</span>
              {!isStandalone && <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{stepLabel}</span>
              </>}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          {isStandalone && onOpenFinance && (
            <IconButton
              label="Cập nhật bối cảnh tài chính"
              tooltip="Tài chính"
              icon={<Wallet className="size-4" />}
              variant="ghost"
              className="size-8"
              onClick={onOpenFinance}
            />
          )}
          {isStandalone ? (
            turns.length > 0 && (
              confirmingClear ? (
                <div className="flex items-center gap-1.5 rounded-control border border-danger/25 bg-danger/5 px-2 py-1">
                  <span className="hidden text-caption font-medium text-danger sm:inline">Xóa lịch sử workspace?</span>
                  <Button
                    variant="danger"
                    size="sm"
                    isLoading={isClearingHistory}
                    disabled={isLoading || isLoadingHistory}
                    onClick={() => void clearHistory()}
                  >
                    Xác nhận xóa
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isClearingHistory}
                    onClick={() => setConfirmingClear(false)}
                  >
                    Hủy
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmingClear(true)}
                  disabled={isLoading || isLoadingHistory || isClearingHistory}
                  leftIcon={<RotateCcw className="size-3.5" />}
                >
                  Bắt đầu mới
                </Button>
              )
            )
          ) : turns.length > 0 && (
            <IconButton
              label="Bắt đầu phiên trò chuyện mới"
              tooltip="Xóa lịch sử trò chuyện"
              icon={<RotateCcw className="size-4" />}
              variant="ghost"
              className="size-8"
              isDisabled={isLoading || isLoadingHistory || isClearingHistory}
              onClick={() => void clearHistory()}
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

      {/* Active business context (hidden on lg+ standalone since desktop aside displays full context) */}
      {hasContext && isContextVisible && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-primary/[0.04] px-4 py-2 text-caption text-muted">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 overflow-hidden">
            <span className="shrink-0 font-semibold text-fg/80">Bối cảnh hồ sơ</span>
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
            className="grid size-7 shrink-0 place-items-center rounded-lg text-subtle transition-colors hover:bg-surface hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Ẩn bối cảnh hồ sơ"
            title="Ẩn bối cảnh hồ sơ"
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
        className={`advisor-scroll relative min-h-0 flex-1 overflow-y-auto focus:outline-none ${isStandalone ? 'px-4 py-5 sm:px-6 sm:py-6' : 'space-y-4 p-4 sm:p-5'}`}
      >
        {(isLoadingHistory || historyLoadError || historyActionError) && (
          <div className={`mb-4 space-y-2 ${isStandalone ? 'mx-auto w-full max-w-3xl' : ''}`}>
            {isLoadingHistory && (
              <p role="status" className="rounded-control bg-surface-2 px-3 py-2 text-caption text-muted">
                Đang tải nhật ký chat…
              </p>
            )}
            {historyLoadError && (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-danger/25 bg-danger/5 px-3 py-2 text-caption text-danger">
                <span>{historyLoadError}</span>
                <button type="button" className="font-semibold underline underline-offset-2" onClick={() => setHistoryReloadKey((key) => key + 1)}>
                  Thử tải lại
                </button>
              </div>
            )}
            {historyActionError && (
              <p role="alert" className="rounded-control border border-danger/25 bg-danger/5 px-3 py-2 text-caption text-danger">
                {historyActionError}
              </p>
            )}
          </div>
        )}

        {/* Welcome Empty State */}
        {turns.length === 0 && (
          <div className={`mx-auto w-full ${isStandalone ? 'flex min-h-full max-w-3xl flex-col items-center justify-center gap-5 py-8 sm:gap-6' : 'max-w-md space-y-5 py-2'}`}>
            {isStandalone ? (
              <div className="max-w-xl text-center">
                <img
                  src="/vietbiz-genesis-ai-mascot.webp"
                  alt=""
                  className="mx-auto size-14 object-contain"
                  width={56}
                  height={56}
                />
                <h3 className="mt-4 text-xl font-semibold tracking-tight text-fg sm:text-2xl">
                  Bạn muốn trao đổi điều gì?
                </h3>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted">
                  Hỏi về thị trường, báo giá hoặc dòng tiền. Cố vấn sẽ nêu căn cứ trong hồ sơ và phần cần bạn xác minh.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-primary/15 bg-primary/[0.045] p-4 sm:p-6">
                <h3 className="text-base font-semibold tracking-tight text-fg">Bạn đang cần kiểm tra quyết định nào?</h3>
                <p className="mt-1.5 text-caption leading-relaxed text-muted">
                  Chọn một gợi ý hoặc nhập câu hỏi. Cố vấn sẽ nêu rõ căn cứ và phần cần xác minh.
                </p>
              </div>
            )}

            <div className="w-full">
              {!isStandalone && (
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-fg">Gợi ý bắt đầu</h3>
                  <span className="truncate text-caption text-muted">{stepLabel}</span>
                </div>
              )}
              {isStandalone && <p className="mb-2 text-center text-xs text-muted">Hoặc chọn một câu hỏi để bắt đầu</p>}
              <div className={isStandalone ? 'flex flex-wrap justify-center gap-2' : 'space-y-2'}>
                {adaptivePrompts.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.tag}
                      type="button"
                      disabled={isLoading || isLoadingHistory || isClearingHistory}
                      onClick={() => void send(item.prompt)}
                      aria-label={isStandalone ? item.prompt : undefined}
                      className={isStandalone
                        ? 'group inline-flex min-h-10 max-w-full items-center gap-2 rounded-full border border-border/80 bg-surface/85 px-3.5 py-2 text-left text-xs font-medium text-muted shadow-2xs transition-colors hover:border-primary/35 hover:bg-primary/[0.035] hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50'
                        : 'group flex w-full items-center gap-2.5 rounded-xl border border-border/80 bg-surface p-2.5 text-left transition-[border-color,background-color,transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-surface-2 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50'}
                    >
                      <span className={`grid shrink-0 place-items-center rounded-lg text-primary ${isStandalone ? 'size-5' : 'size-8 bg-primary/10 transition-colors group-hover:bg-primary/15'}`}>
                        <Icon className={isStandalone ? 'size-3.5' : 'size-4'} aria-hidden="true" />
                      </span>
                      {isStandalone ? (
                        <span className="truncate text-fg">{item.label}</span>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="truncate text-xs font-semibold text-fg">{item.label}</span>
                              <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted">{item.tag}</span>
                            </div>
                            <p className="mt-1 line-clamp-1 text-caption leading-relaxed text-muted">{item.prompt}</p>
                          </div>
                          <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Turns Stream */}
        {turns.length > 0 && (
          <div role="log" aria-label="Nội dung cuộc trò chuyện" className={`space-y-5 ${isStandalone ? 'mx-auto w-full max-w-3xl' : ''}`}>
            {turns.map((turn, index) => (
              <div key={index} className="space-y-3">
                {/* User Bubble */}
                <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-xs bg-primary px-4 py-2.5 text-primary-contrast shadow-2xs">
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                    {turn.question}
                  </p>
                </div>

                {isLoading && turn === lastTurn && !turn.reply && (
                  <div role="status" className="flex max-w-[85%] items-center gap-2.5 rounded-2xl rounded-tl-xs border border-border/80 bg-surface-2/60 px-3.5 py-2.5 text-sm text-muted">
                    <img src="/vietbiz-advisor-avatar.webp" alt="" className="size-6 shrink-0 rounded-full object-cover" width={24} height={24} />
                    <Sparkles className="size-3.5 shrink-0 text-primary motion-safe:animate-pulse" aria-hidden="true" />
                    <span>Cố vấn đang soạn câu trả lời…</span>
                  </div>
                )}

                {/* Assistant Message */}
                {turn.reply && (
                  <div className="space-y-2.5 rounded-card border border-border/80 bg-surface-2/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="flex items-center gap-1.5 text-caption font-semibold text-primary">
                          <Sparkles className="size-3.5" aria-hidden="true" /> Cố vấn VietBiz
                        </span>
                        <span className="rounded-full border border-primary/20 bg-primary/[0.06] px-2 py-0.5 text-[10px] font-semibold text-primary">
                          AI soạn nháp
                        </span>
                      </div>
                      {turn.reply.status === 'FALLBACK_EXPERT_ENGINE' && (
                        <StatusPill tone="warning" showIcon={false}>
                          Chế độ chuyên gia dự phòng
                        </StatusPill>
                      )}
                      {turn.reply.status === 'BLOCKED_BY_NUMBER_GUARDRAIL' && (
                        <StatusPill tone="warning" showIcon={false}>
                          Đã chặn số chưa đối chiếu
                        </StatusPill>
                      )}
                    </div>
                    <AdvisorReply
                      reply={turn.reply}
                      copied={copyFeedback?.index === index && copyFeedback.copied}
                      onCopy={() => void copy(turn.reply?.reply ?? '', index)}
                    />

                    {turn.reply.status === 'BLOCKED_BY_NUMBER_GUARDRAIL' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {turn === lastTurn && (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={isLoading || isLoadingHistory || isClearingHistory}
                            onClick={() => void send(turn.question, turn)}
                            leftIcon={<RotateCcw className="size-3.5" />}
                          >
                            Thử hỏi lại
                          </Button>
                        )}
                        {onOpenFinance && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={onOpenFinance}
                            leftIcon={<Wallet className="size-3.5" />}
                          >
                            Cập nhật bối cảnh tài chính
                          </Button>
                        )}
                      </div>
                    )}

                    {turn.reply.warnings?.length > 0 && turn.reply.status !== 'BLOCKED_BY_NUMBER_GUARDRAIL' && (
                      <p role="status" className="rounded-control border border-warning/25 bg-warning/5 px-3 py-2 text-caption text-warning">
                        {turn.reply.warnings[0]}
                      </p>
                    )}

                    {/* Agentic Copilot Tool Action Card */}
                    {turn.actionResult && (
                      <div className="mt-3 space-y-2 rounded-control border border-primary/30 bg-surface p-3 text-xs shadow-2xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-bold text-primary">
                            <Zap className="size-3.5" aria-hidden="true" /> Công cụ phân tích ({turn.actionResult.tool_name})
                          </span>
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                            {turn.actionResult.success ? 'Tính từ dữ liệu workspace' : 'Cần bổ sung dữ liệu'}
                          </span>
                        </div>
                        <p className="font-medium leading-relaxed text-fg">{turn.actionResult.summary_for_user}</p>
                        {turn.actionResult.ui_card_type === 'runway_result' && turn.actionResult.data.runway && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/15 bg-primary/5 p-2 font-mono text-[11px] tabular-nums text-fg">
                            <span>Runway: {turn.actionResult.data.runway.runway_days} ngày</span>
                            <span>Số dư thấp nhất: {formatVnd(turn.actionResult.data.runway.min_balance_vnd)}</span>
                          </div>
                        )}
                        {turn.actionResult.ui_card_type === 'shock_result' && turn.actionResult.data && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-danger/20 bg-danger/10 p-2 font-mono text-[11px] font-bold tabular-nums text-danger">
                            <span>Runway sau cú sốc: {turn.actionResult.data.shocked_runway_days} ngày</span>
                            <span>(Δ {turn.actionResult.data.days_shifted} ngày)</span>
                          </div>
                        )}
                        {turn.actionResult.ui_card_type === 'lever_card' && turn.actionResult.data.levers?.[0] && (
                          <div className="rounded-control border border-success/20 bg-success/10 p-2 font-mono text-[11px] font-bold text-success">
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
                    {turn.error && <p className="mt-1.5 text-caption text-danger">{turn.error}</p>}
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
        )}

        {/* Jump to Latest Floating Pill */}
        {hasNewReply && (
          <button
            type="button"
            onClick={showLatest}
            className="focus-ring sticky bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-3 py-1.5 text-caption font-semibold shadow-md transition-transform hover:scale-105"
          >
            Xem phản hồi mới <ArrowDown className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 4. Composer */}
      <div className={`shrink-0 ${isStandalone ? 'bg-transparent p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4' : 'border-t border-border bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4'}`}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(input);
          }}
          className={`relative mx-auto flex items-end gap-2 rounded-2xl border border-border bg-surface-2/80 p-2 shadow-2xs transition-[border-color,background-color,box-shadow] duration-150 focus-within:border-primary/50 focus-within:bg-surface focus-within:ring-2 focus-within:ring-primary/20 ${isStandalone ? 'max-w-3xl' : ''}`}
        >
          <textarea
            ref={composer}
            aria-label="Câu hỏi cho Cố vấn VietBiz"
            aria-describedby="advisor-composer-hint"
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
            disabled={isLoadingHistory || isClearingHistory}
            placeholder={isStandalone ? 'Nhắn cho Cố vấn VietBiz…' : 'Nhập câu hỏi của bạn…'}
            className="max-h-36 min-h-[38px] min-w-0 flex-1 resize-none bg-transparent px-2.5 py-1.5 text-sm text-fg outline-none placeholder:text-muted"
          />

          <IconButton
            type="submit"
            variant="primary"
            isDisabled={isLoading || isLoadingHistory || isClearingHistory || !input.trim()}
            label="Gửi câu hỏi (Enter)"
            icon={<ArrowUp className="size-4" />}
            className="size-8 shrink-0 rounded-full"
          />
        </form>
        <p id="advisor-composer-hint" className={`mt-1.5 px-1 text-center text-[11px] text-muted ${isStandalone ? 'sr-only' : ''}`}>
          Nhấn <kbd className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[10px]">Enter</kbd> để gửi &bull;{' '}
          <kbd className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[10px]">Shift + Enter</kbd> xuống dòng
        </p>
        {isStandalone && turns.length > 0 && (
          <div role="group" aria-label="Gợi ý nhanh" className="mx-auto mt-2.5 flex max-w-3xl flex-wrap items-center gap-1.5">
            <span className="mr-1 shrink-0 text-[11px] font-semibold text-muted">Gợi ý tiếp theo:</span>
            {adaptivePrompts.map((item) => (
              <button
                key={item.tag}
                type="button"
                disabled={isLoading || isLoadingHistory || isClearingHistory}
                onClick={() => void send(item.prompt)}
                className="shrink-0 rounded-full border border-primary/15 bg-primary/[0.04] px-3 py-1 text-[11px] font-medium text-primary transition-colors hover:border-primary/35 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  // If in DOCKED mode: render directly as canvas container
  if (isDocked) {
    return (
      <div className={`flex h-full w-full flex-col overflow-hidden ${isStandalone ? 'bg-transparent' : 'rounded-card border border-border bg-surface shadow-sm'}`}>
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
        aria-expanded={effectiveOpen}
        aria-controls="advisor-dialog"
        aria-label={`Mở Cố vấn AI · ${connectionLabel}`}
        title="Mở Cố vấn AI"
        className="advisor-trigger advisor-floating-trigger focus-ring inline-flex shrink-0 items-center justify-center rounded-full border border-border bg-surface text-fg shadow-sm transition-transform hover:scale-105 active:scale-95"
      >
        <span className="relative grid size-full place-items-center overflow-hidden rounded-full">
          <img src="/vietbiz-advisor-avatar.webp" alt="" className="size-full object-cover" width={56} height={56} />
          <span
            className={`absolute bottom-0.5 right-0.5 size-2.5 rounded-full border-2 border-surface ${
              live ? 'bg-success' : fallback || demo ? 'bg-warning' : 'bg-muted'
            }`}
          />
        </span>
      </button>

      <dialog
        ref={dialog}
        id="advisor-dialog"
        aria-modal="true"
        aria-labelledby="advisor-title"
        onCancel={handleClose}
        className="advisor-dialog z-40 overflow-hidden border border-border bg-surface p-0 shadow-2xl backdrop:bg-black/40"
      >
        {chatContent}
      </dialog>
    </>
  );
}
