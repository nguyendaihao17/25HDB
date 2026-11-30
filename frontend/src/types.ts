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

export interface UserProfile {
  displayName: string;
  email?: string;
  initial: string;
  isAuthenticated: boolean;
  avatarUrl?: string;
  provider?: 'google' | 'email' | 'local';
  workspaceName?: string;
  roleLabel?: string;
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

export interface KnowledgePackStatus {
  pack_version: string;
  source_ref: string;
  total_records: number;
  seeded_records: number;
  embedded_records: number;
  is_fully_seeded: boolean;
  topics: string[];
}

export interface KnowledgePackSeedResponse extends KnowledgePackStatus {
  inserted_count: number;
  embeddings_updated: number;
  embedding_model: string;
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

export interface QuoteAuditSummary {
  merchandise_total_vnd: number;
  surcharge_total_vnd: number;
  total_landed_cost_vnd: number;
  effective_unit_landed_cost_vnd: number;
  hidden_surcharge_pct: number;
  spot_vs_installment_spread_vnd?: number | null;
  spot_vs_installment_spread_pct?: number | null;
  day0_upfront_pct?: number | null;
  risk_score: number;
  audit_verdict: string;
  detected_supplier_name?: string | null;
  action_items: string[];
}

export interface QuotePriceTier {
  min_qty?: number;
  max_qty?: number | null;
  unit_price?: number;
  currency?: string;
  label?: string;
  [key: string]: any;
}

export interface QuoteExtractionResponse {
  document_name: string;
  extraction_mode?: 'rule_based' | 'hybrid_ai' | 'multimodal_ai';
  security_warnings: string[];
  fields: Record<string, ExtractedField>;
  missing_required_fields: string[];
  cross_check?: QuoteCrossCheckResult;
  clause_risks?: ClauseRisk[];
  audit_summary?: QuoteAuditSummary | null;
  currency?: string | null;
  exchange_rate_to_vnd?: number | null;
  incoterms?: string | null;
  price_tiers?: QuotePriceTier[];
  line_items?: Array<Record<string, any>>;
  disclaimer: string;
}

export interface ExtractionTelemetryRequest {
  quote_id: string;
  model_id?: string;
  ai_suggested_json: string;
  user_confirmed_json: string;
  edited_fields_count: number;
  time_to_confirm_ms: number;
}

export type QuoteDraftMode = 'sales' | 'rfq';

export interface QuoteBuilderLineItem {
  id: string;
  sku: string;
  product_name: string;
  unit: string;
  quantity: number;
  unit_price_vnd: number;
  discount_pct: number;
  vat_rate_pct: 0 | 5 | 8 | 10;
  cost_unit_vnd?: number;
}

export interface QuoteBuilderSeedDraft {
  mode?: QuoteDraftMode;
  sku?: string;
  productName?: string;
  unit?: string;
  quantity?: number;
  costUnitVnd?: number;
  unitPriceVnd?: number;
  supplierOrPartnerName?: string;
  shippingFeeVnd?: number;
  validDays?: number;
  notes?: string;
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
  suggestion_mode: 'gemini_rag' | 'seed_fallback';
  grounded_chunks_used: string[];
  available_seed_candidates: string[];
  evidence_by_field: Record<string, string[]>;
}

export interface MarketIntelligenceCoverage {
  record_count: number;
  topic_count: number;
  source_count: number;
  actual_count: number;
  assumption_count: number;
  synthetic_count: number;
  actual_ratio_pct: number;
  status: 'READY' | 'PARTIAL' | 'LIMITED';
  fresh_source_count: number;
  latest_source_date: string | null;
  max_topic_share_pct: number;
  risk_flags: string[];
}

export interface MarketIntelligenceTopic {
  name: string;
  record_count: number;
}

export interface MarketIntelligenceSource {
  name: string;
  url: string;
  date: string;
  records: number;
}

export interface MarketIntelligenceInsight {
  title: string;
  summary: string;
  source: string;
  source_url: string;
  source_date: string;
  data_label: 'actual' | 'assumption' | 'synthetic';
}

export interface MarketIntelligenceRecord {
  record_id: string;
  topic: string;
  metric: string;
  content: string;
  unit: string;
  period: string | null;
  region: string | null;
  source: string;
  source_url: string;
  source_date: string;
  data_label: 'actual' | 'assumption' | 'synthetic';
  provenance: string;
}

export interface MarketIntelligenceResponse {
  coverage: MarketIntelligenceCoverage;
  topics: MarketIntelligenceTopic[];
  sources: MarketIntelligenceSource[];
  insights: MarketIntelligenceInsight[];
  records: MarketIntelligenceRecord[];
  records_total: number;
  filters: {
    region: string | null;
    period: string | null;
    search: string | null;
    topic: string | null;
    data_label: string | null;
  };
  pagination: { limit: number; offset: number };
}

export type MarketObservationMetric = 'gmv' | 'orders' | 'price';

export interface MarketObservationImportResult {
  parsed_count: number;
  inserted_count: number;
  updated_count: number;
  unchanged_count: number;
  workspace_id: string;
}

export interface MarketAnalyticsRecord {
  observation_id: string;
  platform: string;
  category: string;
  product_id: string;
  product_name: string;
  seller_name: string;
  metric: MarketObservationMetric;
  metric_value: number;
  unit: string;
  currency: string;
  period_start: string;
  period_end: string;
  period_granularity: 'day' | 'month' | 'quarter' | 'year';
  region: string;
  source_ref: string;
  source_url: string;
  traffic_channel?: string;
  creator_count?: number;
  commission_pct?: number;
  ad_spend_vnd?: number;
  data_label: 'actual' | 'assumption' | 'synthetic';
  period?: string;
  category_l1?: string;
  category_l2?: string;
  shop_id?: string;
  units?: number;
  source?: 'kalodata' | 'shopee' | 'tiktok' | 'manual';
  quality_flags_json?: string;
  imported_at: string;
}

export interface MarketAnalyticsPlatformItem {
  platform: string;
  currency: string;
  metric_value: number;
  observation_count: number;
  share_pct?: number | null;
  take_rate_pct?: number;
  tax_rate_pct?: number;
  net_take_home_pct?: number;
  settlement_delay_days?: number;
  return_rate_benchmark_pct?: number;
  orders_total?: number;
  aov?: number | null;
  fee_note?: string;
}

export interface MarketForecastFanPoint {
  period_start: string;
  horizon: number;
  p10: number;
  p50: number;
  p90: number;
}

export interface MarketPriceVolumeDecomposition {
  total_delta_vnd: number;
  volume_effect_vnd: number;
  price_effect_vnd: number;
  dominant_driver: 'DEMAND_PULL' | 'PRICE_WAR' | 'PREMIUMIZATION' | 'CONTRACTION' | 'STABLE';
}

export interface MarketTrafficChannelItem {
  channel: string;
  label: string;
  gmv_total: number;
  orders_total: number;
  share_pct: number;
  creator_count: number;
  avg_commission_pct: number;
  ad_spend_vnd: number;
  roas: number | null;
}

export interface MarketTrafficMixSummary {
  channels: MarketTrafficChannelItem[];
  total_creators: number;
  avg_affiliate_commission_pct: number;
  total_ad_spend_vnd: number;
  paid_dependency_ratio_pct: number | null;
  max_affordable_affiliate_pct: number | null;
}

export interface MarketAnalyticsKpis {
  total_metric_value: number | null;
  total_gmv: number | null;
  total_orders: number;
  aov: number | null;
  aov_currency: string | null;
  growth_pct: number | null;
  cagr_pct?: number | null;
  volatility_cv_pct?: number | null;
  period_count?: number;
  projected_next_value?: number | null;
  projected_change_pct?: number | null;
  peak_period?: string | null;
  peak_value?: number | null;
  pareto_top20_sku_share_pct?: number | null;
  sweet_spot_price_band?: string | null;
  gmv_sweet_spot_price_band?: string | null;
  price_volume_decomposition?: MarketPriceVolumeDecomposition | null;
  anomalies_count?: number;
  latest_period: string | null;
  previous_period: string | null;
  latest_value: number | null;
  previous_value: number | null;
  strategic_takeaways?: string[];
  confidence?: Record<string, 'Cao' | 'Vừa' | 'Thấp' | 'Không đủ dữ liệu'>;
}

export interface MarketConcentration {
  seller_count: number;
  cr4_pct: number | null;
  hhi: number | null;
  cr4_velocity_pct?: number | null;
  cr4_first_pct?: number | null;
  cr4_last_pct?: number | null;
  saturation_warning?: boolean;
  tier: 'FRAGMENTED' | 'MODERATE' | 'CONCENTRATED' | 'UNKNOWN';
  basis: 'gmv' | 'orders';
  confidence?: 'Cao' | 'Vừa' | 'Thấp' | 'Không đủ dữ liệu';
}

export interface MarketPriceBucket {
  label: string;
  min_price: number;
  max_price: number;
  currency: string;
  product_count: number;
  observation_count: number;
  total_orders: number;
  total_gmv?: number;
  gmv_share_pct?: number;
  avg_price: number;
}

export interface MarketCategoryScorecard {
  category: string;
  currency: string;
  gmv_total: number;
  orders_total: number;
  aov: number | null;
  product_count: number;
  seller_count: number;
  growth_pct: number | null;
  cr4_pct: number | null;
  dominant_platform: string;
  opportunity_score: number | null;
  score_components?: {
    demand: number;
    growth: number | null;
    competition: number | null;
  };
  strategy_label: string;
  confidence?: 'Cao' | 'Vừa' | 'Thấp' | 'Không đủ dữ liệu';
  sparkline?: Array<{ period: string; gmv: number; orders: number }>;
}

export interface MarketAiBriefResponse {
  mode: 'gemini_live' | 'deterministic' | 'data_incomplete';
  has_market_data: boolean;
  summary: string;
  highlights: string[];
  recommended_actions: string[];
  insights?: Array<{
    conclusion: string;
    evidence: Record<string, number | string | null>;
    scope: {
      period_start: string | null;
      period_end: string | null;
      platforms: string[];
    };
    confidence: 'Cao' | 'Vừa' | 'Thấp' | 'Không đủ dữ liệu';
    action: string;
  }>;
  metrics_snapshot: Record<string, any>;
  sources_used: string[];
  top_opportunity_candidate?: {
    sku: string;
    name: string;
    category: string;
    platform: string;
    unit_price_vnd?: number;
    recommended_max_cogs?: number;
    opportunity_score?: number;
  } | null;
}

export interface QuoteNegotiationScript {
  script_id: string;
  title: string;
  goal: string;
  message_text: string;
}

export interface QuoteDeepAuditResponse {
  mode: 'gemini_live' | 'deterministic';
  verdict: string;
  risk_score: number;
  executive_summary: string;
  hidden_cost_findings: string[];
  negotiation_scripts: QuoteNegotiationScript[];
}

export interface MarketProductEnterpriseFit {
  is_fit?: boolean;
  status?: 'FIT' | 'STRETCH' | 'OVER_BUDGET' | 'UNKNOWN' | string;
  fit_label?: string;
  score?: number | null;
  reason?: string | null;
  available_capital_vnd?: number | null;
  required_capital_vnd?: number | null;
  max_safe_lot_qty?: number | null;
  estimated_dio_days?: number | null;
  net_margin_pct?: number | null;
  [key: string]: any;
}

export interface MarketTopProduct {
  product_id: string;
  product_name: string;
  platform: string;
  category: string;
  region: string;
  seller_name: string;
  currency: string;
  gmv_total: number;
  orders_total: number;
  avg_price: number | null;
  share_pct: number | null;
  growth_pct?: number | null;
  bcg_quadrant?: 'STAR' | 'CASH_COW' | 'RISING_NICHE' | 'SATURATED' | 'UNKNOWN';
  bcg_label?: string;
  platform_fee_pct?: number;
  est_net_revenue_per_unit?: number | null;
  recommended_max_cogs?: number | null;
  traffic_channel?: string;
  creator_count?: number;
  commission_pct?: number;
  ad_spend_vnd?: number;
  volume_effect_vnd?: number | null;
  price_effect_vnd?: number | null;
  growth_driver?: 'DEMAND_PULL' | 'PRICE_WAR' | 'PREMIUMIZATION' | 'CONTRACTION' | 'STABLE' | null;
  anomaly_flag?: 'SPIKE_UP' | 'DROP_ALERT' | null;
  anomaly_zscore?: number | null;
  risk_adjusted_score?: number | null;
  confidence?: 'Cao' | 'Vừa' | 'Thấp' | 'Không đủ dữ liệu';
  sparkline?: Array<{ period: string; gmv: number; orders: number }>;
  enterprise_fit?: MarketProductEnterpriseFit | null;
  observation_count: number;
}

export interface MarketTopSeller {
  seller_id: string;
  seller_name: string;
  platform: string;
  region: string;
  currency: string;
  gmv_total: number;
  orders_total: number;
  product_count: number;
  share_pct: number;
  confidence?: 'Cao' | 'Vừa' | 'Thấp' | 'Không đủ dữ liệu';
  sparkline?: Array<{ period: string; gmv: number; orders: number }>;
}

export interface NichePrefillCandidate {
  sku: string;
  name: string;
  category?: string;
  region?: string;
  unit_price_vnd?: number;
  competitor_count?: number;
  source?: string;
  nonce: number;
}

export interface MarketAnalyticsResponse {
  metric: MarketObservationMetric;
  aggregation: 'sum' | 'average';
  summary: {
    observation_count: number;
    source_count: number;
    product_count: number;
    category_count: number;
    first_period: string | null;
    last_period: string | null;
  };
  currencies: string[];
  series: Array<{
    period_start: string;
    period_end: string;
    granularity: 'day' | 'month' | 'quarter' | 'year';
    currency: string;
    platform: string;
    value: number;
    observation_count: number;
    product_count: number;
  }>;
  platforms: MarketAnalyticsPlatformItem[];
  categories: Array<{ category: string; currency: string; metric_value: number; observation_count: number }>;
  category_scorecards?: MarketCategoryScorecard[];
  bcg_counts?: Record<'STAR' | 'CASH_COW' | 'RISING_NICHE' | 'SATURATED', number>;
  kpis?: MarketAnalyticsKpis;
  concentration?: MarketConcentration;
  price_buckets?: MarketPriceBucket[];
  top_products?: MarketTopProduct[];
  top_sellers?: MarketTopSeller[];
  traffic_mix?: MarketTrafficMixSummary | null;
  forecast_fan?: MarketForecastFanPoint[];
  data_quality?: {
    invalid_gmv_without_orders: number;
    ambiguous_currency?: boolean;
  };
  records: MarketAnalyticsRecord[];
  records_total: number;
  available_filters: {
    platform: string[];
    category: string[];
    region: string[];
    currency: string[];
    period_granularity: string[];
  };
  filters: {
    granularity: string | null;
    platform: string | null;
    category: string | null;
    region: string | null;
    currency: string | null;
    from_date: string | null;
    to_date: string | null;
    search: string | null;
  };
  pagination: { limit: number; offset: number };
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
  recurs_monthly?: boolean;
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

export interface InflowSensitivityItem {
  inflow_index: number;
  label: string;
  planned_day: number;
  amount_vnd: number;
  max_safe_delay_days: number;
  first_failing_delay_days?: number | null;
  first_failure_day?: number | null;
  shortfall_vnd?: number | null;
  limit_reached: boolean;
}

export interface InflowSensitivityResponse {
  can_analyze: boolean;
  baseline_cash_safe: boolean;
  max_delay_days_scanned: number;
  items: InflowSensitivityItem[];
  message?: string | null;
}

export interface ScenarioFingerprint {
  status: string;
  ending_cash_vnd?: number | null;
  deficit_days: number[];
  shortfalls_vnd: number[];
}

export interface NextStepScenario {
  candidate_id: string;
  title: string;
  action_kind: 'DELAY_INFLOW' | 'MOVE_SECOND_PAYMENT';
  from_day?: number | null;
  to_day: number;
  effect_summary: string;
  scenario_plan: MorphosPlan;
  fingerprint: ScenarioFingerprint;
}

export interface NextStepProposal {
  candidate_id: string;
  title: string;
  reason_code: 'TEST_DELAY' | 'COMPARE_PAYMENT_TERMS';
  reason_text: string;
  source: 'GEMINI' | 'MORPHOS_RULES';
}

export interface NextStepResponse {
  status: 'READY' | 'BLOCKED' | 'NO_CANDIDATE';
  source: 'GEMINI' | 'MORPHOS_RULES' | 'NONE';
  guard_status: 'PASS' | 'BLOCKED';
  message?: string | null;
  proposal?: NextStepProposal | null;
  candidates: NextStepScenario[];
}

export interface NextStepRunResponse {
  guard_status: 'PASS' | 'BLOCKED';
  message: string;
  candidate_id: string;
  scenario_plan?: MorphosPlan | null;
  evaluation?: MorphosEvaluationResponse | null;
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
  draft_source: 'template' | 'gemini';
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
  scenario_quantity?: number | null;
  scenario_payment_schedule?: PaymentScheduleItem[];
}

export interface OrderOptionsResponse {
  sku: string;
  product_name: string;
  options: OrderOptionItem[];
  recommended_option_id: string;
  rank_reason: string;
}

export type UiNavigationActionType =
  | 'NAVIGATE_STEP'
  | 'OPEN_FINANCE_DRAWER'
  | 'PREFILL_MORPHOS'
  | 'PREFILL_NICHE'
  | 'PREFILL_QUOTE_BUILDER'
  | 'RUN_SURVIVAL_RADAR';

export interface UiNavigationAction {
  action_id: string;
  type: UiNavigationActionType | string;
  step?: string | null;
  subtab?: string | null;
  label: string;
  description?: string | null;
  auto_navigate?: boolean;
  payload?: Record<string, any>;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  context?: Record<string, unknown>;
  conversation_id?: string;
  model_tier?: string;
}

export interface ChatResponse {
  reply: string;
  model_id: string;
  status: string;
  citations: Citation[];
  warnings: string[];
  chart_spec?: ChartSpec;
  tool_result?: AgentToolResult | null;
  tool_results?: AgentToolResult[];
  ui_actions?: UiNavigationAction[];
  credits_charged?: number | null;
  credits_remaining?: number | null;
}

export interface ChatHistoryTurn {
  question: string;
  context: Record<string, unknown>;
  reply: ChatResponse;
  created_at: string;
}

export interface ChatHistoryResponse {
  turns: ChatHistoryTurn[];
}

export interface ChatConversation {
  conversation_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatConversationsResponse {
  conversations: ChatConversation[];
}

export interface BusinessContextInflow {
  day: number;
  amount_vnd: number;
  description: string;
  is_realized?: boolean;
  recurs_monthly?: boolean;
}

export interface BusinessFixedCost {
  day: number;
  amount_vnd: number;
  label: string;
  recurs_monthly?: boolean;
  can_cut?: boolean;
  cost_category?: string;
}

export interface BusinessPurchaseOutflow {
  day: number;
  amount_vnd: number;
  label: string;
  recurs_monthly?: boolean;
  quote_id?: string | null;
  cost_category?: string;
}

export type PurchaseOutflowItem = BusinessPurchaseOutflow;

export interface BusinessContextInput {
  initial_cash_vnd: number;
  min_reserve_vnd: number;
  expected_inflows?: BusinessContextInflow[];
  fixed_costs?: BusinessFixedCost[];
  purchase_outflows?: BusinessPurchaseOutflow[];
  short_term_loan_rate_annual?: number;
  platform_settlement_delay_days?: number;
  target_retail_price_vnd?: number | null;
}

export interface BusinessContextResponse {
  workspace_id: string;
  initial_cash_vnd: number;
  min_reserve_vnd: number;
  expected_inflows: BusinessContextInflow[];
  fixed_costs?: BusinessFixedCost[];
  purchase_outflows?: BusinessPurchaseOutflow[];
  short_term_loan_rate_annual: number;
  platform_settlement_delay_days: number;
  target_retail_price_vnd?: number | null;
  updated_at: string;
}

export interface BillingCreditCostItem {
  action_type: string;
  label: string;
  credits_cost: number;
  model_tier: string;
  estimated_api_cost_vnd: number;
  value_note: string;
}

export interface BillingTopupPack {
  pack_id: 'PACK_200' | 'PACK_500' | string;
  name: string;
  credits: number;
  price_amount: number;
  currency: 'VND';
  unit_price_vnd: number;
  badge?: string | null;
  description: string;
}

export interface BillingUnitEconomics {
  gross_margin_target_pct: number;
  free_tier_deterministic_cost_vnd: number;
  avg_active_user_api_cost_vnd: number;
  blended_arpu_vnd: number;
  customer_roi_multiple_note: string;
  cost_guardrail_mechanism: string;
}

export interface BillingPlan {
  id: 'free' | 'pro_monthly' | 'pro_quarterly' | 'enterprise';
  name: string;
  price_amount: number | null;
  currency: 'VND';
  billing_interval: 'month' | 'quarter' | null;
  status: 'pilot' | 'proposed' | 'custom';
  description: string;
  features: string[];
  monthly_credits?: number;
  max_workspaces?: number;
  max_seats?: number;
  model_tier_access?: string;
  estimated_ai_cost_vnd?: number;
  target_gross_margin_pct?: number;
  recommended_audience?: string;
  highlight_badge?: string | null;
  max_scenarios_per_month?: number;
  auto_project_365?: boolean;
  supplier_comparison?: boolean;
  actual_tracking?: boolean;
  multimodal_ocr?: boolean;
}

export interface BillingCatalog {
  billing_model: 'subscription';
  plans: BillingPlan[];
  credit_costs?: BillingCreditCostItem[];
  topup_packs?: BillingTopupPack[];
  unit_economics?: BillingUnitEconomics | null;
}

export interface WorkspaceUsageBreakdownItem {
  action_type: string;
  label: string;
  calls: number;
  credits_spent: number;
  estimated_vnd_cost: number;
}

export interface WorkspaceBillingUsage {
  workspace_id: string;
  plan_id: 'free' | 'pro_monthly' | 'pro_quarterly' | 'enterprise';
  plan_name: string;
  billing_period_ym: string;
  monthly_credits_limit: number;
  bonus_credits: number;
  total_credits_available: number;
  credits_used_this_month: number;
  credits_remaining: number;
  usage_pct: number;
  quota_enforced: boolean;
  estimated_api_cost_vnd: number;
  max_workspaces: number;
  max_seats: number;
  model_tier_access: string;
  max_scenarios_per_month: number;
  auto_project_365: boolean;
  supplier_comparison: boolean;
  actual_tracking: boolean;
  multimodal_ocr: boolean;
  breakdown: WorkspaceUsageBreakdownItem[];
  updated_at?: string | null;
}

export interface EnterpriseLeadPayload {
  company_name: string;
  contact_note: string;
  team_size: string;
  monthly_gmv_tier: string;
}

export interface EnterpriseLeadResponse {
  lead_id: string;
  workspace_id: string;
  company_name: string;
  team_size: string;
  monthly_gmv_tier: string;
  status: 'received';
  message: string;
  created_at: string;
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
  supplier_name?: string;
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
  all_required_fields_confirmed?: boolean;
  unconfirmed_field_names?: string[];
  manual_scenario?: boolean;
}

export interface MorphosSessionRun {
  plan: MorphosPlan;
  result: MorphosEvaluationResponse;
  completed_at: number;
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
  engine_group?: 'morphos' | 'survival' | 'margin_ccc' | 'tracking' | string;
  metric_label?: string | null;
  expected_summary_text?: string | null;
  actual_summary_text?: string | null;
  input_summary?: string[] | null;
  diagnostics?: string[] | null;
  simulation_payload?: Record<string, any> | null;
  elapsed_ms?: number | null;
}

export interface MultiEngineBenchmarkSuiteResponse {
  total_cases: number;
  passed_count: number;
  failed_count: number;
  pending_count: number;
  elapsed_ms: number;
  cases: MorphosBenchmarkCase[];
}

// ============================================================================
// WORKFLOW 6: THEO DÕI THỰC TẾ & HỒ SƠ QUYẾT ĐỊNH (DECISION RECORDS & ACTUALS)
// ============================================================================

export type ActualEventType = 'payment' | 'delivery' | 'inflow' | 'other';

export interface DecisionRecordCreate {
  quote_id: string;
  order_date_day?: number;
  planned_payment_schedule?: PaymentScheduleItem[] | any[];
  planned_inflows?: ExpectedInflowItem[] | any[];
  morphos_result_snapshot?: Record<string, any>;
  morphos_status?: string;
  notes?: string;
}

export interface DecisionRecord {
  decision_id: string;
  workspace_id?: string;
  quote_id: string;
  order_date_day: number;
  planned_payment_schedule: PaymentScheduleItem[] | any[];
  planned_inflows: ExpectedInflowItem[] | any[];
  morphos_result_snapshot?: Record<string, any>;
  morphos_status?: string;
  notes?: string;
  created_at?: string;
}

export type DecisionRecordResponse = DecisionRecord;

export interface ActualEventCreate {
  event_type: ActualEventType;
  planned_day?: number;
  actual_day?: number;
  planned_amount_vnd?: number;
  actual_amount_vnd?: number;
  description?: string;
}

export interface ActualEvent {
  event_id: string;
  decision_id: string;
  event_type: ActualEventType;
  planned_day?: number | null;
  actual_day?: number | null;
  planned_amount_vnd?: number | null;
  actual_amount_vnd?: number | null;
  variance_days?: number | null;
  variance_amount_vnd?: number | null;
  description?: string;
  created_at?: string;
}

export type ActualEventResponse = ActualEvent;

export interface VarianceSummaryResponse {
  decision_id: string;
  events: ActualEvent[];
  total_planned_amount_vnd: number;
  total_actual_amount_vnd: number;
  total_variance_amount_vnd: number;
  total_events_count: number;
  total_planned_inflow_vnd?: number;
  total_actual_inflow_vnd?: number;
  inflow_variance_vnd?: number;
  total_planned_outflow_vnd?: number;
  total_actual_outflow_vnd?: number;
  outflow_variance_vnd?: number;
  net_planned_cashflow_vnd?: number;
  net_actual_cashflow_vnd?: number;
  net_cashflow_variance_vnd?: number;
  baseline_planned_inflow_vnd?: number;
  baseline_planned_outflow_vnd?: number;
  avg_delivery_delay_days?: number | null;
  avg_inflow_delay_days?: number | null;
  avg_payment_delay_days?: number | null;
  ai_summary_note: string;
}

// ============================================================================
// WORKFLOW 7: RADAR SINH TỒN & DÒNG TIỀN DOANH NGHIỆP (SURVIVAL CASHFLOW)
// ============================================================================

export interface SettlementInflow {
  day: number;
  amount_vnd: number;
  label: string;
  platform: 'shopee' | 'tiktok' | 'other' | string;
  source_row: number;
}

export interface SettlementParseResponse {
  platform: string;
  total_rows: number;
  parsed_inflows: SettlementInflow[];
  rejected_rows: string[];
  total_expected_vnd: number;
  earliest_day: number;
  latest_day: number;
  aggregated_count?: number;
  projected_inflows?: SettlementInflow[];
  estimated_daily_net_vnd?: number;
  avg_order_value_vnd?: number;
  parsed_orders_count?: number;
}

export interface TrackingCalibrationResponse {
  workspace_id: string;
  has_calibration_data: boolean;
  decision_count: number;
  event_count: number;
  avg_delivery_delay_days?: number | null;
  avg_inflow_delay_days?: number | null;
  avg_payment_delay_days?: number | null;
  inflow_realization_rate?: number | null;
  summary_notes?: string[];
}

export interface CurrencyConvertRequest {
  amount_foreign: number;
  currency: string;
  rate_vnd_per_unit: number;
  transfer_fee_vnd?: number;
}

export interface CurrencyConvertResponse {
  amount_vnd: number;
  breakdown: string;
}

export interface MonthlyRunwaySnapshot {
  month: number;
  closing_balance_vnd: number;
  cumulative_outflows_vnd: number;
  cumulative_inflows_vnd: number;
}

export interface RunwayComputeRequest {
  initial_cash_vnd: number;
  min_reserve_vnd: number;
  fixed_costs?: Array<BusinessFixedCost & { recurs_monthly?: boolean }>;
  purchase_outflows?: Array<BusinessPurchaseOutflow & { recurs_monthly?: boolean }>;
  settlement_inflows?: { day: number; amount_vnd: number; label: string; recurs_monthly?: boolean }[];
  simulation_days?: number;
  platform_settlement_delay_days?: number;
  tax_regime?: 'hkd' | 'enterprise';
  prepaid_ads_wallet_vnd?: number;
}

export interface RunwayResult {
  zero_cash_day: number | null;
  runway_days: number;
  runway_months: number;
  burn_rate_per_day_vnd: number;
  min_balance_vnd: number;
  min_balance_day: number;
  monthly_snapshots: MonthlyRunwaySnapshot[];
  survived_full_period: boolean;
}

export interface ShockResult {
  shock_type: string;
  shock_magnitude: number;
  base_runway_days: number;
  shocked_runway_days: number;
  days_shifted: number;
  severity_label: 'CRITICAL' | 'SEVERE' | 'MODERATE' | 'MILD';
  shocked_min_balance_vnd?: number | null;
  delta_min_balance_vnd?: number | null;
  monthly_snapshots?: MonthlyRunwaySnapshot[];
}

export interface ShockMatrixResponse {
  base_runway_days: number;
  shocks: ShockResult[];
  compound_shocks?: ShockResult[];
}

export interface SurvivalLever {
  lever_id: string;
  action_title: string;
  category: string;
  delta_days_survived: number;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  cash_freed_vnd: number;
  action_steps: string[];
  trade_off: string;
  is_combo?: boolean;
  combined_lever_ids?: string[];
  monthly_snapshots?: MonthlyRunwaySnapshot[];
}

export interface SurvivalLeversResponse {
  base_runway_days: number;
  levers: SurvivalLever[];
  ai_strategic_brief: string;
  disclaimer: string;
}

export interface SurvivalAiBriefResponse {
  mode: 'gemini_live' | 'deterministic';
  risk_level: 'CRITICAL' | 'WARNING' | 'HEALTHY';
  headline: string;
  executive_summary: string;
  priority_actions: string[];
  shock_defense_note: string;
  recommended_lever_id?: string | null;
}

export interface CccComputeRequest {
  dio_days: number;
  dso_days: number;
  dpo_days: number;
}

export interface CccMetrics {
  dio_days: number;
  dso_days: number;
  dpo_days: number;
  ccc_days: number;
  interpretation: string;
  recommendation: string;
}

export interface ReminderItem {
  reminder_id: string;
  due_day: number;
  title: string;
  category: 'SUPPLIER_PAYMENT' | 'TAX' | 'SETTLEMENT' | 'FIXED_COST' | string;
  amount_vnd: number;
  is_urgent: boolean;
}

export interface RemindersResponse {
  reminders: ReminderItem[];
  total_upcoming_due_vnd: number;
}

export interface SkuMarginInput {
  sku: string;
  product_name: string;
  selling_price_vnd: number;
  cogs_vnd: number;
  platform_fee_pct?: number;
  shipping_subsidy_vnd?: number;
  return_rate_pct?: number;
  return_cost_per_return_vnd?: number;
  packaging_vnd?: number;
  ad_spend_per_order_vnd?: number;
  tax_rate_pct?: number;
  monthly_fixed_overhead_vnd?: number | null;
  tax_regime?: 'hkd' | 'enterprise';
  fixed_fee_per_order_vnd?: number;
  damage_rate_on_return_pct?: number;
  affiliate_fee_pct?: number;
  shop_voucher_per_order_vnd?: number;
  has_input_vat_invoice?: boolean;
  vat_rate_pct?: number;
}

export interface SkuMarginResult {
  sku: string;
  product_name: string;
  selling_price_vnd: number;
  net_revenue_vnd: number;
  total_variable_costs_vnd: number;
  expected_return_cost_per_order_vnd: number;
  tax_per_order_vnd?: number;
  affiliate_fee_vnd?: number;
  shop_voucher_vnd?: number;
  vat_payable_vnd?: number;
  cit_tax_vnd?: number;
  gross_margin_vnd: number;
  gross_margin_pct: number;
  net_contribution_margin_vnd: number;
  net_contribution_margin_pct: number;
  break_even_units: number;
  break_even_revenue_vnd?: number;
  cash_break_even_units?: number;
  cash_break_even_revenue_vnd?: number;
  return_loss_per_order_vnd?: number;
  tax_regime?: 'hkd' | 'enterprise' | string;
  tax_regime_note?: string;
  fixed_fee_per_order_vnd?: number;
  fixed_overhead_used_vnd?: number;
  roas_breakeven?: number | null;
  is_profitable: boolean;
  status_label: 'EXCELLENT' | 'HEALTHY' | 'RISKY' | 'LOSS_MAKING';
  improvement_levers: string[];
}

export interface TrueMarginResponse {
  sku_results: SkuMarginResult[];
  portfolio_avg_margin_pct: number;
}

// ============================================================================
// WORKFLOW 8: PROACTIVE CFO INSIGHTS, AGENTIC TOOLS & NEGOTIATION ROLEPLAY
// ============================================================================

export interface CfoInsightItem {
  insight_id: string;
  severity: 'CRITICAL' | 'WARNING' | 'OPPORTUNITY' | 'INFO';
  title: string;
  summary: string;
  detail: string;
  action_label: string;
  action_prompt: string;
}

export interface CfoInsightsRequest {
  quote_id?: string;
  sku?: string;
  initial_cash_vnd?: number;
  min_reserve_vnd?: number;
  morphos_status?: string;
  negative_milestones?: any[];
  ending_cash_balance_vnd?: number;
  implicit_capital_cost_vnd?: number;
  trade_credit_implied_annual_rate_pct?: number;
  platform_settlement_delay_days?: number;
  upcoming_outflows_30d_vnd?: number;
}

export interface CfoInsightsResponse {
  headline: string;
  overall_health_score: number;
  insights: CfoInsightItem[];
}

export interface AgentToolCall {
  tool_name: string;
  arguments?: Record<string, any>;
}

export interface AgentToolResult {
  tool_name: string;
  success: boolean;
  data: Record<string, any>;
  summary_for_user: string;
  ui_card_type?:
    | 'shock_result'
    | 'runway_result'
    | 'lever_card'
    | 'margin_card'
    | 'quote_comparison_card'
    | 'cfo_health_card'
    | 'market_workbench_card'
    | 'market_quant_screener_card'
    | 'navigation_card'
    | 'web_research_card'
    | string
    | null;
  ui_actions?: UiNavigationAction[];
}

export interface RoleplayPersona {
  persona_id: string;
  name: string;
  company_title: string;
  avatar_style: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  personality_prompt: string;
}

export interface RoleplayCritique {
  tactical_score: number;
  leverage_detected: string[];
  vulnerabilities: string[];
  coaching_tip: string;
  suggested_counter_offer: string;
}

export interface RoleplayTurnRequest {
  persona_id: string;
  quote_id?: string;
  user_offer: string;
  target_terms?: Record<string, any>;
  conversation_history?: { role: 'user' | 'supplier'; content: string }[];
}

export interface RoleplayTurnResponse {
  supplier_reply: string;
  concession_offered?: string | null;
  deal_accepted: boolean;
  critique: RoleplayCritique;
}
