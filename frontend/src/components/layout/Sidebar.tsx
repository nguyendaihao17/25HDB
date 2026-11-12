import React from 'react';
import {
  Home,
  BookOpen,
  BarChart2,
  Settings,
  TrendingUp,
  Sparkles,
  Rocket,
} from 'lucide-react';

interface SidebarProps {
  currentView?: string;
  onSelectView?: (view: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView = 'home',
  onSelectView,
}) => {
  const menuItems = [
    { id: 'home', label: 'Trang chủ', icon: Home },
    { id: 'knowledge', label: 'Thư viện Tri thức', icon: BookOpen },
    { id: 'reports', label: 'Báo cáo & Phân tích', icon: BarChart2 },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
  ];

  return (
    <aside className="w-60 shrink-0 hidden lg:flex flex-col justify-between border-r transition-colors duration-200 bg-white border-slate-200/90 dark:bg-[#111922] dark:border-slate-800 h-screen sticky top-0 z-30 p-4">
      {/* Top Logo & Navigation */}
      <div className="space-y-6">
        {/* Logo */}
        <div className="flex items-center space-x-2.5 px-2 pt-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shadow-2xs">
            <TrendingUp className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-white leading-tight font-sans">
              VIETBIZ
            </div>
            <div className="font-extrabold text-sm tracking-tight text-emerald-700 dark:text-emerald-400 leading-tight font-sans">
              GENESIS
            </div>
          </div>
        </div>

        {/* Menu Items */}
        <nav className="space-y-1.5 pt-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectView?.(item.id)}
                className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/60 shadow-2xs dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Promo Card */}
      <div className="p-4 rounded-2xl bg-gradient-to-b from-emerald-50/80 to-teal-50/40 border border-emerald-100 dark:from-emerald-950/20 dark:to-slate-900/50 dark:border-slate-800 text-center space-y-2">
        <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-2xs border border-emerald-100 dark:border-slate-700">
          <Rocket className="w-4 h-4" />
        </div>
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
          Kiến tạo cơ hội kinh doanh cùng AI
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Tối ưu hóa nguồn vốn &amp; bảo vệ dòng tiền TMĐT.
        </p>
      </div>
    </aside>
  );
};
