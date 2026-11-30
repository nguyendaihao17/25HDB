import { useEffect, useRef, useState } from 'react';
import { type RefObject } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  CircleAlert,
  Columns2,
  Compass,
  FileCheck2,
  FileText,
  Layers,
  PanelRightClose,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { IconButton } from '@astryxdesign/core/IconButton';
import {
  getStoredVietBizModel,
  getVietBizModelTier,
  MODEL_CHANGE_EVENT,
  setStoredVietBizModel,
  VIETBIZ_MODELS,
  type VietBizModelId,
} from '../../constants/vietbizModels';
import { api, isAuthRequiredError } from '../../services/api';
import type {
  AgentToolResult,
  ChatConversation,
  ChatMessage,
  ChatResponse,
  SystemHealth,
  UiNavigationAction,
} from '../../types';
import { Button, StatusPill } from '../common';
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
  onExecuteUiAction?: (action: UiNavigationAction) => void;
  pageHeadingRef?: RefObject<HTMLHeadingElement | null>;
  isOpen?: boolean;
  onClose?: () => void;
  initialPrompt?: { text: string; nonce: number } | null;
  onConsumeInitialPrompt?: () => void;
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
  actionResults?: AgentToolResult[];
  uiActions?: UiNavigationAction[];
  attachments?: string[];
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
          icon: Compass,
          tag: 'Quy trình 4 bước',
          label: 'Hướng dẫn 4 bước VietBiz',
          prompt: 'Giải thích nhanh quy trình 4 bước của VietBiz (1. Thị trường -> 2. Báo giá -> 3. MORPHOS Dòng tiền -> 4. Theo dõi) và tôi nên bắt đầu từ đâu?',
        },
        {
          icon: Wallet,
          tag: 'Dòng tiền',
          label: 'Phân tích dòng tiền MORPHOS',
          prompt: 'Dựa trên dữ liệu doanh nghiệp đã lưu, hãy phân tích dòng tiền và chỉ rõ thông tin nào còn thiếu.',
        },
        {
          icon: FileCheck2,
          tag: 'Báo giá',
          label: 'Đối chiếu báo giá NCC',
          prompt: 'Tóm tắt các báo giá đã xác nhận trong workspace và chỉ ra điểm cần kiểm tra trước khi quyết định.',
        },
        {
          icon: Search,
          tag: 'Thị trường',
          label: 'Tra cứu thị trường & ngách',
          prompt: 'Tìm dữ liệu trong kho tri thức về thị trường liên quan đến sản phẩm của tôi và nêu rõ nguồn.',
        },
      ];
    case 'overview':
    default:
      return [
        {
          icon: Compass,
          tag: 'Quy trình 4 bước',
          label: 'Hướng dẫn quy trình 4 bước',
          prompt: 'Hãy hướng dẫn tôi đi qua 4 bước ra quyết định: 1. Thị trường -> 2. Báo giá -> 3. MORPHOS Dòng tiền -> 4. Theo dõi.',
        },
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
      ];
  }
}

const TOOL_DISPLAY_NAMES: Record<string, string> = {
  analyze_runway: 'Phân tích Runway dòng tiền',
  run_shock_test: 'Kiểm thử cú sốc thanh khoản',
  evaluate_survival_levers: 'Đòn bẩy kéo dài Runway',
  calculate_true_margin: 'Tính biên lợi nhuận thực',
  compare_confirmed_quotes: 'Đối chiếu báo giá NCC',
  analyze_cfo_health: 'Sức khỏe tài chính CFO',
  analyze_market_workbench: 'Tổng quan dữ liệu thị trường',
  query_market_quant_screener: 'Bộ lọc định lượng SKU',
  navigate_workspace: 'Gợi ý chuyển bước',
  web_market_research: 'Tra cứu thị trường trực tuyến',
};

function getConversationDateGroup(updatedAt: string): string {
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return 'Trước đó';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const conversationDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysAgo = Math.floor((today.getTime() - conversationDay.getTime()) / 86_400_000);
  if (daysAgo <= 0) return 'Hôm nay';
  if (daysAgo === 1) return 'Hôm qua';
  if (daysAgo < 7) return '7 ngày gần đây';
  return 'Trước đó';
}

function collectTurnToolResults(turn: Turn): AgentToolResult[] {
  const fromReply = turn.reply?.tool_results;
  if (Array.isArray(fromReply) && fromReply.length > 0) return fromReply;
  if (Array.isArray(turn.actionResults) && turn.actionResults.length > 0) return turn.actionResults;
  const single = turn.actionResult ?? turn.reply?.tool_result;
  return single ? [single] : [];
}

