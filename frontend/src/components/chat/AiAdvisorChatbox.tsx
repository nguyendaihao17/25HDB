import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, ChartNoAxesCombined, ChevronRight, CircleAlert, FileCheck2, Plus, Search, Sparkles, X } from 'lucide-react';
import { IconButton } from '@astryxdesign/core/IconButton';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { api } from '../../services/api';
import type { ChatMessage, ChatResponse, SystemHealth } from '../../types';
import { Button, StatusBadge, StatusPill } from '../common';
import { AdvisorReply } from './AdvisorReply';

interface AiAdvisorChatboxProps {
  health: SystemHealth | null;
  stepLabel: string;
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
  failed?: boolean;
}

const prompts = [
  { icon: Search, label: 'Khám phá thị trường', prompt: 'Khi đánh giá một ngách TMĐT, tôi nên tìm những dữ liệu thị trường nào?' },
  { icon: FileCheck2, label: 'Rà điều khoản báo giá', prompt: 'Tôi cần kiểm tra những điều khoản nào trước khi xác nhận báo giá của nhà cung cấp?' },
  { icon: ChartNoAxesCombined, label: 'Phân tích dòng tiền', prompt: 'Những yếu tố nào khiến số dư tiền mặt xuống dưới mức dự phòng khi nhập hàng?' },
];

