import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import {
  Sliders,
  TrendingUp,
  Award,
  ArrowRight,
  Sparkles,
  BarChart3,
  Layers,
  Check,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';

interface Opportunity {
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
    sku: 'BOX-CARTON-E01',
    name: 'Hộp carton sóng E đóng gói TMĐT',
    category: 'Bao bì vận chuyển',
    region: 'TP.HCM',
    moq: 1000,
    unit_price_vnd: 12000,
    scores: { demand: 3, competition: 2, capability: 3, capital: 3 },
    highlight: 'Nhu cầu đóng gói TMĐT cực cao, dễ tìm nguồn xưởng, vốn giam MOQ vừa phải.',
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
    highlight: 'Đơn giá rẻ nhưng cạnh tranh giá gắt gao trên sàn, MOQ yêu cầu từ 5.000 túi.',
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
    highlight: 'Biên lợi nhuận cao, ít đối thủ trực tiếp nhưng vốn giam lớn, phụ thuộc mùa vụ lễ Tết.',
  },
];

interface NicheSensitivityChartProps {
  onSelectOpportunity?: (sku: string, name: string) => void;
}

export const NicheSensitivityChart: React.FC<NicheSensitivityChartProps> = ({
  onSelectOpportunity,
}) => {
  const { showToast } = useToast();
  const [selectedId, setSelectedId] = useState<string>('opp-1');
  const [chartType, setChartType] = useState<'bar' | 'radar'>('bar');

  // Trọng số 4 tiêu chí (0 - 100%)
  const [weights, setWeights] = useState({
    demand: 30,
    competition: 25,
    capability: 25,
    capital: 20,
  });

  const calculateWeightedScore = (opp: Opportunity) => {
    const totalW = weights.demand + weights.competition + weights.capability + weights.capital;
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

  // Data for Grouped Bar Chart
  const barChartData = [
    {
      criteria: 'Nhu Cầu (0-3)',
      'Hộp carton E': PRESET_OPPORTUNITIES[0].scores.demand,
      'Túi PE niêm phong': PRESET_OPPORTUNITIES[1].scores.demand,
      'Hộp quà cao cấp': PRESET_OPPORTUNITIES[2].scores.demand,
    },
    {
      criteria: 'Cạnh Tranh (0-3)',
      'Hộp carton E': PRESET_OPPORTUNITIES[0].scores.competition,
      'Túi PE niêm phong': PRESET_OPPORTUNITIES[1].scores.competition,
      'Hộp quà cao cấp': PRESET_OPPORTUNITIES[2].scores.competition,
    },
    {
      criteria: 'Năng Lực (0-3)',
      'Hộp carton E': PRESET_OPPORTUNITIES[0].scores.capability,
      'Túi PE niêm phong': PRESET_OPPORTUNITIES[1].scores.capability,
      'Hộp quà cao cấp': PRESET_OPPORTUNITIES[2].scores.capability,
    },
    {
      criteria: 'Vốn MOQ (0-3)',
      'Hộp carton E': PRESET_OPPORTUNITIES[0].scores.capital,
      'Túi PE niêm phong': PRESET_OPPORTUNITIES[1].scores.capital,
      'Hộp quà cao cấp': PRESET_OPPORTUNITIES[2].scores.capital,
    },
  ];

  // Data for Radar Chart
  const activeOpp = PRESET_OPPORTUNITIES.find((o) => o.id === selectedId) || PRESET_OPPORTUNITIES[0];
  const radarChartData = [
    { subject: 'Nhu Cầu', score: activeOpp.scores.demand, fullMark: 3 },
    { subject: 'Ít Cạnh Tranh', score: activeOpp.scores.competition, fullMark: 3 },
    { subject: 'Năng Lực Vận Hành', score: activeOpp.scores.capability, fullMark: 3 },
    { subject: 'An Toàn Vốn (MOQ)', score: activeOpp.scores.capital, fullMark: 3 },
  ];

  const handleSelect = (opp: Opportunity) => {
    setSelectedId(opp.id);
    if (onSelectOpportunity) {
      onSelectOpportunity(opp.sku, opp.name);
      showToast(`Đã chọn cơ hội "${opp.name}" & nạp sang MORPHOS`, 'success');
    }
  };

  return (
    <div className="p-5 rounded-2xl border transition-colors glass-panel-dark dark:glass-panel-dark light:glass-panel-light space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <h3 className="text-sm font-bold text-white dark:text-white light:text-slate-900 tracking-tight flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <BarChart3 className="w-4 h-4" />
            </span>
            <span>So Sánh Cơ Hội Kinh Doanh & Phân Tích Độ Nhạy Trọng Số</span>
          </h3>
          <p className="text-xs text-slate-400 dark:text-slate-400 light:text-slate-500 mt-0.5">
            Đánh giá 3 ngách theo khung 4 tiêu chí chuẩn hóa: Nhu cầu (Demand), Cạnh tranh (Competition), Năng lực (Capability), Vốn MOQ (Capital).
          </p>
        </div>

        {/* Chart View Toggle */}
        <div className="flex items-center space-x-1 bg-obsidian-900 dark:bg-obsidian-900 light:bg-slate-100 p-1 rounded-xl border border-white/[0.06] self-start sm:self-auto text-xs">
          <button
            onClick={() => setChartType('bar')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
              chartType === 'bar'
                ? 'bg-obsidian-800 dark:bg-obsidian-800 light:bg-white text-white dark:text-white light:text-slate-900 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Cột Nhóm So Sánh
          </button>
          <button
            onClick={() => setChartType('radar')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
              chartType === 'radar'
                ? 'bg-obsidian-800 dark:bg-obsidian-800 light:bg-white text-white dark:text-white light:text-slate-900 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Radar Ngách Chọn
          </button>
        </div>
      </div>

      {/* 3 Opportunity Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {PRESET_OPPORTUNITIES.map((opp) => {
          const isSelected = selectedId === opp.id;
          const weightedPct = calculateWeightedScore(opp);
          return (
            <div
              key={opp.id}
              onClick={() => setSelectedId(opp.id)}
              className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
                isSelected
                  ? 'bg-obsidian-800/90 dark:bg-obsidian-800/90 light:bg-white border-emerald-500/50 shadow-glass-glow'
                  : 'bg-obsidian-850/60 dark:bg-obsidian-850/60 light:bg-slate-50 border-white/[0.06] hover:border-white/20'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded font-bold bg-white/[0.06] text-slate-300">
                    {opp.sku}
                  </span>
                  <div className="flex items-center space-x-1">
                    <span className="text-xs font-mono font-bold text-emerald-400">
                      {weightedPct}%
                    </span>
                    <span className="text-[10px] text-slate-400">Điểm</span>
                  </div>
                </div>

                <h4 className="text-xs font-bold text-white dark:text-white light:text-slate-900 leading-snug">
                  {opp.name}
                </h4>
                <p className="text-[11px] text-slate-400 dark:text-slate-400 light:text-slate-600 mt-1 leading-relaxed">
                  {opp.highlight}
                </p>
              </div>

              <div className="pt-2 border-t border-white/[0.04] space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span>MOQ: {opp.moq.toLocaleString()}</span>
                  <span>Đơn giá: {opp.unit_price_vnd.toLocaleString()} VND</span>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelect(opp);
                  }}
                  className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                      : 'bg-white/10 dark:bg-white/10 light:bg-slate-200 hover:bg-white/20 text-slate-200 dark:text-slate-200 light:text-slate-800'
                  }`}
                >
                  <span>Chọn & Sang MORPHOS</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Visual & Sensitivity Sliders Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
        {/* Chart View (7 cols) */}
        <div className="lg:col-span-7 h-72 rounded-xl p-3 bg-obsidian-900/60 dark:bg-obsidian-900/60 light:bg-slate-50 border border-white/[0.04]">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'bar' ? (
              <BarChart data={barChartData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="criteria" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                <YAxis domain={[0, 3]} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111622',
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: '4px' }} />
                <Bar dataKey="Hộp carton E" fill="#10B981" radius={[3, 3, 0, 0]} maxBarSize={24} />
                <Bar dataKey="Túi PE niêm phong" fill="#6366F1" radius={[3, 3, 0, 0]} maxBarSize={24} />
                <Bar dataKey="Hộp quà cao cấp" fill="#F59E0B" radius={[3, 3, 0, 0]} maxBarSize={24} />
              </BarChart>
            ) : (
              <RadarChart data={radarChartData} outerRadius="75%">
                <PolarGrid stroke="rgba(255,255,255,0.1)" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                <PolarRadiusAxis domain={[0, 3]} stroke="rgba(255,255,255,0.1)" tick={{ fontSize: 9 }} />
                <Radar
                  name={activeOpp.name}
                  dataKey="score"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.3}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111622',
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
              </RadarChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* 4 Sensitivity Sliders (5 cols) */}
        <div className="lg:col-span-5 p-4 rounded-xl bg-obsidian-900/60 dark:bg-obsidian-900/60 light:bg-slate-50 border border-white/[0.04] space-y-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300 dark:text-slate-300 light:text-slate-800 uppercase tracking-wide flex items-center space-x-1.5">
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              <span>Độ Nhạy Trọng Số 4 Tiêu Chí:</span>
            </span>
            <button
              onClick={() => setWeights({ demand: 25, competition: 25, capability: 25, capital: 25 })}
              className="text-[10px] text-slate-400 hover:text-white underline cursor-pointer"
            >
              Cân bằng 25%
            </button>
          </div>

          {/* Slider 1: Nhu Cầu */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">1. Nhu cầu thị trường (Demand)</span>
              <span className="font-mono font-bold text-emerald-400">{weights.demand}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="50"
              value={weights.demand}
              onChange={(e) => setWeights({ ...weights, demand: Number(e.target.value) })}
              className="w-full accent-emerald-500 h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />
          </div>

          {/* Slider 2: Cạnh Tranh */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">2. Độ trống cạnh tranh (Competition)</span>
              <span className="font-mono font-bold text-indigo-400">{weights.competition}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="50"
              value={weights.competition}
              onChange={(e) => setWeights({ ...weights, competition: Number(e.target.value) })}
              className="w-full accent-indigo-500 h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />
          </div>

          {/* Slider 3: Năng Lực */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">3. Năng lực & Kênh bán (Capability)</span>
              <span className="font-mono font-bold text-amber-400">{weights.capability}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="50"
              value={weights.capability}
              onChange={(e) => setWeights({ ...weights, capability: Number(e.target.value) })}
              className="w-full accent-amber-500 h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />
          </div>

          {/* Slider 4: Vốn */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">4. Mức an toàn vốn MOQ (Capital)</span>
              <span className="font-mono font-bold text-rose-400">{weights.capital}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="50"
              value={weights.capital}
              onChange={(e) => setWeights({ ...weights, capital: Number(e.target.value) })}
              className="w-full accent-rose-500 h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
