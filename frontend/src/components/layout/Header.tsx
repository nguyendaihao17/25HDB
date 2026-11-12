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
    <header className="sticky top-0 z-40 w-full border-b backdrop-blur-xl transition-colors duration-200 border-white/[0.08] dark:border-white/[0.08] light:border-slate-200 bg-obsidian-900/90 dark:bg-obsidian-900/90 light:bg-white/95">
      {/* Top Navbar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Logo & Brand Identity */}
          <div className="flex items-center space-x-3 shrink-0">
            <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-obsidian-800 dark:bg-obsidian-800 light:bg-slate-100 border border-white/10 overflow-hidden shadow-inner">
              <img
                src="/logo.jpg"
                alt="VietBiz Genesis"
                className="w-full h-full object-cover"
                onError={(e) => {
                  // Fallback vector icon if image not available
                  e.currentTarget.style.display = 'none';
                  e.currentTarget.parentElement!.innerHTML =
                    '<span class="text-vietbiz-teal dark:text-emerald-400 font-extrabold text-lg tracking-tighter">VG</span>';
                }}
              />
            </div>

            <div>
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-base tracking-tight text-white dark:text-white light:text-slate-900 font-sans">
                  VIETBIZ <span className="text-vietbiz-gold dark:text-amber-400">GENESIS</span>
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  v0.3 PROD
                </span>
              </div>
              <p className="text-[11px] text-slate-400 dark:text-slate-400 light:text-slate-500 hidden sm:block truncate max-w-xs md:max-w-md">
                Trợ lý AI phân tích cơ hội kinh doanh & thẩm định dòng tiền TMĐT
              </p>
            </div>
          </div>

          {/* Quick Start Shortcuts (3 Lối tắt Khởi đầu) */}
          <div className="hidden xl:flex items-center space-x-1.5 bg-obsidian-800/80 dark:bg-obsidian-800/80 light:bg-slate-100 p-1 rounded-xl border border-white/[0.06] light:border-slate-200 text-xs">
            <span className="text-[11px] font-semibold text-slate-400 px-2 flex items-center space-x-1">
              <Zap className="w-3 h-3 text-amber-400" />
              <span>Lối tắt:</span>
            </span>

            <button
              onClick={() => onSelectTab('step2')}
              className="px-2.5 py-1 rounded-lg text-slate-300 dark:text-slate-300 light:text-slate-700 hover:text-white dark:hover:text-white light:hover:text-black hover:bg-white/10 dark:hover:bg-white/10 light:hover:bg-white transition-all font-medium flex items-center space-x-1"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Kiểm tra báo giá</span>
            </button>

            <button
              onClick={() => onSelectTab('step1')}
              className="px-2.5 py-1 rounded-lg text-slate-300 dark:text-slate-300 light:text-slate-700 hover:text-white dark:hover:text-white light:hover:text-black hover:bg-white/10 dark:hover:bg-white/10 light:hover:bg-white transition-all font-medium flex items-center space-x-1"
            >
              <Compass className="w-3.5 h-3.5 text-indigo-400" />
              <span>Tìm hiểu thị trường</span>
            </button>

            <button
              onClick={() => onSelectTab('step3')}
              className="px-2.5 py-1 rounded-lg text-slate-300 dark:text-slate-300 light:text-slate-700 hover:text-white dark:hover:text-white light:hover:text-black hover:bg-white/10 dark:hover:bg-white/10 light:hover:bg-white transition-all font-medium flex items-center space-x-1"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              <span>Đánh giá dòng tiền</span>
            </button>
          </div>

          {/* Right Status Pill & Theme Switcher */}
          <div className="flex items-center space-x-2.5">
            {/* AI Connection Pill */}
            <div
              className={`flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-mono border backdrop-blur-md transition-all ${
                isVerified
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : isKeyConfigured
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                  : 'bg-slate-500/10 border-slate-500/20 text-slate-400'
              }`}
            >
              <div
                className={`w-2 h-2 rounded-full ${
                  isVerified
                    ? 'bg-emerald-400 animate-pulse'
                    : isKeyConfigured
                    ? 'bg-amber-400'
                    : 'bg-slate-400'
                }`}
              />

              <span className="font-sans font-medium text-[11px] hidden sm:inline">
                {isVerified ? (
                  <span className="flex items-center space-x-1">
                    <span>Gemini 2.5 • MCP Sẵn sàng</span>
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
                className="ml-1 text-[11px] font-sans font-semibold text-white/80 hover:text-white underline decoration-dotted cursor-pointer disabled:opacity-50"
              >
                {isVerifying ? 'Đang thử...' : 'Xác minh'}
              </button>
            </div>

            {/* Theme Toggle (Dark Obsidian / Mercury Light) */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-white/10 dark:border-white/10 light:border-slate-300 text-slate-300 dark:text-slate-300 light:text-slate-700 hover:bg-white/5 dark:hover:bg-white/5 light:hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Chuyển chế độ hiển thị"
              title={theme === 'dark' ? 'Chuyển sang Giao diện Sáng (Mercury)' : 'Chuyển sang Giao diện Tối (Obsidian)'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>
          </div>
        </div>

        {/* Stepper Navigation (Linear/Raycast Bento Style) */}
        <nav className="flex space-x-1 sm:space-x-2 py-2 overflow-x-auto border-t border-white/[0.04] dark:border-white/[0.04] light:border-slate-100 no-scrollbar">
          {steps.map((s) => {
            const isActive = activeTab === s.id;
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                onClick={() => onSelectTab(s.id)}
                className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-xs font-medium transition-all shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-obsidian-800 dark:bg-obsidian-800 light:bg-slate-100 text-white dark:text-white light:text-slate-900 border border-emerald-500/30 dark:border-emerald-500/30 light:border-emerald-600 shadow-sm'
                    : 'text-slate-400 dark:text-slate-400 light:text-slate-600 hover:text-slate-200 dark:hover:text-slate-200 light:hover:text-slate-900 hover:bg-white/[0.03] dark:hover:bg-white/[0.03] light:hover:bg-slate-50'
                }`}
              >
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded font-bold ${
                    isActive
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-white/5 dark:bg-white/5 light:bg-slate-200 text-slate-400'
                  }`}
                >
                  {s.num}
                </span>
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-400' : 'text-slate-400'}`} />
                <span className="font-sans">{s.title}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
