import { ChartNoAxesCombined, Compass, FileCheck2, FlaskConical, LockKeyhole, ShieldCheck } from 'lucide-react';
import type { StepId } from '../common/Stepper';

export const workspaceSteps = [
  { id: 'step1', title: 'Thị trường & ngách', short: 'Thị trường', icon: Compass },
  { id: 'step2', title: 'Đối chiếu báo giá', short: 'Báo giá', icon: FileCheck2 },
  { id: 'step3', title: 'Thẩm định dòng tiền (MORPHOS)', short: 'MORPHOS', icon: ChartNoAxesCombined },
  { id: 'benchmark', title: 'Bộ kiểm chứng 20 tình huống', short: 'Đối chứng', icon: FlaskConical },
] as const;

interface SidebarProps {
  activeStep: StepId;
  onSelectStep: (step: StepId) => void;
  morphosLocked: boolean;
}

export function Sidebar({ activeStep, onSelectStep, morphosLocked }: SidebarProps) {
  return (
    <aside className="workspace-sidebar z-10 flex flex-col lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto">
      <div className="flex items-center gap-2.5 px-4 pb-3 pt-4 lg:mx-4 lg:mb-5 lg:border-b lg:border-border lg:px-1 lg:pb-5 lg:pt-5">
        <img src="/vietbiz-mark.png" alt="" width={44} height={44} className="size-11 shrink-0" />
        <div className="min-w-0">
          <p className="font-display text-base font-bold leading-tight tracking-tight text-fg">VietBiz Genesis</p>
          <p className="mt-1 text-caption text-muted">Thẩm định TMĐT</p>
        </div>
      </div>
      <nav aria-label="Quy trình thẩm định" className="grid grid-cols-4 gap-1 px-2 pb-3 sm:px-5 lg:grid-cols-1 lg:gap-1.5 lg:px-4">
        <p className="mb-1 hidden px-2 text-caption font-semibold text-muted lg:block">Quy trình thẩm định</p>
        {workspaceSteps.map(({ id, icon: Icon, title, short }) => (
          <button
            type="button"
            key={id}
            onClick={() => onSelectStep(id)}
            aria-current={id === activeStep ? 'step' : undefined}
            aria-label={id === 'step3' && morphosLocked ? title + ' (cần xác nhận báo giá)' : title}
            className="workspace-nav-item focus-ring flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-control px-1 py-2 text-center text-caption font-medium lg:flex-row lg:justify-start lg:gap-2 lg:px-3 lg:text-left lg:text-sm"
          >
            <span className="workspace-nav-icon grid size-6 shrink-0 place-items-center rounded-md lg:size-7"><Icon className="size-4" aria-hidden="true" /></span>
            <span className="lg:hidden">{short}</span>
            <span className="hidden lg:inline">{title}</span>
            {id === 'step3' && morphosLocked && <LockKeyhole className="ml-auto hidden size-3 shrink-0 lg:block" aria-hidden="true" />}
          </button>
        ))}
      </nav>
      <div className="mt-auto hidden px-5 pb-6 lg:block">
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
