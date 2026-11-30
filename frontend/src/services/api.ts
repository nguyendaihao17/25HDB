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
  MultiEngineBenchmarkSuiteResponse,
  MorphosBenchmarkCase,
  CounterfactualResult,
  InflowSensitivityResponse,
  NextStepResponse,
  NextStepRunResponse,
  NegotiationMessagesResponse,
  StressMatrixResponse,
  OrderOptionsResponse,
  BillingCatalog,
  EnterpriseLeadPayload,
  EnterpriseLeadResponse,
  WorkspaceBillingUsage,
  BusinessContextInput,
  BusinessContextResponse,
  ConfirmedQuoteItem,
  SupplierComparisonResponse,
  SourcingOptimizationInput,
  SourcingOptimizationResponse,
  ChatMessage,
  ChatRequest,
  ChatResponse,
  ExtractionTelemetryRequest,
  ChatHistoryResponse,
  ChatConversation,
  ChatConversationsResponse,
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

export class ApiError extends Error {
  readonly status: number;
  readonly isAuthError: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isAuthError = status === 401;
  }
}

export function isAuthRequiredError(error: unknown): boolean {
  return error instanceof ApiError && error.isAuthError;
}

interface ApiFetchOptions extends RequestInit {
  publicEndpoint?: boolean;
  promptAuthOn401?: boolean;
}

async function apiFetch(url: string, options: ApiFetchOptions = {}) {
  const { publicEndpoint = false, promptAuthOn401 = false, ...init } = options;
  const headers = new Headers(init.headers);
  if (supabase && !publicEndpoint) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.access_token) {
        headers.set('Authorization', `Bearer ${data.session.access_token}`);
        const workspaceId = getActiveWorkspaceId();
        if (workspaceId) headers.set('X-Workspace-ID', workspaceId);
      }
    } catch {
      // Allow public/optional-auth requests to proceed cleanly if local session check fails
    }
  }
  const res = await fetch(url, { ...init, headers, cache: 'no-store' });
  if (res.status === 401 && promptAuthOn401) {
    window.dispatchEvent(new Event('vietbiz:auth-required'));
  }
  return res;
}

const HEALTH_CACHE_TTL_MS = 15_000;
const healthCache = new Map<boolean, { data: SystemHealth; timestamp: number }>();
const inFlightHealth = new Map<boolean, Promise<SystemHealth>>();

