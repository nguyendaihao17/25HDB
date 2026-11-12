export type HealthState = 
  | 'UNCONFIGURED' 
  | 'KEY_CONFIGURED_UNVERIFIED' 
  | 'CONNECTION_VERIFIED' 
  | 'CONNECTION_ERROR';

export interface SystemHealth {
  state: HealthState;
  ready?: boolean;
  model_id: string;
  embedding_model_id?: string;
  display_name?: string;
  message_vi?: string;
  message?: string;
  key_masked?: string;
  error_detail?: string;
}

export interface McpStatus {
  status: string;
  server_name: string;
  allowlisted_tools: string[];
  transport: string;
  message: string;
}

export interface Citation {
  source_id: string;
  title: string;
  url: string;
  access_date: string;
  snippet: string;
  claim_supported: string;
  data_label?: string;
  provenance?: string;
}

export interface RAGChunkMatch {
  chunk_id: string;
  document_id: string;
  filename: string;
  page_number: number;
  content: string;
  bm25_rank?: number;
  vector_rank?: number;
  rrf_score: number;
  data_label?: string;
  provenance?: string;
}

export interface RAGQueryResponse {
  query: string;
  workspace_id: string;
  chunks: RAGChunkMatch[];
  synthesis: string;
  data_status: string;
  citations: Citation[];
  model_id: string;
}

export interface ExtractedField {
  field_name: string;
  value: any;
  source_snippet: string;
  confirmed: boolean;
  required: boolean;
  confidence_score?: number;
}

export interface QuoteCrossCheckResult {
  is_consistent: boolean;
  expected_total_vnd?: number;
  actual_scheduled_sum_vnd?: number;
  discrepancy_vnd?: number;
  detail: string;
}

export interface ClauseRisk {
  code: string;
  severity: "info" | "warning" | "high";
  message: string;
  evidence: string;
  source: "rule" | "ai";
}

export interface QuoteExtractionResponse {
  document_name: string;
  security_warnings: string[];
  fields: Record<string, ExtractedField>;
  missing_required_fields: string[];
  cross_check?: QuoteCrossCheckResult;
  clause_risks?: ClauseRisk[];
  disclaimer: string;
}

export interface NicheCandidateInput {
  sku: string;
  name: string;
  category: string;
  region: string;
  moq?: number;
  unit_price_vnd?: number;
  working_capital_vnd?: number;
  industry_growth_positive?: boolean;
  search_trend_non_declining?: boolean;
  competitor_count?: number;
  competitor_threshold_defined: boolean;
  has_supply_source?: boolean;
  has_sales_channel?: boolean;
  evidence_sources?: string[];
}

export interface NicheScoreResponse {
  sku: string;
  name: string;
  category: string;
  region: string;
  scores: Record<string, number | null>;
  explanations: Record<string, string>;
  capital_tie_up_ratio?: number;
  all_four_criteria_complete: boolean;
  total_score_out_of_12?: number;
  weighted_score?: number;
  missing_fields: string[];
  evidence_sources: string[];
  transfer_payload_to_morphos: Record<string, string>;
}

export interface PaymentScheduleItem {
  day: number;
  amount_vnd: number;
  label: string;
}

export interface ExpectedInflowItem {
  day: number;
  amount_vnd: number;
  label: string;
  is_uncertain?: boolean;
}

export interface CashflowDaySnapshot {
  day: number;
  opening_balance_vnd: number;
  total_outflow_vnd: number;
  total_inflow_vnd: number;
  closing_balance_vnd: number;
  outflow_details: string[];
  inflow_details: string[];
  is_negative: boolean;
}

export interface NegativeMilestone {
  day: number;
  negative_balance_vnd: number;
  shortfall_vnd: number;
  cause: string;
}

export interface ImplicitCapitalAnalysis {
  trade_credit_implied_annual_rate_pct: number;
  bank_annual_rate_pct: number;
  deferred_is_more_expensive_than_bank: boolean;
  summary: string;
}

export interface MorphosEvaluationResponse {
  status: 'DATA_INCOMPLETE' | 'REJECTED' | 'CONDITIONAL';
  sku: string;
  product_name: string;
  missing_fields: string[];
  violations: string[];
  conditional_notes: string[];
  merchandise_subtotal_vnd?: number;
  total_scheduled_payment_vnd?: number;
  cashflow_timeline: CashflowDaySnapshot[];
  negative_milestones: NegativeMilestone[];
  implicit_capital_analysis?: ImplicitCapitalAnalysis;
  disclaimer: string;
}

export interface CounterfactualAdjustment {
  option_id: string; // ADJ-01, ADJ-02, ADJ-03, ADJ-04
  lever: string;
  description_vi: string;
  required_reduction_vnd?: number;
  recommended_payment_day?: number;
  min_required_inflow_vnd?: number;
  min_required_inflow_pct?: number;
  max_affordable_qty?: number;
  current_moq?: number;
  max_fair_installment_total_vnd?: number;
  net_saving_with_short_term_loan_vnd?: number;
}

export interface CounterfactualResult {
  solver_status?: string;
  adjustments_count?: number;
  recommended_adjustments?: CounterfactualAdjustment[];
  max_day0_payment_vnd?: number;
  earliest_safe_batch2_day?: number;
  min_required_inflow_vnd?: number;
  max_affordable_qty?: number;
  notes: string[];
}

export interface NegotiationTacticVerification {
  status_after: string;
  min_balance_after_vnd: number;
}

export interface NegotiationStrategyItem {
  strategy_id: string;
  title: string;
  target_metric: string;
  message_body: string;
  params: Record<string, any>;
  verification: NegotiationTacticVerification;
  feasible: boolean;
  infeasible_reason?: string;
}

export interface NegotiationMessagesResponse {
  sku: string;
  product_name: string;
  strategies: NegotiationStrategyItem[];
}

export interface StressGridCell {
  realization_pct: number;
  delay_days: number;
  status: string;
  min_balance_vnd: number;
  ending_balance_vnd: number;
  is_safe: boolean;
  deficit_days: number[];
}

export interface LiquidityBreakingPoint {
  min_safe_realization_pct_by_delay: Record<string, number | null>;
  max_safe_delay_days_at_100?: number | null;
  first_failing_cell?: { realization_pct: number; delay_days: number } | null;
  summary_vi: string;
}

export interface StressMatrixResponse {
  sku: string;
  product_name: string;
  grid: StressGridCell[];
  breaking_point: LiquidityBreakingPoint;
}

export interface OrderOptionItem {
  option_id: string; // "ORIGINAL" | "DELAY_PAYMENT" | "REDUCE_QUANTITY" | "SPLIT_SHIPMENT"
  title: string;
  tagline: string;
  description: string;
  badge_label: string;
  badge_status: 'recommended' | 'warning' | 'caution' | 'neutral';
  total_cost_vnd: number;
  day0_cash_required_vnd: number;
  schedule_description: string;
  status: string; // "CONDITIONAL" | "REJECTED" | "DATA_INCOMPLETE"
  min_balance_vnd: number;
  ending_balance_vnd: number;
  trade_credit_implied_annual_rate_pct?: number | null;
  pros: string;
  cons: string;
  is_recommended: boolean;
  rank: number;
  rank_score_explanation: string;
}

export interface OrderOptionsResponse {
  sku: string;
  product_name: string;
  options: OrderOptionItem[];
  recommended_option_id: string;
  rank_reason: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
}

export interface ChatResponse {
  reply: string;
  model_id: string;
  status: string;
  citations: Citation[];
  warnings: string[];
}

