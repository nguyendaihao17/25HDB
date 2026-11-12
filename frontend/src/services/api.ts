import {
  User,
  Workspace,
  DocumentSource,
  Message,
  ProviderStatus,
  McpStatus,
  ExtractedQuote,
  MorphosResult,
  ChartPayload,
} from '../types';

const API_BASE = '/api/v1';

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('vietbiz_token');
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export const api = {
  // Auth
  async login(email: string, password: string): Promise<{ access_token: string; user: User }> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Đăng nhập thất bại');
    const data = await res.json();
    const token = data.token || data.access_token;
    localStorage.setItem('vietbiz_token', token);
    return { access_token: token, user: data.user };
  },

  async register(email: string, password: string, full_name: string): Promise<User> {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, full_name }),
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Đăng ký thất bại');
    return res.json();
  },

  // Workspaces
  async getWorkspaces(): Promise<Workspace[]> {
    const res = await fetch(`${API_BASE}/workspaces`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  async createWorkspace(name: string, description?: string): Promise<Workspace> {
    const res = await fetch(`${API_BASE}/workspaces`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ name, description }),
    });
    if (!res.ok) throw new Error('Không thể tạo workspace');
    return res.json();
  },

  // Document Sources & Upload
  async getSources(workspaceId: string): Promise<DocumentSource[]> {
    const res = await fetch(`${API_BASE}/workspaces/${workspaceId}/sources`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  async uploadSource(workspaceId: string, file: File): Promise<DocumentSource> {
    const formData = new FormData();
    formData.append('file', file);
    const token = localStorage.getItem('vietbiz_token');
    const headers: HeadersInit = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/workspaces/${workspaceId}/sources/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Lỗi tải tài liệu');
    }
    return res.json();
  },

  // Copilot Chat & RAG
  async sendMessage(workspaceId: string, conversationId: string | null, message: string): Promise<Message> {
    const res = await fetch(`${API_BASE}/workspaces/${workspaceId}/chat`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        conversation_id: conversationId,
        message,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Lỗi gửi tin nhắn');
    }
    return res.json();
  },

  // Quote Extraction & Review
  async extractQuote(text: string): Promise<ExtractedQuote> {
    const res = await fetch(`${API_BASE}/quotes/extract`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ raw_text: text }),
    });
    if (!res.ok) throw new Error('Lỗi trích xuất báo giá');
    return res.json();
  },

  // MORPHOS Financial Simulation
  async evaluateMorphos(payload: {
    unit_price_vnd: number;
    order_quantity: number;
    selling_price_vnd: number;
    lead_time_days: number;
    daily_demand: number;
    payment_terms: string;
    operating_cash_vnd: number;
    quote_confirmed: boolean;
  }): Promise<MorphosResult> {
    const res = await fetch(`${API_BASE}/morphos/evaluate`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Lỗi mô phỏng tài chính');
    return res.json();
  },

  // System & Provider Status
  async getProviderStatus(): Promise<ProviderStatus> {
    const res = await fetch(`${API_BASE}/provider/status`, {
      headers: getAuthHeaders(),
    });
    return res.json();
  },

  async verifyProvider(): Promise<{ success: boolean; message: string; latency_ms?: number }> {
    const res = await fetch(`${API_BASE}/provider/verify`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    return res.json();
  },

  async getMcpStatus(): Promise<McpStatus> {
    const res = await fetch(`${API_BASE}/mcp/status`, {
      headers: getAuthHeaders(),
    });
    return res.json();
  },

  // Charts
  async getEcommerceGrowthChart(): Promise<ChartPayload> {
    const res = await fetch(`${API_BASE}/analytics/charts/ecommerce-growth`);
    return res.json();
  },
};
