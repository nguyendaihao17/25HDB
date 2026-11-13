import { Moon, Sun } from 'lucide-react';
import type { SystemHealth } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { Button } from '../common/Button';

interface HeaderProps {
  health: SystemHealth | null;
  onVerify: () => void;
  isVerifying: boolean;
  step: string;
}

export function Header({ health, onVerify, isVerifying, step }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const verified = health?.state === 'CONNECTION_VERIFIED';
  const configured = health?.state === 'KEY_CONFIGURED_UNVERIFIED';
  const status = verified ? 'Gemini sẵn sàng' : configured ? 'Chưa xác minh Gemini' : health?.state === 'CONNECTION_ERROR' ? 'Lỗi kết nối Gemini' : health ? 'Chưa cấu hình Gemini' : 'Chưa có trạng thái Gemini';

  return (
    <header className="workspace-topbar lg:sticky lg:top-0 z-20">
      <div className="workspace-width flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
        <p className="text-xs font-semibold text-muted sm:text-sm">
          <span className="hidden sm:inline">Không gian làm việc <span className="mx-2 text-muted/60">/</span></span>
          <span className="text-fg">{step}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span role="status" className="flex items-center gap-1.5 text-xs text-muted">
            <span className={'size-1.5 shrink-0 rounded-full ' + (verified ? 'bg-success' : configured ? 'bg-warning' : 'bg-muted')} aria-hidden="true" />
            {status}
          </span>
          {!verified && <Button variant="ghost" size="sm" onClick={onVerify} isLoading={isVerifying}>Kiểm tra</Button>}
          <button type="button" onClick={toggleTheme} className="focus-ring grid size-9 shrink-0 place-items-center rounded-control border border-border text-muted transition-colors hover:bg-surface hover:text-fg" aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}>
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
