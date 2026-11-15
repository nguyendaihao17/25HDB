import {
  SystemHealth,
  McpStatus,
  RAGQueryResponse,
  QuoteExtractionResponse,
  QuoteCrossCheckResult,
  NicheCandidateInput,
  NicheScoreResponse,
  NicheSuggestionResponse,
  MorphosEvaluationResponse,
  MorphosBenchmarkCase,
  CounterfactualResult,
  NegotiationMessagesResponse,
  StressMatrixResponse,
  OrderOptionsResponse,
  BusinessContextInput,
  BusinessContextResponse,
  ConfirmedQuoteItem,
  SupplierComparisonResponse,
  SourcingOptimizationInput,
  SourcingOptimizationResponse,
  ChatMessage,
  ChatResponse,
} from '../types';

const API_BASE = '/api';

function apiFetch(url: string, init?: RequestInit) {
  return fetch(url, { ...init, cache: 'no-store' });
}

async function getErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    try {
      const data = JSON.parse(text);
      return typeof data.detail === 'string' ? data.detail : typeof data.message === 'string' ? data.message : fallback;
    } catch {
      return text.trim() || fallback;
    }
  } catch {
    return fallback;
  }
}

export const api = {
  // 1. AI Health Check
  async getAiHealth(verify: boolean = false): Promise<SystemHealth> {
    const res = await apiFetch(`${API_BASE}/ai/health?verify=${verify}`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Không thể kiểm tra sức khỏe AI');
      throw new Error(msg);
    }
    return res.json();
  },

  // 2. MCP Status
  async getMcpStatus(): Promise<McpStatus> {
    const res = await apiFetch(`${API_BASE}/mcp/status`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Không thể kiểm tra máy chủ MCP');
      throw new Error(msg);
    }
    return res.json();
  },

  // 3. RAG Upload & Query
  async uploadDocument(file: File, workspaceId: string | undefined = undefined, dataLabel: string = 'assumption') {
    const formData = new FormData();
    formData.append('file', file);
    if (workspaceId !== undefined) formData.append('workspace_id', workspaceId);
    formData.append('data_label', dataLabel);

    const res = await apiFetch(`${API_BASE}/rag/upload`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi tải tệp lên');
      throw new Error(msg);
    }
    return res.json();
  },

  async queryRag(query: string, workspaceId: string | undefined = undefined, topK: number = 5): Promise<RAGQueryResponse> {
    const res = await apiFetch(`${API_BASE}/rag/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, workspace_id: workspaceId, top_k: topK }),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi truy vấn RAG');
      throw new Error(msg);
    }
    return res.json();
  },

  // 4. Quotes
  async extractQuote(rawText: string, documentName: string = 'bao_gia.txt'): Promise<QuoteExtractionResponse> {
    const res = await apiFetch(`${API_BASE}/quotes/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw_text: rawText, document_name: documentName }),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi trích xuất báo giá');
      throw new Error(msg);
    }
    return res.json();
  },

  async extractQuoteImage(file: File, workspaceId?: string): Promise<QuoteExtractionResponse> {
    const formData = new FormData();
    formData.append('file', file);
    if (workspaceId !== undefined) formData.append('workspace_id', workspaceId);

    const res = await apiFetch(`${API_BASE}/quotes/extract-image`, {
      method: 'POST',
      body: formData,
    });
    if (res.status === 503) {
      throw new Error('Cố vấn VietBiz hiện chưa thể đọc ảnh. Bạn có thể dán văn bản báo giá để tiếp tục.');
    }
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi trích xuất báo giá từ ảnh');
      throw new Error(msg);
    }
    return res.json();
  },

  async crossValidateQuote(
    quantity: number,
    unitPriceVnd: number,
    schedule: Array<{ amount_vnd: number }>
  ): Promise<QuoteCrossCheckResult> {
    const params = new URLSearchParams({
      quantity: quantity.toString(),
      unit_price_vnd: unitPriceVnd.toString(),
      payment_schedule_json: JSON.stringify(schedule),
    });
    const res = await apiFetch(`${API_BASE}/quotes/cross-validate?${params.toString()}`, {
      method: 'POST',
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi kiểm tra chéo báo giá');
      throw new Error(msg);
    }
    return res.json();
  },

  async confirmQuote(quoteData: any): Promise<any> {
    const res = await apiFetch(`${API_BASE}/quotes/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(quoteData),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi xác nhận snapshot báo giá');
      throw new Error(msg);
    }
    return res.json();
  },

  // 5. Niche Screener
  async scoreNiche(candidate: NicheCandidateInput): Promise<NicheScoreResponse> {
    const res = await apiFetch(`${API_BASE}/niche/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(candidate),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi chấm điểm ngách');
      throw new Error(msg);
    }
    return res.json();
  },

  async suggestNicheCandidate(query: string = "Hộp bao bì carton đóng gói TMĐT"): Promise<NicheSuggestionResponse> {
    const res = await apiFetch(`${API_BASE}/niche/suggest-candidate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, workspace_id: 'default' }),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi gợi ý ngách từ Data Hub');
      throw new Error(msg);
    }
    return res.json();
  },

  // 6. MORPHOS
  async getBenchmarks(run = false): Promise<MorphosBenchmarkCase[]> {
    const res = await apiFetch(`${API_BASE}/morphos/benchmarks?run=${run}`);
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Không thể tải bộ đối chứng'));
    return res.json();
  },

  async evaluateMorphos(plan: any): Promise<MorphosEvaluationResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi chạy mô phỏng MORPHOS');
      throw new Error(msg);
    }
    return res.json();
  },

  async getCounterfactual(plan: any): Promise<CounterfactualResult> {
    const res = await apiFetch(`${API_BASE}/morphos/counterfactual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi tính đòn bẩy phản thực');
      throw new Error(msg);
    }
    return res.json();
  },

  async getNegotiationMessages(plan: any): Promise<NegotiationMessagesResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/negotiation-messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi sinh tin nhắn đàm phán');
      throw new Error(msg);
    }
    return res.json();
  },

  async getStressMatrix(plan: any): Promise<StressMatrixResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/stress-matrix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi tính toán ma trận ứng suất');
      throw new Error(msg);
    }
    return res.json();
  },

  async getOrderOptions(plan: any): Promise<OrderOptionsResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi tính toán và xếp hạng phương án nhập hàng');
      throw new Error(msg);
    }
    return res.json();
  },

  // 7. Cấu hình Key & Chatbox
  async configureAiKey(
    apiKey: string,
    modelId?: string,
    adminToken?: string
  ): Promise<SystemHealth> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (adminToken) {
      headers['X-Admin-Token'] = adminToken;
    }
    const res = await apiFetch(`${API_BASE}/ai/configure-key`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ api_key: apiKey, model_id: modelId }),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi cấu hình dịch vụ AI');
      throw new Error(msg);
    }
    return res.json();
  },

  async sendChatMessage(messages: ChatMessage[], context?: Record<string, unknown>): Promise<ChatResponse> {
    const res = await apiFetch(`${API_BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, context }),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi gửi tin nhắn AI Chatbox');
      throw new Error(msg);
    }
    return res.json();
  },

  // 8. Bối cảnh Doanh Nghiệp (Business Context)
  async getBusinessContext(): Promise<BusinessContextResponse | null> {
    const res = await apiFetch(`${API_BASE}/business-context`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi lấy bối cảnh doanh nghiệp');
      throw new Error(msg);
    }
    return res.json();
  },

  async saveBusinessContext(input: BusinessContextInput): Promise<BusinessContextResponse> {
    const res = await apiFetch(`${API_BASE}/business-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi lưu bối cảnh doanh nghiệp');
      throw new Error(msg);
    }
    return res.json();
  },

  // 9. So Sánh Nhà Cung Cấp & Báo Giá Đã Xác Nhận
  async listConfirmedQuotes(): Promise<ConfirmedQuoteItem[]> {
    const res = await apiFetch(`${API_BASE}/quotes/confirmed`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi lấy danh sách báo giá đã xác nhận');
      throw new Error(msg);
    }
    return res.json();
  },

  async listSampleQuotes(): Promise<ConfirmedQuoteItem[]> {
    const res = await apiFetch(`${API_BASE}/quotes/sample`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi lấy danh sách báo giá mẫu');
      throw new Error(msg);
    }
    return res.json();
  },

  async compareSuppliers(quoteIds: string[]): Promise<SupplierComparisonResponse> {
    const res = await apiFetch(`${API_BASE}/compare/suppliers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quote_ids: quoteIds }),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi so sánh nhà cung cấp');
      throw new Error(msg);
    }
    return res.json();
  },

  // 10. Hiệu Quả Kinh Doanh & Số Lượng Nhập Tối Ưu
  async optimizeSourcing(input: SourcingOptimizationInput): Promise<SourcingOptimizationResponse> {
    const res = await apiFetch(`${API_BASE}/sourcing/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi tính toán hiệu quả kinh doanh');
      throw new Error(msg);
    }
    return res.json();
  },

  // 11. Sàng lọc ngách từ dữ liệu thực
  async scoreCustomNiche(input: NicheCandidateInput): Promise<NicheScoreResponse> {
    const res = await apiFetch(`${API_BASE}/market/niche-custom`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi chấm điểm ngách thị trường');
      throw new Error(msg);
    }
    return res.json();
  },
};
