import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { ChartPayload } from '../types';

interface Props {
  payload: ChartPayload;
}

export const ChartRenderer: React.FC<Props> = ({ payload }) => {
  const isLine = payload.chart_type === 'line';
  const keys = payload.data.length > 0 
    ? Object.keys(payload.data[0]).filter(k => k !== 'label')
    : [];

  const colors = ['#16a34a', '#2563eb', '#d97706', '#dc2626', '#9333ea'];

  return (
    <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm mt-3">
      <div className="mb-4">
        <h4 className="text-base font-semibold text-slate-800">{payload.title}</h4>
        {payload.description && (
          <p className="text-xs text-slate-500 mt-0.5">{payload.description}</p>
        )}
      </div>

      <div className="w-full h-64">
        <ResponsiveContainer width="100%" height="100%">
          {isLine ? (
            <LineChart data={payload.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" stroke="#64748b" fontSize={12} />
              <YAxis stroke="#64748b" fontSize={12} />
              <Tooltip />
              <Legend />
              {keys.map((k, i) => (
                <Line
                  key={k}
                  type="monotone"
                  dataKey={k}
                  stroke={colors[i % colors.length]}
                  strokeWidth={2}
                  dot={{ r: 4 }}
                />
              ))}
            </LineChart>
          ) : (
            <BarChart data={payload.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" stroke="#64748b" fontSize={12} />
              <YAxis stroke="#64748b" fontSize={12} />
              <Tooltip />
              <Legend />
              {keys.map((k, i) => (
                <Bar
                  key={k}
                  dataKey={k}
                  fill={colors[i % colors.length]}
                  radius={[4, 4, 0, 0]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      <div className="mt-3 text-right">
        <span className="text-[11px] text-slate-400 bg-slate-50 px-2.5 py-1 rounded border border-slate-100">
          Nguồn: {payload.source_citation}
        </span>
      </div>
    </div>
  );
};
