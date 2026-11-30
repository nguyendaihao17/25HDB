import {
  BarChart2,
  ChartNoAxesCombined,
  ClipboardList,
  Compass,
  FileCheck2,
  FlaskConical,
  HeartPulse,
  Home,
  Sparkles,
  Star,
  Tag,
  TrendingUp,
} from 'lucide-react';
import type { StepId } from '../common/Stepper';

export const workspaceSteps = [
  { id: 'step1', title: 'Thị trường & ngách', short: 'Thị trường', icon: Compass },
  { id: 'step2', title: 'Đối chiếu báo giá', short: 'Báo giá', icon: FileCheck2 },
  { id: 'step3', title: 'Thẩm định dòng tiền (MORPHOS)', short: 'Dòng tiền', icon: ChartNoAxesCombined },
  { id: 'step4', title: 'Theo dõi thực tế', short: 'Theo dõi', icon: ClipboardList },
  { id: 'survival', title: 'Radar Sinh tồn (Runway)', short: 'Sinh tồn', icon: HeartPulse },
  { id: 'benchmark', title: 'Bộ kiểm chứng 20 tình huống', short: 'Đối chứng', icon: FlaskConical },
] as const;

export interface PrimaryNavItem {
  id: StepId;
  label: string;
  icon: typeof Home;
  badge?: string;
}

export const primaryNavigation: PrimaryNavItem[] = [
  { id: 'overview', label: 'Tổng quan', icon: Home },
  { id: 'step1', label: 'Thị trường', icon: BarChart2 },
  { id: 'step2', label: 'Báo giá', icon: Tag },
  { id: 'step3', label: 'Dòng tiền', icon: TrendingUp },
  { id: 'step4', label: 'Theo dõi', icon: Star },
  { id: 'ai', label: 'Trợ lý AI', icon: Sparkles, badge: 'HOT' },
];

export const toolNavigation = [
  { id: 'survival', label: 'Radar Sinh tồn', description: 'Runway và độ nhạy dòng tiền' },
  { id: 'benchmark', label: 'Bộ kiểm chứng', description: '20 tình huống đối chiếu' },
  { id: 'pricing', label: 'Gói dịch vụ', description: 'Phạm vi sử dụng VietBiz' },
] satisfies Array<{ id: StepId; label: string; description: string }>;
