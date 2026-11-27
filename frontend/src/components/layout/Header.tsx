import { useState } from 'react';
import {
  ChevronDown,
  CreditCard,
  FlaskConical,
  HeartPulse,
  LogIn,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import type { SystemHealth } from '../../types';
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
  isGuest?: boolean;
  onSignIn?: () => void;
  onSignOut?: () => void;
  isAdvisorDocked?: boolean;
  onToggleAdvisorDock?: () => void;
  showThemeToggle?: boolean;
}

export function Header({
  activeStep,
  onSelectStep,
  health,
  onVerify,
  isVerifying,
  isOverview = false,
  isGuest = false,
  onSignIn,
  onSignOut,
  isAdvisorDocked = false,
  onToggleAdvisorDock,
  showThemeToggle = true,
}: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const verified = health?.state === 'CONNECTION_VERIFIED';
  const connection = isGuest
    ? 'Đang xem trước'
    : isVerifying
    ? 'Đang kiểm tra…'
    : verified
    ? 'Sẵn sàng'
    : health?.state === 'UNCONFIGURED'
    ? 'Chưa cấu hình'
    : health?.state === 'KEY_CONFIGURED_UNVERIFIED'
    ? 'Chưa xác minh'
    : 'Mất kết nối';
  const connectionTone = isGuest || isVerifying || health?.state === 'UNCONFIGURED' || health?.state === 'KEY_CONFIGURED_UNVERIFIED'
    ? 'neutral'
    : verified
    ? 'success'
    : 'error';
  const hasActiveTool = toolNavigation.some(item => item.id === activeStep);

  const selectStep = (step: StepId) => {
    setIsMobileNavOpen(false);
    setIsToolsOpen(false);
    onSelectStep(step);
  };

  const signInButton = isGuest && onSignIn ? (
    <button type="button" className="vb-login-button" onClick={onSignIn} aria-label="Đăng nhập vào không gian làm việc">
      <LogIn aria-hidden="true" />
      Đăng nhập
    </button>
  ) : null;

  return (
    <header className={`workspace-topbar vb-topbar${isOverview ? ' is-overview' : ''}`}>
      <div className="vb-nav-shell">
        <button
          type="button"
          className="vb-brand app-brand"
          onClick={() => selectStep('overview')}
          aria-label="Về trang Tổng quan VietBiz Genesis"
        >
          <img src={theme === 'dark' ? '/vietbiz-genesis-logo-dark.webp' : '/vietbiz-genesis-logo.webp'} alt="" width={184} height={72} />
        </button>

        <nav id="workspace-navigation" className={`vb-nav-links ${isMobileNavOpen ? 'is-open' : ''}`} aria-label="Điều hướng chính">
          {primaryNavigation.map(item => (
            <button
              key={item.id}
              type="button"
              aria-current={item.id === activeStep ? 'page' : undefined}
              className={item.id === activeStep ? 'is-active' : ''}
              onClick={() => selectStep(item.id)}
            >
              {item.label}
            </button>
          ))}
          <div className="vb-tools-wrap">
            <button
              type="button"
              aria-expanded={isToolsOpen}
              aria-controls="workspace-tools-panel"
              aria-current={hasActiveTool ? 'page' : undefined}
              className={`${isToolsOpen || hasActiveTool ? 'is-active' : ''} vb-tools-trigger`}
              onClick={() => setIsToolsOpen(open => !open)}
            >
              Công cụ <ChevronDown aria-hidden="true" />
            </button>
            {isToolsOpen && (
              <div id="workspace-tools-panel" className="vb-tools-panel">
                {toolNavigation.map(item => {
                  const Icon = item.id === 'survival' ? HeartPulse : item.id === 'benchmark' ? FlaskConical : CreditCard;
                  return (
                    <button key={item.id} type="button" aria-current={item.id === activeStep ? 'page' : undefined} onClick={() => selectStep(item.id)}>
                      <Icon aria-hidden="true" />
                      <span><strong>{item.label}</strong><small>{item.description}</small></span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        <div className="vb-header-actions app-header-actions">
          <span className={`app-connection-pill app-assistant-pill tone-${connectionTone}`} role="status" aria-live="polite">
            <StatusDot label={connection} variant={connectionTone} isPulsing={isVerifying} aria-hidden="true" />
            <span><span className="app-connection-prefix">Cố vấn AI · </span>{connection}</span>
          </span>
          {!isGuest && !verified && !isVerifying && (
            <button type="button" className="vb-icon-button app-verify-button" onClick={onVerify} aria-label="Kiểm tra lại kết nối" title="Kiểm tra lại kết nối">
              <RefreshCw aria-hidden="true" />
            </button>
          )}
          {signInButton}
          {onToggleAdvisorDock && !isOverview && (
            <button
              type="button"
              className={`vb-icon-button app-dock-button ${isAdvisorDocked ? 'is-active' : ''}`}
              onClick={onToggleAdvisorDock}
              aria-label={isAdvisorDocked ? 'Bỏ ghim Cố vấn AI' : 'Ghim Cố vấn AI'}
              aria-pressed={isAdvisorDocked}
              title={isAdvisorDocked ? 'Bỏ ghim Cố vấn AI' : 'Ghim Cố vấn AI'}
            >
              <Sparkles aria-hidden="true" />
            </button>
          )}
          {showThemeToggle && (
            <button
              type="button"
              className="vb-icon-button app-theme-button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
            >
              {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
          )}
          {onSignOut && (
            <button type="button" className="vb-icon-button app-signout-button" onClick={onSignOut} aria-label="Đăng xuất" title="Đăng xuất">
              <LogOut aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="vb-menu-button"
            onClick={() => setIsMobileNavOpen(open => !open)}
            aria-expanded={isMobileNavOpen}
            aria-controls="workspace-navigation"
            aria-label={isMobileNavOpen ? 'Đóng điều hướng' : 'Mở điều hướng'}
          >
            {isMobileNavOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}
