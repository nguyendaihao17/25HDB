import { ChevronRight, Moon, RefreshCw, Sun } from 'lucide-react';
import { Breadcrumbs, BreadcrumbItem } from '@astryxdesign/core/Breadcrumbs';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import type { SystemHealth } from '../../types';
import { useTheme } from '../../context/ThemeContext';

interface HeaderProps {
  health: SystemHealth | null;
  onVerify: () => void;
  isVerifying: boolean;
  step: string;
}

export function Header({ health, onVerify, isVerifying, step }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const verified = health?.state === 'CONNECTION_VERIFIED';
  const connection = isVerifying ? 'Đang kiểm tra…'
    : verified ? 'Sẵn sàng'
    : health?.state === 'UNCONFIGURED' ? 'Chưa cấu hình'
    : health?.state === 'KEY_CONFIGURED_UNVERIFIED' ? 'Chưa xác minh'
    : 'Mất kết nối';
  const connectionStyle = isVerifying || health?.state === 'UNCONFIGURED' || health?.state === 'KEY_CONFIGURED_UNVERIFIED'
    ? 'border-border bg-surface-2 text-muted' : verified
    ? 'border-success/20 bg-success/10 text-success' : 'border-danger/20 bg-danger/10 text-danger';
  const connectionTone = isVerifying || health?.state === 'UNCONFIGURED' || health?.state === 'KEY_CONFIGURED_UNVERIFIED'
    ? 'neutral' : verified ? 'success' : 'error';
  const themeLabel = theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';

  return (
    <header className="workspace-topbar lg:sticky lg:top-0 z-20">
      <div className="workspace-width flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
        <div className="hidden min-w-0 lg:block">
          <Breadcrumbs variant="supporting" label="Vị trí trong không gian làm việc" separator={<ChevronRight className="size-3.5" aria-hidden="true" />}>
            <BreadcrumbItem>Không gian làm việc</BreadcrumbItem>
            <BreadcrumbItem isCurrent>{step}</BreadcrumbItem>
          </Breadcrumbs>
        </div>
        <div className="flex w-full items-center justify-between gap-2 lg:w-auto lg:gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span role="status" className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-caption font-semibold ${connectionStyle}`}>
              <StatusDot label={connection} variant={connectionTone} isPulsing={isVerifying} aria-hidden="true" />
              <span><span className="sm:hidden">AI · </span><span className="hidden sm:inline">Cố vấn VietBiz · </span>{connection}</span>
            </span>
            {!verified && !isVerifying && <div className="hidden sm:block"><Button variant="ghost" size="sm" label="Kiểm tra lại" onClick={onVerify} /></div>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!verified && !isVerifying && (
              <div className="sm:hidden">
                <IconButton label="Kiểm tra lại kết nối AI" tooltip="Kiểm tra lại kết nối AI" icon={<RefreshCw className="size-4" />} variant="ghost" className="min-h-11 min-w-11" onClick={onVerify} />
              </div>
            )}
            <IconButton
              label={themeLabel}
              tooltip={themeLabel}
              icon={theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
              variant="secondary"
              className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
              onClick={toggleTheme}
            />
          </div>
        </div>
      </div>
    </header>
  );
}
