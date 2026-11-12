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
import { useTheme } from '../../context/ThemeContext';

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
  const { theme } = useTheme();
  const isDark = theme === 'dark';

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
      criteria: 'Nhu Cầu',
      'Hộp carton E': PRESET_OPPORTUNITIES[0].scores.demand,
      'Túi PE niêm phong': PRESET_OPPORTUNITIES[1].scores.demand,
      'Hộp quà cao cấp': PRESET_OPPORTUNITIES[2].scores.demand,
    },
    {
      criteria: 'Cạnh Tranh',
      'Hộp carton E': PRESET_OPPORTUNITIES[0].scores.competition,
      'Túi PE niêm phong': PRESET_OPPORTUNITIES[1].scores.competition,
      'Hộp quà cao cấp': PRESET_OPPORTUNITIES[2].scores.competition,
    },
    {
      criteria: 'Năng Lực',
      'Hộp carton E': PRESET_OPPORTUNITIES[0].scores.capability,
      'Túi PE niêm phong': PRESET_OPPORTUNITIES[1].scores.capability,
      'Hộp quà cao cấp': PRESET_OPPORTUNITIES[2].scores.capability,
    },
    {
      criteria: 'Vốn MOQ',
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
    <div className="glass-panel p-5 rounded-2xl border transition-colors bg-white border-slate-200 dark:bg-[#111827] dark:border-slate-800/80 space-y-5 shadow-sm">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50 flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <BarChart3 className="w-4 h-4" />
            </span>
            <span>So Sánh Cơ Hội Kinh Doanh & Phân Tích Độ Nhạy Trọng Số</span>
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Đánh giá 3 ngách theo khung 4 tiêu chí chuẩn hóa: Nhu cầu (Demand), Cạnh tranh (Competition), Năng lực (Capability), Vốn MOQ (Capital).
          </p>
        </div>

        {/* Chart View Toggle */}
        <div className="flex items-center space-x-1 bg-slate-100 dark:bg-[#090D16] p-1 rounded-xl border border-slate-200 dark:border-slate-800 self-start sm:self-auto text-xs">
          <button
            onClick={() => setChartType('bar')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
              chartType === 'bar'
                ? 'bg-white text-slate-900 dark:bg-slate-800 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Cột Nhóm So Sánh
          </button>
          <button
            onClick={() => setChartType('radar')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
              chartType === 'radar'
                ? 'bg-white text-slate-900 dark:bg-slate-800 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                  ? 'bg-emerald-50/60 dark:bg-slate-800/80 border-emerald-500 shadow-md ring-1 ring-emerald-500/30'
                  : 'bg-slate-50 dark:bg-[#090D16]/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    {opp.sku}
                  </span>
                  <div className="flex items-center space-x-1">
                    <span className="text-sm font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {weightedPct}%
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Điểm</span>
                  </div>
                </div>

                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                  {opp.name}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {opp.highlight}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-mono">
                  <span>MOQ: {opp.moq.toLocaleString()}</span>
                  <span>Đơn giá: {opp.unit_price_vnd.toLocaleString()} VND</span>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelect(opp);
                  }}
                  className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                      : 'bg-slate-200 hover:bg-slate-300 text-slate-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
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
        {/* Chart View (7 cols) with explicit wrapper min-height 280px */}
        <div className="lg:col-span-7 rounded-xl p-4 bg-slate-50 dark:bg-[#090D16]/80 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="w-full h-[280px] min-h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'bar' ? (
                <BarChart data={barChartData} margin={{ top: 10, right: 10, left: -15, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} />
                  <XAxis dataKey="criteria" tick={{ fontSize: 10, fill: isDark ? '#94A3B8' : '#475569' }} />
                  <YAxis domain={[0, 3]} tick={{ fontSize: 10, fill: isDark ? '#94A3B8' : '#475569' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)',
                      color: isDark ? '#F8FAFC' : '#0F172A',
                      borderRadius: '8px',
                      fontSize: '11px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    }}
                    itemStyle={{ color: isDark ? '#F1F5F9' : '#1E293B' }}
                    labelStyle={{ color: isDark ? '#F8FAFC' : '#0F172A', fontWeight: 'bold' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: '4px' }} />
                  <Bar dataKey="Hộp carton E" fill="#10B981" radius={[3, 3, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="Túi PE niêm phong" fill="#6366F1" radius={[3, 3, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="Hộp quà cao cấp" fill="#F59E0B" radius={[3, 3, 0, 0]} maxBarSize={24} />
                </BarChart>
              ) : (
                <RadarChart data={radarChartData} outerRadius="75%">
                  <PolarGrid stroke={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)'} />
                  <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10, fill: isDark ? '#94A3B8' : '#475569' }} />
                  <PolarRadiusAxis domain={[0, 3]} stroke={isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)'} tick={{ fontSize: 9 }} />
                  <Radar
                    name={activeOpp.name}
                    dataKey="score"
                    stroke="#10B981"
                    fill="#10B981"
                    fillOpacity={0.35}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)',
                      color: isDark ? '#F8FAFC' : '#0F172A',
                      borderRadius: '8px',
                      fontSize: '11px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    }}
                    itemStyle={{ color: isDark ? '#F1F5F9' : '#1E293B' }}
                    labelStyle={{ color: isDark ? '#F8FAFC' : '#0F172A', fontWeight: 'bold' }}
                  />
                </RadarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4 Sensitivity Sliders (5 cols) */}
        <div className="lg:col-span-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wide flex items-center space-x-1.5">
              <Sliders className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>Độ Nhạy Trọng Số 4 Tiêu Chí:</span>
            </span>
            <button
              onClick={() => setWeights({ demand: 25, competition: 25, capability: 25, capital: 25 })}
              className="text-[10px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
            >
              Cân bằng 25%
            </button>
          </div>

          {/* Slider 1: Nhu Cầu */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-600 dark:text-slate-400">1. Nhu cầu thị trường (Demand)</span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{weights.demand}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={weights.demand}
              onChange={(e) => setWeights({ ...weights, demand: Number(e.target.value) })}
              className="w-full accent-emerald-500 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>

          {/* Slider 2: Cạnh Tranh */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-600 dark:text-slate-400">2. Độ trống cạnh tranh (Competition)</span>
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{weights.competition}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={weights.competition}
              onChange={(e) => setWeights({ ...weights, competition: Number(e.target.value) })}
              className="w-full accent-indigo-500 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>

          {/* Slider 3: Năng Lực */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-600 dark:text-slate-400">3. Năng lực & Kênh bán (Capability)</span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{weights.capability}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={weights.capability}
              onChange={(e) => setWeights({ ...weights, capability: Number(e.target.value) })}
              className="w-full accent-amber-500 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>

          {/* Slider 4: Vốn MOQ */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-600 dark:text-slate-400">4. Mức an toàn vốn MOQ (Capital)</span>
              <span className="font-mono font-bold text-rose-600 dark:text-rose-400">{weights.capital}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={weights.capital}
              onChange={(e) => setWeights({ ...weights, capital: Number(e.target.value) })}
              className="w-full accent-rose-500 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
