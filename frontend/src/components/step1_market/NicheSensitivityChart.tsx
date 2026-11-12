import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { api } from '../../services/api';
import { NicheScoreResponse } from '../../types';

export const NicheSensitivityChart: React.FC = () => {
  // Trọng số 4 tiêu chí (mặc định bằng nhau: 0.25)
  const [weights, setWeights] = useState({
    demand: 25,
    competition: 25,
    capability: 25,
    capital: 25,
  });

  const [candidate, setCandidate] = useState({
    sku: 'BOX-CARTON-E01',
    name: 'Hộp carton sóng E đóng gói TMĐT',
    category: 'Bao bì đóng gói',
    region: 'TP.HCM',
    moq: 1000,
    unit_price_vnd: 12000,
    working_capital_vnd: 50000000,
    industry_growth_positive: true,
    search_trend_non_declining: true,
    competitor_count: 12,
    competitor_threshold_defined: true,
    has_supply_source: true,
    has_sales_channel: true,
  });

  const [scoreResult, setScoreResult] = useState<NicheScoreResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleScore = async () => {
    setIsLoading(true);
    try {
      const res = await api.scoreNiche(candidate);
      setScoreResult(res);
    } catch (e: any) {
      alert(`Lỗi: ${e.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Tính điểm có trọng số
  const getWeightedTotal = () => {
    if (!scoreResult || !scoreResult.all_four_criteria_complete) return null;
    const s = scoreResult.scores;
    const w = weights;
    const totalWeight = w.demand + w.competition + w.capability + w.capital;
    if (totalWeight === 0) return 0;

    const weighted =
      ((s.demand || 0) * (w.demand / totalWeight) +
        (s.competition || 0) * (w.competition / totalWeight) +
        (s.capability || 0) * (w.capability / totalWeight) +
        (s.capital || 0) * (w.capital / totalWeight)) /
      3.0; // chuẩn hóa về thang 100%
    return (weighted * 100).toFixed(1);
  };

  const chartData = scoreResult
    ? [
        {
          name: 'Nhu Cầu (Demand)',
          score: scoreResult.scores.demand ?? 0,
          weight: weights.demand,
          max: 3,
        },
        {
          name: 'Cạnh Tranh (Competition)',
          score: scoreResult.scores.competition ?? 0,
          weight: weights.competition,
          max: 3,
        },
        {
          name: 'Năng Lực (Capability)',
          score: scoreResult.scores.capability ?? 0,
          weight: weights.capability,
          max: 3,
        },
        {
          name: 'Vốn (Capital Tie-up)',
          score: scoreResult.scores.capital ?? 0,
          weight: weights.capital,
          max: 3,
        },
      ]
    : [];

  return (
    <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
            <span>📊</span>
            <span>Chức Năng A: Sàng Lọc Ngách 4 Tiêu Chí & Phân Tích Độ Nhạy Trọng Số</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Mỗi tiêu chí chấm từ 0 đến 3 điểm (tối đa 12 điểm). Điều chỉnh thanh trượt trọng số để xem mức độ ảnh hưởng của từng tiêu chí.
          </p>
        </div>
        <button
          onClick={handleScore}
          disabled={isLoading}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-md shadow-xs transition-colors"
        >
          {isLoading ? 'Đang chấm điểm...' : 'Chấm Điểm Ngách Này'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Weight Sliders & Inputs */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold text-slate-700 uppercase">Thanh Trượt Trọng Số Ưu Tiên (%)</h4>
          <div className="space-y-3 bg-slate-50 p-4 rounded-md border border-slate-200 text-xs">
            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Trọng số Nhu Cầu:</span>
                <span className="font-bold">{weights.demand}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={weights.demand}
                onChange={(e) => setWeights({ ...weights, demand: parseInt(e.target.value) })}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Trọng số Cạnh Tranh:</span>
                <span className="font-bold">{weights.competition}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={weights.competition}
                onChange={(e) => setWeights({ ...weights, competition: parseInt(e.target.value) })}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Trọng số Năng Lực Cung Ứng:</span>
                <span className="font-bold">{weights.capability}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={weights.capability}
                onChange={(e) => setWeights({ ...weights, capability: parseInt(e.target.value) })}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Trọng số Chiếm Dụng Vốn:</span>
                <span className="font-bold">{weights.capital}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={weights.capital}
                onChange={(e) => setWeights({ ...weights, capital: parseInt(e.target.value) })}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
              />
            </div>
          </div>

          {scoreResult && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs space-y-1">
              <div className="font-bold text-emerald-800">
                Tổng điểm thô: {scoreResult.total_score_out_of_12} / 12 điểm
              </div>
              <div className="font-bold text-emerald-700">
                Điểm quy đổi theo trọng số tùy chỉnh: {getWeightedTotal()} / 100%
              </div>
              {scoreResult.capital_tie_up_ratio && (
                <div className="text-slate-600">
                  Tỷ lệ chiếm dụng vốn MOQ / Vốn lưu động: {(scoreResult.capital_tie_up_ratio * 100).toFixed(1)}%
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Bar Chart */}
        <div>
          <h4 className="text-xs font-bold text-slate-700 uppercase mb-3">Biểu Đồ Điểm 4 Tiêu Chí (0 - 3 Điểm)</h4>
          {scoreResult ? (
            <div className="h-64 bg-slate-50 p-2 rounded-md border border-slate-200">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" />
                  <YAxis domain={[0, 3]} ticks={[0, 1, 2, 3]} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="score" fill="#059669" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.score === 3 ? '#059669' : entry.score === 2 ? '#10b981' : '#f59e0b'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center bg-slate-50 border border-dashed border-slate-300 rounded-md text-xs text-slate-400">
              Nhấn "Chấm Điểm Ngách Này" để xem biểu đồ 4 tiêu chí
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
