import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import {
  TrendingUp,
  BarChart3,
  Check,
  CheckCircle2,
  Package,
  Layers,
  ArrowRight,
  Target,
  ChevronDown,
  Coins,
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
    sku: 'BOX-CARTON-EB1',
    name: 'Hộp carton sóng E đóng gói TMBT',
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
  const [chartType, setChartType] = useState<'highlight' | 'barchart' | 'radar'>('highlight');

  // Trọng số 4 tiêu chí (0 - 100%) - Mặc định theo ảnh mẫu: 36%, 25%, 25%, 20%
  const [weights, setWeights] = useState({
    demand: 36,
    competition: 25,
    capability: 25,
    capital: 20,
  });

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

  // Grouped Bar Chart Data
  const groupedBarData = [
    { criterion: 'Nhu cầu', 'BOX-CARTON-EB1': 3, 'BAG-PE-PRO02': 3, 'BOX-GIFT-LUX03': 2 },
    { criterion: 'Độ trống', 'BOX-CARTON-EB1': 2, 'BAG-PE-PRO02': 1, 'BOX-GIFT-LUX03': 3 },
    { criterion: 'Năng lực', 'BOX-CARTON-EB1': 3, 'BAG-PE-PRO02': 3, 'BOX-GIFT-LUX03': 2 },
    { criterion: 'An toàn vốn', 'BOX-CARTON-EB1': 3, 'BAG-PE-PRO02': 2, 'BOX-GIFT-LUX03': 1 },
  ];

  // Data for Radar Chart
  const activeOpp = PRESET_OPPORTUNITIES.find((o) => o.id === selectedId) || PRESET_OPPORTUNITIES[0];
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
      showToast(`Đã chọn cơ hội "${opp.name}" & nạp sang MORPHOS`, 'success');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Opportunity Cards Section */}
      <div className="p-6 rounded-3xl border transition-colors bg-white border-slate-200 dark:bg-[#0F1622] dark:border-slate-800 dark:border-t-slate-700/60 space-y-5 shadow-fintech">
        {/* Title Bar & View Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200/80 dark:border-emerald-800/80 shadow-xs">
              <BarChart3 className="w-4 h-4 stroke-[2.5]" />
            </div>
            <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              So Sánh Cơ Hội Kinh Doanh &amp; Phân Tích Độ Nhạy
            </h3>
          </div>

          {/* Toggle Button Group: Cơ hội nổi bật vs Biểu đồ cột vs Radar */}
          <div className="flex items-center space-x-1 bg-slate-100 dark:bg-[#080C12] p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
            <button
              onClick={() => setChartType('highlight')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all flex items-center space-x-1.5 cursor-pointer ${
                chartType === 'highlight'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Cơ hội nổi bật</span>
            </button>
            <button
              onClick={() => setChartType('barchart')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all flex items-center space-x-1.5 cursor-pointer ${
                chartType === 'barchart'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Biểu đồ cột</span>
            </button>
            <button
              onClick={() => setChartType('radar')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all flex items-center space-x-1.5 cursor-pointer ${
                chartType === 'radar'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Radar</span>
            </button>
          </div>
        </div>

        {/* 3 Opportunity Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PRESET_OPPORTUNITIES.map((opp) => {
            const isSelected = selectedId === opp.id;
            const weightedPct = calculateWeightedScore(opp);
            return (
              <div
                key={opp.id}
                onClick={() => setSelectedId(opp.id)}
                className={`p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between space-y-4 relative ${
                  isSelected
                    ? 'bg-white dark:bg-[#0F1622] border-2 border-emerald-600 shadow-md ring-1 ring-emerald-600/20'
                    : 'bg-white dark:bg-[#0F1622] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs'
                }`}
              >
                {/* Floating Checkmark Badge on Selected Card */}
                {isSelected && (
                  <div className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-md">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
                )}

                <div>
                  {/* Top Bar: SKU and Score */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs px-2.5 py-1 rounded-md font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80">
                      {opp.sku}
                    </span>
                    <span className="text-sm font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {weightedPct}% Điểm
                    </span>
                  </div>

                  {/* Title & Description */}
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug mt-2">
                    {opp.name}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                    {opp.highlight}
                  </p>
                </div>

                {/* Footer MOQ & Unit Price */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-mono">
                    <span className="flex items-center space-x-1.5">
                      <Package className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>MOQ: <strong className="text-slate-800 dark:text-slate-200 tabular-nums">{opp.moq.toLocaleString()}</strong></span>
                    </span>
                    <span className="flex items-center space-x-1.5">
                      <Coins className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Đơn giá: <strong className="text-slate-800 dark:text-slate-200 tabular-nums">{opp.unit_price_vnd.toLocaleString()} VND</strong></span>
                    </span>
                  </div>

                  {/* Action Button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelect(opp);
                    }}
                    className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Đã chọn</span>
                      </>
                    ) : (
                      <>
                        <span>Chọn &amp; Xem chi tiết</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Bottom Row: 8 Cols Sliders/Charts + 4 Cols Analysis Result (theo mẫu ảnh) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column (8 cols): Độ Nhạy Trọng Số & Tiêu Chí / Biểu đồ */}
        <div className="lg:col-span-8 p-6 rounded-3xl border bg-white border-slate-200 dark:bg-[#0F1622] dark:border-slate-800 dark:border-t-slate-700/60 space-y-4 shadow-fintech">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200/80 dark:border-emerald-800/80">
                <BarChart3 className="w-3.5 h-3.5 stroke-[2.5]" />
              </div>
              <h4 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                {chartType === 'barchart'
                  ? 'So Sánh 4 Tiêu Chí Giữa Các Ngách Hàng'
                  : chartType === 'radar'
                  ? `Biểu Đồ Radar: ${activeOpp.name}`
                  : 'Độ Nhạy Trọng Số & Tiêu Chí'}
              </h4>
            </div>

            {chartType === 'highlight' && (
              <button
                onClick={handleResetEqualWeights}
                className="px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center space-x-1 cursor-pointer transition-colors"
              >
                <span>Cân bằng 25%</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Conditional Views: Radar View, Bar Chart View, or 4 Sliders */}
          {chartType === 'barchart' ? (
            <div className="w-full h-[280px] min-h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={groupedBarData} margin={{ top: 15, right: 15, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} />
                  <XAxis dataKey="criterion" tick={{ fontSize: 11, fill: isDark ? '#CBD5E1' : '#475569' }} />
                  <YAxis domain={[0, 3]} ticks={[0, 1, 2, 3]} tick={{ fontSize: 10, fill: isDark ? '#CBD5E1' : '#475569' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0F1622' : '#FFFFFF',
                      borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)',
                      color: isDark ? '#F8FAFC' : '#0F172A',
                      borderRadius: '8px',
                      fontSize: '11px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                  <Bar dataKey="BOX-CARTON-EB1" name="BOX-CARTON-EB1" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="BAG-PE-PRO02" name="BAG-PE-PRO02" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="BOX-GIFT-LUX03" name="BOX-GIFT-LUX03" fill="#F59E0B" radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : chartType === 'radar' ? (
            <div className="w-full h-[280px] min-h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarChartData} outerRadius="75%">
                  <PolarGrid stroke={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)'} />
                  <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: isDark ? '#CBD5E1' : '#334155', fontWeight: 600 }} />
                  <PolarRadiusAxis domain={[0, 3]} stroke={isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)'} tick={{ fontSize: 9 }} />
                  <Radar
                    name={activeOpp.name}
                    dataKey="score"
                    stroke="#047857"
                    fill="#10B981"
                    fillOpacity={0.35}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0F1622' : '#FFFFFF',
                      borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)',
                      color: isDark ? '#F8FAFC' : '#0F172A',
                      borderRadius: '12px',
                      fontSize: '11px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              {/* Slider 1: Demand (Green) */}
              <div className="flex items-center justify-between gap-4 text-xs">
                <span className="w-56 font-medium text-slate-800 dark:text-slate-200">
                  1. Nhu cầu thị trường (Demand)
                </span>
                <div className="flex-1 relative flex items-center">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={weights.demand}
                    onChange={(e) => setWeights({ ...weights, demand: Number(e.target.value) })}
                    className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-emerald-500 bg-slate-100 dark:bg-slate-800"
                  />
                </div>
                <span className="w-12 text-right font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md">
                  {weights.demand}%
                </span>
              </div>

              {/* Slider 2: Competition (Blue) */}
              <div className="flex items-center justify-between gap-4 text-xs">
                <span className="w-56 font-medium text-slate-800 dark:text-slate-200">
                  2. Độ trống cạnh tranh (Competition)
                </span>
                <div className="flex-1 relative flex items-center">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={weights.competition}
                    onChange={(e) => setWeights({ ...weights, competition: Number(e.target.value) })}
                    className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-blue-500 bg-slate-100 dark:bg-slate-800"
                  />
                </div>
                <span className="w-12 text-right font-mono font-bold tabular-nums text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded-md">
                  {weights.competition}%
                </span>
              </div>

              {/* Slider 3: Capability (Orange) */}
              <div className="flex items-center justify-between gap-4 text-xs">
                <span className="w-56 font-medium text-slate-800 dark:text-slate-200">
                  3. Năng lực &amp; Kênh bán (Capability)
                </span>
                <div className="flex-1 relative flex items-center">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={weights.capability}
                    onChange={(e) => setWeights({ ...weights, capability: Number(e.target.value) })}
                    className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-amber-500 bg-slate-100 dark:bg-slate-800"
                  />
                </div>
                <span className="w-12 text-right font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-md">
                  {weights.capability}%
                </span>
              </div>

              {/* Slider 4: Capital (Red) */}
              <div className="flex items-center justify-between gap-4 text-xs">
                <span className="w-56 font-medium text-slate-800 dark:text-slate-200">
                  4. Mức an toàn vốn MOQ (Capital)
                </span>
                <div className="flex-1 relative flex items-center">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={weights.capital}
                    onChange={(e) => setWeights({ ...weights, capital: Number(e.target.value) })}
                    className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-rose-500 bg-slate-100 dark:bg-slate-800"
                  />
                </div>
                <span className="w-12 text-right font-mono font-bold tabular-nums text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded-md">
                  {weights.capital}%
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right Column (4 cols): Kết quả phân tích */}
        <div className="lg:col-span-4 p-6 rounded-3xl border bg-white border-slate-200 dark:bg-[#0F1622] dark:border-slate-800 dark:border-t-slate-700/60 shadow-fintech flex flex-col items-center justify-between text-center space-y-4">
          <div className="space-y-3 pt-2">
            {/* Bullseye / Target Icon */}
            <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-inner">
              <Target className="w-8 h-8 stroke-[2.2]" />
            </div>

            <h4 className="text-[15px] font-bold text-slate-900 dark:text-white">
              Kết quả phân tích
            </h4>

            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xs leading-relaxed">
              Hệ thống đã tìm thấy 3 cơ hội phù hợp với tiêu chí của bạn.
            </p>
          </div>

          <button
            onClick={() => handleSelect(activeOpp)}
            className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs transition-all shadow-sm flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <span>Xem báo cáo chi tiết</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
