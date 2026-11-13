import { ChartNoAxesCombined, Compass, FileCheck2, FlaskConical, Layers3, LockKeyhole, ShieldCheck } from 'lucide-react';
import type { StepId } from '../common/Stepper';

export const workspaceSteps = [
  { id: 'step1', title: 'Thị trường & ngách', short: 'Thị trường', number: '01', icon: Compass },
  { id: 'step2', title: 'Đối chiếu báo giá', short: 'Báo giá', number: '02', icon: FileCheck2 },
  { id: 'step3', title: 'Thẩm định dòng tiền (MORPHOS)', short: 'MORPHOS', number: '03', icon: ChartNoAxesCombined },
  { id: 'benchmark', title: 'Bộ kiểm chứng 20 tình huống', short: 'Đối chứng', number: '04', icon: FlaskConical },
] as const;

interface SidebarProps {
  activeStep: StepId;
  onSelectStep: (step: StepId) => void;
  morphosLocked: boolean;
}

export function Sidebar({ activeStep, onSelectStep, morphosLocked }: SidebarProps) {
  return (
    <aside className="workspace-sidebar z-10 flex flex-col lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto">
      <div className="flex items-center gap-3 px-5 pb-4 pt-5 lg:px-5 lg:pb-9 lg:pt-8">
        <span className="brand-mark grid size-10 shrink-0 place-items-center rounded-[12px]" aria-hidden="true">
          <Layers3 className="size-5" strokeWidth={2.2} />
        </span>
        <div className="leading-tight">
          <div className="text-[15px] font-bold tracking-tight text-fg">VIETBIZ <span className="text-primary">GENESIS</span></div>
          <div className="mt-1 text-xs text-muted">Thẩm định TMĐT</div>
        </div>
      </div>
      <nav aria-label="Quy trình thẩm định" className="grid grid-cols-4 gap-1 px-2 pb-3 sm:px-5 lg:grid-cols-1 lg:gap-1.5 lg:px-4">
        <p className="mb-2 hidden px-2 text-xs font-medium text-muted lg:block">Quy trình thẩm định</p>
        {workspaceSteps.map(({ id, icon: Icon, title, short, number }) => (
          <button
            type="button"
            key={id}
            onClick={() => onSelectStep(id)}
            aria-current={id === activeStep ? 'step' : undefined}
            aria-label={id === 'step3' && morphosLocked ? title + ' (cần xác nhận báo giá)' : title}
            className="workspace-nav-item focus-ring group flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-control px-1 py-2 text-center text-caption font-medium sm:text-xs lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-left"
          >
            <Icon className="size-[17px] shrink-0" aria-hidden="true" />
            <span className="lg:hidden">{short}</span>
            <span className="hidden lg:inline">{title}</span>
            <span className="ml-auto hidden tabular-nums text-caption opacity-70 lg:inline">{id === 'step3' && morphosLocked ? <LockKeyhole className="size-3" aria-hidden="true" /> : number}</span>
          </button>
        ))}
      </nav>
      <div className="mt-auto hidden px-5 pb-6 lg:block">
        <div className="border-t border-border pt-5 text-xs leading-relaxed text-muted">
          <div className="mb-2 flex items-center gap-2 font-semibold text-fg">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" /> Quy trình kiểm chứng
          </div>
          <p>AI đọc và giải thích</p>
          <p>Python tính trên VND nguyên đồng</p>
          <p>Doanh nghiệp xác nhận</p>
        </div>
      </div>
    </aside>
  );
}