function collectTurnUiActions(turn: Turn): UiNavigationAction[] {
  const all: UiNavigationAction[] = [];
  const seen = new Set<string>();
  const addUnique = (actions?: UiNavigationAction[]) => {
    if (!Array.isArray(actions)) return;
    for (const action of actions) {
      if (!action || !action.label) continue;
      const key = action.action_id || `${action.type}:${action.step ?? ''}:${action.label}`;
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(action);
    }
  };
  addUnique(turn.reply?.ui_actions);
  for (const res of collectTurnToolResults(turn)) {
    addUnique(res.ui_actions);
  }
  addUnique(turn.uiActions);
  return all;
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
  onExecuteUiAction,
  pageHeadingRef,
  isOpen = false,
  onClose,
  initialPrompt,
  onConsumeInitialPrompt,
}: AiAdvisorChatboxProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const consumedInitialNonceRef = useRef<number | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const requestPending = useRef(false);
  const deletingConversationRef = useRef(false);
  const lastNewConversationClickAt = useRef(0);
  const draftConversationIds = useRef(new Set<string>());
  const abortControllerRef = useRef<AbortController | null>(null);
  const advisorModelMenuRef = useRef<HTMLDivElement>(null);
  const [selectedModel, setSelectedModel] = useState<VietBizModelId>(() => getStoredVietBizModel());
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [attachmentMode, setAttachmentMode] = useState<'quote_ocr' | 'rag_upload'>('quote_ocr');
  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(null);
  const [creditsTotal, setCreditsTotal] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const fetchCredits = () => {
      api
        .getBillingUsage()
        .then((u) => {
          if (!active) return;
          setCreditsRemaining(u.credits_remaining);
          setCreditsTotal(u.total_credits_available);
        })
        .catch(() => {
          // ignore if unauthenticated/offline
        });
    };
    fetchCredits();
    window.addEventListener('vietbiz:billing-updated', fetchCredits);
    return () => {
      active = false;
      window.removeEventListener('vietbiz:billing-updated', fetchCredits);
    };
  }, [isGuest]);

  useEffect(() => {
    const syncModel = (event: Event) => {
      const detail = (event as CustomEvent<VietBizModelId>).detail;
      if (detail) setSelectedModel(detail);
    };
    window.addEventListener(MODEL_CHANGE_EVENT, syncModel);
    return () => window.removeEventListener(MODEL_CHANGE_EVENT, syncModel);
  }, []);

  useEffect(() => {
    if (!isModelMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (advisorModelMenuRef.current && !advisorModelMenuRef.current.contains(e.target as Node)) {
        setIsModelMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModelMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isModelMenuOpen]);
  const followLatest = useRef(true);
  const turnsByConversation = useRef<Record<string, Turn[]>>({});

  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(!isGuest);
  const [isClearingHistory, setIsClearingHistory] = useState(false);
  const [deletingConversationId, setDeletingConversationId] = useState('');
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [historyLoadError, setHistoryLoadError] = useState('');
  const [historyActionError, setHistoryActionError] = useState('');
  const [historyReloadKey, setHistoryReloadKey] = useState(0);
  const [hasNewReply, setHasNewReply] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<{ index: number; copied: boolean }>();
  const [isInternalOpen, setIsInternalOpen] = useState(false);

  useEffect(() => {
    if (activeConversationId) turnsByConversation.current[activeConversationId] = turns;
  }, [activeConversationId, turns]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort('unmount');
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    if (isGuest) {
      const conversationId = `guest-${crypto.randomUUID()}`;
      draftConversationIds.current.add(conversationId);
      const conversation = {
        conversation_id: conversationId,
        title: 'Cuộc trò chuyện mới',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setConversations([conversation]);
      setActiveConversationId(conversationId);
      setTurns([]);
      setHistoryLoadError('');
      setIsLoadingHistory(false);
      return () => { cancelled = true; controller.abort(); };
    }

    setIsLoadingHistory(true);
    setHistoryLoadError('');

    async function loadConversations() {
      const { conversations: savedConversations } = await api.getChatConversations({ signal: controller.signal });
      let available = savedConversations;
      if (available.length === 0) {
        const legacy = await api.getChatHistory('legacy', { signal: controller.signal });
        if (legacy.turns.length) {
          available = [{
            conversation_id: 'legacy',
            title: 'Lịch sử trước đây',
            created_at: legacy.turns[0].created_at,
            updated_at: legacy.turns[legacy.turns.length - 1].created_at,
          }];
        } else {
          const now = new Date().toISOString();
          const conversationId = crypto.randomUUID();
          draftConversationIds.current.add(conversationId);
          available = [{
            conversation_id: conversationId,
            title: 'Cuộc trò chuyện mới',
            created_at: now,
            updated_at: now,
          }];
        }
      }
      if (cancelled) return;
      setConversations(available);
      const selected = available[0];
      setActiveConversationId(selected.conversation_id);
      const { turns: savedTurns } = await api.getChatHistory(selected.conversation_id, { signal: controller.signal });
      if (cancelled) return;
      const mappedTurns: Turn[] = savedTurns.map((turn) => ({
        question: turn.question,
        context: turn.context,
        reply: turn.reply,
        actionResult: turn.reply.tool_result ?? null,
        actionResults: turn.reply.tool_results,
        uiActions: turn.reply.ui_actions,
      }));
      turnsByConversation.current[selected.conversation_id] = mappedTurns;
      setTurns(mappedTurns);
    }

    loadConversations()
      .catch((error: unknown) => {
        if (cancelled || controller.signal.aborted) return;
        setHistoryLoadError(error instanceof Error ? error.message : 'Không thể tải nhật ký chat.');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingHistory(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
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
  const conversationGroups = ['Hôm nay', 'Hôm qua', '7 ngày gần đây', 'Trước đó'].map((label) => ({
    label,
    items: conversations.filter((conversation) => getConversationDateGroup(conversation.updated_at) === label),
  })).filter((group) => group.items.length > 0);

  function showLatest() {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    followLatest.current = true;
    setHasNewReply(false);
  }

  // Tự động cuộn xuống cuối danh sách tin nhắn sau khi DOM render xong
  useEffect(() => {
    if (!effectiveOpen || !followLatest.current) return;
    if (!turns.length) {
      if (transcript.current) transcript.current.scrollTop = 0;
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [turns, isLoading, effectiveOpen]);

  // Nhận câu hỏi truyền từ Trang chủ, AI Quant Screener hoặc CFO Banner và tự động gửi ngay khi sẵn sàng
  useEffect(() => {
    if (!initialPrompt?.text) return;
    if (!effectiveOpen) {
      if (!isDocked && !isStandalone) setIsInternalOpen(true);
      return;
    }
    if (isLoadingHistory || !activeConversationId) return;
    if (consumedInitialNonceRef.current === initialPrompt.nonce) return;
    consumedInitialNonceRef.current = initialPrompt.nonce;
    followLatest.current = true;
    onConsumeInitialPrompt?.();
    void send(initialPrompt.text);
  }, [initialPrompt, effectiveOpen, isDocked, isStandalone, isLoadingHistory, activeConversationId]);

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
    const filesToProcess = retry ? [] : attachedFiles;
    const rawQuestion = question.trim();
    const defaultPromptForFiles =
      attachmentMode === 'quote_ocr'
        ? 'Hãy bóc tách và tóm tắt thông số báo giá từ tệp đính kèm, đánh giá rủi ro và giá về kho.'
        : 'Hãy phân tích tài liệu vừa tải lên và rút ra các số liệu thị trường trọng yếu.';
    const text = rawQuestion || (filesToProcess.length > 0 ? defaultPromptForFiles : '');
    if (!text || requestPending.current || isLoadingHistory || isClearingHistory) return;

    const attachmentNames = filesToProcess.map((f) => f.name);
    const turn: Turn = {
      question: attachmentNames.length > 0 ? `${text}\n[Đính kèm: ${attachmentNames.join(', ')}]` : text,
      context: retry?.context ?? { ...currentContext },
      attachments: attachmentNames.length > 0 ? attachmentNames : retry?.attachments,
    };
    const priorTurns = retry ? turns.slice(0, -1) : turns;
    if (priorTurns.length === 0) draftConversationIds.current.delete(activeConversationId);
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

    abortControllerRef.current?.abort('superseded');
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort('timeout'), 45_000);

    requestPending.current = true;
    setTurns([...priorTurns, turn]);
    setIsLoading(true);
    followLatest.current = true;
    if (!retry) {
      setInput('');
      setAttachedFiles([]);
    }

    // Reset textarea height
    if (composer.current) {
      composer.current.style.height = 'auto';
    }

    try {
      let enrichedContext: Record<string, unknown> = {
        ...turn.context,
        selected_model: selectedModel,
      };
      const localUiActions: UiNavigationAction[] = [];

      if (filesToProcess.length > 0) {
        const isAllTextQuote = filesToProcess.every((f) => {
          const lower = f.name.toLowerCase();
          return lower.endsWith('.txt') || lower.endsWith('.csv') || lower.endsWith('.md');
        });
        if (attachmentMode === 'quote_ocr') {
          if (isAllTextQuote) {
            const combinedText = (await Promise.all(filesToProcess.map((f) => f.text()))).join('\n\n').slice(0, 20000);
            const extractRes = await api.extractQuote(combinedText, filesToProcess[0].name);
            enrichedContext = { ...enrichedContext, attached_quote_extraction: extractRes };
            localUiActions.push({
              action_id: `quote-ocr-${Date.now()}`,
              type: 'NAVIGATE_STEP',
              step: 'step2',
              subtab: 'analyze',
              label: 'Mở Bóc tách Báo giá (Bước 2)',
              description: 'Chuyển sang màn hình đối chiếu và xác nhận báo giá vừa bóc tách',
              payload: { raw_text: combinedText },
            });
          } else {
            const extractRes = await api.extractQuoteFromMedia(filesToProcess);
            enrichedContext = { ...enrichedContext, attached_quote_extraction: extractRes };
            const f = extractRes.fields ?? {};
            localUiActions.push({
              action_id: `quote-media-${Date.now()}`,
              type: 'PREFILL_QUOTE_BUILDER',
              step: 'step2',
              subtab: 'create',
              label: 'Đưa dữ liệu sang Trình tạo Báo giá',
              description: 'Nạp thông số AI vừa đọc được từ ảnh/PDF sang Bước 2',
              payload: {
                sku: f.sku?.value,
                productName: f.product_name?.value,
                unit: f.unit?.value,
                quantity: f.quantity?.value,
                costUnitVnd: f.base_unit_price_vnd?.value,
                shippingFeeVnd: f.shipping_fee_vnd?.value,
                validDays: f.quote_valid_until_day?.value,
              },
            });
          }
        } else {
          const uploadedDocs: string[] = [];
          for (const file of filesToProcess) {
            await api.uploadDocument(file, undefined, 'actual');
            uploadedDocs.push(file.name);
          }
          enrichedContext = { ...enrichedContext, uploaded_rag_documents: uploadedDocs };
          localUiActions.push({
            action_id: `rag-docs-${Date.now()}`,
            type: 'NAVIGATE_STEP',
            step: 'step1',
            label: 'Xem Kho Tri thức (Bước 1)',
            description: `Đã nạp ${uploadedDocs.length} tài liệu vào RAG`,
          });
        }
      }

      const promptWithAttachments =
        attachmentNames.length > 0
          ? `${text}\n\n[Tệp đính kèm (${attachmentMode === 'quote_ocr' ? 'Bóc tách báo giá' : 'Tài liệu RAG'}): ${attachmentNames.join(', ')}]`
          : text;
      const messagesToSend: ChatMessage[] = [
        ...history,
        { role: 'user' as const, content: promptWithAttachments },
      ].slice(-20);

      const reply = await api.sendChatMessage(messagesToSend, enrichedContext, activeConversationId || 'legacy', {
        signal: controller.signal,
        modelTier: getVietBizModelTier(selectedModel),
      });
      if (typeof reply.credits_remaining === 'number') {
        setCreditsRemaining(reply.credits_remaining);
        window.dispatchEvent(new CustomEvent('vietbiz:billing-updated'));
      } else {
        window.dispatchEvent(new CustomEvent('vietbiz:billing-updated'));
      }

      if (priorTurns.length === 0) {
        setConversations((current) => current.map((conversation) =>
          conversation.conversation_id === activeConversationId
            ? { ...conversation, title: text.slice(0, 80), updated_at: new Date().toISOString() }
            : conversation
        ).sort((left, right) => Date.parse(right.updated_at) - Date.parse(left.updated_at)));
      }
      const mergedActions = [...(reply.ui_actions ?? []), ...localUiActions];
      setTurns((current) => {
        const next = [...current];
        const last = next[next.length - 1];
        if (last && last.question === turn.question) {
          last.reply = reply;
          last.actionResult = reply.tool_result ?? reply.tool_results?.[0] ?? null;
          last.actionResults = reply.tool_results;
          last.uiActions = mergedActions;
        }
        return next;
      });

      // Keep the user on their current screen; navigation actions are rendered as explicit clickable buttons below the reply.

      const log = transcript.current;
      const isAtBottom = log ? log.scrollHeight - log.scrollTop - log.clientHeight < 48 : true;
      if (isAtBottom) {
        followLatest.current = true;
      } else {
        followLatest.current = false;
        setHasNewReply(true);
      }
    } catch (error: unknown) {
      if (controller.signal.reason === 'unmount') return;
      if (isAuthRequiredError(error)) {
        if (!retry) setInput(turn.question);
        setTurns(priorTurns);
        return;
      }
      const abortMessage =
        controller.signal.reason === 'user'
          ? 'Đã dừng phản hồi.'
          : controller.signal.reason === 'timeout'
          ? 'Quá thời gian chờ phản hồi (45 giây). Vui lòng thử lại.'
          : null;
      setTurns((current) => {
        const next = [...current];
        const last = next[next.length - 1];
        if (last && last.question === turn.question) {
          last.failed = true;
          last.error = abortMessage ?? (error instanceof Error ? error.message : 'Không thể gửi câu hỏi.');
        }
        return next;
      });
    } finally {
      window.clearTimeout(timeoutId);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      requestPending.current = false;
      setIsLoading(false);
    }
  }

  function stopSending() {
    abortControllerRef.current?.abort('user');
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
      setConversations([]);
      setActiveConversationId('');
      draftConversationIds.current.clear();
      turnsByConversation.current = {};
      setInput('');
      setHistoryLoadError('');
      setConfirmingClear(false);
    } catch (error: unknown) {
      setHistoryActionError(error instanceof Error ? error.message : 'Không thể xóa nhật ký chat.');
    } finally {
      setIsClearingHistory(false);
    }
  }

  function startNewConversation() {
    if (requestPending.current || isLoadingHistory || isClearingHistory) return;
    const nowMs = Date.now();
    if (nowMs - lastNewConversationClickAt.current < 700) return;
    lastNewConversationClickAt.current = nowMs;

    const existingDraft = conversations.find((conversation) => draftConversationIds.current.has(conversation.conversation_id));
    if (existingDraft) {
      setActiveConversationId(existingDraft.conversation_id);
      setTurns([]);
      setInput('');
      setHasNewReply(false);
      return;
    }

    setHistoryActionError('');
    const id = isGuest ? `guest-${crypto.randomUUID()}` : crypto.randomUUID();
    const now = new Date().toISOString();
    const conversation: ChatConversation = {
      conversation_id: id,
      title: 'Cuộc trò chuyện mới',
      created_at: now,
      updated_at: now,
    };
    draftConversationIds.current.add(id);
    turnsByConversation.current[id] = [];
    setConversations((current) => [conversation, ...current]);
    setActiveConversationId(id);
    setTurns([]);
    setInput('');
    setHasNewReply(false);
  }

  async function selectConversation(conversationId: string) {
    if (!conversationId || conversationId === activeConversationId || requestPending.current || isLoadingHistory) return;
    turnsByConversation.current[activeConversationId] = turns;
    setInput('');
    setHasNewReply(false);
    if (isGuest) {
      setActiveConversationId(conversationId);
      setTurns(turnsByConversation.current[conversationId] ?? []);
      return;
    }

    setIsLoadingHistory(true);
    setHistoryActionError('');
    try {
      const { turns: savedTurns } = await api.getChatHistory(conversationId);
      const mappedTurns: Turn[] = savedTurns.map((turn) => ({
        question: turn.question,
        context: turn.context,
        reply: turn.reply,
        actionResult: turn.reply.tool_result ?? null,
        actionResults: turn.reply.tool_results,
        uiActions: turn.reply.ui_actions,
      }));
      turnsByConversation.current[conversationId] = mappedTurns;
      setActiveConversationId(conversationId);
      setTurns(mappedTurns);
    } catch (error: unknown) {
      setHistoryActionError(error instanceof Error ? error.message : 'Không thể mở cuộc trò chuyện này.');
    } finally {
      setIsLoadingHistory(false);
    }
  }

  async function deleteConversation(conversationId: string) {
    if (!conversationId || requestPending.current || isLoadingHistory || isClearingHistory || deletingConversationRef.current) return;
    const conversation = conversations.find((item) => item.conversation_id === conversationId);
    if (!conversation) return;

    deletingConversationRef.current = true;
    setDeletingConversationId(conversationId);
    setHistoryActionError('');
    try {
      if (!isGuest && !draftConversationIds.current.has(conversationId)) {
        await api.deleteChatConversation(conversationId);
      }

      const remaining = conversations.filter((item) => item.conversation_id !== conversationId);
      setConversations(remaining);
      draftConversationIds.current.delete(conversationId);
      delete turnsByConversation.current[conversationId];

      if (conversationId === activeConversationId) {
        setInput('');
        setHasNewReply(false);
        const next = remaining[0];
        if (!next) {
          const id = isGuest ? `guest-${crypto.randomUUID()}` : crypto.randomUUID();
          const now = new Date().toISOString();
          const draft: ChatConversation = {
            conversation_id: id,
            title: 'Cuộc trò chuyện mới',
            created_at: now,
            updated_at: now,
          };
          draftConversationIds.current.add(id);
          turnsByConversation.current[id] = [];
          setConversations([draft]);
          setActiveConversationId(id);
          setTurns([]);
        } else {
          setActiveConversationId(next.conversation_id);
          const cachedTurns = turnsByConversation.current[next.conversation_id];
          if (cachedTurns) {
            setTurns(cachedTurns);
          } else if (isGuest || draftConversationIds.current.has(next.conversation_id)) {
            setTurns([]);
          } else {
            setIsLoadingHistory(true);
            try {
              const { turns: savedTurns } = await api.getChatHistory(next.conversation_id);
              const mappedTurns: Turn[] = savedTurns.map((turn) => ({
                question: turn.question,
                context: turn.context,
                reply: turn.reply,
                actionResult: turn.reply.tool_result ?? null,
                actionResults: turn.reply.tool_results,
                uiActions: turn.reply.ui_actions,
              }));
              turnsByConversation.current[next.conversation_id] = mappedTurns;
              setTurns(mappedTurns);
            } catch (error: unknown) {
              setTurns([]);
              setHistoryActionError(error instanceof Error ? error.message : 'Không thể mở cuộc trò chuyện này.');
            } finally {
              setIsLoadingHistory(false);
            }
          }
        }
      }
    } catch (error: unknown) {
      setHistoryActionError(error instanceof Error ? error.message : 'Không thể xóa cuộc trò chuyện.');
    } finally {
      deletingConversationRef.current = false;
      setDeletingConversationId('');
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
    <div className="flex h-full min-h-0 min-w-0">
      {isStandalone && (
        <aside aria-label="Lịch sử trò chuyện" className="hidden w-64 shrink-0 border-r border-border/70 bg-surface/45 lg:flex lg:flex-col">
          <div className="p-4 pb-3">
            <Button
              variant="secondary"
              size="sm"
              className="w-full justify-start"
              onClick={() => void startNewConversation()}
              disabled={isLoadingHistory || isLoading || isClearingHistory}
              leftIcon={<Plus className="size-4" />}
            >
              Chat mới
            </Button>
            <h2 className="mt-5 px-2 text-xs font-semibold text-muted">Lịch sử</h2>
          </div>
          <nav aria-label="Các cuộc trò chuyện đã lưu" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2 pb-4">
            {conversationGroups.map((group) => (
              <section key={group.label} aria-label={group.label}>
                <h3 className="px-2 pb-1.5 text-[11px] font-medium text-subtle">{group.label}</h3>
                <ul className="space-y-0.5">
                  {group.items.map((conversation) => (
                    <li key={conversation.conversation_id} className="group flex min-w-0 items-center gap-1">
                      <button
                        type="button"
                        aria-current={conversation.conversation_id === activeConversationId ? 'page' : undefined}
                        title={conversation.title}
                        disabled={isLoadingHistory || isLoading || Boolean(deletingConversationId)}
                        onClick={() => void selectConversation(conversation.conversation_id)}
                        className={`min-w-0 flex-1 truncate rounded-control px-3 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60 ${conversation.conversation_id === activeConversationId ? 'bg-primary/10 font-semibold text-primary' : 'text-fg hover:bg-surface-2'}`}
                      >
                        {conversation.title}
                      </button>
                      <IconButton
                        type="button"
                        variant="ghost"
                        label={`Xóa cuộc trò chuyện: ${conversation.title}`}
                        tooltip="Xóa cuộc trò chuyện"
                        icon={<Trash2 className="size-3.5" />}
                        isDisabled={isLoadingHistory || isLoading || Boolean(deletingConversationId)}
                        onClick={() => void deleteConversation(conversation.conversation_id)}
                        className="size-8 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 disabled:opacity-40"
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {conversations.length === 0 && (
              <p className="px-3 py-2 text-xs leading-relaxed text-muted">Các cuộc trò chuyện mới sẽ xuất hiện ở đây.</p>
            )}
          </nav>
        </aside>
      )}
      <div className={`flex h-full min-h-0 min-w-0 flex-1 flex-col ${isStandalone ? 'bg-transparent' : 'bg-surface'}`}>
      {/* Keep a page heading for assistive technology while omitting the standalone chat toolbar. */}
      {isStandalone ? (
        <h1 ref={pageHeadingRef} id="advisor-title" tabIndex={-1} className="sr-only">Trợ lý AI VietBiz</h1>
      ) : <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative grid size-10 shrink-0 place-items-center rounded-full border border-primary/20 bg-gradient-to-br from-primary/15 to-surface p-0.5 shadow-2xs">
            <img src="/mascots/mascot-wave.webp" alt="" className="size-full object-contain" width={40} height={40} />
            <span
              className={`absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-surface ${
                live ? 'bg-success' : fallback || demo ? 'bg-warning' : 'bg-muted'
              }`}
            />
          </div>
          <div className="min-w-0">
            <h2 id="advisor-title" className="truncate text-sm font-semibold tracking-tight text-fg">Cố vấn VietBiz</h2>
            <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-caption text-muted">
              <span className="inline-flex shrink-0 items-center gap-1.5">
                <span className={`size-1.5 shrink-0 rounded-full ${live ? 'bg-success' : fallback || demo ? 'bg-warning' : 'bg-muted'}`} />
                <span>{connectionLabel}</span>
              </span>
              {!isStandalone && stepLabel && (
                <span className="min-w-0 break-words">
                  <span aria-hidden="true" className="mr-1.5">·</span>
                  {stepLabel}
                </span>
              )}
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
      </header>}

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
                <div className="mx-auto grid size-24 place-items-center rounded-full bg-gradient-to-b from-primary/15 to-transparent p-2">
                  <img
                    src="/mascots/mascot-wave.webp"
                    alt=""
                    className="size-full object-contain drop-shadow-sm"
                    width={88}
                    height={88}
                  />
                </div>
                <h3 className="mt-3 text-xl font-semibold tracking-tight text-fg sm:text-2xl">
                  Bạn muốn trao đổi điều gì?
                </h3>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted">
                  Hỏi về thị trường, báo giá hoặc dòng tiền. Cố vấn sẽ nêu căn cứ trong hồ sơ và phần cần bạn xác minh.
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-medium text-muted">
                  <span className="rounded-full border border-border/80 bg-surface px-2.5 py-0.5 text-fg">1. Thị trường</span>
                  <span aria-hidden="true">→</span>
                  <span className="rounded-full border border-border/80 bg-surface px-2.5 py-0.5 text-fg">2. Báo giá</span>
                  <span aria-hidden="true">→</span>
                  <span className="rounded-full border border-border/80 bg-surface px-2.5 py-0.5 text-fg">3. MORPHOS Dòng tiền</span>
                  <span aria-hidden="true">→</span>
                  <span className="rounded-full border border-border/80 bg-surface px-2.5 py-0.5 text-fg">4. Theo dõi</span>
                </div>
              </div>
            ) : (
              <div className="relative mt-4 rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/[0.06] to-surface p-4 pt-6 sm:p-5 sm:pt-7">
                <img
                  src="/mascots/mascot-peek.webp"
                  alt=""
                  className="pointer-events-none absolute -top-7 right-4 h-12 w-auto object-contain drop-shadow-sm"
                  width={62}
                  height={48}
                />
                <h3 className="text-base font-semibold tracking-tight text-fg">Bạn đang cần kiểm tra quyết định nào?</h3>
                <p className="mt-1.5 text-caption leading-relaxed text-muted">
                  Chọn một gợi ý hoặc nhập câu hỏi. Cố vấn sẽ nêu rõ căn cứ và phần cần xác minh.
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-1 text-[11px] font-medium text-primary/90">
                  <span>1. Thị trường</span>
                  <span aria-hidden="true">→</span>
                  <span>2. Báo giá</span>
                  <span aria-hidden="true">→</span>
                  <span>3. MORPHOS Dòng tiền</span>
                  <span aria-hidden="true">→</span>
                  <span>4. Theo dõi</span>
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
                <div className="advisor-user-bubble ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-xs bg-primary px-4 py-2.5 shadow-2xs">
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed" style={{ color: 'var(--on-primary)' }}>
                    {turn.question}
                  </p>
                </div>

                {isLoading && turn === lastTurn && !turn.reply && (
                  <div role="status" className="flex max-w-[85%] items-center gap-2.5 rounded-2xl rounded-tl-xs border border-border/80 bg-surface-2/60 px-3.5 py-2.5 text-sm text-muted">
                    <img src="/mascots/mascot-think.webp" alt="" className="size-7 shrink-0 object-contain" width={28} height={28} />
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

                    {turn.reply.status === 'BLOCKED_BY_NUMBER_GUARDRAIL' && onOpenFinance && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={onOpenFinance}
                          leftIcon={<Wallet className="size-3.5" />}
                        >
                          Cập nhật bối cảnh tài chính
                        </Button>
                      </div>
                    )}

                    {turn.reply.warnings?.length > 0 && turn.reply.status !== 'BLOCKED_BY_NUMBER_GUARDRAIL' && (
                      <p role="status" className="rounded-control border border-warning/25 bg-warning/5 px-3 py-2 text-caption text-warning">
                        {turn.reply.warnings[0]}
                      </p>
                    )}

                    {/* Agentic Copilot Tool Action Cards (supports multi-step tool_results) */}
                    {(() => {
                      const toolResultsList = collectTurnToolResults(turn);
                      const turnUiActions = collectTurnUiActions(turn);
                      return (
                        <>
                          {toolResultsList.map((toolRes, toolIdx) => {
                            const screenerItems = Array.isArray(toolRes.data?.matched_products)
                              ? toolRes.data.matched_products
                              : Array.isArray(toolRes.data?.items)
                              ? toolRes.data.items
                              : Array.isArray(toolRes.data?.top_products)
                              ? toolRes.data.top_products
                              : Array.isArray(toolRes.data?.matches)
                              ? toolRes.data.matches
                              : Array.isArray(toolRes.data?.candidates)
                              ? toolRes.data.candidates
                              : [];
                            return (
                              <div key={`${toolRes.tool_name}-${toolIdx}`} className="mt-3 space-y-2 rounded-control border border-primary/30 bg-surface p-3 text-xs shadow-2xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5 font-bold text-primary">
                                    <Zap className="size-3.5" aria-hidden="true" />
                                    {toolResultsList.length > 1 ? `Bước ${toolIdx + 1}: ` : ''}
                                    {TOOL_DISPLAY_NAMES[toolRes.tool_name] ?? 'Công cụ phân tích'}
                                  </span>
                                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                                    {toolRes.success ? 'Tính từ dữ liệu workspace' : 'Cần bổ sung dữ liệu'}
                                  </span>
                                </div>
                                <p className="font-medium leading-relaxed text-fg">{toolRes.summary_for_user}</p>
                                {toolRes.ui_card_type === 'runway_result' && toolRes.data?.runway && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/15 bg-primary/5 p-2 font-mono text-[11px] tabular-nums text-fg">
                                    <span>Runway: {toolRes.data.runway.runway_days} ngày</span>
                                    <span>Số dư thấp nhất: {formatVnd(toolRes.data.runway.min_balance_vnd)}</span>
                                  </div>
                                )}
                                {toolRes.ui_card_type === 'shock_result' && toolRes.data && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-danger/20 bg-danger/10 p-2 font-mono text-[11px] font-bold tabular-nums text-danger">
                                    <span>Runway sau cú sốc: {toolRes.data.shocked_runway_days} ngày</span>
                                    <span>(Δ {toolRes.data.days_shifted} ngày)</span>
                                  </div>
                                )}
                                {toolRes.ui_card_type === 'lever_card' && toolRes.data?.levers?.[0] && (
                                  <div className="rounded-control border border-success/20 bg-success/10 p-2 font-mono text-[11px] font-bold text-success">
                                    Đòn bẩy tối ưu: +{toolRes.data.levers[0].delta_days_survived} ngày ({toolRes.data.levers[0].action_title})
                                  </div>
                                )}
                                {toolRes.ui_card_type === 'margin_card' && toolRes.data && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/20 bg-primary/5 p-2 font-mono text-[11px] tabular-nums text-fg">
                                    <span>Biên thực (True Margin): {formatVnd(toolRes.data.net_contribution_margin_vnd)} ({toolRes.data.net_contribution_margin_pct}%)</span>
                                    <span>Hòa vốn: {toolRes.data.break_even_units} đơn</span>
                                  </div>
                                )}
                                {toolRes.ui_card_type === 'quote_comparison_card' && toolRes.data?.items && (
                                  <div className="rounded-control border border-primary/20 bg-primary/5 p-2 font-mono text-[11px] text-fg">
                                    Đã đối chiếu {toolRes.data.items.length} báo giá · Khuyến nghị: {toolRes.data.recommended_quote_id ?? 'Cần xem xét'}
                                  </div>
                                )}
                                {toolRes.ui_card_type === 'cfo_health_card' && toolRes.data && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-warning/25 bg-warning/10 p-2 font-mono text-[11px] font-semibold text-fg">
                                    <span>Điểm sức khỏe CFO: {toolRes.data.overall_health_score}/100</span>
                                    <span>Nghĩa vụ 30 ngày tới: {formatVnd(toolRes.data.upcoming_due_30d_vnd ?? 0)}</span>
                                  </div>
                                )}
                                {toolRes.ui_card_type === 'market_workbench_card' && toolRes.data?.kpis && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/25 bg-primary/5 p-2 font-mono text-[11px] font-semibold text-fg">
                                    <span>GMV: {formatVnd(toolRes.data.kpis.total_gmv ?? 0)} ({toolRes.data.kpis.total_orders ?? 0} đơn)</span>
                                    <span>CR4: {toolRes.data.concentration?.cr4_pct ?? '—'}% · AOV: {formatVnd(toolRes.data.kpis.aov ?? 0)}</span>
                                  </div>
                                )}
                                {toolRes.ui_card_type === 'market_quant_screener_card' && (
                                  <div className="space-y-1.5 rounded-control border border-primary/25 bg-primary/5 p-2.5">
                                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-primary">
                                      <span>Top SKU khớp bộ lọc định lượng</span>
                                      <span>{screenerItems.length} SKU</span>
                                    </div>
                                    {screenerItems.length > 0 ? (
                                      <ul className="space-y-1.5">
                                        {screenerItems.slice(0, 4).map((skuItem: any, sIdx: number) => (
                                          <li key={skuItem.product_id ?? sIdx} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/70 bg-surface px-2 py-1.5 text-[11px]">
                                            <div className="min-w-0">
                                              <span className="font-semibold text-fg">{skuItem.product_name ?? skuItem.name ?? skuItem.product_id}</span>
                                              {skuItem.platform && <span className="ml-1.5 text-muted">· {skuItem.platform}</span>}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
                                              {skuItem.growth_pct != null && (
                                                <span className={`rounded px-1.5 py-0.5 font-semibold ${Number(skuItem.growth_pct) >= 0 ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}>
                                                  {Number(skuItem.growth_pct) >= 0 ? '+' : ''}{skuItem.growth_pct}%
                                                </span>
                                              )}
                                              {skuItem.recommended_max_cogs != null && (
                                                <span className="rounded bg-surface-2 px-1.5 py-0.5 text-fg" title="Giá vốn trần khuyến nghị">
                                                  Vốn trần ≤ {formatVnd(Number(skuItem.recommended_max_cogs))}
                                                </span>
                                              )}
                                              {skuItem.risk_adjusted_score != null && (
                                                <span className="rounded bg-primary/10 px-1.5 py-0.5 font-bold text-primary">
                                                  Điểm vốn: {skuItem.risk_adjusted_score}/100
                                                </span>
                                              )}
                                            </div>
                                          </li>
                                        ))}
                                      </ul>
                                    ) : (
                                      <p className="text-[11px] text-muted">Chưa có SKU nào khớp tiêu chí lọc hiện tại.</p>
                                    )}
                                  </div>
                                )}
                                {toolRes.ui_card_type === 'web_research_card' && Array.isArray(toolRes.data?.sources) && toolRes.data.sources.length > 0 && (
                                  <div className="space-y-1 rounded-control border border-border bg-surface-2 p-2 text-[11px] text-muted">
                                    <span className="font-semibold text-fg">Nguồn tham khảo trực tuyến:</span>
                                    <ul className="list-disc pl-4 space-y-0.5">
                                      {toolRes.data.sources.slice(0, 3).map((src: any, sIdx: number) => (
                                        <li key={sIdx} className="truncate">{src.title || src.url}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {turnUiActions.length > 0 && onExecuteUiAction && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border/50 pt-2.5">
                              {turnUiActions.map((action) => (
                                <Button
                                  key={action.action_id || `${action.type}-${action.label}`}
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => onExecuteUiAction(action)}
                                  title={action.description ?? action.label}
                                  leftIcon={<Compass className="size-3.5 text-primary" />}
                                  rightIcon={<ArrowUpRight className="size-3.5" />}
                                  className="border-primary/35 bg-primary/10 text-primary hover:bg-primary/15"
                                >
                                  {action.label}
                                </Button>
                              ))}
                            </div>
                          )}
                        </>
                      );
                    })()}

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
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-sm text-danger">
                        <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
                        Chưa nhận được phản hồi từ cố vấn.
                      </p>
                      <button
                        type="button"
                        onClick={() => void send(turn.question, turn)}
                        disabled={isLoading}
                        className="focus-ring inline-flex items-center gap-1 rounded-full border border-danger/30 bg-surface px-2.5 py-1 text-xs font-semibold text-danger transition hover:bg-danger/10 disabled:opacity-50"
                      >
                        Thử lại
                      </button>
                    </div>
                    {turn.error && <p className="mt-1.5 text-caption text-danger">{turn.error}</p>}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} className="h-px w-full shrink-0" aria-hidden="true" />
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
      <div className={`shrink-0 ${isStandalone ? 'bg-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-6' : 'border-t border-border bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4'}`}>
        {isStandalone && (
          <div className="mx-auto mb-2 flex w-full max-w-3xl items-center gap-2 lg:hidden">
            <label className="sr-only" htmlFor="advisor-conversation">Cuộc trò chuyện</label>
            <select
              id="advisor-conversation"
              value={activeConversationId}
              onChange={(event) => void selectConversation(event.target.value)}
              disabled={isLoadingHistory || isLoading || conversations.length === 0}
              className="min-w-0 flex-1 rounded-control border border-border/80 bg-surface/80 px-3 py-2 text-xs font-medium text-fg outline-none transition-colors hover:border-primary/35 focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/15 disabled:opacity-60"
            >
              {conversations.map((conversation) => (
                <option key={conversation.conversation_id} value={conversation.conversation_id}>
                  {conversation.title}
                </option>
              ))}
            </select>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void startNewConversation()}
              disabled={isLoadingHistory || isLoading || isClearingHistory}
              leftIcon={<Plus className="size-3.5" />}
            >
              Chat mới
            </Button>
            <IconButton
              type="button"
              variant="ghost"
              label="Xóa cuộc trò chuyện đang mở"
              tooltip="Xóa cuộc trò chuyện"
              icon={<Trash2 className="size-4" />}
              isDisabled={!activeConversationId || isLoadingHistory || isLoading || Boolean(deletingConversationId)}
              onClick={() => void deleteConversation(activeConversationId)}
              className="size-9 shrink-0"
            />
          </div>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(input);
          }}
          className={`relative mx-auto flex flex-col gap-2 transition-[border-color,background-color,box-shadow] duration-150 ${isStandalone ? 'max-w-3xl rounded-[26px] border border-primary/25 bg-surface/90 p-3 shadow-[0_18px_46px_-18px_rgb(105_53_211_/_0.22),inset_0_1px_0_rgb(255_255_255)] backdrop-blur-xl focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/15' : 'rounded-2xl border border-border bg-surface-2/80 p-2 shadow-2xs focus-within:border-primary/50 focus-within:bg-surface focus-within:ring-2 focus-within:ring-primary/20'}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 sm:px-1">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <div className="relative shrink-0" ref={advisorModelMenuRef}>
                <button
                  type="button"
                  className="vb-model-pill shrink-0 whitespace-nowrap !px-2 !py-0.5 !text-[11px]"
                  onClick={() => setIsModelMenuOpen((v) => !v)}
                  aria-expanded={isModelMenuOpen}
                  aria-label={`Chọn model AI (hiện tại: ${selectedModel})`}
                >
                  <Sparkles className="size-3 text-[#6935D3] dark:text-[#DDD0FF]" aria-hidden="true" />
                  <span>{selectedModel}</span>
                  <ChevronDown className="size-3 opacity-70" aria-hidden="true" />
                </button>
                {isModelMenuOpen && (
                  <div className="vb-model-menu" role="menu">
                    {VIETBIZ_MODELS.map((model) => (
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
              <input
                ref={attachmentInputRef}
                type="file"
                multiple
                accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.csv,.md,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const selected = Array.from(e.target.files ?? []);
                  if (selected.length > 0) {
                    setAttachedFiles((prev) => [...prev, ...selected].slice(0, 6));
                    const hasSpreadSheetOrDoc = selected.some((f) => /\.(xlsx?|csv|md)$/i.test(f.name));
                    const hasMedia = selected.some((f) => /\.(png|jpe?g|webp|pdf)$/i.test(f.name));
                    if (hasSpreadSheetOrDoc && !hasMedia) {
                      setAttachmentMode('rag_upload');
                    } else if (hasMedia) {
                      setAttachmentMode('quote_ocr');
                    }
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => attachmentInputRef.current?.click()}
                disabled={isLoading || isLoadingHistory || isClearingHistory}
                title="Đính kèm nhiều ảnh/PDF báo giá hoặc tài liệu RAG"
                aria-label="Đính kèm tệp ảnh, PDF hoặc tài liệu"
                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-muted transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
              >
                <Paperclip className="size-3" aria-hidden="true" />
                <span>Đính kèm</span>
              </button>
              {creditsRemaining !== null && (
                <a
                  href="#pricing"
                  onClick={() => {
                    if (!isDocked && !isStandalone) handleClose();
                  }}
                  title="Số dư AI Credits trong kỳ (bấm để nâng cấp hoặc nạp thêm)"
                  className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition ${
                    creditsRemaining <= 5
                      ? 'border-warning/40 bg-warning/10 text-warning hover:bg-warning/15'
                      : 'border-primary/25 bg-primary/[0.06] text-primary hover:bg-primary/10'
                  }`}
                >
                  <Zap className="size-3" aria-hidden="true" />
                  <span>
                    {creditsRemaining}
                    {creditsTotal !== null ? `/${creditsTotal}` : ''} Credits
                  </span>
                </a>
              )}
            </div>
            <span className="hidden text-[11px] text-muted sm:inline">
              {VIETBIZ_MODELS.find((m) => m.id === selectedModel)?.description}
            </span>
          </div>
          {attachedFiles.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/[0.04] px-2.5 py-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                {attachedFiles.map((file, fIdx) => (
                  <span
                    key={`${file.name}-${fIdx}`}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 font-medium text-fg"
                  >
                    <FileText className="size-3 text-primary" aria-hidden="true" />
                    <span className="max-w-[140px] truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachedFiles((prev) => prev.filter((_, i) => i !== fIdx))}
                      aria-label={`Bỏ tệp ${file.name}`}
                      className="rounded-full p-0.5 text-muted hover:text-danger"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setAttachmentMode('quote_ocr')}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                    attachmentMode === 'quote_ocr' ? 'bg-primary text-white' : 'text-muted hover:text-fg'
                  }`}
                >
                  Bóc báo giá
                </button>
                <button
                  type="button"
                  onClick={() => setAttachmentMode('rag_upload')}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                    attachmentMode === 'rag_upload' ? 'bg-primary text-white' : 'text-muted hover:text-fg'
                  }`}
                >
                  Nạp kho tri thức
                </button>
              </div>
            </div>
          )}
          <div className="flex items-end gap-2">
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
            placeholder={isStandalone ? 'Hỏi Cố vấn VietBiz…' : 'Hỏi Cố vấn AI…'}
            className={`max-h-36 min-w-0 flex-1 resize-none bg-transparent px-2.5 text-sm text-fg outline-none placeholder:text-muted ${isStandalone ? 'min-h-[52px] py-3' : 'min-h-[38px] py-1.5'}`}
          />

          {isLoading ? (
            <IconButton
              type="button"
              variant="secondary"
              onClick={stopSending}
              label="Dừng phản hồi"
              tooltip="Dừng"
              icon={<Square className="size-3.5 fill-current" />}
              className={`${isStandalone ? 'size-11 shadow-md' : 'size-8'} shrink-0 rounded-full`}
            />
          ) : (
            <IconButton
              type="submit"
              variant="primary"
              isDisabled={isLoadingHistory || isClearingHistory || (!input.trim() && attachedFiles.length === 0)}
              label="Gửi câu hỏi (Enter)"
              icon={<ArrowUp className="size-4" />}
              className={`${isStandalone ? 'size-11 shadow-md' : 'size-8'} shrink-0 rounded-full`}
            />
          )}
          </div>
        </form>
        <p id="advisor-composer-hint" className={`mt-1.5 px-1 text-center text-[11px] text-muted ${isStandalone ? 'mx-auto max-w-3xl' : ''}`}>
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
        <span className="relative grid size-full place-items-center overflow-hidden rounded-full bg-gradient-to-br from-primary/15 via-surface to-primary/10 p-1">
          <img src="/mascots/mascot-wave.webp" alt="" className="size-full object-contain" width={52} height={52} />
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
