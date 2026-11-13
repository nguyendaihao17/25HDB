import { useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { FormEvent } from 'react';
import { ArrowRight, Compass } from 'lucide-react';
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts';
import { Button, Card, EmptyState, SectionHeader } from '../common';
import { api } from '../../services/api';
import type { NicheScoreResponse } from '../../types';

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

export function NicheSensitivityChart({ onSelectOpportunity }: { onSelectOpportunity: (sku: string, name: string) => void }) {
  const reduced = useReducedMotion();
  const [results, setResults] = useState<NicheScoreResponse[]>([]);
  const [selectedSku, setSelectedSku] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = results.find(item => item.sku === selectedSku);

  const score = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const get = (key: string) => String(data.get(key) ?? '').trim();
    const numeric = (key: string) => get(key) ? Number(get(key)) : undefined;
    const signal = (key: string) => get(key) ? get(key) === 'yes' : undefined;
    if (!get('sku') || !get('name')) {
      setError('Nhập tên ngách và mã sản phẩm.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api.scoreNiche({
        sku: get('sku'), name: get('name'), category: get('category'), region: get('region'),
        moq: numeric('moq'), unit_price_vnd: numeric('unit_price_vnd'), working_capital_vnd: numeric('working_capital_vnd'),
        competitor_count: numeric('competitor_count'), competitor_threshold_defined: Boolean(get('competitor_count')),
        industry_growth_positive: signal('industry_growth_positive'), search_trend_non_declining: signal('search_trend_non_declining'),
        has_supply_source: signal('has_supply_source'), has_sales_channel: signal('has_sales_channel'),
        evidence_sources: get('source') ? [get('source')] : [],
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
    <section id="niche-screening" className="grid items-start gap-4 xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]" aria-label="Đánh giá và so sánh ngách">
      <Card className="space-y-4">
        <SectionHeader title="Đánh giá một ngách" description="Nhập dữ liệu để chấm điểm theo bốn tiêu chí." icon={<Compass className="size-4" />} />
        <form className="space-y-4" onSubmit={score}>
          <fieldset disabled={busy} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm">Tên ngách<input name="name" required className="workspace-input" /></label>
            <label className="grid gap-1.5 text-sm">Mã sản phẩm (SKU)<input name="sku" required className="workspace-input font-mono" /></label>
            <label className="grid gap-1.5 text-sm">Ngành hàng<input name="category" className="workspace-input" /></label>
            <label className="grid gap-1.5 text-sm">Khu vực<input name="region" className="workspace-input" /></label>
            {signals.map(([key, label]) => <label key={key} className="grid gap-1.5 text-sm">{label}<select name={key} className="workspace-input"><option value="">Chưa rõ</option><option value="yes">Có</option><option value="no">Không</option></select></label>)}
            {numbers.map(([key, label, min]) => <label key={key} className="grid gap-1.5 text-sm">{label}<input type="number" name={key} min={min} step={1} max={Number.MAX_SAFE_INTEGER} className="workspace-input tabular-nums" /></label>)}
            <label className="grid gap-1.5 text-sm sm:col-span-2">Nguồn tham khảo <input name="source" className="workspace-input" /></label>
          </fieldset>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" isLoading={busy} rightIcon={<ArrowRight className="size-4" />}>Chấm điểm ngách</Button>
        </form>
      </Card>
      <Card className="space-y-4">
        <SectionHeader title="So sánh các ngách" />
        {!selected ? <EmptyState icon={<Compass className="size-5" />} title="Chưa có ngách được đánh giá" description="Nhập dữ liệu về ngách để nhận điểm và giải thích từ hệ thống." /> : (
          <>
            <ul className="divide-y divide-border">
              {results.map(item => <li key={item.sku}><button type="button" aria-pressed={selectedSku === item.sku} onClick={() => setSelectedSku(item.sku)} className="focus-ring flex w-full items-center justify-between gap-3 rounded-control px-2 py-3 text-left text-sm transition-colors hover:bg-primary/10 aria-pressed:text-primary">
                <span className="min-w-0 break-words font-semibold">{item.name}</span><span className="shrink-0 tabular-nums text-xs">{item.total_score_out_of_12 == null ? 'Chưa đủ dữ liệu' : item.total_score_out_of_12 + ' / 12'}</span>
              </button></li>)}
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
              {criteria.map(item => <div key={item.key} className="py-2.5"><dt className="flex items-center justify-between gap-2 text-sm font-semibold">{item.label}<span className="tabular-nums text-primary">{selected.scores[item.key] ?? '—'}</span></dt><dd className="mt-1 text-xs leading-relaxed text-muted">{selected.explanations[item.key]}</dd></div>)}
            </dl>
            {selected.evidence_sources.length > 0 && <p className="break-words text-xs text-muted">Nguồn: {selected.evidence_sources.join(', ')}</p>}
            <Button variant="secondary" onClick={() => onSelectOpportunity(selected.sku, selected.name)} rightIcon={<ArrowRight className="size-4" />}>Chuyển sang đối chiếu báo giá</Button>
          </>
        )}
      </Card>
    </section>
  );
}