async function getErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    try {
      const data = JSON.parse(text);
      if (typeof data.detail === 'string') return data.detail;
      if (typeof data.message === 'string') return data.message;
      if (Array.isArray(data.detail)) {
        const fieldLabels: Record<string, string> = {
          amount_foreign: 'Số tiền ngoại tệ',
          rate_vnd_per_unit: 'Tỷ giá quy đổi',
          transfer_fee_vnd: 'Phí chuyển tiền',
          planned_day: 'Ngày dự kiến',
          actual_day: 'Ngày thực tế',
          planned_amount_vnd: 'Số tiền dự kiến',
          actual_amount_vnd: 'Số tiền thực tế',
          order_date_day: 'Mốc ngày đặt hàng',
        };
        const validationMessages = data.detail.slice(0, 5).map((error: {
          loc?: unknown[];
          type?: unknown;
          msg?: unknown;
        }) => {
          const path = Array.isArray(error.loc) ? error.loc : [];
          const field = [...path].reverse().find((part) => typeof part === 'string') as string | undefined;
          const label = field ? fieldLabels[field] : undefined;
          const type = typeof error.type === 'string' ? error.type : '';
          const msg = typeof error.msg === 'string' ? error.msg : 'Dữ liệu không hợp lệ.';

          if (label && type === 'greater_than') return `${label} phải lớn hơn 0.`;
          if (label && type === 'greater_than_equal') return `${label} không được nhỏ hơn 0.`;
          return label ? `${label}: ${msg}` : msg;
        });
        return validationMessages.join('\n') || fallback;
      }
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

async function throwApiError(res: Response, fallback: string): Promise<never> {
  const msg = await getErrorMessage(res, fallback);
  throw new ApiError(msg, res.status);
}

export const api = {
  // 1. AI Health Check (deduplicated & short-TTL cached to avoid StrictMode/mount probe spam)
  async getAiHealth(verify: boolean = false, options?: { bypassCache?: boolean }): Promise<SystemHealth> {
    const bypassCache = options?.bypassCache ?? false;
    if (!bypassCache) {
      const cached = healthCache.get(verify);
      if (cached && Date.now() - cached.timestamp < HEALTH_CACHE_TTL_MS) {
        return cached.data;
      }
      const pending = inFlightHealth.get(verify);
      if (pending) return pending;
    }

    const probe = (async () => {
      const res = await apiFetch(`${API_BASE}/ai/health?verify=${verify}`);
      if (!res.ok) {
        await throwApiError(res, 'Không thể kiểm tra sức khỏe AI');
      }
      const data: SystemHealth = await res.json();
      healthCache.set(verify, { data, timestamp: Date.now() });
      return data;
    })();

    inFlightHealth.set(verify, probe);
    try {
      return await probe;
    } finally {
      if (inFlightHealth.get(verify) === probe) {
        inFlightHealth.delete(verify);
      }
    }
  },

  // 2. MCP Status
  async getMcpStatus(): Promise<McpStatus> {
    const res = await apiFetch(`${API_BASE}/mcp/status`);
    if (!res.ok) {
      await throwApiError(res, 'Không thể kiểm tra máy chủ MCP');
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
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi tải tệp lên');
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
      await throwApiError(res, 'Lỗi truy vấn RAG');
    }
    return res.json();
  },

  async getMarketAiBrief(query: string = 'Phân tích toàn cảnh thị trường và ngách cơ hội sàn TMĐT'): Promise<import('../types').MarketAiBriefResponse> {
    const res = await apiFetch(`${API_BASE}/market/ai-brief`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, top_k: 5 }),
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể tạo báo cáo AI thị trường');
    }
    return res.json();
  },

  async getKnowledgePackStatus(): Promise<import('../types').KnowledgePackStatus> {
    const res = await apiFetch(`${API_BASE}/rag/knowledge-pack/status`);
    if (!res.ok) {
      await throwApiError(res, 'Không thể kiểm tra trạng thái bộ tri thức chuẩn');
    }
    return res.json();
  },

  async seedKnowledgePack(refreshEmbeddings: boolean = false): Promise<import('../types').KnowledgePackSeedResponse> {
    const res = await apiFetch(
      `${API_BASE}/rag/knowledge-pack/seed?refresh_embeddings=${refreshEmbeddings ? 'true' : 'false'}`,
      { method: 'POST', promptAuthOn401: true },
    );
    if (!res.ok) {
      await throwApiError(res, 'Không thể nạp bộ tri thức TMĐT chuẩn');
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
      await throwApiError(res, 'Lỗi trích xuất báo giá');
    }
    return res.json();
  },

  async extractQuoteImage(fileOrFiles: File | File[], workspaceId?: string): Promise<QuoteExtractionResponse> {
    const files = Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles];
    if (files.length > 1 || files.some(f => f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf')) {
      return this.extractQuoteFromMedia(files, workspaceId);
    }
    const formData = new FormData();
    if (files[0]) formData.append('file', files[0]);
    if (workspaceId !== undefined) formData.append('workspace_id', workspaceId);

    const res = await apiFetch(`${API_BASE}/quotes/extract-image`, {
      method: 'POST',
      body: formData,
    });
    if (res.status === 503) {
      throw new ApiError('Cố vấn VietBiz hiện chưa thể đọc ảnh. Bạn có thể dán văn bản báo giá để tiếp tục.', 503);
    }
    if (!res.ok) {
      await throwApiError(res, 'Lỗi trích xuất báo giá từ ảnh');
    }
    return res.json();
  },

  async extractQuoteFromMedia(files: File[], workspaceId?: string): Promise<QuoteExtractionResponse> {
    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));
    if (files[0]) formData.append('file', files[0]);
    if (workspaceId !== undefined) formData.append('workspace_id', workspaceId);

    const mediaRes = await apiFetch(`${API_BASE}/quotes/extract-media`, {
      method: 'POST',
      body: formData,
    });
    if (mediaRes.status === 404 || mediaRes.status === 405) {
      // Fallback gracefully to /quotes/extract-image when /extract-media is unavailable
      const imgData = new FormData();
      if (files[0]) imgData.append('file', files[0]);
      if (workspaceId !== undefined) imgData.append('workspace_id', workspaceId);
      const fallbackRes = await apiFetch(`${API_BASE}/quotes/extract-image`, {
        method: 'POST',
        body: imgData,
      });
      if (fallbackRes.status === 503) {
        throw new ApiError('Cố vấn VietBiz hiện chưa thể đọc tệp đa phương thức. Bạn có thể dán văn bản báo giá để tiếp tục.', 503);
      }
      if (!fallbackRes.ok) {
        await throwApiError(fallbackRes, 'Lỗi trích xuất báo giá từ tệp đính kèm');
      }
      return fallbackRes.json();
    }
    if (mediaRes.status === 503) {
      throw new ApiError('Cố vấn VietBiz hiện chưa thể đọc ảnh/PDF. Bạn có thể dán văn bản báo giá để tiếp tục.', 503);
    }
    if (!mediaRes.ok) {
      await throwApiError(mediaRes, 'Lỗi trích xuất báo giá từ ảnh / PDF');
    }
    return mediaRes.json();
  },

  async submitExtractionTelemetry(
    payload: ExtractionTelemetryRequest,
    workspaceId?: string,
  ): Promise<{ status: string; telemetry_id?: string }> {
    const targetWorkspace = (workspaceId || getActiveWorkspaceId() || 'default').trim() || 'default';
    const res = await apiFetch(`${API_BASE}/ws/${encodeURIComponent(targetWorkspace)}/telemetry/extraction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quote_id: payload.quote_id,
        model_id: payload.model_id ?? 'gemini-3.5-flash-lite',
        ai_suggested_json: payload.ai_suggested_json,
        user_confirmed_json: payload.user_confirmed_json,
        edited_fields_count: payload.edited_fields_count,
        time_to_confirm_ms: payload.time_to_confirm_ms,
      }),
      promptAuthOn401: false,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể gửi telemetry bóc tách');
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
      await throwApiError(res, 'Lỗi kiểm tra chéo báo giá');
    }
    return res.json();
  },

  async aiAuditQuote(payload: {
    raw_text?: string;
    sku?: string;
    product_name?: string;
    quantity: number;
    moq: number;
    base_unit_price_vnd: number;
    shipping_fee_vnd?: number;
    tax_vnd?: number;
    other_cost_vnd?: number;
    spot_total_price_vnd?: number;
    quote_valid_until_day?: number;
    supplier_name?: string;
    payment_schedule: Array<{ day: number; amount_vnd: number; label?: string }>;
  }): Promise<import('../types').QuoteDeepAuditResponse> {
    const res = await apiFetch(`${API_BASE}/quotes/ai-audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi kiểm toán sâu báo giá AI');
    }
    return res.json();
  },

  async confirmQuote(quoteData: any): Promise<any> {
    const res = await apiFetch(`${API_BASE}/quotes/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(quoteData),
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi xác nhận snapshot báo giá');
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
      await throwApiError(res, 'Không thể tải trí tuệ thị trường');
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
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể nhập dữ liệu thị trường.');
    }
    return res.json();
  },

  async importSampleMarketObservations(): Promise<MarketObservationImportResult> {
    const res = await apiFetch(`${API_BASE}/market/observations/sample`, {
      method: 'POST',
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể nạp dữ liệu mẫu thị trường.');
    }
    return res.json();
  },

  async clearSampleMarketObservations(): Promise<{ deleted_count: number; workspace_id: string }> {
    const res = await apiFetch(`${API_BASE}/market/observations/sample`, {
      method: 'DELETE',
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể xóa dữ liệu mẫu thị trường.');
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
      await throwApiError(res, 'Không thể tải phân tích số liệu thị trường.');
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
      await throwApiError(res, 'Lỗi chấm điểm ngách');
    }
    return res.json();
  },

  async suggestNicheCandidate(query: string = "Hộp bao bì carton đóng gói TMĐT"): Promise<NicheSuggestionResponse> {
    const res = await apiFetch(`${API_BASE}/niche/suggest-candidate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi gợi ý ngách từ Data Hub');
    }
    return res.json();
  },

  // 6. MORPHOS & Bộ kiểm chứng đa động cơ
  async getBenchmarks(run = false): Promise<MorphosBenchmarkCase[]> {
    const res = await apiFetch(`${API_BASE}/morphos/benchmarks?run=${run}`, { publicEndpoint: true });
    if (!res.ok) await throwApiError(res, 'Không thể tải bộ đối chứng');
    return res.json();
  },

  async getBenchmarkSuite(run = false): Promise<MultiEngineBenchmarkSuiteResponse> {
    const res = await apiFetch(`${API_BASE}/benchmarks/suite?run=${run}`, { publicEndpoint: true });
    if (!res.ok) await throwApiError(res, 'Không thể tải bộ kiểm chứng đa động cơ');
    return res.json();
  },

  async evaluateMorphos(plan: any): Promise<MorphosEvaluationResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi chạy mô phỏng MORPHOS');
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
      await throwApiError(res, 'Lỗi tính đòn bẩy phản thực');
    }
    return res.json();
  },

  async getInflowSensitivity(plan: any): Promise<InflowSensitivityResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/inflow-sensitivity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) await throwApiError(res, 'Không thể phân tích độ nhạy khoản thu');
    return res.json();
  },

  async getNextStep(plan: any): Promise<NextStepResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/next-step`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) await throwApiError(res, 'Không thể tạo đề xuất bước tiếp theo');
    return res.json();
  },

  async runNextStep(plan: any, candidateId: string): Promise<NextStepRunResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/next-step/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan, candidate_id: candidateId }),
    });
    if (!res.ok) await throwApiError(res, 'Không thể chạy kịch bản đề xuất');
    return res.json();
  },

  async getNegotiationMessages(plan: any): Promise<NegotiationMessagesResponse> {
    const res = await apiFetch(`${API_BASE}/morphos/negotiation-messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi sinh tin nhắn đàm phán');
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
      await throwApiError(res, 'Lỗi tính toán ma trận ứng suất');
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
      await throwApiError(res, 'Lỗi tính toán và xếp hạng phương án nhập hàng');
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
      await throwApiError(res, 'Lỗi cấu hình dịch vụ AI');
    }
    return res.json();
  },

  async sendChatMessage(
    messages: ChatMessage[],
    context?: Record<string, unknown>,
    conversationId?: string,
    options?: { signal?: AbortSignal; promptAuthOn401?: boolean; modelTier?: string },
  ): Promise<ChatResponse> {
    const payload: ChatRequest = {
      messages,
      context,
      conversation_id: conversationId,
      ...(options?.modelTier ? { model_tier: options.modelTier } : {}),
    };
    const res = await apiFetch(`${API_BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: options?.signal,
      promptAuthOn401: options?.promptAuthOn401 ?? true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi gửi tin nhắn AI Chatbox');
    }
    return res.json();
  },

  async getChatHistory(conversationId = 'legacy', options?: { signal?: AbortSignal }): Promise<ChatHistoryResponse> {
    const res = await apiFetch(`${API_BASE}/chat/history?conversation_id=${encodeURIComponent(conversationId)}`, {
      signal: options?.signal,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể tải nhật ký chat');
    }
    return res.json();
  },

  async getChatConversations(options?: { signal?: AbortSignal }): Promise<ChatConversationsResponse> {
    const res = await apiFetch(`${API_BASE}/chat/conversations`, {
      signal: options?.signal,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể tải danh sách cuộc trò chuyện');
    }
    return res.json();
  },

  async createChatConversation(
    conversationId: string,
    options?: { signal?: AbortSignal; promptAuthOn401?: boolean },
  ): Promise<ChatConversation> {
    const res = await apiFetch(`${API_BASE}/chat/conversations?conversation_id=${encodeURIComponent(conversationId)}`, {
      method: 'POST',
      signal: options?.signal,
      promptAuthOn401: options?.promptAuthOn401 ?? false,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể tạo cuộc trò chuyện mới');
    }
    return res.json();
  },

  async deleteChatConversation(conversationId: string): Promise<void> {
    const res = await apiFetch(`${API_BASE}/chat/conversations?conversation_id=${encodeURIComponent(conversationId)}`, {
      method: 'DELETE',
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể xóa cuộc trò chuyện');
    }
  },

  async clearChatHistory(): Promise<void> {
    const res = await apiFetch(`${API_BASE}/chat/history`, { method: 'DELETE', promptAuthOn401: true });
    if (!res.ok) {
      await throwApiError(res, 'Không thể xóa nhật ký chat');
    }
  },

  // 8. Bối cảnh Doanh Nghiệp (Business Context)
  async getBusinessContext(): Promise<BusinessContextResponse | null> {
    const res = await apiFetch(`${API_BASE}/business-context`);
    if (!res.ok) {
      await throwApiError(res, 'Lỗi lấy bối cảnh doanh nghiệp');
    }
    return res.json();
  },

  async getBillingPlans(): Promise<BillingCatalog> {
    const res = await apiFetch(`${API_BASE}/billing/plans`, { publicEndpoint: true });
    if (!res.ok) {
      await throwApiError(res, 'Không thể tải bảng gói dịch vụ');
    }
    return res.json();
  },

  async getBillingUsage(): Promise<WorkspaceBillingUsage> {
    const res = await apiFetch(`${API_BASE}/billing/usage`);
    if (!res.ok) {
      await throwApiError(res, 'Không thể tải hạn mức AI Credits');
    }
    return res.json();
  },

  async selectBillingPlan(
    planId: 'free' | 'pro_monthly' | 'pro_quarterly' | 'enterprise',
  ): Promise<WorkspaceBillingUsage> {
    const res = await apiFetch(`${API_BASE}/billing/select-plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan_id: planId }),
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể chuyển đổi gói dịch vụ');
    }
    return res.json();
  },

  async topupBillingCredits(packId: 'PACK_200' | 'PACK_500'): Promise<WorkspaceBillingUsage> {
    const res = await apiFetch(`${API_BASE}/billing/topup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pack_id: packId }),
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể nạp thêm AI Credits');
    }
    return res.json();
  },

  async submitEnterpriseLead(payload: EnterpriseLeadPayload): Promise<EnterpriseLeadResponse> {
    const res = await apiFetch(`${API_BASE}/billing/enterprise-lead`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Không thể gửi yêu cầu tư vấn Enterprise');
    }
    return res.json();
  },

  async saveBusinessContext(
    input: BusinessContextInput,
    options?: { promptAuthOn401?: boolean },
  ): Promise<BusinessContextResponse> {
    const res = await apiFetch(`${API_BASE}/business-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      promptAuthOn401: options?.promptAuthOn401 ?? true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi lưu bối cảnh doanh nghiệp');
    }
    return res.json();
  },

  // 9. So Sánh Nhà Cung Cấp & Báo Giá Đã Xác Nhận
  async listConfirmedQuotes(): Promise<ConfirmedQuoteItem[]> {
    const res = await apiFetch(`${API_BASE}/quotes/confirmed`);
    if (!res.ok) {
      await throwApiError(res, 'Lỗi lấy danh sách báo giá đã xác nhận');
    }
    return res.json();
  },

  async listSampleQuotes(): Promise<ConfirmedQuoteItem[]> {
    const res = await apiFetch(`${API_BASE}/quotes/sample`);
    if (!res.ok) {
      await throwApiError(res, 'Lỗi lấy danh sách báo giá mẫu');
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
      await throwApiError(res, 'Lỗi so sánh nhà cung cấp');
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
      await throwApiError(res, 'Lỗi tính toán hiệu quả kinh doanh');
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
      await throwApiError(res, 'Lỗi chấm điểm ngách thị trường');
    }
    return res.json();
  },

  // 12. Theo dõi thực tế & Hồ sơ quyết định (WF-6)
  async createDecision(data: DecisionRecordCreate): Promise<DecisionRecord> {
    const res = await apiFetch(`${API_BASE}/decisions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi tạo hồ sơ quyết định');
    }
    return res.json();
  },

  async listDecisions(limit: number = 20): Promise<DecisionRecord[]> {
    const res = await apiFetch(`${API_BASE}/decisions?limit=${limit}`);
    if (!res.ok) {
      await throwApiError(res, 'Lỗi lấy danh sách hồ sơ quyết định');
    }
    return res.json();
  },

  async getDecision(decisionId: string): Promise<DecisionRecord> {
    const res = await apiFetch(`${API_BASE}/decisions/${encodeURIComponent(decisionId)}`);
    if (!res.ok) {
      await throwApiError(res, 'Lỗi lấy chi tiết hồ sơ quyết định');
    }
    return res.json();
  },

  async addActualEvent(decisionId: string, data: ActualEventCreate): Promise<ActualEvent> {
    const res = await apiFetch(`${API_BASE}/decisions/${encodeURIComponent(decisionId)}/actuals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi ghi nhận sự kiện thực tế');
    }
    return res.json();
  },

  async listActualEvents(decisionId: string): Promise<ActualEvent[]> {
    const res = await apiFetch(`${API_BASE}/decisions/${encodeURIComponent(decisionId)}/actuals`);
    if (!res.ok) {
      await throwApiError(res, 'Lỗi lấy danh sách sự kiện thực tế');
    }
    return res.json();
  },

  async getVarianceSummary(decisionId: string): Promise<VarianceSummaryResponse> {
    const res = await apiFetch(`${API_BASE}/decisions/${encodeURIComponent(decisionId)}/variance`);
    if (!res.ok) {
      await throwApiError(res, 'Lỗi phân tích sai lệch thực tế');
    }
    return res.json();
  },

  async deleteActualEvent(decisionId: string, eventId: string): Promise<{ deleted: boolean }> {
    const res = await apiFetch(
      `${API_BASE}/decisions/${encodeURIComponent(decisionId)}/actuals/${encodeURIComponent(eventId)}`,
      {
        method: 'DELETE',
        promptAuthOn401: true,
      },
    );
    if (!res.ok) {
      await throwApiError(res, 'Lỗi xóa sự kiện thực tế');
    }
    return res.json();
  },

  async deleteDecision(decisionId: string): Promise<{ deleted: boolean }> {
    const res = await apiFetch(`${API_BASE}/decisions/${encodeURIComponent(decisionId)}`, {
      method: 'DELETE',
      promptAuthOn401: true,
    });
    if (!res.ok) {
      await throwApiError(res, 'Lỗi xóa hồ sơ quyết định');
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
      promptAuthOn401: true,
    });
    if (!res.ok) await throwApiError(res, 'Lỗi xử lý file đối soát');
    return res.json();
  },

  async importSettlementToInflows(inflows: SettlementInflow[]): Promise<{ merged_count: number; total_inflows: number }> {
    const res = await apiFetch(`${API_BASE}/settlement/import-to-inflows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inflows }),
      promptAuthOn401: true,
    });
    if (!res.ok) await throwApiError(res, 'Lỗi nạp khoản thu vào dòng tiền');
    return res.json();
  },

  async convertCurrency(req: CurrencyConvertRequest): Promise<CurrencyConvertResponse> {
    const res = await apiFetch(`${API_BASE}/currency/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi quy đổi ngoại tệ');
    return res.json();
  },

  async computeRunway(req: RunwayComputeRequest): Promise<RunwayResult> {
    const res = await apiFetch(`${API_BASE}/runway/compute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi tính toán Runway sinh tồn');
    return res.json();
  },

  async runShockMatrix(req: RunwayComputeRequest): Promise<ShockMatrixResponse> {
    const res = await apiFetch(`${API_BASE}/runway/shock-matrix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi chạy ma trận cú sốc');
    return res.json();
  },

  async evaluateSurvivalLevers(req: RunwayComputeRequest): Promise<SurvivalLeversResponse> {
    const res = await apiFetch(`${API_BASE}/survival/levers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi đánh giá đòn bẩy sinh tồn');
    return res.json();
  },

  async applySurvivalLever(req: RunwayComputeRequest, leverId: string): Promise<RunwayResult> {
    const res = await apiFetch(`${API_BASE}/survival/apply-lever?lever_id=${encodeURIComponent(leverId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi áp dụng đòn bẩy sinh tồn');
    return res.json();
  },

  async getSurvivalAiBrief(req: RunwayComputeRequest): Promise<import('../types').SurvivalAiBriefResponse> {
    const res = await apiFetch(`${API_BASE}/survival/ai-brief`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi phân tích AI Radar Sinh tồn');
    return res.json();
  },

  async computeCcc(req: CccComputeRequest): Promise<CccMetrics> {
    const res = await apiFetch(`${API_BASE}/survival/ccc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi tính chu kỳ tiền mặt (CCC)');
    return res.json();
  },

  async getReminders(): Promise<RemindersResponse> {
    const res = await apiFetch(`${API_BASE}/survival/reminders`);
    if (!res.ok) await throwApiError(res, 'Lỗi lấy lịch nhắc hạn');
    return res.json();
  },

  async computeTrueMargin(items: SkuMarginInput[] = []): Promise<TrueMarginResponse> {
    const res = await apiFetch(`${API_BASE}/survival/true-margin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(items),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi tính biên lợi nhuận thực tế');
    return res.json();
  },

  // 14. Proactive CFO & Negotiation Roleplay (WF-8)
  async getCfoInsights(req: CfoInsightsRequest): Promise<CfoInsightsResponse> {
    const res = await apiFetch(`${API_BASE}/cfo/insights`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi lấy phân tích CFO');
    return res.json();
  },

  async executeCopilotTool(toolName: string, args: Record<string, any> = {}): Promise<AgentToolResult> {
    const res = await apiFetch(`${API_BASE}/copilot/execute-tool`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool_name: toolName, arguments: args }),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi thực thi công cụ Copilot');
    return res.json();
  },

  async getRoleplayPersonas(): Promise<RoleplayPersona[]> {
    const res = await apiFetch(`${API_BASE}/negotiation/roleplay/personas`);
    if (!res.ok) await throwApiError(res, 'Lỗi lấy danh sách đối tác đàm phán');
    return res.json();
  },

  async sendRoleplayTurn(req: RoleplayTurnRequest): Promise<RoleplayTurnResponse> {
    const res = await apiFetch(`${API_BASE}/negotiation/roleplay/turn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) await throwApiError(res, 'Lỗi phản hồi đàm phán');
    return res.json();
  },

  async getTrackingCalibration(): Promise<import('../types').TrackingCalibrationResponse> {
    const res = await apiFetch(`${API_BASE}/tracking/calibration`);
    if (!res.ok) await throwApiError(res, 'Lỗi tải dữ liệu tự học từ Bước 4');
    return res.json();
  },
};
