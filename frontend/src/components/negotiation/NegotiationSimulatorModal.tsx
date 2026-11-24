import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Copy,
  Lightbulb,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { Card, Button } from '../common';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import type { RoleplayPersona, RoleplayTurnResponse } from '../../types';

interface NegotiationSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  quoteContext?: {
    quoteId?: string;
    productName?: string;
    unitPriceVnd?: number;
    moq?: number;
    supplierName?: string;
  };
}

interface ChatMessage {
  role: 'user' | 'supplier';
  content: string;
  critique?: RoleplayTurnResponse['critique'];
  concession?: string | null;
}

export function NegotiationSimulatorModal({
  isOpen,
  onClose,
  quoteContext,
}: NegotiationSimulatorModalProps) {
  const { showToast } = useToast();
  const [personas, setPersonas] = useState<RoleplayPersona[]>([]);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>('tough_boss');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [latestCritique, setLatestCritique] = useState<RoleplayTurnResponse['critique'] | null>(null);
  const [dealAccepted, setDealAccepted] = useState(false);

  useEffect(() => {
    if (isOpen) {
      void loadPersonas();
      initDialog('tough_boss');
    }
  }, [isOpen]);

  const loadPersonas = async () => {
    try {
      const list = await api.getRoleplayPersonas();
      setPersonas(list);
    } catch {
      // Ignore
    }
  };

  const initDialog = (pId: string) => {
    setSelectedPersonaId(pId);
    setDealAccepted(false);
    setLatestCritique(null);

    const initialMsg =
      pId === 'tough_boss'
        ? `Chào bạn, tôi là Lý Tổng. Sản phẩm ${quoteContext?.productName || 'mặt hàng này'} xưởng chúng tôi đang xuất đi châu Âu rất nhiều. Đơn giá và điều khoản trong báo giá là chuẩn rồi. Bạn muốn thương lượng cụ thể điều gì?`
        : `Chào bạn! Tôi là Trần Quản Lý. Rất vui được trao đổi về đơn hàng ${quoteContext?.productName || 'này'}. Xưởng chúng tôi luôn muốn tìm đối tác lâu dài tại Việt Nam. Bạn có đề xuất gì cứ nói nhé.`;

    setMessages([{ role: 'supplier', content: initialMsg }]);
  };

  const handleSend = async () => {
    if (!inputValue.trim() || isLoading) return;
    const userText = inputValue.trim();
    setInputValue('');

    const newHistory = [...messages, { role: 'user' as const, content: userText }];
    setMessages(newHistory);
    setIsLoading(true);

    try {
      const res = await api.sendRoleplayTurn({
        persona_id: selectedPersonaId,
        quote_id: quoteContext?.quoteId,
        user_offer: userText,
        conversation_history: newHistory.map(m => ({ role: m.role, content: m.content })),
      });

      setMessages(prev => [
        ...prev,
        {
          role: 'supplier',
          content: res.supplier_reply,
          critique: res.critique,
          concession: res.concession_offered,
        },
      ]);
      setLatestCritique(res.critique);
      if (res.deal_accepted) {
        setDealAccepted(true);
        showToast('Chúc mừng! Nhà cung cấp đã chấp thuận nhượng bộ!', 'success');
      }
    } catch (err: any) {
      showToast('Lỗi đàm phán AI', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleApplyTip = (tip: string) => {
    setInputValue(tip);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md animate-fade-in">
      <div className="relative flex h-[88vh] w-full max-w-4xl flex-col rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border bg-surface-2 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-control bg-primary/15 text-primary shadow-2xs">
              <Users className="size-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-fg flex items-center gap-2">
                Phòng tập đàm phán đối kháng AI
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-2xs font-semibold text-primary">
                  Supplier Roleplay
                </span>
              </h3>
              <p className="text-2xs text-muted">
                Tập dượt mặc cả với các chủ xưởng Trung Quốc. Nhận chấm điểm chiến thuật và gợi ý lật ngược thế cờ.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-control text-muted hover:bg-surface-2 hover:text-fg transition-colors active:scale-95"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Persona Selector Tabs */}
        <div className="flex items-center gap-2 border-b border-border bg-surface px-5 py-2.5 text-xs">
          <span className="text-muted font-medium mr-2">Chọn đối thủ đàm phán:</span>
          {personas.map(p => (
            <button
              key={p.persona_id}
              type="button"
              onClick={() => initDialog(p.persona_id)}
              className={`rounded-control border px-3.5 py-1.5 font-semibold transition-all duration-150 active:scale-95 ${
                selectedPersonaId === p.persona_id
                  ? 'border-primary/50 bg-primary/15 text-primary shadow-2xs'
                  : 'border-border text-muted hover:border-primary/30 hover:bg-surface-2 hover:text-fg'
              }`}
            >
              {p.name} · <span className="text-2xs">{p.difficulty === 'HARD' ? 'Rắn mặt' : 'Linh hoạt'}</span>
            </button>
          ))}
        </div>

        {/* Main Content Area */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[1fr_320px]">
          {/* Chat Stream */}
          <div className="flex flex-col justify-between overflow-hidden bg-surface-2/30 p-4">
            <div className="flex-1 space-y-3.5 overflow-y-auto pr-1">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] p-3.5 text-xs shadow-2xs ${
                      m.role === 'user'
                        ? 'rounded-2xl rounded-tr-xs bg-gradient-to-r from-primary to-primary-hover text-white'
                        : 'rounded-2xl rounded-tl-xs border border-border bg-surface text-fg'
                    }`}
                  >
                    <span className="block text-2xs font-bold opacity-80 mb-1">
                      {m.role === 'user' ? 'Bạn (Người mua)' : 'Nhà cung cấp'}
                    </span>
                    <p className="leading-relaxed whitespace-pre-wrap">{m.content}</p>
                  </div>

                  {m.concession && (
                    <div className="mt-1.5 flex items-center gap-1.5 rounded-control bg-success/15 border border-success/30 px-3 py-1.5 text-2xs font-bold text-success shadow-2xs animate-fade-in">
                      <CheckCircle2 className="size-3.5" />
                      Nhượng bộ đạt được: {m.concession}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Input Bar */}
            <div className="mt-3 flex gap-2 border-t border-border pt-3">
              <input
                type="text"
                value={inputValue}
                onChange={e => setInputValue(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && void handleSend()}
                placeholder="Nhập câu đề xuất mặc cả (ví dụ: 'Chúng tôi muốn cọc 30% và thanh toán sau 20 ngày...')"
                className="flex-1 rounded-control border border-border bg-surface px-3.5 py-2 text-xs text-fg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              />
              <Button
                variant="primary"
                onClick={handleSend}
                disabled={isLoading || !inputValue.trim()}
                leftIcon={<Send className="size-3.5" />}
              >
                Gửi
              </Button>
            </div>
          </div>

          {/* AI Coach Sidebar */}
          <div className="flex flex-col border-t border-border bg-surface p-4 lg:border-l lg:border-t-0 overflow-y-auto space-y-4">
            <div>
              <h4 className="text-caption font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-primary" />
                Cố vấn Chiến thuật AI
              </h4>
              <p className="text-2xs text-muted mt-0.5">Phân tích lời nói & đòn bẩy thời gian thực</p>
            </div>

            {latestCritique ? (
              <div className="space-y-3">
                {/* Tactical Score Gauge */}
                <div className="rounded-panel border border-border bg-gradient-to-b from-surface-2 to-surface p-3.5 text-center shadow-2xs">
                  <span className="text-2xs text-muted block font-semibold uppercase">Điểm thuyết phục đàm phán</span>
                  <span
                    className={`font-mono text-3xl font-extrabold ${
                      latestCritique.tactical_score >= 75
                        ? 'text-success'
                        : latestCritique.tactical_score >= 50
                        ? 'text-primary'
                        : 'text-warning'
                    }`}
                  >
                    {latestCritique.tactical_score}/100
                  </span>
                </div>

                {/* Leverages */}
                <div className="rounded-control bg-success/10 border border-success/25 p-3 text-2xs space-y-1.5 shadow-2xs">
                  <span className="font-bold text-success flex items-center gap-1">
                    <CheckCircle2 className="size-3.5" /> Đòn bẩy đã dùng tốt:
                  </span>
                  <ul className="list-disc pl-4 text-fg space-y-1">
                    {latestCritique.leverage_detected.map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                </div>

                {/* Coaching Tip */}
                <div className="rounded-control bg-primary/10 border border-primary/25 p-3 text-2xs space-y-1.5 shadow-2xs">
                  <span className="font-bold text-primary flex items-center gap-1">
                    <Lightbulb className="size-3.5" /> Mách nước của Cố vấn:
                  </span>
                  <p className="text-fg leading-relaxed">{latestCritique.coaching_tip}</p>
                </div>

                {/* Suggested Counter-Offer */}
                <div className="rounded-control bg-surface-2 border border-border p-3 text-2xs space-y-2 shadow-2xs">
                  <span className="font-bold text-fg">Câu thoại đối ứng gợi ý:</span>
                  <p className="italic text-muted line-clamp-4 leading-relaxed">"{latestCritique.suggested_counter_offer}"</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full text-2xs"
                    onClick={() => handleApplyTip(latestCritique.suggested_counter_offer)}
                  >
                    Áp dụng câu này vào ô chat
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-control border border-dashed border-border p-5 text-center text-xs text-muted">
                Nhập câu đàm phán đầu tiên để Cố vấn AI phân tích thế cờ và chấm điểm.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
