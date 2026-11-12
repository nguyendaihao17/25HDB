import React from 'react';
import {
  Home,
  BookOpen,
  BarChart2,
  Settings,
  TrendingUp,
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
    <aside className="w-60 shrink-0 hidden lg:flex flex-col justify-between border-r transition-colors duration-200 bg-surface border-border h-screen sticky top-0 z-30 p-5">
      {/* Top Logo & Navigation */}
      <div className="space-y-6">
        {/* Logo */}
        <div className="flex items-center space-x-3 px-2 pt-1">
          <div className="w-9 h-9 rounded-card bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-xs">
            <TrendingUp className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="font-extrabold text-[15px] tracking-tight text-fg leading-tight">
              VIETBIZ
            </div>
            <div className="font-extrabold text-[15px] tracking-tight text-primary leading-tight">
              GENESIS
            </div>
          </div>
        </div>

        {/* Menu Items */}
        <nav className="space-y-1.5 pt-2" aria-label="Menu thanh bên">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectView?.(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-card text-caption font-medium transition-all cursor-pointer focus-ring ${
                  isActive
                    ? 'bg-primary/10 text-primary border border-primary/20 font-semibold shadow-xs'
                    : 'text-muted hover:text-fg hover:bg-bg border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : 'text-muted'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Promo Card */}
      <div className="p-4 rounded-card bg-primary/5 border border-primary/15 text-center space-y-2 shadow-xs">
        <div className="w-8 h-8 rounded-card bg-surface text-primary flex items-center justify-center mx-auto shadow-xs border border-primary/20">
          <Rocket className="w-4 h-4" />
        </div>
        <div className="text-caption font-semibold text-fg">
          Kiến tạo cơ hội kinh doanh cùng AI
        </div>
        <p className="text-caption text-muted leading-relaxed">
          Tối ưu hóa nguồn vốn &amp; bảo vệ dòng tiền TMĐT.
        </p>
      </div>
    </aside>
  );
};
