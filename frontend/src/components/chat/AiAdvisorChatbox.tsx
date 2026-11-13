import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  X,
  Trash2,
  RefreshCw,
  Copy,
  Check,
  Bot,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { SystemHealth, ChatMessage, ChartSpec } from '../../types';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';

interface ExtendedChatMessage extends ChatMessage {
  chart_spec?: ChartSpec;
}

interface AiAdvisorChatboxProps {
  health: SystemHealth | null;
  onRefreshHealth?: () => void;
  currentContext?: {
    sku?: string;
    quote_id?: string;
    product_name?: string;
    status?: string;
    current_step?: string;
  };
}

interface QuickPrompt {
  label: string;
  prompt: string;
}

const QUICK_PROMPTS: QuickPrompt[] = [
  {
    label: 'Giải thích chi phí vốn ngầm',
    prompt: 'Tại sao lại nói giá trả chậm 2 đợt của xưởng có lãi suất vốn ngầm đắt hơn vay ngân hàng?',
  },
  {
    label: 'Tại sao bị âm quỹ?',
    prompt: 'Hãy phân tích vì sao số dư tiền mặt của tôi bị âm tại Ngày 14 theo quy tắc Chi trước - Thu sau?',
  },
  {
    label: 'Gợi ý đàm phán xưởng',
    prompt: 'Dựa trên kết quả phản thực, tôi nên đàm phán lùi đợt thanh toán 2 sang ngày nào để an toàn vốn?',
  },
  {
    label: '3 trạng thái MORPHOS',
    prompt: '3 trạng thái DATA_INCOMPLETE, CONDITIONAL và REJECTED của MORPHOS có ý nghĩa cụ thể là gì?',
  },
];

// Helper to render markdown-like text safely
const renderFormattedText = (text: string) => {
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    // Check bullet list
    if (line.trim().startsWith('- ') || line.trim().startsWith('• ')) {
      const content = line.trim().substring(2);
      return (
        <li key={idx} className="ml-4 list-disc my-0.5">
          {renderInlineTokens(content)}
        </li>
      );
    }
    // Check numbered list
    const numMatch = line.trim().match(/^(\d+)\.\s+(.*)/);
    if (numMatch) {
      return (
        <li key={idx} className="ml-4 list-decimal my-0.5">
          {renderInlineTokens(numMatch[2])}
        </li>
      );
    }
    // Check heading
    if (line.trim().startsWith('### ')) {
      return (
        <h4 key={idx} className="font-semibold text-body mt-2 mb-1 text-fg">
          {renderInlineTokens(line.trim().substring(4))}
        </h4>
      );
    }
    if (line.trim().startsWith('## ')) {
      return (
        <h3 key={idx} className="font-semibold text-h3 mt-2 mb-1 text-fg">
          {renderInlineTokens(line.trim().substring(3))}
        </h3>
      );
    }
    if (!line.trim()) {
      return <div key={idx} className="h-1.5" />;
    }
    return (
      <p key={idx} className="my-1">
        {renderInlineTokens(line)}
      </p>
    );
  });
};

const renderInlineTokens = (text: string) => {
  // Simple token parser for **bold** and `code`
  const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-fg">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="tabular-nums text-caption bg-bg px-1.5 py-0.5 rounded border border-border text-primary font-medium">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
};

