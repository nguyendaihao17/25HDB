import React from 'react';
import { SystemHealth } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import {
  Sun,
  Moon,
  Bell,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

interface HeaderProps {
  health: SystemHealth | null;
  onVerify: () => void;
  isVerifying: boolean;
  activeTab: 'step1' | 'step2' | 'step3' | 'benchmark';
  onSelectTab: (tab: 'step1' | 'step2' | 'step3' | 'benchmark') => void;
}

export const Header: React.FC<HeaderProps> = ({
  health,
  onVerify,
  isVerifying,
  activeTab,
  onSelectTab,
}) => {
  const { theme, toggleTheme } = useTheme();

  const isVerified = health?.state === 'CONNECTION_VERIFIED';
  const isKeyConfigured = health?.state === 'KEY_CONFIGURED_UNVERIFIED';

  const steps = [
    { id: 'step1', num: '01', title: 'Thị Trường & Ngách' },
    { id: 'step2', num: '02', title: 'Đối Chiếu Báo Giá' },
    { id: 'step3', num: '03', title: 'Động Cơ MORPHOS' },
    { id: 'benchmark', num: '04', title: '20 Ca Đối Chứng' },
  ] as const;

  return (
    <header className="sticky top-0 z-30 w-full border-b backdrop-blur-md transition-colors duration-200 bg-white/95 border-slate-200 dark:bg-[#080C12]/95 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Topbar Row (h-16) */}
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Left: Product Name & Version Badge */}
          <div className="flex items-center space-x-3">
            <span className="font-extrabold text-[17px] tracking-tight text-slate-900 dark:text-slate-100 font-sans">
              VIETBIZ <span className="text-emerald-700 dark:text-emerald-400">GENESIS</span>
            </span>
            <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/80">
              v0.3 · PRO
            </span>
          </div>

          {/* Right Actions: API Connection + Bell + Theme + Avatar */}
          <div className="flex items-center space-x-3">
            {/* AI Connection Pill */}
            <div
              className={`hidden sm:flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-mono border transition-all ${
                isVerified
                  ? 'bg-emerald-50/90 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                  : isKeyConfigured
                  ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                  : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isVerified
                    ? 'bg-emerald-500 animate-pulse'
                    : isKeyConfigured
                    ? 'bg-amber-500'
                    : 'bg-slate-400'
                }`}
              />

              <span className="font-sans font-medium text-xs">
                {isVerified ? (
                  <span className="flex items-center space-x-1.5">
                    <span>Gemini 2.5 • Sẵn sàng</span>
                    <span className="opacity-60 text-[11px] font-mono">• 18ms</span>
                  </span>
                ) : isKeyConfigured ? (
                  'Khóa Đã Cấu Hình'
                ) : (
                  'Chưa Cấu Hình AI'
                )}
              </span>

              <button
                onClick={onVerify}
                disabled={isVerifying}
                title="Kiểm tra kết nối trực tiếp đến Google AI Studio"
                className="ml-1 text-xs font-sans font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline cursor-pointer disabled:opacity-50"
              >
                {isVerifying ? '...' : 'Xác minh'}
              </button>
            </div>

            {/* Notification Bell with red dot */}
            <button
              className="relative p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Thông báo"
              aria-label="Thông báo"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#080C12]" />
            </button>

            {/* Theme Toggle (Light / Dark) */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Chuyển chế độ hiển thị"
              title={theme === 'dark' ? 'Chuyển sang Giao diện Sáng (Light)' : 'Chuyển sang Giao diện Tối (Dark)'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-emerald-700" />
              )}
            </button>

            {/* User Avatar Circle */}
            <div className="w-8 h-8 rounded-full bg-emerald-800 text-white font-bold text-xs flex items-center justify-center shadow-xs cursor-pointer select-none">
              H
            </div>
          </div>
        </div>

        {/* Stepper Navigation Row (Sub-header) */}
        <nav className="flex space-x-2 py-2.5 overflow-x-auto border-t border-slate-100 dark:border-slate-800/80 no-scrollbar">
          {steps.map((s) => {
            const isActive = activeTab === s.id;
            return (
              <button
                key={s.id}
                onClick={() => onSelectTab(s.id)}
                className={`flex items-center space-x-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-200/90 shadow-xs dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-700/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full inline-flex items-center justify-center font-bold font-mono text-[10px] ${
                    isActive
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {s.num}
                </span>
                <span className="font-sans font-medium">{s.title}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