export function AiAdvisorChatbox({ health, stepLabel, currentContext }: AiAdvisorChatboxProps) {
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
  const lastTurn = turns[turns.length - 1];
  const lastStatus = [...turns].reverse().find(turn => turn.reply && turn.reply.status !== 'BLOCKED_BY_GUARDRAIL')?.reply?.status;
  const live = lastStatus ? lastStatus === 'SUCCESS_GEMINI_LIVE' : health?.state === 'CONNECTION_VERIFIED';
  const fallback = lastStatus === 'FALLBACK_EXPERT_ENGINE';
  const connectionLabel = live ? 'Gemini trực tuyến' : fallback ? 'Chế độ dự phòng' : 'Gemini chưa kết nối';

  function showLatest() {
    const log = transcript.current;
    if (log) log.scrollTop = log.scrollHeight;
    followLatest.current = true;
    setHasNewReply(false);
  }

  useEffect(() => {
    const log = transcript.current;
    if (dialog.current?.open && log && followLatest.current) log.scrollTop = log.scrollHeight;
  }, [turns, isLoading]);

  async function send(question: string, retry?: Turn) {
    const text = question.trim();
    if (!text || requestPending.current) return;

    const turn: Turn = { question: text, context: retry?.context ?? currentContext };
    const priorTurns = retry ? turns.slice(0, -1) : turns;
    const isGreeting = (str: string) => {
      const lower = str.trim().toLowerCase();
      return lower.startsWith('xin chào') || lower.startsWith('chào bạn') || lower.includes('tôi là cố vấn') || lower.startsWith('chào anh') || lower.startsWith('chào chị');
    };

    // The chat API accepts at most 20 messages. Keep complete recent turns and filter out greetings.
    const history = priorTurns
      .filter(item => item.reply?.status !== 'BLOCKED_BY_GUARDRAIL' && (item.reply?.reply?.trim() || item.reply?.chart_spec))
      .filter(item => !isGreeting(item.question) && !(item.reply?.reply && isGreeting(item.reply.reply)))
      .slice(-9)
      .flatMap<ChatMessage>(item => item.reply ? [
        { role: 'user', content: item.question },
        { role: 'assistant', content: Array.from(item.reply.reply || '').slice(0, 4000).join('') },
      ] : []);
    const messagesToSend: ChatMessage[] = [...history, { role: 'user' as const, content: text }].slice(-20);
    requestPending.current = true;
    setTurns([...priorTurns, turn]);
    setIsLoading(true);
    followLatest.current = true;
    setHasNewReply(false);
    if (!retry) setInput('');
    composer.current?.focus({ preventScroll: true });

    try {
      const reply = await api.sendChatMessage(messagesToSend, turn.context);
      if (!reply.reply?.trim() && !reply.chart_spec) throw new Error('Phản hồi trống');
      setTurns([...priorTurns, { ...turn, reply }]);
    } catch {
      setTurns([...priorTurns, { ...turn, failed: true }]);
    } finally {
      requestPending.current = false;
      setIsLoading(false);
      setHasNewReply(!followLatest.current);
    }
  }

  async function copy(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback({ index, copied: true });
    } catch {
      setCopyFeedback({ index, copied: false });
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { dialog.current?.showModal(); composer.current?.focus({ preventScroll: true }); showLatest(); }}
        aria-haspopup="dialog"
        aria-label="Mở Cố vấn VietBiz"
        className="advisor-launcher button-primary btn-press focus-ring fixed bottom-[4.5rem] right-3 z-30 inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm font-semibold sm:right-5"
      >
        <Sparkles className="size-[18px]" aria-hidden="true" />
        <span className="hidden sm:inline">Cố vấn AI</span>
      </button>

      <dialog ref={dialog} className="advisor-sheet border border-border bg-surface text-fg" aria-labelledby="advisor-heading">
        <div className="flex h-full min-h-0 flex-col">
          <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
            <span className="advisor-mark grid size-10 shrink-0 place-items-center rounded-control"><Sparkles className="size-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <h2 id="advisor-heading" className="text-h3">Cố vấn VietBiz</h2>
              <span role="status" className="inline-flex items-center gap-1.5 text-caption text-muted">
                <span aria-hidden="true" className="inline-flex"><StatusDot variant={live ? 'success' : fallback ? 'warning' : 'neutral'} label={connectionLabel} /></span>
                {connectionLabel}
              </span>
            </div>
            {turns.length > 0 && (
              <IconButton variant="ghost" label="Cuộc trò chuyện mới" icon={<Plus className="size-5" />} isDisabled={isLoading} className="advisor-tool" onClick={() => { setTurns([]); setCopyFeedback(undefined); setHasNewReply(false); composer.current?.focus(); }} />
            )}
            <IconButton variant="ghost" label="Đóng Cố vấn VietBiz" icon={<X className="size-5" />} className="advisor-tool" onClick={() => dialog.current?.close()} />
          </header>

          <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border bg-surface-2 px-4 py-2 text-caption text-muted sm:px-5">
            <span>Đang xem</span>
            <ChevronRight className="size-3 text-subtle" aria-hidden="true" />
            <span className="font-semibold text-fg">{stepLabel}</span>
            {currentContext.sku && <span className="break-all font-mono">{currentContext.sku}</span>}
            {currentContext.status && <StatusBadge status={currentContext.status} showIcon={false} size="sm" />}
          </div>

          <div className="relative min-h-0 flex-1">
            <div
              ref={transcript}
              className="h-full overflow-y-auto overscroll-contain px-4 py-5 sm:px-5"
              onScroll={event => {
                const log = event.currentTarget;
                followLatest.current = log.scrollHeight - log.clientHeight - log.scrollTop < 64;
                if (followLatest.current) setHasNewReply(false);
              }}
            >
              {turns.length === 0 && (
                <div className="advisor-reveal mx-auto max-w-md space-y-3 pt-3 sm:pt-6">
                  <div className="advisor-welcome rounded-card px-3 py-5 text-center sm:px-7 sm:py-8">
                    <span className="advisor-mark mx-auto mb-4 grid size-14 place-items-center rounded-2xl border border-primary/20"><Sparkles className="size-6" aria-hidden="true" /></span>
                    <h3 className="text-h2">Bạn muốn tìm hiểu điều gì?</h3>
                    <p className="mx-auto mt-2 max-w-xs text-sm text-muted">Tra cứu thị trường, rà báo giá hoặc tìm mốc có thể hụt tiền.</p>
                  </div>
                  <ul className="grid gap-2">
                    {prompts.map(({ icon: Icon, label, prompt }) => (
                      <li key={label}>
                        <button type="button" onClick={() => void send(prompt)} className="focus-ring group flex min-h-12 w-full items-center gap-3 rounded-card border border-border bg-surface px-3 py-2 text-left text-sm font-semibold transition-colors hover:border-primary/40 hover:bg-surface-2">
                          <span className="grid size-8 shrink-0 place-items-center rounded-control bg-primary/10 text-primary" aria-hidden="true"><Icon className="size-4" /></span>
                          {label}
                          <ArrowUpRight className="ml-auto size-4 shrink-0 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div role="log" aria-label="Nội dung cuộc trò chuyện" className="space-y-6">
                {turns.map((turn, index) => (
                  <div key={index} className="space-y-4">
                    <div className="advisor-reveal ml-auto w-fit max-w-[88%] rounded-card rounded-br-sm border border-primary/20 bg-primary/10 px-3.5 py-2.5">
                      <p className="whitespace-pre-wrap break-words text-sm"><span className="sr-only">Bạn: </span>{turn.question}</p>
                    </div>
                    {turn.reply && (
                      <div className="advisor-reveal space-y-3 rounded-card border border-border bg-surface-2 p-3 sm:p-4">
                        <div className="flex items-center gap-2 text-caption font-semibold text-primary"><span className="advisor-mark grid size-7 place-items-center rounded-control"><Sparkles className="size-4" aria-hidden="true" /></span> Cố vấn VietBiz</div>
                        {turn.reply.status === 'FALLBACK_EXPERT_ENGINE' && <StatusPill tone="warning" showIcon={false}>Phản hồi dự phòng</StatusPill>}
                        <AdvisorReply reply={turn.reply} copied={copyFeedback?.index === index && copyFeedback.copied} onCopy={() => void copy(turn.reply?.reply ?? '', index)} />
                        {copyFeedback?.index === index && !copyFeedback.copied && <p role="status" className="text-caption text-danger">Không thể sao chép. Bạn có thể chọn văn bản và sao chép thủ công.</p>}
                      </div>
                    )}
                    {turn.failed && (
                      <div className="advisor-reveal rounded-card border border-danger/20 bg-danger/5 p-3">
                        <p className="flex items-center gap-2 text-sm text-danger"><CircleAlert className="size-4 shrink-0" aria-hidden="true" /> Chưa nhận được phản hồi.</p>
                        {turn === lastTurn && <Button variant="secondary" size="sm" className="mt-2" onClick={() => void send(turn.question, turn)}>Thử lại</Button>}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div role="status">
                {isLoading && (
                  <div className="advisor-reveal mt-4 rounded-control border border-border bg-surface-2 px-3 py-2">
                    <ProgressBar isIndeterminate label="Đang chờ phản hồi…" className="workspace-progress" />
                  </div>
                )}
              </div>
            </div>
            {hasNewReply && (
              <button type="button" onClick={showLatest} className="focus-ring absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-3 py-2 text-caption font-semibold shadow-sm">
                Xem phản hồi mới <ArrowDown className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="shrink-0 border-t border-border bg-surface p-3 sm:px-5 sm:py-4">
            <form onSubmit={event => { event.preventDefault(); void send(input); }} className="advisor-composer flex items-end gap-2 rounded-card border border-border bg-surface-2 p-2">
              <textarea
                ref={composer}
                aria-label="Câu hỏi cho Cố vấn VietBiz"
                value={input}
                onChange={event => setInput(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                    event.preventDefault();
                    void send(input);
                  }
                }}
                rows={2}
                maxLength={4000}
                placeholder="Hỏi về thị trường, báo giá hoặc dòng tiền…"
                className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1 text-base text-fg outline-none placeholder:text-subtle sm:text-sm"
              />
              <IconButton type="submit" variant="primary" isDisabled={isLoading || !input.trim()} label="Gửi câu hỏi" icon={<ArrowUp className="size-5" />} className="advisor-send advisor-tool" />
            </form>
          </div>
        </div>
      </dialog>
    </>
  );
}
