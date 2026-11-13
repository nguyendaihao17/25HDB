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

  return (
    <header className="workspace-topbar lg:sticky lg:top-0 z-20">
      <div className="workspace-width flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
        <p className="text-xs font-semibold text-muted sm:text-sm">
          <span className="hidden sm:inline">Không gian làm việc <span className="mx-2 text-muted/60">/</span></span>
          <span className="text-fg">{step}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {verified ? (
            <span role="status" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-success/10 text-success border border-success/20">
              <span className="size-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
              Gemini sẵn sàng
            </span>
          ) : (
            <div className="flex items-center gap-2">
              <span role="status" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-danger/10 text-danger border border-danger/20">
                <span className="size-1.5 shrink-0 rounded-full bg-danger" aria-hidden="true" />
                Lỗi kết nối Gemini
              </span>
              <Button variant="ghost" size="sm" onClick={onVerify} isLoading={isVerifying}>
                Kiểm tra lại
              </Button>
            </div>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            className="focus-ring grid size-9 shrink-0 place-items-center rounded-control border border-border text-muted transition-colors hover:bg-surface hover:text-fg"
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
