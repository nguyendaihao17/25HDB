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

export interface NicheSuggestionResponse {
  candidate: NicheCandidateInput;
  reasoning: string;
  data_label: string;
  grounded_chunks_used: string[];
  available_seed_candidates: string[];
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
  ending_cash_balance_vnd?: number | null;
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
  chart_spec?: ChartSpec;
}

export interface BusinessContextInflow {
  day: number;
  amount_vnd: number;
  description: string;
  is_realized?: boolean;
}

export interface BusinessContextInput {
  initial_cash_vnd: number;
  min_reserve_vnd: number;
  expected_inflows?: BusinessContextInflow[];
  short_term_loan_rate_annual?: number;
  platform_settlement_delay_days?: number;
  target_retail_price_vnd?: number | null;
}

export interface BusinessContextResponse {
  workspace_id: string;
  initial_cash_vnd: number;
  min_reserve_vnd: number;
  expected_inflows: BusinessContextInflow[];
  short_term_loan_rate_annual: number;
  platform_settlement_delay_days: number;
  target_retail_price_vnd?: number | null;
  updated_at: string;
}

export interface ConfirmedQuoteItem {
  quote_id: string;
  content_hash: string;
  confirmed_at: string;
  source?: 'extracted' | 'user_entered' | 'sample';
  payload: Record<string, any>;
}

export interface SupplierComparisonItem {
  quote_id: string;
  supplier_name: string;
  sku: string;
  quantity: number;
  unit: string;
  merchandise_total_vnd: number;
  vat_vnd: number;
  shipping_vnd: number;
  other_fees_vnd: number;
  total_landed_cost_vnd: number;
  landed_cost_per_unit_vnd: number;
  payment_schedule: [number, number, string][];
  morphos_status: 'CONDITIONAL' | 'REJECTED' | 'DATA_INCOMPLETE';
  min_balance_vnd: number;
  ending_balance_vnd: number;
  implicit_capital_cost_vnd: number;
  trade_credit_implied_annual_rate_pct?: number | null;
  clause_risks_count: number;
  clause_risks: ClauseRisk[];
  rank: number;
  rank_reason: string;
  is_recommended: boolean;
  source?: 'extracted' | 'user_entered' | 'sample';
}

export interface SupplierComparisonResponse {
  workspace_id: string;
  items: SupplierComparisonItem[];
  recommended_quote_id?: string | null;
  comparison_summary: string;
  best_unit_cost_quote_id?: string | null;
  safest_cashflow_quote_id?: string | null;
}

export interface SourcingOptimizationInput {
  quote_id?: string;
  retail_price_vnd?: number;
  platform_fee_pct?: number;
  operating_cost_per_unit_vnd?: number;
  sales_velocity_units_per_day?: number;
  daily_holding_cost_per_unit_vnd?: number;
  cod_return_rate?: number;
  return_shipping_cost_vnd?: number;
}

export interface SensitivityScenario {
  name: string;
  label: string;
  velocity_units_per_day: number;
  retail_price_vnd: number;
  unit_gross_margin_vnd: number;
  gross_margin_pct: number;
  days_to_sell_out: number;
  total_revenue_vnd: number;
  total_gross_profit_vnd: number;
  payback_days: number;
  morphos_status: string;
}

export interface SourcingOptimizationResponse {
  status: string;
  missing_fields: string[];
  blocking_constraints?: string[];
  quote_id?: string | null;
  quantity: number;
  landed_cost_per_unit_vnd: number;
  retail_price_vnd: number;
  unit_gross_margin_vnd: number;
  gross_margin_pct: number;
  days_to_sell_out: number;
  estimated_holding_cost_vnd: number;
  breakeven_units: number;
  payback_days: number;
  scenarios: SensitivityScenario[];
  recommended_order_quantity?: number | null;
  quantity_recommendation_reason: string;
  cod_return_rate?: number;
  return_shipping_cost_vnd?: number;
  data_label: string;
}

export interface ChartSeries {
  key: string;
  name: string;
  color?: string;
}

export interface ChartSpec {
  chart_type: 'bar' | 'line' | 'area' | 'composed';
  title: string;
  description?: string;
  x_key: string;
  y_keys: ChartSeries[];
  data: Record<string, any>[];
  unit?: string;
}



export interface ConfirmedQuote {
  quote_id: string;
  sku: string;
  product_name: string;
  quantity: number;
  unit: string;
  moq: number;
  base_unit_price_vnd: number;
  shipping_fee_vnd?: number;
  tax_vnd?: number;
  other_cost_vnd?: number;
  spot_total_price_vnd?: number;
  total_payment_vnd?: number;
  quote_valid_until_day: number;
  source?: 'extracted' | 'user_entered' | 'sample';
  payment_schedule: PaymentScheduleItem[];
}

export interface MorphosPlan extends ConfirmedQuote {
  acceptance_day: number;
  initial_cash_vnd: number;
  min_reserve_vnd: number;
  expected_inflows: ExpectedInflowItem[];
  spot_total_price_vnd?: number;
  short_term_loan_rate_annual?: number;
}

export interface MorphosBenchmarkCase {
  case_id: string;
  title: string;
  expected_status: MorphosEvaluationResponse['status'];
  expected_ending_cash_vnd: number | null;
  expected_deficit_count: number;
  actual_status?: MorphosEvaluationResponse['status'];
  actual_ending_cash_vnd?: number | null;
  actual_deficit_count?: number;
  passed?: boolean;
}
