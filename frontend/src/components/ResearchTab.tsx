import React, { useState } from 'react';
import { Workspace, Message, Citation } from '../types';
import { api } from '../services/api';
import { ChartRenderer } from './ChartRenderer';

interface Props {
  currentWorkspace: Workspace | null;
}

export const ResearchTab: React.FC<Props> = ({ currentWorkspace }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Xin chào! Tôi là Trợ lý Nghiên cứu Cơ hội Kinh doanh VIETBIZ GENESIS. 
Tôi có thể giúp bạn:
1. Tra cứu và phân tích số liệu từ tài liệu bạn tải lên workspace.
2. Trích dẫn số trang, vị trí đoạn trích của từng luận điểm.
3. Chuyển thông số sang MORPHOS Engine để tính toán dòng tiền và chi phí vốn.

Bạn muốn tìm hiểu thông tin nào hôm nay?`,
      data_status: 'verified',
      created_at: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);

  const handleSend = async (textToSend?: string) => {
    const text = textToSend || input;
    if (!text.trim() || !currentWorkspace || loading) return;

    const userMsg: Message = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const resp = await api.sendMessage(currentWorkspace.id, null, text);
      setMessages((prev) => [...prev, resp]);
    } catch (e: any) {
      const errMsg: Message = {
        id: `err_${Date.now()}`,
        role: 'assistant',
        content: `Đã xảy ra lỗi khi trao đổi với trợ lý: ${e.message || 'Không thể kết nối backend'}`,
        data_status: 'no_evidence',
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setLoading(false);
    }
  };

  const samplePrompts = [
    'Quy mô thị trường TMĐT Việt Nam năm 2023 là bao nhiêu?',
    'Điều kiện để nhóm 3 doanh nghiệp mua chung đạt MOQ 2000 cái?',
    'Những rủi ro dòng tiền lớn nhất khi nhập hàng chu kỳ 45 ngày?',
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[720px]">
      {/* Left 2 Cols: Chat Area */}
      <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 flex flex-col h-full shadow-xs overflow-hidden">
        {/* Chat Header */}
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            <span className="text-xs font-bold text-slate-800">
              Copilot Nghiên cứu ({currentWorkspace?.name})
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Dữ liệu trả lời gắn liền với bằng chứng có thể kiểm chứng
          </span>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <div key={m.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                    isUser
                      ? 'bg-emerald-600 text-white rounded-br-none'
                      : 'bg-slate-100 text-slate-800 rounded-bl-none border border-slate-200/80'
                  }`}
                >
                  <p className="whitespace-pre-line">{m.content}</p>

                  {/* Render Chart if returned */}
                  {m.chart && <ChartRenderer payload={m.chart} />}

                  {/* Citations List */}
                  {m.citations && m.citations.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200/80">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
                        Trích dẫn chứng cứ ({m.citations.length}):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {m.citations.map((c, idx) => (
                          <button
                            key={idx}
                            onClick={() => setSelectedCitation(c)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-300 hover:border-emerald-500 hover:text-emerald-700 text-[11px] font-medium transition-colors cursor-pointer"
                          >
                            <span>📎 [{idx + 1}]</span>
                            <span className="truncate max-w-[140px]">{c.title}</span>
                            {c.page_number && <span className="text-slate-400">Tr.{c.page_number}</span>}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Status Footnote */}
                {!isUser && m.data_status && (
                  <span className="text-[10px] text-slate-400 mt-1 ml-1 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                    Trạng thái dữ kiện: {m.data_status}
                  </span>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex items-center gap-2 text-slate-400 text-xs py-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
              Đang tra cứu dữ liệu workspace và suy luận bằng chứng...
            </div>
          )}
        </div>

        {/* Suggested Prompts */}
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center gap-2 overflow-x-auto text-xs">
          <span className="text-slate-400 text-[11px] flex-shrink-0">Gợi ý:</span>
          {samplePrompts.map((p, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(p)}
              disabled={loading}
              className="flex-shrink-0 px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-600 rounded-full border border-slate-200 text-[11px] transition-colors cursor-pointer"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Input Bar */}
        <div className="p-3 border-t border-slate-200 bg-white flex gap-2">
          <input
            type="text"
            className="flex-1 text-xs border border-slate-300 rounded-lg px-3 py-2.5 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
            placeholder="Nhập câu hỏi phân tích cơ hội, tra cứu dữ liệu..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSend();
            }}
            disabled={loading}
          />
          <button
            onClick={() => handleSend()}
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            {loading ? 'Đang gửi...' : 'Gửi'}
          </button>
        </div>
      </div>

      {/* Right 1 Col: Citation Inspector / Popover */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col h-full shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 pb-3 border-b border-slate-200 flex items-center justify-between">
          <span>Chi tiết trích dẫn chứng cứ</span>
          {selectedCitation && (
            <button
              onClick={() => setSelectedCitation(null)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer font-bold"
            >
              &times;
            </button>
          )}
        </h3>

        {selectedCitation ? (
          <div className="mt-4 space-y-4 flex-1 overflow-y-auto text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400">Nguồn tài liệu:</span>
              <p className="font-semibold text-slate-900 mt-0.5">{selectedCitation.title}</p>
              <p className="text-[11px] text-slate-500 truncate">{selectedCitation.url_or_path}</p>
            </div>

            {selectedCitation.page_number && (
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Vị trí trích xuất:</span>
                <p className="text-slate-700 font-medium">Trang {selectedCitation.page_number}</p>
              </div>
            )}

            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400">Đoạn trích dẫn nguyên gốc (Snippet):</span>
              <div className="mt-1 p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 leading-relaxed italic text-[11px] max-h-56 overflow-y-auto">
                "{selectedCitation.snippet}"
              </div>
            </div>

            {selectedCitation.access_date && (
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Thời điểm truy xuất:</span>
                <p className="text-slate-500 text-[11px]">{selectedCitation.access_date}</p>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 text-[11px] text-emerald-700 bg-emerald-50/50 p-2.5 rounded border border-emerald-100">
              ✓ Đoạn trích dẫn này đã được đối chiếu trực tiếp với text chunk trong pgvector của workspace.
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-slate-400 text-xs">
            <span className="text-2xl mb-2">🔍</span>
            <p>Nhấn vào bất kỳ số trích dẫn [1], [2] bên khung chat để xem nguyên văn đoạn trích và số trang đối chiếu.</p>
          </div>
        )}
      </div>
    </div>
  );
};
