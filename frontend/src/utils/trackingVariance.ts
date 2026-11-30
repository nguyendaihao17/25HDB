import type { ActualEventType } from '../types';

export function getTrackingEventTypeLabel(type: ActualEventType): string {
  switch (type) {
    case 'payment':
      return 'Chi thanh toán';
    case 'delivery':
      return 'Giao / Nhận hàng';
    case 'inflow':
      return 'Thu tiền hàng';
    case 'other':
    default:
      return 'Chi phát sinh khác';
  }
}

export function getTrackingCashflowDirection(type: ActualEventType): 'inflow' | 'outflow' | 'milestone' {
  if (type === 'inflow') return 'inflow';
  if (type === 'payment' || type === 'other') return 'outflow';
  return 'milestone';
}

/**
 * Trả về class màu ngữ nghĩa chuẩn tài chính:
 * - inflow: thu vượt (> 0) là Tốt (text-success), thu hụt (< 0) là Rủi ro (text-danger)
 * - payment/other: chi vượt (> 0) là Rủi ro (text-danger), tiết kiệm (< 0) là Tốt (text-success)
 * - delivery: không đánh giá tốt/xấu theo số tiền (text-muted)
 */
export function getVarianceAmountClass(
  eventType: ActualEventType,
  varianceAmount: number | null | undefined,
): string {
  if (varianceAmount == null || varianceAmount === 0) return 'text-muted';
  const dir = getTrackingCashflowDirection(eventType);
  if (dir === 'milestone') return 'text-muted';
  if (dir === 'inflow') {
    return varianceAmount > 0 ? 'text-success' : 'text-danger';
  }
  return varianceAmount > 0 ? 'text-danger' : 'text-success';
}

export function getVarianceAmountHint(
  eventType: ActualEventType,
  varianceAmount: number | null | undefined,
): string | null {
  if (varianceAmount == null || varianceAmount === 0) return null;
  const dir = getTrackingCashflowDirection(eventType);
  if (dir === 'inflow') {
    return varianceAmount > 0 ? 'Thu vượt' : 'Thu hụt';
  }
  if (dir === 'outflow') {
    return varianceAmount > 0 ? 'Chi vượt' : 'Tiết kiệm';
  }
  return null;
}
