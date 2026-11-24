import { ChartNoAxesCombined, ClipboardList, Compass, FileCheck2, FlaskConical, HeartPulse, LayoutDashboard, Layers, ShieldCheck } from 'lucide-react';
import type { StepId } from '../common/Stepper';

export const workspaceSteps = [
  { id: 'step1', title: 'Thị trường & ngách', short: 'Thị trường', icon: Compass },
  { id: 'step2', title: 'Đối chiếu báo giá', short: 'Báo giá', icon: FileCheck2 },
  { id: 'step3', title: 'Thẩm định dòng tiền (MORPHOS)', short: 'MORPHOS', icon: ChartNoAxesCombined },
  { id: 'step4', title: 'Theo dõi thực tế', short: 'Theo dõi', icon: ClipboardList },
  { id: 'survival', title: 'Radar Sinh tồn (Runway)', short: 'Sinh tồn', icon: HeartPulse },
  { id: 'benchmark', title: 'Bộ kiểm chứng 20 tình huống', short: 'Đối chứng', icon: FlaskConical },
] as const;

interface SidebarProps {
  activeStep: StepId;
  onSelectStep: (step: StepId) => void;
}

export function Sidebar({ activeStep, onSelectStep }: SidebarProps) {
  return (
    <aside className="workspace-sidebar z-10 flex flex-col lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto">
      <div className="flex items-center gap-2.5 px-4 pb-3 pt-4 lg:mx-4 lg:mb-5 lg:border-b lg:border-border lg:px-1 lg:pb-5 lg:pt-5">
        <img src="/vietbiz-mark.png" alt="" width={44} height={44} className="size-11 shrink-0" />
        <div className="min-w-0">
          <p className="font-display text-base font-bold leading-tight tracking-tight text-fg">VietBiz Genesis</p>
          <p className="mt-1 text-caption text-muted">Thẩm định TMĐT</p>
        </div>
      </div>
      <nav aria-label="Điều hướng quy trình nhập hàng" className="flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain px-2 pb-2 [scrollbar-width:thin] sm:px-5 lg:flex-col lg:gap-1.5 lg:overflow-visible lg:px-4 lg:pb-3">
        <p className="mb-1 hidden px-2 text-caption font-semibold text-muted lg:block">Quy trình thẩm định</p>
        <button
          type="button"
          onClick={() => onSelectStep('overview')}
          aria-current={activeStep === 'overview' ? 'page' : undefined}
          className="workspace-nav-item group focus-ring flex min-h-11 min-w-max shrink-0 items-center gap-2.5 whitespace-nowrap rounded-control px-3 text-sm font-semibold transition-all duration-150 hover:translate-x-0.5 active:scale-[0.98] lg:w-full"
        >
          <span className="workspace-nav-icon grid size-7 shrink-0 place-items-center rounded-lg transition-transform group-hover:scale-105"><LayoutDashboard className="size-4" aria-hidden="true" /></span>
          <span>Tổng quan</span>
        </button>
        {workspaceSteps.map(({ id, icon: Icon, title, short }) => (
          <button
            type="button"
            key={id}
            onClick={() => onSelectStep(id)}
            aria-current={id === activeStep ? 'step' : undefined}
            aria-label={title}
            className="workspace-nav-item group focus-ring flex min-h-11 min-w-max shrink-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-control px-3 text-sm font-medium transition-all duration-150 hover:translate-x-0.5 active:scale-[0.98] lg:min-h-12 lg:min-w-0 lg:justify-start lg:py-2 lg:whitespace-normal"
          >
            <span className="workspace-nav-icon grid size-7 shrink-0 place-items-center rounded-lg transition-transform group-hover:scale-105"><Icon className="size-4" aria-hidden="true" /></span>
            <span className="lg:hidden">{short}</span>
            <span className="hidden min-w-0 break-words leading-snug lg:inline">{title}</span>
          </button>
        ))}
      </nav>
      <div className="mt-auto hidden px-5 pb-6 lg:block space-y-3">
        <a
          href="/design"
          className="flex items-center justify-between gap-2 rounded-control border border-border/80 bg-surface px-3 py-2 text-xs font-semibold text-muted transition-colors hover:border-primary/40 hover:bg-surface-2 hover:text-fg"
        >
          <span className="flex items-center gap-2">
            <Layers className="size-4 text-primary" aria-hidden="true" />
            <span>Hệ thiết kế Astryx</span>
          </span>
          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">UI SPEC</span>
        </a>
        <div className="rounded-card border border-border bg-surface-2 p-3 text-xs leading-relaxed text-muted">
          <div className="mb-1.5 flex items-center gap-2 font-semibold text-fg">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" /> Quy trình kiểm chứng
          </div>
          <p>AI giải thích, hệ thống tính toán, doanh nghiệp xác nhận.</p>
        </div>
      </div>
    </aside>
  );
}
