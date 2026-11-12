import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import {
  BarChart3,
  Check,
  Package,
  Layers,
  ArrowRight,
  Sparkles,
  RotateCcw,
  Sliders,
  CheckCircle2,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useTheme } from '../../context/ThemeContext';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { DataLabelBadge } from '../common/DataLabelBadge';
import { formatVnd } from '../../utils/formatters';

export interface Opportunity {
  id: string;
  sku: string;
  name: string;
  category: string;
  region: string;
  moq: number;
  unit_price_vnd: number;
  scores: {
    demand: number; // 0-3
    competition: number; // 0-3
    capability: number; // 0-3
    capital: number; // 0-3
  };
  highlight: string;
}

const PRESET_OPPORTUNITIES: Opportunity[] = [
  {
    id: 'opp-1',
    sku: 'BOX-CARTON-EB1',
    name: 'Hộp carton sóng E đóng gói TMĐT',
    category: 'Bao bì vận chuyển',
    region: 'TP.HCM',
    moq: 1000,
    unit_price_vnd: 12000,
    scores: { demand: 3, competition: 2, capability: 3, capital: 3 },
    highlight: 'Nhu cầu đóng gói TMĐT cực cao, dễ tìm nguồn xưởng, vốn giảm MOQ vừa phải.',
  },
  {
    id: 'opp-2',
    sku: 'BAG-PE-PRO02',
    name: 'Túi niêm phong PE dán miệng chống thấm',
    category: 'Vật liệu đóng gói',
    region: 'Toàn quốc',
    moq: 5000,
    unit_price_vnd: 850,
    scores: { demand: 3, competition: 1, capability: 3, capital: 2 },
    highlight: 'Đơn giá rẻ nhưng cạnh tranh giá gắt, giao toàn sàn, MOQ yêu cầu từ 5.000 túi.',
  },
  {
    id: 'opp-3',
    sku: 'BOX-GIFT-LUX03',
    name: 'Hộp quà nắp nam châm âm dương cao cấp',
    category: 'Hộp quà tặng',
    region: 'Hà Nội',
    moq: 500,
    unit_price_vnd: 45000,
    scores: { demand: 2, competition: 3, capability: 2, capital: 1 },
    highlight: 'Biên lợi nhuận cao, phù hợp quà tặng doanh nghiệp, vốn đầu tư lớn.',
  },
];

interface NicheSensitivityChartProps {
  onSelectOpportunity?: (sku: string, name: string) => void;
}

