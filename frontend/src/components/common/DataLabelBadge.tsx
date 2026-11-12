import React from 'react';
import { Database, Sparkles, Sliders, Layers } from 'lucide-react';

export type DataLabelType = 'actual' | 'synthetic' | 'aggregated' | 'ai_inferred' | string;

interface DataLabelBadgeProps {
  label: DataLabelType;
  className?: string;
}

export const DataLabelBadge: React.FC<DataLabelBadgeProps> = ({ label, className = '' }) => {
  const norm = label.toLowerCase();

  if (norm === 'actual' || norm === 'thực tế') {
    return (
      <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-caption font-medium bg-success/15 text-success border border-success/30 ${className}`}>
        <Database className="w-3 h-3 shrink-0" />
        <span>Thực tế</span>
      </span>
    );
  }

  if (norm === 'synthetic' || norm === 'giả định' || norm === 'giả lập') {
    return (
      <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-caption font-medium bg-warning/15 text-warning border border-warning/30 ${className}`}>
        <Sliders className="w-3 h-3 shrink-0" />
        <span>Giả định</span>
      </span>
    );
  }

  if (norm === 'aggregated' || norm === 'tổng hợp') {
    return (
      <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-caption font-medium bg-info/15 text-info border border-info/30 ${className}`}>
        <Layers className="w-3 h-3 shrink-0" />
        <span>Tổng hợp</span>
      </span>
    );
  }

  // AI inferred / AI suy luận
  return (
    <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-caption font-medium bg-primary/15 text-primary border border-primary/30 ${className}`}>
      <Sparkles className="w-3 h-3 shrink-0" />
      <span>AI suy luận</span>
    </span>
  );
};
