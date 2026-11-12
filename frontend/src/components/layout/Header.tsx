import React from 'react';
import { SystemHealth } from '../../types';

interface HeaderProps {
  health: SystemHealth | null;
  onVerify: () => void;
  isVerifying: boolean;
}

export const Header: React.FC<HeaderProps> = ({ health, onVerify, isVerifying }) => {
  const getBadgeStyle = (state?: string) => {
    switch (state) {
      case 'CONNECTION_VERIFIED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-300';
      case 'KEY_CONFIGURED_UNVERIFIED':
        return 'bg-amber-50 text-amber-700 border-amber-300';
      case 'CONNECTION_ERROR':
        return 'bg-rose-50 text-rose-700 border-rose-300';
      case 'UNCONFIGURED':
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  };

  const getStatusText = (state?: string) => {
    switch (state) {
      case 'CONNECTION_VERIFIED':
        return 'Kết nối Gemini Đã Xác Minh';
      case 'KEY_CONFIGURED_UNVERIFIED':
        return 'Đã Cấu Hình Khóa (Chưa Kiểm Tra)';
      case 'CONNECTION_ERROR':
        return 'Lỗi Kết Nối Gemini';
      case 'UNCONFIGURED':
      default:
        return 'Chưa Cấu Hình Gemini';
    }
  };

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-50 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-bold text-lg shadow-sm">
            V
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-base font-bold text-slate-900 tracking-tight">VIETBIZ GENESIS</h1>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold border border-slate-200">
                v0.3.0
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              Trợ lý AI phân tích cơ hội kinh doanh cho TMĐT Việt Nam • AI Đọc & Giải thích — Code Tính toán — Doanh nghiệp Xác nhận
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <div className={`px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center space-x-2 ${getBadgeStyle(health?.state)}`}>
            <span className="relative flex h-2 w-2">
              {health?.state === 'CONNECTION_VERIFIED' && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              )}
              <span className={`relative inline-flex rounded-full h-2 w-2 ${
                health?.state === 'CONNECTION_VERIFIED' ? 'bg-emerald-500' :
                health?.state === 'KEY_CONFIGURED_UNVERIFIED' ? 'bg-amber-500' :
                health?.state === 'CONNECTION_ERROR' ? 'bg-rose-500' : 'bg-slate-400'
              }`}></span>
            </span>
            <span>{getStatusText(health?.state)}</span>
            <span className="text-[10px] text-slate-400">({health?.model_id || 'gemini-2.5-flash-lite'})</span>
          </div>

          <button
            onClick={onVerify}
            disabled={isVerifying}
            className="px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors disabled:opacity-50"
          >
            {isVerifying ? 'Đang kiểm tra...' : 'Kiểm tra kết nối thật'}
          </button>
        </div>
      </div>
    </header>
  );
};
