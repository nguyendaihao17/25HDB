import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageSquare,
  Sparkles,
  X,
  Send,
  Key,
  Trash2,
  Copy,
  Check,
  ChevronDown,
  Maximize2,
  Minimize2,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Bot,
  User,
  RefreshCw,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api } from '../../services/api';
import { SystemHealth, ChatMessage } from '../../types';
import { useToast } from '../../context/ToastContext';

interface AiAdvisorChatboxProps {
  health: SystemHealth | null;
  onRefreshHealth: () => Promise<void>;
  currentContext: {
    sku?: string;
    product_name?: string;
    status?: string;
    current_step?: string;
  };
}

const QUICK_PROMPTS = [
  {
    icon: '🤝',
    label: 'Đàm phán giảm MOQ',
    prompt: 'Tư vấn cho tôi chiến lược đàm phán giảm MOQ và giãn lịch thanh toán với xưởng sản xuất.',
  },
  {
    icon: '⚖️',
    label: 'So sánh vốn ngầm vs Bank',
    prompt: 'So sánh chi phí vốn ngầm tín dụng xưởng (121.7%/năm) với vay vốn lưu động ngân hàng 15%/năm.',
  },
  {
    icon: '🚨',
    label: 'Giải thích rào cản dòng tiền',
    prompt: 'Giải thích tại sao phương án bị đánh giá CONDITIONAL và 4 đòn bẩy tháo gỡ thâm hụt tiền mặt là gì?',
  },
  {
    icon: '📈',
    label: 'Bằng chứng thị trường TMĐT',
    prompt: 'Cung cấp số liệu thị trường TMĐT B2C Việt Nam và tỷ lệ tiếp cận vốn của doanh nghiệp SME.',
  },
];

