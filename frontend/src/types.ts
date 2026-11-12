export interface User {
  id: string;
  email: string;
  full_name: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  created_at: string;
}

export interface DocumentSource {
  id: string;
  name: string;
  file_type: string;
  version_id: string;
  status: 'pending' | 'indexing' | 'completed' | 'error';
  char_count: number;
  page_count: number;
  ocr_disclaimer?: string;
  created_at: string;
}

export interface Citation {
  source_id: string;
  title: string;
  url_or_path: string;
  page_number?: number;
  snippet: string;
  access_date?: string;
}

export interface ChartDataPoint {
  label: string;
  [key: string]: any;
}

export interface ChartPayload {
  chart_type: 'bar' | 'line' | 'pie';
  title: string;
  description?: string;
  data: ChartDataPoint[];
  source_citation: string;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  data_status?: 'verified' | 'unverified' | 'simulation_only' | 'no_evidence';
  citations?: Citation[];
  chart?: ChartPayload;
  created_at: string;
}

export interface ProviderStatus {
  provider: string;
  configured: boolean;
  status: 'unconfigured' | 'configured' | 'verified' | 'rate_limited' | 'auth_error' | 'service_error' | 'misconfigured';
  message: string;
  active_model: string;
  embedding_model: string;
  masked_key?: string;
}

export interface McpStatus {
  mcp_connected: boolean;
  server_name: string;
  status: string;
  tools: Array<{
    name: string;
    description: string;
  }>;
}

export interface QuoteField {
  value: any;
  confirmed: boolean;
  source_snippet: string;
}

export interface ExtractedQuote {
  supplier_name: string;
  sku: string;
  unit_price_vnd: QuoteField;
  moq: QuoteField;
  lead_time_days: QuoteField;
  payment_terms: QuoteField;
  validity_period_days: QuoteField;
  valid_until_date?: QuoteField;
  overall_confirmed: boolean;
}

export interface MorphosResult {
  status: 'CONDITIONAL' | 'REJECTED' | 'DATA_INCOMPLETE';
  runway_days: number;
  min_cash_required: number;
  cash_deficit: number;
  expected_profit: number;
  gross_margin_pct: number;
  total_cogs: number;
  explanation: string;
  conditions: string[];
  cashflow_timeline: Array<{
    day: number;
    description: string;
    cash_inflow: number;
    cash_outflow: number;
    net_change: number;
    closing_balance: number;
  }>;
}
