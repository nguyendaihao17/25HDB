import React, { useState } from 'react';
import { SystemHealth } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import {
  Sun,
  Moon,
  Menu,
  X,
  Home,
  BookOpen,
  BarChart2,
  Settings,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Stepper, StepItem, StepId } from '../common/Stepper';

interface HeaderProps {
  health: SystemHealth | null;
  onVerify: () => void;
  isVerifying: boolean;
  activeTab: 'step1' | 'step2' | 'step3' | 'benchmark';
  onSelectTab: (tab: 'step1' | 'step2' | 'step3' | 'benchmark') => void;
  isStep3Locked?: boolean;
  currentSidebarView?: string;
  onSelectSidebarView?: (view: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  health,
  onVerify,
  isVerifying,
  activeTab,
  onSelectTab,
  isStep3Locked = false,
  currentSidebarView = 'home',
  onSelectSidebarView,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);

  const isVerified = health?.state === 'CONNECTION_VERIFIED';
  const isKeyConfigured = health?.state === 'KEY_CONFIGURED_UNVERIFIED';

  const steps: StepItem[] = [
    { id: 'step1', num: '01', title: 'Thị Trường & Ngách', isCompleted: activeTab !== 'step1' },
    { id: 'step2', num: '02', title: 'Đối Chiếu Báo Giá', isCompleted: !isStep3Locked && (activeTab === 'step3' || activeTab === 'benchmark') },
    {
      id: 'step3',
      num: '03',
      title: 'Động Cơ MORPHOS',
      isLocked: isStep3Locked,
      lockReason: 'Cần xác nhận báo giá ở Bước 2 trước khi mở Bước 3',
      isCompleted: activeTab === 'benchmark',
    },
    { id: 'benchmark', num: '04', title: '20 Ca Đối Chứng' },
  ];

  const sidebarLinks = [
    { id: 'home', label: 'Trang chủ', icon: Home, step: 'step1' as const },
    { id: 'knowledge', label: 'Thư viện Tri thức', icon: BookOpen, step: 'step1' as const },
    { id: 'reports', label: 'Báo cáo & Phân tích', icon: BarChart2, step: 'step3' as const },
    { id: 'settings', label: 'Cài đặt & Kiểm thử', icon: Settings, step: 'benchmark' as const },
  ];

  return (
    <header className="sticky top-0 z-30 w-full border-b backdrop-blur-md transition-colors duration-200 bg-surface/95 border-border shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        {/* Topbar Row (h-16) */}
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Left: Mobile Hamburger + Brand Logo */}
          <div className="flex items-center space-x-2.5">
            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-fg hover:bg-bg focus-ring cursor-pointer"
              aria-label="Mở menu điều hướng di động"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Product Name & Version Badge */}
            <div className="flex items-center space-x-2.5">
              <span className="font-extrabold text-[17px] tracking-tight text-fg font-sans select-none">
                VIETBIZ <span className="text-primary">GENESIS</span>
              </span>
              <span className="text-caption font-mono font-medium px-2 py-0.5 rounded-full bg-surface border border-border text-muted">
                Bản thử nghiệm
              </span>
            </div>
          </div>

          {/* Right Actions: 3-tier AI status pill + Theme Toggle */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            {/* 3-Tier AI Status Pill */}
            {isVerified ? (
              <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full text-caption font-mono border bg-success/10 border-success/30 text-success">
                <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
                <span className="font-sans font-medium text-caption hidden sm:inline">
                  Gemini • Sẵn sàng
                </span>
                <span className="font-sans font-medium text-caption sm:hidden">
                  Sẵn sàng
                </span>
                <span className="text-[11px] opacity-75 font-mono hidden md:inline">• 18ms</span>
              </div>
            ) : isKeyConfigured ? (
              <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full text-caption font-mono border bg-warning/10 border-warning/30 text-warning">
                <span className="w-2 h-2 rounded-full bg-warning" />
                <span className="font-sans font-medium text-caption hidden sm:inline">
                  Đã cấu hình – chưa xác minh
                </span>
                <span className="font-sans font-medium text-caption sm:hidden">
                  Đã cấu hình
                </span>
                <button
                  onClick={onVerify}
                  disabled={isVerifying}
                  className="ml-1 text-caption font-semibold underline hover:opacity-80 cursor-pointer disabled:opacity-50"
                >
                  {isVerifying ? '...' : 'Xác minh ngay'}
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full text-caption font-mono border bg-muted/10 border-border text-muted">
                <span className="w-2 h-2 rounded-full bg-muted" />
                <span className="font-sans font-medium text-caption">Chưa cấu hình</span>
                <button
                  onClick={onVerify}
                  disabled={isVerifying}
                  className="ml-1 text-caption font-semibold underline hover:opacity-80 cursor-pointer disabled:opacity-50"
                >
                  {isVerifying ? '...' : 'Kiểm tra'}
                </button>
              </div>
            )}

            {/* Theme Toggle (Light / Dark) */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg text-muted hover:text-fg hover:bg-bg border border-border/60 transition-colors cursor-pointer focus-ring"
              aria-label="Chuyển chế độ hiển thị Sáng/Tối"
              title={theme === 'dark' ? 'Chuyển sang Giao diện Sáng (Light)' : 'Chuyển sang Giao diện Tối (Dark)'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-warning" />
              ) : (
                <Moon className="w-4 h-4 text-primary" />
              )}
            </button>
          </div>
        </div>

        {/* Stepper Navigation Row (Sub-header) */}
        <div className="py-2.5 border-t border-border/60">
          <Stepper
            steps={steps}
            currentStep={activeTab}
            onSelectStep={(tabId) => onSelectTab(tabId as any)}
          />
        </div>
      </div>

      {/* Mobile Drawer Navigation Menu */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/50 z-50 lg:hidden backdrop-blur-xs"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 left-0 bottom-0 w-72 bg-surface border-r border-border z-50 p-6 flex flex-col justify-between shadow-2xl lg:hidden"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="font-extrabold text-lg text-fg">
                      VIETBIZ <span className="text-primary">GENESIS</span>
                    </span>
                  </div>
                  <button
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="p-2 rounded-lg text-muted hover:text-fg hover:bg-bg focus-ring"
                    aria-label="Đóng menu"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="text-caption font-semibold text-muted uppercase tracking-wider px-3 mb-2">
                    Điều hướng
                  </div>
                  {sidebarLinks.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentSidebarView === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          if (onSelectSidebarView) onSelectSidebarView(item.id);
                          onSelectTab(item.step);
                          setIsMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg text-body font-medium transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-primary/10 text-primary font-semibold'
                            : 'text-muted hover:text-fg hover:bg-bg'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-border text-caption text-muted">
                VIETBIZ GENESIS · Hệ thống Thẩm định Báo giá & Dòng tiền
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
};
