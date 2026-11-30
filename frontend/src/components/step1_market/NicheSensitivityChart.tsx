import { useState, useEffect } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { FormEvent } from 'react';
import { ArrowRight, Compass, Sparkles } from 'lucide-react';
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts';
import { Button, Card, SectionHeader } from '../common';
import { api } from '../../services/api';
import type { NichePrefillCandidate, NicheScoreResponse } from '../../types';

const criteria = [
  { key: 'demand', label: 'Nhu cầu' },
  { key: 'competition', label: 'Cạnh tranh' },
  { key: 'capability', label: 'Năng lực' },
  { key: 'capital', label: 'Vốn' },
] as const;

const signals = [
  ['industry_growth_positive', 'Ngành đang tăng trưởng'],
  ['search_trend_non_declining', 'Lượt tìm kiếm không giảm'],
  ['has_supply_source', 'Đã có nguồn cung'],
  ['has_sales_channel', 'Đã có kênh bán'],
] as const;

const numbers = [
  ['competitor_count', 'Số đối thủ quan sát được', 0],
  ['moq', 'Số lượng tối thiểu (MOQ)', 1],
  ['unit_price_vnd', 'Đơn giá (VND)', 0],
  ['working_capital_vnd', 'Vốn lưu động (VND)', 0],
] as const;

const evidenceFieldLabels: Record<string, string> = {
  industry_growth_positive: 'Tăng trưởng ngành',
  search_trend_non_declining: 'Xu hướng tìm kiếm',
  competitor_count: 'Số đối thủ',
  has_supply_source: 'Nguồn cung',
  has_sales_channel: 'Kênh bán',
  moq: 'MOQ',
  unit_price_vnd: 'Đơn giá',
  working_capital_vnd: 'Vốn lưu động',
};

const PRESETS = [
  { label: 'Bao bì carton', query: 'Hộp bao bì carton đóng gói TMĐT' },
  { label: 'Thời trang basic', query: 'Áo phông basic cotton local brand' },
  { label: 'Mỹ phẩm du lịch', query: 'Bộ chiết mỹ phẩm du lịch' },
];

interface NicheSensitivityChartProps {
  onSelectOpportunity: (sku: string, name: string) => void;
  initialCashVnd?: number;
  prefillCandidate?: NichePrefillCandidate | null;
}