export const NicheSensitivityChart: React.FC<NicheSensitivityChartProps> = ({
  onSelectOpportunity,
}) => {
  const { showToast } = useToast();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [selectedId, setSelectedId] = useState<string>('opp-1');
  const [chartType, setChartType] = useState<'cards' | 'radar'>('cards');

  // Trọng số 4 tiêu chí (0 - 100%) - Mặc định: 25% mỗi tiêu chí
  const [weights, setWeights] = useState({
    demand: 30,
    competition: 25,
    capability: 25,
    capital: 20,
  });

  const totalW = weights.demand + weights.competition + weights.capability + weights.capital;

  const handleResetEqualWeights = () => {
    setWeights({
      demand: 25,
      competition: 25,
      capability: 25,
      capital: 25,
    });
    showToast('Đã cân bằng trọng số cả 4 tiêu chí về 25%', 'info');
  };

  const calculateWeightedScore = (opp: Opportunity) => {
    if (totalW === 0) return 0;
    const s = opp.scores;
    const weighted =
      (s.demand * weights.demand +
        s.competition * weights.competition +
        s.capability * weights.capability +
        s.capital * weights.capital) /
      (3 * totalW);
    return Math.round(weighted * 100);
  };

  // Tìm cơ hội đứng đầu
  const sortedOpps = [...PRESET_OPPORTUNITIES].sort(
    (a, b) => calculateWeightedScore(b) - calculateWeightedScore(a)
  );
  const topOpp = sortedOpps[0];
  const topScore = calculateWeightedScore(topOpp);

  const activeOpp =
    PRESET_OPPORTUNITIES.find((o) => o.id === selectedId) || PRESET_OPPORTUNITIES[0];

  const radarChartData = [
    { subject: 'Nhu Cầu', score: activeOpp.scores.demand, fullMark: 3 },
    { subject: 'Độ Trống Cạnh Tranh', score: activeOpp.scores.competition, fullMark: 3 },
    { subject: 'Năng Lực & Kênh Bán', score: activeOpp.scores.capability, fullMark: 3 },
    { subject: 'Mức An Toàn Vốn', score: activeOpp.scores.capital, fullMark: 3 },
  ];

  const handleSelect = (opp: Opportunity) => {
    setSelectedId(opp.id);
    if (onSelectOpportunity) {
      onSelectOpportunity(opp.sku, opp.name);
      showToast(`Đã chọn cơ hội "${opp.name}" & nạp sang Bước 2`, 'success');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Suggestion Banner */}
      <div className="p-4 rounded-card bg-primary/10 border border-primary/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-caption shadow-xs">
        <div className="flex items-center space-x-2.5">
          <span className="p-1.5 rounded-lg bg-primary text-white shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <div>
            <span className="font-semibold text-fg">
              Gợi ý tối ưu: <strong className="text-primary font-mono">{topOpp.sku}</strong> ({topScore} điểm)
            </span>
            <p className="text-muted text-caption mt-0.5">
              {topOpp.highlight}
            </p>
          </div>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => handleSelect(topOpp)}
          rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
        >
          Chọn ngách này
        </Button>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column (8 cols): Opportunities List & Detail Panel */}
        <div className="lg:col-span-8 space-y-4">
          <Card className="space-y-4">
            {/* Title & View Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
              <div className="flex items-center space-x-2">
                <span className="p-1.5 rounded-lg bg-primary/10 text-primary">
                  <BarChart3 className="w-4 h-4" />
                </span>
                <h3 className="text-body font-semibold text-fg uppercase tracking-wide">
                  So Sánh Cơ Hội Kinh Doanh
                </h3>
              </div>

              <div className="flex items-center space-x-1 bg-bg p-1 rounded-card border border-border text-caption">
                <button
                  onClick={() => setChartType('cards')}
                  className={`px-3 py-1.5 rounded-button font-medium transition-colors cursor-pointer ${
                    chartType === 'cards'
                      ? 'bg-primary text-white font-semibold'
                      : 'text-muted hover:text-fg'
                  }`}
                >
                  Thẻ cơ hội
                </button>
                <button
                  onClick={() => setChartType('radar')}
                  className={`px-3 py-1.5 rounded-button font-medium transition-colors cursor-pointer ${
                    chartType === 'radar'
                      ? 'bg-primary text-white font-semibold'
                      : 'text-muted hover:text-fg'
                  }`}
                >
                  Radar phân tích
                </button>
              </div>
            </div>

            {/* Equal Height Opportunity Cards */}
            {chartType === 'cards' ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {PRESET_OPPORTUNITIES.map((opp) => {
                  const isSelected = selectedId === opp.id;
                  const score = calculateWeightedScore(opp);

                  return (
                    <div
                      key={opp.id}
                      onClick={() => handleSelect(opp)}
                      className={`rounded-card p-4 border transition-all cursor-pointer flex flex-col justify-between space-y-3 relative ${
                        isSelected
                          ? 'border-primary ring-2 ring-primary/20 bg-primary/5 shadow-sm'
                          : 'border-border bg-surface hover:border-primary/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-caption px-2 py-0.5 rounded-full bg-bg border border-border text-muted font-medium">
                          {opp.sku}
                        </span>
                        <span className="font-mono text-body font-bold text-primary">
                          {score}% Điểm
                        </span>
                      </div>

                      <div>
                        <h4 className="text-body font-semibold text-fg leading-snug">
                          {opp.name}
                        </h4>
                        <p className="text-caption text-muted mt-1 leading-relaxed line-clamp-3">
                          {opp.highlight}
                        </p>
                      </div>

                      <div className="space-y-1 pt-1 border-t border-border/60 text-caption font-mono">
                        <div className="flex justify-between items-center text-muted">
                          <span className="font-sans text-caption">MOQ:</span>
                          <span className="text-fg font-medium">{opp.moq.toLocaleString()} cái</span>
                        </div>
                        <div className="flex justify-between items-center text-muted">
                          <span className="font-sans text-caption">Đơn giá:</span>
                          <span className="text-fg font-semibold">{formatVnd(opp.unit_price_vnd)}</span>
                        </div>
                      </div>

                      <Button
                        variant={isSelected ? 'primary' : 'secondary'}
                        size="sm"
                        className="w-full"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelect(opp);
                        }}
                        leftIcon={isSelected ? <Check className="w-3.5 h-3.5" /> : undefined}
                      >
                        {isSelected ? 'Đã chọn' : 'Chọn & Xem chi tiết'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Radar View */
              <div className="py-2 flex flex-col items-center">
                <div className="w-full h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart cx="50%" cy="50%" outerRadius="75%" data={radarChartData}>
                      <PolarGrid stroke={isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'} />
                      <PolarAngleAxis
                        dataKey="subject"
                        tick={{ fontSize: 11, fill: isDark ? '#9AA7B5' : '#475569' }}
                      />
                      <PolarRadiusAxis
                        angle={30}
                        domain={[0, 3]}
                        tick={{ fontSize: 10, fill: isDark ? '#9AA7B5' : '#475569' }}
                      />
                      <Radar
                        name={activeOpp.sku}
                        dataKey="score"
                        stroke="#047857"
                        fill="#047857"
                        fillOpacity={0.4}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
                <span className="text-caption text-muted font-mono">
                  Radar đánh giá 4 khía cạnh cho: <strong className="text-fg">{activeOpp.sku}</strong>
                </span>
              </div>
            )}
          </Card>

          {/* Detail Panel for Selected Opportunity */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <div className="flex items-center space-x-2">
                <span className="font-semibold text-body text-fg">
                  Chi tiết cơ hội: <strong className="font-mono text-primary">{activeOpp.sku}</strong>
                </span>
                <DataLabelBadge label="aggregated" />
              </div>
              <span className="text-caption text-muted">
                Khu vực: <strong className="text-fg">{activeOpp.region}</strong>
              </span>
            </div>

            {/* 4 Score Bars */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-caption">
              <div>
                <div className="flex justify-between text-caption mb-1">
                  <span className="text-muted">1. Nhu cầu thị trường (Demand)</span>
                  <span className="font-mono font-semibold text-fg">{activeOpp.scores.demand}/3</span>
                </div>
                <div className="w-full bg-bg h-2 rounded-full overflow-hidden border border-border">
                  <div
                    className="bg-primary h-full rounded-full transition-all"
                    style={{ width: `${(activeOpp.scores.demand / 3) * 100}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-caption mb-1">
                  <span className="text-muted">2. Độ trống cạnh tranh (Competition)</span>
                  <span className="font-mono font-semibold text-fg">{activeOpp.scores.competition}/3</span>
                </div>
                <div className="w-full bg-bg h-2 rounded-full overflow-hidden border border-border">
                  <div
                    className="bg-info h-full rounded-full transition-all"
                    style={{ width: `${(activeOpp.scores.competition / 3) * 100}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-caption mb-1">
                  <span className="text-muted">3. Năng lực &amp; Kênh bán (Capability)</span>
                  <span className="font-mono font-semibold text-fg">{activeOpp.scores.capability}/3</span>
                </div>
                <div className="w-full bg-bg h-2 rounded-full overflow-hidden border border-border">
                  <div
                    className="bg-warning h-full rounded-full transition-all"
                    style={{ width: `${(activeOpp.scores.capability / 3) * 100}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-caption mb-1">
                  <span className="text-muted">4. Mức an toàn vốn MOQ (Capital)</span>
                  <span className="font-mono font-semibold text-fg">{activeOpp.scores.capital}/3</span>
                </div>
                <div className="w-full bg-bg h-2 rounded-full overflow-hidden border border-border">
                  <div
                    className="bg-danger h-full rounded-full transition-all"
                    style={{ width: `${(activeOpp.scores.capital / 3) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="text-caption text-muted pt-1 leading-relaxed">
              <strong className="text-fg">Nhận định chuyên gia:</strong> {activeOpp.highlight}
            </p>
          </Card>
        </div>

        {/* Right Column (4 cols): Sticky Weight Sliders */}
        <div className="lg:col-span-4 sticky top-20">
          <Card className="space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center space-x-1.5">
                <Sliders className="w-4 h-4 text-primary" />
                <h4 className="text-body font-semibold text-fg">
                  Trọng Số Tiêu Chí
                </h4>
              </div>

              <div className="flex items-center space-x-2">
                <span
                  className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full border ${
                    totalW === 100
                      ? 'bg-success/15 text-success border-success/30'
                      : 'bg-warning/15 text-warning border-warning/30'
                  }`}
                >
                  Tổng: {totalW}%
                </span>
                <button
                  onClick={handleResetEqualWeights}
                  title="Cân bằng đều 25%"
                  className="p-1 text-muted hover:text-fg hover:bg-bg rounded cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <p className="text-caption text-muted">
              Tùy chỉnh mức độ ưu tiên theo chiến lược kinh doanh của bạn.
            </p>

            {/* Sliders */}
            <div className="space-y-3.5 text-caption">
              {/* Slider 1: Demand */}
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-fg font-medium">1. Nhu cầu thị trường</span>
                  <span className="font-mono font-semibold text-primary">{weights.demand}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="50"
                  step="5"
                  value={weights.demand}
                  onChange={(e) => setWeights((prev) => ({ ...prev, demand: Number(e.target.value) }))}
                  className="w-full accent-primary h-1.5 bg-bg rounded-lg cursor-pointer"
                />
              </div>

              {/* Slider 2: Competition */}
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-fg font-medium">2. Độ trống cạnh tranh</span>
                  <span className="font-mono font-semibold text-info">{weights.competition}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="50"
                  step="5"
                  value={weights.competition}
                  onChange={(e) => setWeights((prev) => ({ ...prev, competition: Number(e.target.value) }))}
                  className="w-full accent-info h-1.5 bg-bg rounded-lg cursor-pointer"
                />
              </div>

              {/* Slider 3: Capability */}
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-fg font-medium">3. Năng lực &amp; Kênh bán</span>
                  <span className="font-mono font-semibold text-warning">{weights.capability}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="50"
                  step="5"
                  value={weights.capability}
                  onChange={(e) => setWeights((prev) => ({ ...prev, capability: Number(e.target.value) }))}
                  className="w-full accent-warning h-1.5 bg-bg rounded-lg cursor-pointer"
                />
              </div>

              {/* Slider 4: Capital */}
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-fg font-medium">4. Mức an toàn vốn MOQ</span>
                  <span className="font-mono font-semibold text-danger">{weights.capital}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="50"
                  step="5"
                  value={weights.capital}
                  onChange={(e) => setWeights((prev) => ({ ...prev, capital: Number(e.target.value) }))}
                  className="w-full accent-danger h-1.5 bg-bg rounded-lg cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-border">
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={handleResetEqualWeights}
                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                Cân bằng 25% đều
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
