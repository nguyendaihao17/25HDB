import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Send,
  Sparkles,
  X,
  Minimize2,
  Trash2,
  RefreshCw,
  Copy,
  Check,
  Coins,
  ShieldAlert,
  HelpCircle,
  TrendingDown,
  Layers,
  ArrowRight,
  Bot,
} from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { SystemHealth, ChatMessage } from '../../types';
import { motion, AnimatePresence } from 'framer-motion';

interface AiAdvisorChatboxProps {
  health: SystemHealth | null;
  onRefreshHealth?: () => void;
  currentContext?: {
    sku?: string;
    product_name?: string;
    status?: string;
    current_step?: string;
  };
}

interface QuickPrompt {
  label: string;
  prompt: string;
  icon: string;
}

const QUICK_PROMPTS: QuickPrompt[] = [
  {
    label: 'Giải thích chi phí vốn ngầm',
    prompt: 'Tại sao lại nói giá trả chậm 2 đợt của xưởng có lãi suất vốn ngầm đắt hơn vay ngân hàng?',
    icon: '💸',
  },
  {
    label: 'Tại sao bị âm quỹ?',
    prompt: 'Hãy phân tích vì sao số dư tiền mặt của tôi bị âm tại Ngày 14 theo quy tắc Chi trước - Thu sau?',
    icon: '📉',
  },
  {
    label: 'Gợi ý đàm phán xưởng',
    prompt: 'Dựa trên kết quả phản thực, tôi nên đàm phán lùi đợt thanh toán 2 sang ngày nào để an toàn vốn?',
    icon: '🤝',
  },
  {
    label: 'Giải thích 3 trạng thái MORPHOS',
    prompt: '3 trạng thái DATA_INCOMPLETE, CONDITIONAL và REJECTED của MORPHOS có ý nghĩa cụ thể là gì?',
    icon: '🛡️',
  },
];