export function NicheSensitivityChart({ onSelectOpportunity, initialCashVnd, prefillCandidate }: NicheSensitivityChartProps) {
  const reduced = useReducedMotion();
  const [results, setResults] = useState<NicheScoreResponse[]>([]);
  const [selectedSku, setSelectedSku] = useState('');
  const [busy, setBusy] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestionNote, setSuggestionNote] = useState('');
  const [suggestionMode, setSuggestionMode] = useState<'gemini_rag' | 'seed_fallback' | null>(null);
  const [suggestionEvidence, setSuggestionEvidence] = useState<Record<string, string[]> | null>(null);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    name: 'Hộp bao bì carton sóng E đóng gói TMĐT',
    sku: 'BOX-CARTON-01',
    category: 'Bao bì & Đóng gói',
    region: 'TP.HCM',
    industry_growth_positive: 'yes',
    search_trend_non_declining: 'yes',
    has_supply_source: 'yes',
    has_sales_channel: 'yes',
    competitor_count: '8',
    moq: '1000',
    unit_price_vnd: '65000',
    working_capital_vnd: initialCashVnd ? String(initialCashVnd) : '70000000',
    source: 'MKT-001 (Doanh thu TMĐT B2C 31 tỷ USD); MKT-004 (Báo giá mẫu xưởng carton 65k)',
  });

  useEffect(() => {
    if (initialCashVnd !== undefined) {
      setFormData(prev => ({ ...prev, working_capital_vnd: String(initialCashVnd) }));
    }
  }, [initialCashVnd]);

  useEffect(() => {
    if (!prefillCandidate) return;
    setFormData(prev => ({
      ...prev,
      name: prefillCandidate.name || prev.name,
      sku: prefillCandidate.sku || prev.sku,
      category: prefillCandidate.category || prev.category,
      region: prefillCandidate.region || prev.region,
      unit_price_vnd: prefillCandidate.unit_price_vnd != null ? String(Math.round(prefillCandidate.unit_price_vnd)) : prev.unit_price_vnd,
      competitor_count: prefillCandidate.competitor_count != null ? String(prefillCandidate.competitor_count) : prev.competitor_count,
      source: prefillCandidate.source || prev.source,
    }));
    setSuggestionMode(null);
    setSuggestionEvidence(null);
    setSuggestionNote(`Đã nạp thông số "${prefillCandidate.name}" từ Market Data Workbench. Hãy kiểm tra thêm nguồn cung, kênh bán và MOQ trước khi chấm điểm.`);
  }, [prefillCandidate?.nonce]);

  const selected = results.find(item => item.sku === selectedSku);

  const handleFieldChange = (key: string, value: string) => {
    setFormData(prev => ({ ...prev, [key]: value }));
    setSuggestionEvidence(prev => {
      if (!prev || !(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleAiSuggest = async (queryText?: string) => {
    setSuggesting(true);
    setError('');
    setSuggestionMode(null);
    setSuggestionEvidence(null);
    try {
      const q = queryText || formData.name || 'Hộp bao bì carton đóng gói';
      const res = await api.suggestNicheCandidate(q);
      const c = res.candidate;
      setFormData({
        name: c.name || '',
        sku: c.sku || 'NICHE-CUSTOM',
        category: c.category || 'Tổng hợp',
        region: c.region || 'Toàn quốc',
        industry_growth_positive: c.industry_growth_positive ? 'yes' : c.industry_growth_positive === false ? 'no' : '',
        search_trend_non_declining: c.search_trend_non_declining ? 'yes' : c.search_trend_non_declining === false ? 'no' : '',
        has_supply_source: c.has_supply_source ? 'yes' : c.has_supply_source === false ? 'no' : '',
        has_sales_channel: c.has_sales_channel ? 'yes' : c.has_sales_channel === false ? 'no' : '',
        competitor_count: c.competitor_count !== undefined && c.competitor_count !== null ? String(c.competitor_count) : '',
        moq: c.moq ? String(c.moq) : '',
        unit_price_vnd: c.unit_price_vnd ? String(c.unit_price_vnd) : '',
        working_capital_vnd: c.working_capital_vnd ? String(c.working_capital_vnd) : '',
        source: c.evidence_sources?.join('; ') || '',
      });
      setSuggestionNote(res.reasoning);
      setSuggestionMode(res.suggestion_mode);
      setSuggestionEvidence(res.evidence_by_field || {});
    } catch (err: any) {
      setError(err.message || 'Không thể lấy gợi ý AI từ Data Hub.');
    } finally {
      setSuggesting(false);
    }
  };

  const score = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!formData.name.trim() || !formData.sku.trim()) {
      setError('Vui lòng nhập đầy đủ tên ngách và mã sản phẩm (SKU).');
      return;
    }
    if (formData.moq && (!Number.isInteger(Number(formData.moq)) || Number(formData.moq) < 1)) {
      setError('Số lượng tối thiểu (MOQ) phải là số nguyên từ 1 trở lên.');
      return;
    }
    if (formData.unit_price_vnd && Number(formData.unit_price_vnd) < 0) {
      setError('Đơn giá không được âm.');
      return;
    }
    if (formData.working_capital_vnd && Number(formData.working_capital_vnd) < 0) {
      setError('Vốn lưu động không được âm.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const numeric = (val: string) => val ? Number(val) : undefined;
      const signal = (val: string) => val ? val === 'yes' : undefined;
      const result = await api.scoreNiche({
        sku: formData.sku,
        name: formData.name,
        category: formData.category,
        region: formData.region,
        moq: numeric(formData.moq),
        unit_price_vnd: numeric(formData.unit_price_vnd),
        working_capital_vnd: numeric(formData.working_capital_vnd),
        competitor_count: numeric(formData.competitor_count),
        competitor_threshold_defined: Boolean(formData.competitor_count),
        industry_growth_positive: signal(formData.industry_growth_positive),
        search_trend_non_declining: signal(formData.search_trend_non_declining),
        has_supply_source: signal(formData.has_supply_source),
        has_sales_channel: signal(formData.has_sales_channel),
        evidence_sources: formData.source ? [formData.source] : [],
      });
      setResults(items => [...items.filter(item => item.sku !== result.sku), result].sort((a, b) => (b.total_score_out_of_12 ?? -1) - (a.total_score_out_of_12 ?? -1)));
      setSelectedSku(result.sku);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không chấm điểm được. Hãy kiểm tra thông tin và thử lại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="niche-screening" tabIndex={-1} className="market-niche-layout grid items-start gap-4 md:grid-cols-[minmax(0,1.8fr)_minmax(17rem,0.82fr)]" aria-label="Đánh giá và so sánh ngách">
      <header className="market-stage-heading md:col-span-2">
        <span className="market-stage-number" aria-hidden="true">02</span>
        <div className="min-w-0">
          <p className="market-stage-kicker">CHẤM ĐIỂM CƠ HỘI</p>
          <h2>Đánh giá ngách trước khi nhập hàng</h2>
          <p>Đối chiếu nhu cầu, cạnh tranh, năng lực bán và vốn trên cùng một thang điểm.</p>
        </div>
      </header>
      <Card className="market-niche-form space-y-4">
        <SectionHeader title="Thông tin ngách" description="Điền căn cứ bạn có hoặc nhờ Data Hub gợi ý dữ liệu ban đầu." icon={<Compass className="size-4" />} action={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isLoading={suggesting}
            disabled={busy}
            onClick={() => void handleAiSuggest()}
            leftIcon={<Sparkles className="size-3.5 text-primary" />}
          >
            Gợi ý từ Data Hub
          </Button>
        } />

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-xs text-muted">Gợi ý theo ngành</span>
          {PRESETS.map(p => (
            <button
              key={p.query}
              type="button"
              disabled={suggesting || busy}
              onClick={() => void handleAiSuggest(p.query)}
              className="focus-ring inline-flex min-h-9 items-center rounded-control border border-border px-2.5 py-1 text-caption text-muted transition-colors hover:bg-primary/10 hover:text-primary disabled:opacity-50"
            >
              {p.label}
            </button>
          ))}
        </div>

        {suggestionNote && (
          <div className={`rounded-control border p-2.5 text-xs ${suggestionMode === 'gemini_rag' ? 'border-primary/20 bg-primary/5 text-primary' : 'border-warning/30 bg-warning/5 text-fg'}`}>
            <strong>{suggestionMode === 'gemini_rag' ? 'Gemini phân tích từ Data Hub:' : 'Gợi ý mẫu ngoại tuyến:'}</strong> {suggestionNote}
            {suggestionMode === 'seed_fallback' && <p className="mt-1">Các giá trị điền sẵn là dữ liệu mẫu/giả định, không phải kết quả do mô hình AI tạo hoặc số liệu đã xác minh.</p>}
          </div>
        )}
        {suggestionEvidence && (
          <div className="rounded-control border border-border bg-surface-2 p-3" aria-live="polite">
            <h3 className="text-sm font-semibold">{suggestionMode === 'gemini_rag' ? 'Nguồn AI gợi ý theo từng dữ kiện' : 'Nguồn theo từng dữ kiện'}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {suggestionMode === 'gemini_rag'
                ? 'Mã nguồn đã được đối chiếu với tài liệu truy xuất; bạn vẫn cần mở và kiểm tra nội dung gốc để xác nhận mã đó hỗ trợ đúng dữ kiện.'
                : 'Chế độ mẫu ngoại tuyến không tạo trích dẫn riêng cho từng dữ kiện. Hãy tự bổ sung căn cứ và xác minh các giá trị trước khi chấm điểm.'}
            </p>
            <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
              {Object.entries(evidenceFieldLabels).map(([key, label]) => (
                <div key={key} className="flex min-w-0 justify-between gap-3 border-t border-border/70 pt-1.5">
                  <dt className="text-muted">{label}</dt>
                  <dd className="break-words text-right font-medium">
                    {suggestionEvidence[key]?.length ? suggestionEvidence[key].join(', ') : 'Chưa có nguồn gắn trực tiếp'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        <form noValidate className="space-y-4" onSubmit={score}>
          <fieldset disabled={busy || suggesting} className="space-y-4">
            <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
            <h3 className="text-sm font-semibold sm:col-span-2">Định danh &amp; Ngành hàng</h3>
            <label className="grid gap-1.5 text-sm">
              Tên ngách
              <input
                name="name"
                required
                value={formData.name}
                onChange={e => handleFieldChange('name', e.target.value)}
                className="workspace-input"
              />
            </label>
            <label className="grid gap-1.5 text-sm">
              Mã sản phẩm (SKU)
              <input
                name="sku"
                required
                value={formData.sku}
                onChange={e => handleFieldChange('sku', e.target.value)}
                className="workspace-input font-mono"
              />
            </label>
            <label className="grid gap-1.5 text-sm">
              Ngành hàng
              <input
                name="category"
                value={formData.category}
                onChange={e => handleFieldChange('category', e.target.value)}
                className="workspace-input"
              />
            </label>
            <label className="grid gap-1.5 text-sm">
              Khu vực
              <input
                name="region"
                value={formData.region}
                onChange={e => handleFieldChange('region', e.target.value)}
                className="workspace-input"
              />
            </label>
            </div>
            <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
              <h3 className="text-sm font-semibold sm:col-span-2">Tín hiệu thị trường và năng lực bán</h3>
            {signals.map(([key, label]) => (
              <label key={key} className="grid gap-1.5 text-sm">
                {label}
                <select
                  name={key}
                  value={(formData as any)[key]}
                  onChange={e => handleFieldChange(key, e.target.value)}
                  className="workspace-input"
                >
                  <option value="">Chưa rõ</option>
                  <option value="yes">Có</option>
                  <option value="no">Không</option>
                </select>
              </label>
            ))}
            </div>
            <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
              <h3 className="text-sm font-semibold sm:col-span-2">Cạnh tranh, vốn và căn cứ</h3>
            {numbers.map(([key, label, min]) => (
              <label key={key} className="grid gap-1.5 text-sm">
                {label}
                <input
                  type="number"
                  name={key}
                  min={min}
                  step={1}
                  max={Number.MAX_SAFE_INTEGER}
                  value={(formData as any)[key]}
                  onChange={e => handleFieldChange(key, e.target.value)}
                  className="workspace-input tabular-nums"
                />
              </label>
            ))}
            <label className="grid gap-1.5 text-sm sm:col-span-2">
              Nguồn tham khảo
              <input
                name="source"
                value={formData.source}
                onChange={e => handleFieldChange('source', e.target.value)}
                className="workspace-input"
              />
            </label>
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={suggesting} isLoading={busy} rightIcon={<ArrowRight className="size-4" />}>
              Chấm điểm ngách
            </Button>
            {selected && <a href="#niche-results" className="focus-ring inline-flex min-h-11 items-center rounded-control px-2 text-sm font-semibold text-primary underline underline-offset-4">Xem kết quả</a>}
          </div>
        </form>
      </Card>
      <Card id="niche-results" tabIndex={-1} className="market-niche-results scroll-mt-20 space-y-4">
        <SectionHeader title="So sánh cơ hội" description={results.length ? `${results.length} ngách đã được chấm điểm` : 'Kết quả sẽ được xếp theo điểm tổng.'} />
        {!selected ? (
          <div className="space-y-1.5">
            <p className="text-sm font-semibold">Chưa có ngách được đánh giá</p>
            <p className="text-sm text-muted">Chấm điểm một ngách để xem điểm và căn cứ tại đây.</p>
          </div>
        ) : (
          <>
            <div className="market-score-summary" aria-label={`Điểm tổng ${selected.total_score_out_of_12 ?? 'chưa đủ dữ liệu'} trên 12`}>
              <div className="flex items-end justify-between gap-3">
                <span className="text-caption font-medium text-muted">Điểm tổng</span>
                <strong className="font-display text-2xl font-bold tabular-nums text-fg">
                  {selected.total_score_out_of_12 == null ? '—' : selected.total_score_out_of_12}
                  <span className="ml-1 text-sm font-medium text-muted">/ 12</span>
                </strong>
              </div>
              <progress className="market-score-progress" max={12} value={selected.total_score_out_of_12 ?? 0} aria-label="Điểm tổng trên 12" />
              <p className="text-caption text-muted">{selected.all_four_criteria_complete ? 'Đã đủ dữ liệu cho cả 4 tiêu chí.' : `Còn thiếu ${selected.missing_fields.length} dữ kiện để đánh giá đầy đủ.`}</p>
            </div>
            <ul className="divide-y divide-border">
              {results.map(item => (
                <li key={item.sku}>
                  <button
                    type="button"
                    aria-pressed={selectedSku === item.sku}
                    onClick={() => setSelectedSku(item.sku)}
                    className="focus-ring flex w-full items-center justify-between gap-3 rounded-control px-2 py-3 text-left text-sm transition-colors hover:bg-primary/10 aria-pressed:bg-primary/10 aria-pressed:text-primary"
                  >
                    <span className="min-w-0 break-words font-semibold">{item.name}</span>
                    <span className={`market-score-chip shrink-0 tabular-nums text-xs ${selectedSku === item.sku ? 'is-selected' : ''}`}>
                      {item.total_score_out_of_12 == null ? 'Chưa đủ dữ liệu' : `${item.total_score_out_of_12} / 12`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {selected.all_four_criteria_complete && (
              <div className="finance-chart h-56" aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={criteria.map(item => ({ label: item.label, score: selected.scores[item.key] }))} outerRadius="66%">
                    <PolarGrid stroke="rgb(var(--border))" />
                    <PolarAngleAxis dataKey="label" tick={{ fill: 'rgb(var(--muted))', fontSize: 12 }} />
                    <PolarRadiusAxis domain={[0, 3]} tick={false} axisLine={false} />
                    <Radar dataKey="score" fill="rgb(var(--primary))" stroke="rgb(var(--primary))" fillOpacity={0.16} strokeWidth={2.5} isAnimationActive={!reduced} animationDuration={600} animationEasing="ease-out" />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            )}
            <dl className="divide-y divide-border">
              {criteria.map(item => (
                <div key={item.key} className="py-2.5">
                  <dt className="flex items-center justify-between gap-2 text-sm font-semibold">
                    {item.label}
                    <span className="tabular-nums text-primary">{selected.scores[item.key] ?? '—'}</span>
                  </dt>
                  <dd className="mt-1 text-xs leading-relaxed text-muted">{selected.explanations[item.key]}</dd>
                </div>
              ))}
            </dl>
            {selected.evidence_sources.length > 0 && <p className="break-words text-xs text-muted">Nguồn: {selected.evidence_sources.join(', ')}</p>}
            <Button variant="secondary" onClick={() => onSelectOpportunity(selected.sku, selected.name)} rightIcon={<ArrowRight className="size-4" />}>
              Chuyển sang đối chiếu báo giá
            </Button>
          </>
        )}
      </Card>
    </section>
  );
}
