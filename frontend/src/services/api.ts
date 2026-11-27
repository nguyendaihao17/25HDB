import {
  SystemHealth,
  McpStatus,
  RAGQueryResponse,
  QuoteExtractionResponse,
  QuoteCrossCheckResult,
  NicheCandidateInput,
  NicheScoreResponse,
  NicheSuggestionResponse,
  MarketIntelligenceResponse,
  MarketAnalyticsResponse,
  MarketObservationImportResult,
  MarketObservationMetric,
  MorphosEvaluationResponse,
  MorphosBenchmarkCase,
  CounterfactualResult,
  InflowSensitivityResponse,
  NextStepResponse,
  NextStepRunResponse,
  NegotiationMessagesResponse,
  StressMatrixResponse,
  OrderOptionsResponse,
  BillingCatalog,
  BusinessContextInput,
  BusinessContextResponse,
  ConfirmedQuoteItem,
  SupplierComparisonResponse,
  SourcingOptimizationInput,
  SourcingOptimizationResponse,
  ChatMessage,
  ChatResponse,
  ChatHistoryResponse,
  DecisionRecord,
  DecisionRecordCreate,
  ActualEvent,
  ActualEventCreate,
  VarianceSummaryResponse,
  SettlementInflow,
  SettlementParseResponse,
  CurrencyConvertRequest,
  CurrencyConvertResponse,
  RunwayComputeRequest,
  RunwayResult,
  ShockMatrixResponse,
  SurvivalLeversResponse,
  CccComputeRequest,
  CccMetrics,
  ReminderItem,
  RemindersResponse,
  SkuMarginInput,
  TrueMarginResponse,
  CfoInsightsRequest,
  CfoInsightsResponse,
  AgentToolCall,
  AgentToolResult,
  RoleplayPersona,
  RoleplayTurnRequest,
  RoleplayTurnResponse,
} from '../types';
import { getActiveWorkspaceId, supabase } from './supabase';

const API_BASE = '/api';

async function apiFetch(url: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (supabase) {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session?.access_token) {
      window.dispatchEvent(new Event('vietbiz:auth-required'));
      throw new Error('Đăng nhập để tiếp tục sử dụng chức năng này.');
    }
    headers.set('Authorization', `Bearer ${data.session.access_token}`);
    const workspaceId = getActiveWorkspaceId();
    if (workspaceId) headers.set('X-Workspace-ID', workspaceId);
  }
  return fetch(url, { ...init, headers, cache: 'no-store' });
}