export const AiAdvisorChatbox: React.FC<AiAdvisorChatboxProps> = ({
  health,
  onRefreshHealth,
  currentContext,
}) => {
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Xin chào! Tôi là **Trợ lý AI Doanh nghiệp VIETBIZ GENESIS**.\n\n' +
        'Tôi đồng hành cùng bạn để phân tích cơ hội thị trường, bóc tách báo giá và thẩm định dòng tiền nhập hàng.\n' +
        'Hãy đặt câu hỏi hoặc chọn một trong các gợi ý nhanh bên dưới để bắt đầu!',
    },
  ]);
  const [input, setInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [chatStatus, setChatStatus] = useState<'DEMO' | 'FALLBACK' | 'GEMINI LIVE' | 'BLOCKED'>(
    health?.state === 'CONNECTION_VERIFIED' ? 'GEMINI LIVE' : 'DEMO'
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (health?.state === 'CONNECTION_VERIFIED') {
      setChatStatus('GEMINI LIVE');
    } else {
      setChatStatus('DEMO');
    }
  }, [health?.state]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleSendMessage = async (customText?: string) => {
    const textToSend = customText || input;
    if (!textToSend.trim() || isLoading) return;

    const userMessage: ChatMessage = { role: 'user', content: textToSend.trim() };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    if (!customText) setInput('');
    setIsLoading(true);

    try {
      const res = await api.sendChatMessage(updatedMessages, currentContext);
      if (res.status === 'SUCCESS_GEMINI_LIVE') {
        setChatStatus('GEMINI LIVE');
      } else if (res.status === 'FALLBACK_EXPERT_ENGINE') {
        setChatStatus('FALLBACK');
      } else if (res.status === 'BLOCKED_BY_GUARDRAIL') {
        setChatStatus('BLOCKED');
      } else {
        setChatStatus('DEMO');
      }

      setMessages([
        ...updatedMessages,
        { role: 'assistant', content: res.reply || 'Không có phản hồi từ trợ lý.' },
      ]);
    } catch (err: any) {
      showToast(`Lỗi gửi tin nhắn: ${err.message}`, 'error');
      setMessages([
        ...updatedMessages,
        {
          role: 'assistant',
          content: `⚠️ **Gặp lỗi khi xử lý:** ${err.message}. Vui lòng thử lại hoặc kiểm tra kết nối API.`,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyMessage = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    showToast('Đã sao chép tin nhắn vào bộ nhớ tạm!', 'success');
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleClearHistory = () => {
    setMessages([
      {
        role: 'assistant',
        content: 'Đã xóa lịch sử trò chuyện. Bạn muốn tìm hiểu hoặc phân tích phương án nào tiếp theo?',
      },
    ]);
    showToast('Đã làm mới cuộc hội thoại!', 'info');
  };

  const isVerified = health?.state === 'CONNECTION_VERIFIED';

  return (
    <>
      {/* Floating Launcher Button */}
      <div className="fixed bottom-6 right-6 z-40">
        <AnimatePresence>
          {!isOpen && (
            <motion.button
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setIsOpen(true)}
              className="group relative flex items-center space-x-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-2xl shadow-emerald-950/60 border border-white/20 transition-all cursor-pointer"
            >
              <div className="relative">
                <Sparkles className="w-5 h-5 text-amber-300 animate-pulse" />
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-obsidian-900" />
              </div>
              <div className="text-left">
                <div className="text-xs font-bold tracking-wide">Trợ Lý AI Doanh Nghiệp</div>
                <div className="text-[10px] text-emerald-100 flex items-center space-x-1">
                  <span>{isVerified ? 'Gemini Live' : 'Cố vấn sẵn sàng'}</span>
                </div>
              </div>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Floating Chatbox Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-5 right-5 sm:right-6 z-50 w-[calc(100vw-2.5rem)] sm:w-[420px] h-[580px] max-h-[85vh] flex flex-col rounded-2xl border shadow-2xl backdrop-blur-xl overflow-hidden glass-panel-dark dark:glass-panel-dark light:glass-panel-light border-white/10 dark:border-white/10 light:border-slate-200"
          >
            {/* Header */}
            <div className="p-3.5 border-b border-white/[0.08] dark:border-white/[0.08] light:border-slate-200 bg-obsidian-900/95 dark:bg-obsidian-900/95 light:bg-white flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-md">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-white dark:text-white light:text-slate-900">
                      VIETBIZ Advisor
                    </span>
                    {/* Status Badge: DEMO / FALLBACK / GEMINI LIVE / BLOCKED */}
                    {chatStatus === 'GEMINI LIVE' && (
                      <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span>GEMINI LIVE</span>
                      </span>
                    )}
                    {chatStatus === 'DEMO' && (
                      <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                        <span>DEMO</span>
                      </span>
                    )}
                    {chatStatus === 'FALLBACK' && (
                      <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce" />
                        <span>FALLBACK</span>
                      </span>
                    )}
                    {chatStatus === 'BLOCKED' && (
                      <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                        <span>BLOCKED</span>
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 flex items-center space-x-1.5">
                    <span className="font-mono text-[9px] text-slate-500">
                      {health?.model_id || 'gemini-2.5-flash-lite'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Icons */}
              <div className="flex items-center space-x-1">
                <button
                  onClick={handleClearHistory}
                  title="Làm mới cuộc trò chuyện"
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  title="Thu nhỏ"
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Context Pill Strip */}
            {currentContext.sku && (
              <div className="px-3 py-1.5 bg-obsidian-950/70 border-b border-white/[0.04] text-[10px] flex items-center justify-between text-slate-400">
                <div className="flex items-center space-x-1.5 truncate">
                  <span className="text-slate-500">Đang xem:</span>
                  <strong className="text-slate-300 font-mono">{currentContext.sku}</strong>
                  {currentContext.product_name && (
                    <span className="truncate max-w-[150px]">({currentContext.product_name})</span>
                  )}
                </div>
                {currentContext.status && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                      currentContext.status === 'CONDITIONAL'
                        ? 'bg-amber-500/10 text-amber-400'
                        : currentContext.status === 'REJECTED'
                        ? 'bg-rose-500/10 text-rose-400'
                        : 'bg-slate-500/10 text-slate-400'
                    }`}
                  >
                    {currentContext.status}
                  </span>
                )}
              </div>
            )}

            {/* Messages Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center space-x-1.5 mb-1 px-1">
                    <span className="text-[10px] text-slate-400">
                      {m.role === 'user' ? 'Bạn' : 'Trợ lý VIETBIZ'}
                    </span>
                  </div>

                  <div
                    className={`relative group max-w-[90%] p-3 rounded-2xl leading-relaxed whitespace-pre-wrap break-words ${
                      m.role === 'user'
                        ? 'bg-emerald-600 text-white rounded-br-xs shadow-md'
                        : 'bg-obsidian-850 dark:bg-obsidian-850 light:bg-slate-100 text-slate-200 dark:text-slate-200 light:text-slate-800 rounded-bl-xs border border-white/[0.06] shadow-sm'
                    }`}
                  >
                    {m.content}

                    {m.role === 'assistant' && (
                      <button
                        onClick={() => handleCopyMessage(m.content, idx)}
                        className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 p-1 rounded-md bg-obsidian-900/80 hover:bg-obsidian-900 text-slate-400 hover:text-white transition-all cursor-pointer"
                        title="Sao chép câu trả lời"
                      >
                        {copiedIndex === idx ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="flex items-center space-x-2 text-slate-400 text-xs p-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                  <span>Trợ lý AI đang suy nghĩ và tính toán...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Prompt Chips */}
            {messages.length <= 2 && (
              <div className="p-2 border-t border-white/[0.04] bg-obsidian-950/40">
                <div className="text-[10px] text-slate-500 font-semibold mb-1.5 px-1 uppercase tracking-wider">
                  Gợi ý hỏi nhanh:
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {QUICK_PROMPTS.map((qp, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSendMessage(qp.prompt)}
                      className="p-1.5 text-left rounded-lg bg-obsidian-800/80 hover:bg-obsidian-750 text-slate-300 border border-white/5 text-[11px] transition-all flex items-center space-x-1.5 truncate cursor-pointer"
                    >
                      <span>{qp.icon}</span>
                      <span className="truncate">{qp.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Footer Input */}
            <div className="p-3 border-t border-white/[0.08] dark:border-white/[0.08] light:border-slate-200 bg-obsidian-900/90 dark:bg-obsidian-900/90 light:bg-white">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-center space-x-2"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Hỏi về dòng tiền, MOQ, đàm phán xưởng..."
                  disabled={isLoading}
                  className="flex-1 bg-obsidian-950/80 dark:bg-obsidian-950/80 light:bg-slate-100 text-white dark:text-white light:text-slate-900 placeholder-slate-500 text-xs rounded-xl px-3.5 py-2.5 border border-white/10 dark:border-white/10 light:border-slate-200 outline-none focus:border-emerald-500/50 transition-colors"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 shadow-md shadow-emerald-950/30"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
              <div className="text-[10px] text-slate-500 text-center mt-1.5">
                AI giải thích & cố vấn • Quyết định cuối cùng thuộc về doanh nghiệp.
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
