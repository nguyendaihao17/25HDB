import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  FlaskConical,
  HeartPulse,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  Wallet,
  X,
} from 'lucide-react';
import type { SystemHealth, UserProfile } from '../../types';
import type { StepId } from '../common/Stepper';
import { useTheme } from '../../context/ThemeContext';
import { primaryNavigation, toolNavigation } from './navigation';

interface HeaderProps {
  activeStep: StepId;
  onSelectStep: (step: StepId) => void;
  health: SystemHealth | null;
  onVerify: () => void;
  isVerifying: boolean;
  isOverview?: boolean;
  hideBrand?: boolean;
  isGuest?: boolean;
  userProfile?: UserProfile;
  onSignIn?: () => void;
  onSignOut?: () => void;
  isAdvisorDocked?: boolean;
  onToggleAdvisorDock?: () => void;
  showThemeToggle?: boolean;
  onOpenMobileSidebar?: () => void;
  onOpenFinance?: () => void;
}

export function Header({
  activeStep,
  onSelectStep,
  health,
  onVerify,
  isVerifying,
  isOverview = false,
  hideBrand = false,
  isGuest = false,
  userProfile,
  onSignIn,
  onSignOut,
  isAdvisorDocked = false,
  onToggleAdvisorDock,
  showThemeToggle = true,
  onOpenMobileSidebar,
  onOpenFinance,
}: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const toolsRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  const verified = health?.state === 'CONNECTION_VERIFIED';
  const connection = isGuest
    ? 'Chế độ xem trước'
    : isVerifying
    ? 'Đang kiểm tra kết nối AI…'
    : verified
    ? 'Cố vấn AI trực tuyến'
    : health?.state === 'UNCONFIGURED'
    ? 'AI chưa cấu hình khóa'
    : health?.state === 'KEY_CONFIGURED_UNVERIFIED'
    ? 'AI chưa xác minh'
    : 'Mất kết nối AI';

  const hasActiveTool = toolNavigation.some(item => item.id === activeStep);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (toolsRef.current && !toolsRef.current.contains(target)) setIsToolsOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setIsNotifOpen(false);
      if (accountRef.current && !accountRef.current.contains(target)) setIsAccountOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileNavOpen(false);
        setIsToolsOpen(false);
        setIsNotifOpen(false);
        setIsAccountOpen(false);
      }
    };
    const handleRouteChange = () => {
      setIsMobileNavOpen(false);
      setIsToolsOpen(false);
      setIsNotifOpen(false);
      setIsAccountOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('hashchange', handleRouteChange);
    window.addEventListener('popstate', handleRouteChange);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('hashchange', handleRouteChange);
      window.removeEventListener('popstate', handleRouteChange);
    };
  }, []);

  useEffect(() => {
    setIsMobileNavOpen(false);
    setIsToolsOpen(false);
  }, [activeStep]);

  const hasOpenPopover = isMobileNavOpen || isToolsOpen || isNotifOpen || isAccountOpen;

  const selectStep = (step: StepId) => {
    setIsMobileNavOpen(false);
    setIsToolsOpen(false);
    setIsNotifOpen(false);
    setIsAccountOpen(false);
    onSelectStep(step);
  };

  return (
    <header className={`vb-saas-topbar${isOverview ? ' is-overview' : ''}${activeStep === 'ai' ? ' is-ai' : ''}${isAdvisorDocked ? ' is-docked' : ''}${hasOpenPopover ? ' has-open-popover' : ''}`}>
      {isMobileNavOpen && (
        <div
          className="vb-mobile-nav-backdrop"
          onClick={() => setIsMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}
      <div className="vb-saas-nav-shell">
        <div className="vb-saas-left">
          {onOpenMobileSidebar && (
            <button
              type="button"
              className="vb-saas-mobile-sidebar-btn lg:hidden"
              onClick={onOpenMobileSidebar}
              aria-label="Mở thanh điều hướng bên"
            >
              <Menu className="size-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className={`vb-brand app-brand${hideBrand ? ' lg:hidden' : ''}`}
            onClick={() => selectStep('overview')}
            aria-label="Về trang Tổng quan VietBiz Genesis"
          >
            <img
              src={theme === 'dark' ? '/vietbiz-genesis-logo-dark.webp' : '/vietbiz-genesis-logo.webp'}
              alt="VietBiz Genesis"
              width={184}
              height={72}
            />
          </button>
        </div>

        {/* Centered Lavender Glass Pill Nav */}
        <nav
          id="workspace-navigation"
          className={`vb-pill-nav${isMobileNavOpen ? ' is-open' : ''}`}
          aria-label="Điều hướng chính"
        >
          {primaryNavigation.map(item => {
            const Icon = item.icon;
            const isActive = item.id === activeStep;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                className={`vb-pill-nav-item${isActive ? ' is-active' : ''}`}
                onClick={() => selectStep(item.id)}
              >
                <Icon className="vb-pill-nav-icon" aria-hidden="true" />
                <span>{item.label}</span>
                {item.badge && <span className="vb-pill-hot-badge">{item.badge}</span>}
              </button>
            );
          })}

          <div className="vb-tools-wrap" ref={toolsRef}>
            <button
              type="button"
              aria-expanded={isToolsOpen}
              aria-controls="workspace-tools-panel"
              aria-current={hasActiveTool ? 'page' : undefined}
              className={`vb-pill-nav-item vb-tools-trigger${isToolsOpen || hasActiveTool ? ' is-active' : ''}`}
              onClick={() => setIsToolsOpen(open => !open)}
            >
              <LayoutGrid className="vb-pill-nav-icon" aria-hidden="true" />
              <span>Công cụ</span>
              <ChevronDown className="vb-pill-chevron" aria-hidden="true" />
            </button>
            {isToolsOpen && (
              <div id="workspace-tools-panel" className="vb-tools-panel">
                {toolNavigation.map(item => {
                  const Icon = item.id === 'survival' ? HeartPulse : item.id === 'benchmark' ? FlaskConical : CreditCard;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={item.id === activeStep ? 'page' : undefined}
                      onClick={() => selectStep(item.id)}
                    >
                      <Icon aria-hidden="true" />
                      <span>
                        <strong>{item.label}</strong>
                        <small>{item.description}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {onOpenFinance && (
            <button
              type="button"
              className="vb-pill-nav-item lg:hidden"
              onClick={() => {
                setIsMobileNavOpen(false);
                setIsToolsOpen(false);
                onOpenFinance();
              }}
            >
              <span>Bối cảnh tài chính</span>
            </button>
          )}
        </nav>

        {/* Right Actions: Theme Segmented Pill, Notification Bell, User Avatar */}
        <div className="vb-saas-actions">
          {onToggleAdvisorDock && !isOverview && (
            <button
              type="button"
              className={`vb-saas-circle-btn app-dock-button${isAdvisorDocked ? ' is-active' : ''}`}
              onClick={onToggleAdvisorDock}
              aria-label={isAdvisorDocked ? 'Bỏ ghim Cố vấn AI' : 'Ghim Cố vấn AI'}
              aria-pressed={isAdvisorDocked}
              title={isAdvisorDocked ? 'Bỏ ghim Cố vấn AI' : 'Ghim Cố vấn AI'}
            >
              <Sparkles className="size-4" aria-hidden="true" />
            </button>
          )}

          {showThemeToggle && (
            <button
              type="button"
              className="vb-theme-pill"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
            >
              <span className={`vb-theme-pill-slot${theme === 'light' ? ' is-selected' : ''}`}>
                <Sun className="size-3.5" aria-hidden="true" />
              </span>
              <span className={`vb-theme-pill-slot${theme === 'dark' ? ' is-selected' : ''}`}>
                <Moon className="size-3.5" aria-hidden="true" />
              </span>
            </button>
          )}

          <div className="relative" ref={notifRef}>
            <button
              type="button"
              className="vb-saas-circle-btn"
              onClick={() => setIsNotifOpen(v => !v)}
              aria-expanded={isNotifOpen}
              aria-label="Trạng thái hệ thống và thông báo"
              title="Thông báo & trạng thái AI"
            >
              <Bell className="size-4" aria-hidden="true" />
              <span className="vb-notif-dot" aria-hidden="true" />
            </button>
            {isNotifOpen && (
              <div className="vb-popover-panel" role="status">
                <div className="vb-popover-header">
                  <strong>Trạng thái VietBiz AI</strong>
                  <span className={`vb-popover-pill${verified ? ' is-ok' : ''}`}>
                    {verified ? 'Sẵn sàng' : isGuest ? 'Xem trước' : 'Cần kiểm tra'}
                  </span>
                </div>
                <p className="vb-popover-copy">{connection}</p>
                {!isGuest && !isVerifying && (
                  <button
                    type="button"
                    className="vb-popover-action"
                    onClick={() => { setIsNotifOpen(false); onVerify(); }}
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" /> Kiểm tra lại kết nối
                  </button>
                )}
              </div>
            )}
          </div>

          {(!userProfile?.isAuthenticated || isGuest) && onSignIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="focus-ring hidden sm:inline-flex min-h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#6935D3] to-[#7C4DFF] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:opacity-95"
            >
              <LogIn className="size-3.5" aria-hidden="true" />
              <span>Đăng nhập</span>
            </button>
          )}

          <div className="relative" ref={accountRef}>
            <button
              type="button"
              className="vb-avatar-btn relative"
              onClick={() => {
                setIsAccountOpen(v => !v);
                setConfirmingSignOut(false);
              }}
              aria-expanded={isAccountOpen}
              aria-label="Tài khoản người dùng"
              title={userProfile?.isAuthenticated ? `${userProfile.displayName} · VietBiz Genesis` : 'Chưa đăng nhập · VietBiz Genesis'}
            >
              {userProfile?.isAuthenticated ? (
                userProfile.avatarUrl ? (
                  <img
                    src={userProfile.avatarUrl}
                    alt={userProfile.displayName}
                    className="size-full rounded-full object-cover"
                  />
                ) : (
                  userProfile.initial
                )
              ) : (
                <User className="size-4" aria-hidden="true" />
              )}
              <span
                aria-hidden="true"
                className={`absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-surface ${
                  userProfile?.isAuthenticated ? 'bg-success' : 'bg-warning'
                }`}
              />
            </button>
            {isAccountOpen && (
              <div className="vb-popover-panel vb-account-popover min-w-[275px]">
                <div className="vb-account-head space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#6935D3] to-[#7C4DFF] text-sm font-bold text-white shadow-2xs">
                      {userProfile?.isAuthenticated ? userProfile.initial : <User className="size-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <strong className="block truncate text-sm text-fg">
                        {userProfile?.isAuthenticated ? userProfile.displayName : 'Khách (Chưa đăng nhập)'}
                      </strong>
                      <small className="block truncate text-xs text-muted">
                        {userProfile?.isAuthenticated
                          ? userProfile.email || 'Không gian làm việc cá nhân'
                          : 'Đăng nhập để đồng bộ báo giá & dòng tiền'}
                      </small>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        userProfile?.isAuthenticated
                          ? 'bg-success/15 text-success'
                          : 'bg-warning/15 text-warning'
                      }`}
                    >
                      <CheckCircle2 className="size-3" aria-hidden="true" />
                      {userProfile?.isAuthenticated
                        ? userProfile.provider === 'google'
                          ? 'Đã xác thực Google'
                          : userProfile.provider === 'local'
                          ? 'Tài khoản Doanh nghiệp Local'
                          : 'Đã đăng nhập'
                        : 'Chế độ Local-First'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                      <ShieldCheck className="size-3" aria-hidden="true" />
                      {userProfile?.roleLabel || 'Owner · Workspace'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1 border-t border-border/70 pt-2">
                  {onOpenFinance && (
                    <button
                      type="button"
                      className="vb-popover-action"
                      onClick={() => {
                        setIsAccountOpen(false);
                        onOpenFinance();
                      }}
                    >
                      <Wallet className="size-3.5" aria-hidden="true" /> Bối cảnh tài chính doanh nghiệp
                    </button>
                  )}
                  <button
                    type="button"
                    className="vb-popover-action"
                    onClick={() => {
                      setIsAccountOpen(false);
                      selectStep('survival');
                    }}
                  >
                    <HeartPulse className="size-3.5" aria-hidden="true" /> Radar Sinh tồn & Dòng tiền
                  </button>
                  <button
                    type="button"
                    className="vb-popover-action"
                    onClick={() => {
                      setIsAccountOpen(false);
                      selectStep('pricing');
                    }}
                  >
                    <CreditCard className="size-3.5" aria-hidden="true" /> Gói dịch vụ & Thuê bao
                  </button>
                </div>

                {(!userProfile?.isAuthenticated || isGuest) && onSignIn && (
                  <div className="border-t border-border/70 pt-2">
                    <button
                      type="button"
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6935D3] to-[#7C4DFF] px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:opacity-95"
                      onClick={() => {
                        setIsAccountOpen(false);
                        onSignIn();
                      }}
                    >
                      <LogIn className="size-3.5" aria-hidden="true" /> Đăng nhập tài khoản
                    </button>
                  </div>
                )}

                {userProfile?.isAuthenticated && onSignOut && (
                  <div className="border-t border-border/70 pt-2">
                    {!confirmingSignOut ? (
                      <button
                        type="button"
                        className="vb-popover-action is-danger w-full"
                        onClick={() => setConfirmingSignOut(true)}
                      >
                        <LogOut className="size-3.5" aria-hidden="true" /> Đăng xuất tài khoản
                      </button>
                    ) : (
                      <div className="space-y-2 rounded-xl border border-danger/25 bg-danger/5 p-2.5">
                        <p className="text-[11px] font-medium text-fg">
                          Kết thúc phiên làm việc của <strong>{userProfile.displayName}</strong>?
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="flex-1 rounded-lg bg-danger px-2.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
                            onClick={() => {
                              setConfirmingSignOut(false);
                              setIsAccountOpen(false);
                              onSignOut();
                            }}
                          >
                            Xác nhận đăng xuất
                          </button>
                          <button
                            type="button"
                            className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-muted transition hover:text-fg"
                            onClick={() => setConfirmingSignOut(false)}
                          >
                            Hủy
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            className="vb-menu-button"
            onClick={() => setIsMobileNavOpen(open => !open)}
            aria-expanded={isMobileNavOpen}
            aria-controls="workspace-navigation"
            aria-label={isMobileNavOpen ? 'Đóng điều hướng' : 'Mở điều hướng'}
          >
            {isMobileNavOpen ? <X className="size-4" aria-hidden="true" /> : <Menu className="size-4" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}
