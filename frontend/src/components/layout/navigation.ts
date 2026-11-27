import { ChartNoAxesCombined, ClipboardList, Compass, FileCheck2, FlaskConical, HeartPulse } from 'lucide-react';
import type { StepId } from '../common/Stepper';

export const workspaceSteps = [
  { id: 'step1', title: 'Thị trường & ngách', short: 'Thị trường', icon: Compass },
  { id: 'step2', title: 'Đối chiếu báo giá', short: 'Báo giá', icon: FileCheck2 },
  { id: 'step3', title: 'Thẩm định dòng tiền (MORPHOS)', short: 'MORPHOS', icon: ChartNoAxesCombined },
  { id: 'step4', title: 'Theo dõi thực tế', short: 'Theo dõi', icon: ClipboardList },
  { id: 'survival', title: 'Radar Sinh tồn (Runway)', short: 'Sinh tồn', icon: HeartPulse },
  { id: 'benchmark', title: 'Bộ kiểm chứng 20 tình huống', short: 'Đối chứng', icon: FlaskConical },
] as const;

export const primaryNavigation = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'step1', label: 'Thị trường' },
  { id: 'step2', label: 'Báo giá' },
  { id: 'step3', label: 'MORPHOS' },
  { id: 'step4', label: 'Theo dõi' },
  { id: 'ai', label: 'Trợ lý AI' },
] satisfies Array<{ id: StepId; label: string }>;

export const toolNavigation = [
  { id: 'survival', label: 'Radar Sinh tồn', description: 'Runway và độ nhạy dòng tiền' },
  { id: 'benchmark', label: 'Bộ kiểm chứng', description: '20 tình huống đối chiếu' },
  { id: 'pricing', label: 'Gói dịch vụ', description: 'Phạm vi sử dụng VietBiz' },
] satisfies Array<{ id: StepId; label: string; description: string }>;
