import React from 'react';
import { SystemHealth } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import {
  Sun,
  Moon,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  FileCheck2,
  Compass,
  TrendingUp,
  FlaskConical,
  Zap,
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
    { id: 'step1', num: '01', title: 'Thị Trường & Ngách', icon: Compass },
    { id: 'step2', num: '02', title: 'Đối Chiếu Báo Giá', icon: FileCheck2 },
    { id: 'step3', num: '03', title: 'Động Cơ MORPHOS', icon: TrendingUp },
    { id: 'benchmark', num: '04', title: '20 Ca Đối Chứng', icon: FlaskConical },
  ] as const;

  return (
    <header className="sticky top-0 z-40 w-full border-b backdrop-blur-md transition-colors duration-200 bg-white/95 border-slate-200 dark:bg-[#090D16]/95 dark:border-slate-800/80 shadow-sm">
      {/* Top Navbar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Logo & Brand Identity */}
          <div className="flex items-center space-x-3 shrink-0">
            <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 overflow-hidden shadow-inner">
              <img
                src="/logo.jpg"
                alt="VietBiz Genesis"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  e.currentTarget.parentElement!.innerHTML =
                    '<span class="text-emerald-600 dark:text-emerald-400 font-extrabold text-lg tracking-tighter">VG</span>';
                }}
              />
            </div>

            <div>
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-base tracking-tight text-slate-900 dark:text-slate-50 font-sans">
                  VIETBIZ <span className="text-amber-600 dark:text-amber-400">GENESIS</span>
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                  v0.3 PROD
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 hidden sm:block truncate max-w-xs md:max-w-md">
                Trợ lý AI phân tích cơ hội kinh doanh & thẩm định dòng tiền TMĐT
              </p>
            </div>
          </div>

          {/* Quick Start Shortcuts (3 Lối tắt Khởi đầu) */}
          <div className="hidden xl:flex items-center space-x-1.5 bg-slate-100 dark:bg-[#111827] p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-2 flex items-center space-x-1">
              <Zap className="w-3 h-3 text-amber-500 dark:text-amber-400" />
              <span>Lối tắt:</span>
            </span>

            <button
              onClick={() => onSelectTab('step2')}
              className="px-2.5 py-1 rounded-lg text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800 transition-all font-medium flex items-center space-x-1 cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>Kiểm tra báo giá</span>
            </button>

            <button
              onClick={() => onSelectTab('step1')}
              className="px-2.5 py-1 rounded-lg text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800 transition-all font-medium flex items-center space-x-1 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
              <span>Tìm hiểu thị trường</span>
            </button>

            <button
              onClick={() => onSelectTab('step3')}
              className="px-2.5 py-1 rounded-lg text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800 transition-all font-medium flex items-center space-x-1 cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Đánh giá dòng tiền</span>
            </button>
          </div>

          {/* Right Status Pill & Theme Switcher */}
          <div className="flex items-center space-x-2.5">
            {/* AI Connection Pill */}
            <div
              className={`flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-mono border backdrop-blur-md transition-all ${
                isVerified
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : isKeyConfigured
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                  : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              <div
                className={`w-2 h-2 rounded-full ${
                  isVerified
                    ? 'bg-emerald-500 animate-pulse'
                    : isKeyConfigured
                    ? 'bg-amber-500'
                    : 'bg-slate-400'
                }`}
              />

              <span className="font-sans font-medium text-[11px] hidden sm:inline">
                {isVerified ? (
                  <span className="flex items-center space-x-1">
                    <span>Gemini 2.5 • Sẵn sàng</span>
                    <span className="opacity-60 text-[10px]">• 18ms</span>
                  </span>
                ) : isKeyConfigured ? (
                  'Khóa Đã Cấu Hình • Chưa Kiểm Tra'
                ) : (
                  'Chưa Cấu Hình Gemini'
                )}
              </span>

              <button
                onClick={onVerify}
                disabled={isVerifying}
                title="Kiểm tra kết nối trực tiếp đến Google AI Studio"
                className="ml-1 text-[11px] font-sans font-semibold text-slate-800 dark:text-slate-200 hover:text-black dark:hover:text-white underline decoration-dotted cursor-pointer disabled:opacity-50"
              >
                {isVerifying ? 'Đang thử...' : 'Xác minh'}
              </button>
            </div>

            {/* Theme Toggle (Light / Dark) */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Chuyển chế độ hiển thị"
              title={theme === 'dark' ? 'Chuyển sang Giao diện Sáng (Light)' : 'Chuyển sang Giao diện Tối (Dark)'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>
          </div>
        </div>

        {/* Stepper Navigation */}
        <nav className="flex space-x-1 sm:space-x-2 py-2 overflow-x-auto border-t border-slate-200 dark:border-slate-800/80 no-scrollbar">
          {steps.map((s) => {
            const isActive = activeTab === s.id;
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                onClick={() => onSelectTab(s.id)}
                className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/40 shadow-sm dark:bg-emerald-500/15'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.5 rounded font-bold ${
                    isActive
                      ? 'bg-emerald-600/20 text-emerald-800 dark:text-emerald-300'
                      : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {s.num}
                </span>
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`} />
                <span className="font-sans">{s.title}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