async function getErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    try {
      const data = JSON.parse(text);
      if (typeof data.detail === 'string') return data.detail;
      if (typeof data.message === 'string') return data.message;
      if (data.detail && typeof data.detail === 'object') {
        const detail = data.detail as { message?: unknown; errors?: Array<{ row?: unknown; message?: unknown }> };
        const message = typeof detail.message === 'string' ? detail.message : fallback;
        const rowErrors = Array.isArray(detail.errors)
          ? detail.errors.slice(0, 5).map(error => {
              const row = typeof error.row === 'number' ? `Dòng ${error.row}: ` : '';
              return `${row}${typeof error.message === 'string' ? error.message : 'Dữ liệu không hợp lệ.'}`;
            })
          : [];
        return [message, ...rowErrors].join('\n');
      }
      return fallback;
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
  async uploadDocument(file: File, workspaceId: string | undefined = undefined, dataLabel: 'actual' | 'assumption' | 'synthetic' = 'assumption') {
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
  async getMarketIntelligence(
    region?: string,
    period?: string,
    filters: {
      search?: string;
      topic?: string;
      dataLabel?: 'actual' | 'assumption' | 'synthetic';
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<MarketIntelligenceResponse> {
    const params = new URLSearchParams();
    if (region) params.set('region', region);
    if (period) params.set('period', period);
    if (filters.search) params.set('search', filters.search);
    if (filters.topic) params.set('topic', filters.topic);
    if (filters.dataLabel) params.set('data_label', filters.dataLabel);
    if (filters.limit !== undefined) params.set('limit', String(filters.limit));
    if (filters.offset !== undefined) params.set('offset', String(filters.offset));
    const suffix = params.size ? `?${params.toString()}` : '';
    const res = await apiFetch(`${API_BASE}/market/intelligence${suffix}`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Không thể tải trí tuệ thị trường');
      throw new Error(msg);
    }
    return res.json();
  },

  async importMarketObservations(file: File, dataLabel: 'actual' | 'assumption' | 'synthetic'): Promise<MarketObservationImportResult> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('data_label', dataLabel);
    const res = await apiFetch(`${API_BASE}/market/observations/import`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      throw new Error(await getErrorMessage(res, 'Không thể nhập dữ liệu thị trường.'));
    }
    return res.json();
  },

  async getMarketAnalytics(filters: {
    metric: MarketObservationMetric;
    granularity?: string;
    platform?: string;
    category?: string;
    region?: string;
    currency?: string;
    fromDate?: string;
    toDate?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<MarketAnalyticsResponse> {
    const params = new URLSearchParams({ metric: filters.metric });
    if (filters.granularity) params.set('granularity', filters.granularity);
    if (filters.platform) params.set('platform', filters.platform);
    if (filters.category) params.set('category', filters.category);
    if (filters.region) params.set('region', filters.region);
    if (filters.currency) params.set('currency', filters.currency);
    if (filters.fromDate) params.set('from_date', filters.fromDate);
    if (filters.toDate) params.set('to_date', filters.toDate);
    if (filters.search) params.set('search', filters.search);
    if (filters.limit !== undefined) params.set('limit', String(filters.limit));
    if (filters.offset !== undefined) params.set('offset', String(filters.offset));
    const res = await apiFetch(`${API_BASE}/market/analytics?${params.toString()}`);
    if (!res.ok) {
      throw new Error(await getErrorMessage(res, 'Không thể tải phân tích số liệu thị trường.'));
    }
    return res.json();
  },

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

  async getInflowSensitivity(plan: any): Promise<InflowSensitivityResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/inflow-sensitivity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Không thể phân tích độ nhạy khoản thu'));
    return res.json();
  },

  async getNextStep(plan: any): Promise<NextStepResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/next-step`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Không thể tạo đề xuất bước tiếp theo'));
    return res.json();
  },

  async runNextStep(plan: any, candidateId: string): Promise<NextStepRunResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/next-step/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan, candidate_id: candidateId }),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Không thể chạy kịch bản đề xuất'));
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

  async getChatHistory(): Promise<ChatHistoryResponse> {
    const res = await apiFetch(`${API_BASE}/chat/history`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Không thể tải nhật ký chat');
      throw new Error(msg);
    }
    return res.json();
  },

  async clearChatHistory(): Promise<void> {
    const res = await apiFetch(`${API_BASE}/chat/history`, { method: 'DELETE' });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Không thể xóa nhật ký chat');
      throw new Error(msg);
    }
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

  async getBillingPlans(): Promise<BillingCatalog> {
    const res = await apiFetch(`${API_BASE}/billing/plans`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Không thể tải bảng gói dịch vụ');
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

  // 12. Theo dõi thực tế & Hồ sơ quyết định (WF-6)
  async createDecision(data: DecisionRecordCreate): Promise<DecisionRecord> {
    const res = await apiFetch(`${API_BASE}/decisions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi tạo hồ sơ quyết định');
      throw new Error(msg);
    }
    return res.json();
  },

  async listDecisions(limit: number = 20): Promise<DecisionRecord[]> {
    const res = await apiFetch(`${API_BASE}/decisions?limit=${limit}`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi lấy danh sách hồ sơ quyết định');
      throw new Error(msg);
    }
    return res.json();
  },

  async getDecision(decisionId: string): Promise<DecisionRecord> {
    const res = await apiFetch(`${API_BASE}/decisions/${encodeURIComponent(decisionId)}`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi lấy chi tiết hồ sơ quyết định');
      throw new Error(msg);
    }
    return res.json();
  },

  async addActualEvent(decisionId: string, data: ActualEventCreate): Promise<ActualEvent> {
    const res = await apiFetch(`${API_BASE}/decisions/${encodeURIComponent(decisionId)}/actuals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi ghi nhận sự kiện thực tế');
      throw new Error(msg);
    }
    return res.json();
  },

  async listActualEvents(decisionId: string): Promise<ActualEvent[]> {
    const res = await apiFetch(`${API_BASE}/decisions/${encodeURIComponent(decisionId)}/actuals`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi lấy danh sách sự kiện thực tế');
      throw new Error(msg);
    }
    return res.json();
  },

  async getVarianceSummary(decisionId: string): Promise<VarianceSummaryResponse> {
    const res = await apiFetch(`${API_BASE}/decisions/${encodeURIComponent(decisionId)}/variance`);
    if (!res.ok) {
      const msg = await getErrorMessage(res, 'Lỗi phân tích sai lệch thực tế');
      throw new Error(msg);
    }
    return res.json();
  },

  // 13. Radar Sinh tồn & Dòng tiền Startup (WF-7)
  async uploadSettlement(file: File, cnyRate = 0, defaultCurrency: 'VND' | 'CNY' = 'VND'): Promise<SettlementParseResponse> {
    const form = new FormData();
    form.append('file', file);
    form.append('cny_rate', String(cnyRate));
    form.append('default_currency', defaultCurrency);
    const res = await apiFetch(`${API_BASE}/settlement/upload`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi xử lý file đối soát'));
    return res.json();
  },

  async importSettlementToInflows(inflows: SettlementInflow[]): Promise<{ merged_count: number; total_inflows: number }> {
    const res = await apiFetch(`${API_BASE}/settlement/import-to-inflows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inflows }),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi nạp khoản thu vào dòng tiền'));
    return res.json();
  },

  async convertCurrency(req: CurrencyConvertRequest): Promise<CurrencyConvertResponse> {
    const res = await apiFetch(`${API_BASE}/currency/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi quy đổi ngoại tệ'));
    return res.json();
  },

  async computeRunway(req: RunwayComputeRequest): Promise<RunwayResult> {
    const res = await apiFetch(`${API_BASE}/runway/compute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi tính toán Runway sinh tồn'));
    return res.json();
  },

  async runShockMatrix(req: RunwayComputeRequest): Promise<ShockMatrixResponse> {
    const res = await apiFetch(`${API_BASE}/runway/shock-matrix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi chạy ma trận cú sốc'));
    return res.json();
  },

  async evaluateSurvivalLevers(req: RunwayComputeRequest): Promise<SurvivalLeversResponse> {
    const res = await apiFetch(`${API_BASE}/survival/levers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi đánh giá đòn bẩy sinh tồn'));
    return res.json();
  },

  async computeCcc(req: CccComputeRequest): Promise<CccMetrics> {
    const res = await apiFetch(`${API_BASE}/survival/ccc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi tính chu kỳ tiền mặt (CCC)'));
    return res.json();
  },

  async getReminders(): Promise<RemindersResponse> {
    const res = await apiFetch(`${API_BASE}/survival/reminders`);
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi lấy lịch nhắc hạn'));
    return res.json();
  },

  async computeTrueMargin(items: SkuMarginInput[] = []): Promise<TrueMarginResponse> {
    const res = await apiFetch(`${API_BASE}/survival/true-margin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(items),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi tính biên lợi nhuận thực tế'));
    return res.json();
  },

  // 14. Proactive CFO & Negotiation Roleplay (WF-8)
  async getCfoInsights(req: CfoInsightsRequest): Promise<CfoInsightsResponse> {
    const res = await apiFetch(`${API_BASE}/cfo/insights`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi lấy phân tích CFO'));
    return res.json();
  },

  async executeCopilotTool(toolName: string, args: Record<string, any> = {}): Promise<AgentToolResult> {
    const res = await apiFetch(`${API_BASE}/copilot/execute-tool`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool_name: toolName, arguments: args }),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi thực thi công cụ Copilot'));
    return res.json();
  },

  async getRoleplayPersonas(): Promise<RoleplayPersona[]> {
    const res = await apiFetch(`${API_BASE}/negotiation/roleplay/personas`);
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi lấy danh sách đối tác đàm phán'));
    return res.json();
  },

  async sendRoleplayTurn(req: RoleplayTurnRequest): Promise<RoleplayTurnResponse> {
    const res = await apiFetch(`${API_BASE}/negotiation/roleplay/turn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error(await getErrorMessage(res, 'Lỗi phản hồi đàm phán'));
    return res.json();
  },
};