export const AiAdvisorChatbox: React.FC<AiAdvisorChatboxProps> = ({
  health,
  currentContext = {},
}) => {
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [input, setInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Xin chào! Tôi là Trợ Lý Cố Vấn Doanh Nghiệp VIETBIZ GENESIS. Tôi có thể giúp bạn giải thích nguyên nhân thâm hụt tiền mặt MORPHOS, bóc tách lãi suất vốn ngầm từ xưởng hoặc gợi ý phương án đàm phán.',
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Trạng thái kết nối của Chat: DEMO / FALLBACK / GEMINI LIVE / BLOCKED
  const [chatStatus, setChatStatus] = useState<'DEMO' | 'FALLBACK' | 'GEMINI LIVE' | 'BLOCKED'>(
    health?.state === 'CONNECTION_VERIFIED' ? 'GEMINI LIVE' : 'DEMO'
  );

  useEffect(() => {
    if (health?.state === 'CONNECTION_VERIFIED') {
      setChatStatus('GEMINI LIVE');
    } else {
      setChatStatus('DEMO');
    }
  }, [health?.state]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen, messages]);

  const handleSendMessage = async (customText?: string) => {
    const textToSend = customText || input;
    if (!textToSend.trim() || isLoading) return;

    const userMessage: ChatMessage = { role: 'user', content: textToSend.trim() };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInput('');
    setIsLoading(true);

    try {
      const res = await api.sendChatMessage(updatedMessages, currentContext);
      if (res.model_used && res.model_used.includes('gemini')) {
        setChatStatus('GEMINI LIVE');
      } else if (res.model_used && res.model_used.includes('fallback')) {
        setChatStatus('FALLBACK');
      } else if (res.status === 'BLOCKED') {
        setChatStatus('BLOCKED');
      } else {
        setChatStatus('DEMO');
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply || 'Không có phản hồi từ máy chủ.',
        },
      ]);
    } catch (err: any) {
      setChatStatus('FALLBACK');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ Có lỗi kết nối tới trợ lý AI: ${err.message || 'Lỗi không xác định'}. Bạn có thể kiểm tra lại cấu hình API Key.`,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyMessage = (content: string, index: number) => {
    navigator.clipboard.writeText(content);
    setCopiedIndex(index);
    showToast('Đã sao chép nội dung tin nhắn!', 'success');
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
      {/* 1. Single Unified Floating Launcher Button */}
      <div className="fixed bottom-5 right-5 z-50">
        <AnimatePresence>
          {!isOpen && (
            <motion.button
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setIsOpen(true)}
              className="group relative flex items-center space-x-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-xl shadow-emerald-950/40 border border-white/20 transition-all cursor-pointer"
            >
              <div className="relative">
                <Sparkles className="w-5 h-5 text-amber-300 animate-pulse" />
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900" />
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

      {/* 2. Floating Chatbox Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-5 right-5 sm:right-6 z-50 w-[calc(100vw-2.5rem)] sm:w-[420px] h-[580px] max-h-[85vh] flex flex-col rounded-2xl border shadow-2xl backdrop-blur-xl overflow-hidden bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-800"
          >
            {/* Header */}
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-md">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      VIETBIZ Advisor
                    </span>
                    {/* Status Badge: DEMO / FALLBACK / GEMINI LIVE / BLOCKED */}
                    {chatStatus === 'GEMINI LIVE' && (
                      <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>GEMINI LIVE</span>
                      </span>
                    )}
                    {chatStatus === 'DEMO' && (
                      <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                        <span>DEMO</span>
                      </span>
                    )}
                    {chatStatus === 'FALLBACK' && (
                      <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-bounce" />
                        <span>FALLBACK</span>
                      </span>
                    )}
                    {chatStatus === 'BLOCKED' && (
                      <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span>BLOCKED</span>
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center space-x-1.5">
                    <span className="font-mono text-[9px]">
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
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  title="Thu nhỏ"
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Context Pill Strip */}
            {currentContext.sku && (
              <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[10px] flex items-center justify-between text-slate-600 dark:text-slate-400">
                <div className="flex items-center space-x-1.5 truncate">
                  <span className="text-slate-500">Đang xem:</span>
                  <strong className="text-slate-900 dark:text-slate-200 font-mono">{currentContext.sku}</strong>
                  {currentContext.product_name && (
                    <span className="truncate max-w-[150px]">({currentContext.product_name})</span>
                  )}
                </div>
                {currentContext.status && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                      currentContext.status === 'CONDITIONAL'
                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
                        : currentContext.status === 'REJECTED'
                        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20'
                        : 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border border-slate-500/20'
                    }`}
                  >
                    {currentContext.status}
                  </span>
                )}
              </div>
            )}

            {/* Messages Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs bg-white dark:bg-slate-900">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center space-x-1.5 mb-1 px-1">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      {m.role === 'user' ? 'Bạn' : 'Trợ lý VIETBIZ'}
                    </span>
                  </div>

                  <div
                    className={`relative group max-w-[90%] p-3 rounded-2xl leading-relaxed whitespace-pre-wrap break-words ${
                      m.role === 'user'
                        ? 'bg-emerald-600 text-white shadow-md'
                        : 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700 border shadow-sm'
                    }`}
                  >
                    {m.content}

                    {m.role === 'assistant' && (
                      <button
                        onClick={() => handleCopyMessage(m.content, idx)}
                        className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 p-1 rounded-md bg-white/80 hover:bg-white dark:bg-slate-900/80 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-black dark:hover:text-white transition-all cursor-pointer shadow-sm"
                        title="Sao chép câu trả lời"
                      >
                        {copiedIndex === idx ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="flex items-center space-x-2 text-slate-500 dark:text-slate-400 text-xs p-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                  <span>Trợ lý AI đang suy nghĩ và tính toán...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Prompt Chips */}
            {messages.length <= 2 && (
              <div className="p-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold mb-1.5 px-1 uppercase tracking-wider">
                  Gợi ý hỏi nhanh:
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {QUICK_PROMPTS.map((qp, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSendMessage(qp.prompt)}
                      className="p-1.5 text-left rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] transition-all flex items-center space-x-1.5 truncate cursor-pointer shadow-xs"
                    >
                      <span>{qp.icon}</span>
                      <span className="truncate">{qp.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Footer Input */}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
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
                  className="flex-1 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-xs rounded-xl px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 outline-none focus:border-emerald-500 transition-colors shadow-inner"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-md disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title="Gửi câu hỏi"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