export const AiAdvisorChatbox: React.FC<AiAdvisorChatboxProps> = ({
  health,
  currentContext = {},
}) => {
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [input, setInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [messages, setMessages] = useState<ExtendedChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Xin chào! Tôi là Trợ Lý Cố Vấn Doanh Nghiệp VIETBIZ GENESIS. Tôi có thể giúp bạn giải thích nguyên nhân thâm hụt tiền mặt MORPHOS, bóc tách lãi suất vốn ngầm từ xưởng hoặc gợi ý phương án đàm phán.',
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Status badge: DEMO / DỰ PHÒNG / LIVE
  const [chatStatus, setChatStatus] = useState<'DEMO' | 'DỰ PHÒNG' | 'LIVE'>(
    health?.state === 'CONNECTION_VERIFIED' ? 'LIVE' : 'DEMO'
  );

  useEffect(() => {
    if (health?.state === 'CONNECTION_VERIFIED') {
      setChatStatus('LIVE');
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

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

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
      if (res.model_id && res.model_id.includes('gemini')) {
        setChatStatus('LIVE');
      } else if (res.model_id && res.model_id.includes('fallback')) {
        setChatStatus('DỰ PHÒNG');
      } else {
        setChatStatus('DEMO');
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply || 'Không có phản hồi từ máy chủ.',
          chart_spec: res.chart_spec,
        },
      ]);
    } catch (err: any) {
      setChatStatus('DỰ PHÒNG');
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

  const getStepLabel = () => {
    switch (currentContext.current_step) {
      case 'step1':
        return 'Bước 1: Thị Trường & Ngách';
      case 'step2':
        return 'Bước 2: Đối Chiếu Báo Giá';
      case 'step3':
        return 'Bước 3: Động Cơ MORPHOS';
      case 'benchmark':
        return 'Bước 4: 20 Ca Đối Chứng';
      default:
        return 'Hệ Thống';
    }
  };

  return (
    <>
      {/* 1. Floating Action Button (placed at bottom-20 so it never overlaps BottomActionBar) */}
      <div className="fixed bottom-[4.5rem] right-3 sm:right-5 z-30">
        <AnimatePresence>
          {!isOpen && (
            <motion.button
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setIsOpen(true)}
              title="Mở Trợ Lý Cố Vấn Doanh Nghiệp (Gemini)"
              aria-label="Mở Trợ Lý Cố Vấn Doanh Nghiệp"
              className="w-11 h-11 rounded-[14px] button-primary shadow-lg flex items-center justify-center transition-all cursor-pointer focus-ring"
            >
              <Bot className="w-6 h-6 stroke-[2]" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* 2. Drawer Backdrop + Side Sheet (400px on desktop, full sheet on mobile) */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Overlay backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-black/40 z-50"
            />

            {/* Right Drawer */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              role="dialog"
              aria-modal="true"
              aria-label="Cố vấn AI Doanh nghiệp VIETBIZ"
              className="fixed top-0 right-0 bottom-0 z-50 w-full sm:w-[400px] h-full flex flex-col bg-surface border-l border-border shadow-2xl"
            >
              {/* Header */}
              <div className="p-4 border-b border-border bg-surface flex items-center justify-between shrink-0">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="text-body font-semibold text-fg">
                        Trợ lý Cố vấn AI
                      </span>
                      {/* Mode badge: DEMO / DỰ PHÒNG / LIVE */}
                      <span
                        className={`inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-caption tabular-nums font-semibold border ${
                          chatStatus === 'LIVE'
                            ? 'bg-success/10 text-success border-success/30'
                            : chatStatus === 'DỰ PHÒNG'
                            ? 'bg-warning/10 text-warning border-warning/30'
                            : 'bg-info/10 text-info border-info/30'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            chatStatus === 'LIVE'
                              ? 'bg-success '
                              : chatStatus === 'DỰ PHÒNG'
                              ? 'bg-warning'
                              : 'bg-info'
                          }`}
                        />
                        <span>{chatStatus === 'LIVE' ? 'Trực tuyến' : chatStatus === 'DỰ PHÒNG' ? 'Dự phòng' : 'Ngoại tuyến'}</span>
                      </span>
                    </div>
                    <div className="text-caption text-muted font-mono">
                      {health?.model_id || 'gemini-2.5-flash-lite'}
                    </div>
                  </div>
                </div>

                {/* Header Action Icons */}
                <div className="flex items-center space-x-1">
                  <button
                    onClick={handleClearHistory}
                    title="Làm mới cuộc trò chuyện"
                    className="p-1.5 rounded-lg text-muted hover:text-fg hover:bg-bg transition-colors cursor-pointer focus-ring"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setIsOpen(false)}
                    title="Đóng cố vấn"
                    className="p-1.5 rounded-lg text-muted hover:text-fg hover:bg-bg transition-colors cursor-pointer focus-ring"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Context Chip Strip */}
              <div className="px-4 py-2 bg-bg border-b border-border text-caption flex items-center justify-between text-muted shrink-0">
                <div className="flex items-center space-x-1.5 truncate">
                  <span className="text-muted">Đang xem:</span>
                  <span className="font-medium text-fg">{getStepLabel()}</span>
                  {currentContext.sku && (
                    <>
                      <span>·</span>
                      <strong className="font-mono text-fg">{currentContext.sku}</strong>
                    </>
                  )}
                </div>
                {currentContext.status && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-caption font-semibold tabular-nums ${
                      currentContext.status === 'CONDITIONAL'
                        ? 'bg-warning/10 text-warning border border-warning/30'
                        : currentContext.status === 'REJECTED'
                        ? 'bg-danger/10 text-danger border border-danger/30'
                        : 'bg-muted/10 text-muted border border-border'
                    }`}
                  >
                    {currentContext.status}
                  </span>
                )}
              </div>

              {/* Messages Body */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-body bg-surface">
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center space-x-1.5 mb-1 px-1">
                      <span className="text-caption text-muted">
                        {m.role === 'user' ? 'Bạn' : 'Trợ lý VIETBIZ'}
                      </span>
                    </div>

                    <div
                      className={`relative group max-w-[92%] p-3 rounded-card text-body leading-relaxed break-words ${
                        m.role === 'user'
                          ? 'bg-primary on-brand shadow-sm'
                          : 'bg-bg text-fg border border-border shadow-xs'
                      }`}
                    >
                      {m.role === 'assistant' ? renderFormattedText(m.content) : m.content}

                      {m.chart_spec && (
                        <div className="mt-3 p-3 bg-surface rounded-xl border border-border shadow-xs">
                          <div className="text-[11px] font-semibold text-fg mb-1">{m.chart_spec.title}</div>
                          {m.chart_spec.description && (
                            <p className="text-[10px] text-muted mb-2">{m.chart_spec.description}</p>
                          )}
                          <div className="h-44 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={m.chart_spec.data} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                                <XAxis dataKey={m.chart_spec.x_key} tick={{ fontSize: 10 }} />
                                <YAxis tick={{ fontSize: 10 }} />
                                <Tooltip contentStyle={{ fontSize: '11px', borderRadius: '8px' }} />
                                {m.chart_spec.y_keys.map((yk: { key: string; name: string; color?: string }) => (
                                  <Bar key={yk.key} dataKey={yk.key} name={yk.name} fill={yk.color || '#2563eb'} radius={[4, 4, 0, 0]} />
                                ))}
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      )}

                      {m.role === 'assistant' && (
                        <button
                          onClick={() => handleCopyMessage(m.content, idx)}
                          className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 p-1 rounded bg-surface/90 hover:bg-surface text-muted hover:text-fg border border-border transition-all cursor-pointer shadow-xs"
                          title="Sao chép câu trả lời"
                        >
                          {copiedIndex === idx ? (
                            <Check className="w-3.5 h-3.5 text-success" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {isLoading && (
                  <div className="flex items-center space-x-2 text-muted text-caption p-2">
                    <RefreshCw className="w-3.5 h-3.5 loading-indicator text-primary" />
                    <span>Trợ lý AI đang suy nghĩ và tính toán...</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Quick Prompt Chips */}
              {messages.length <= 2 && (
                <div className="p-3 border-t border-border bg-bg/50 shrink-0">
                  <div className="text-caption text-muted font-medium mb-1.5">
                    Gợi ý câu hỏi nhanh:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((qp, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSendMessage(qp.prompt)}
                        className="text-caption text-left px-2.5 py-1.5 rounded-full bg-surface border border-border text-fg hover:border-primary hover:text-primary transition-colors cursor-pointer"
                      >
                        {qp.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Chat Input Bar */}
              <div className="p-3 border-t border-border bg-surface shrink-0">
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
                    placeholder="Hỏi về chi phí vốn ngầm, số dư âm..."
                    disabled={isLoading}
                    aria-label="Tin nhắn cho cố vấn"
                    className="workspace-input flex-1 disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || isLoading}
                    className="p-2 rounded-button button-primary cursor-pointer focus-ring transition-opacity"
                    aria-label="Gửi tin nhắn"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};
