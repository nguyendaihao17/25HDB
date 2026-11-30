/**
 * Formatters chuẩn hóa toàn ứng dụng VIETBIZ GENESIS
 * Tuân thủ quy chuẩn số liệu tài chính Việt Nam (vi-VN): dấu chấm ngăn cách hàng nghìn + VND.
 */

function formatDotThousands(value: number): string {
  const rounded = Math.round(value);
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  const sign = normalized < 0 ? '-' : '';
  const digits = Math.abs(normalized).toString();
  return `${sign}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

/**
 * Định dạng tiền tệ VND nguyên đồng: ví dụ 65.000.000 VND
 */
export function formatVnd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—';
  return `${formatDotThousands(amount)} VND`;
}

/**
 * Định dạng tiền tệ VND rút gọn cho trục biểu đồ:
 * Ví dụ: 40 tr, 1,2 tỷ, -3 tr (Tuyệt đối KHÔNG dùng "M" hay "k")
 */
export function formatCompactVnd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '−' : '';

  if (abs >= 1_000_000_000) {
    const ty = (abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${sign}${ty} tỷ`;
  }
  if (abs >= 1_000_000) {
    const tr = (abs / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${sign}${tr} tr`;
  }
  if (abs >= 1_000) {
    const k = (abs / 1_000).toFixed(0);
    return `${sign}${k} nghìn`;
  }
  return `${sign}${formatDotThousands(abs)} VND`;
}

/**
 * Định dạng tỷ lệ phần trăm: ví dụ 121,7% hoặc 15,0%
 */
export function formatPct(val: number | null | undefined, digits: number = 1): string {
  if (val == null || !Number.isFinite(val)) return '—';
  const formatted = val.toFixed(digits).replace('.', ',');
  return `${formatted}%`;
}

/**
 * Định dạng số ngày: ví dụ "14 ngày" hoặc "Ngày 14"
 */
export function formatDays(d: number | null | undefined, prefix: boolean = false): string {
  if (d == null || !Number.isFinite(d)) return '—';
  if (prefix) return `Ngày ${d}`;
  return `${d} ngày`;
}

/**
 * Định dạng số nguyên thông thường (SL, MOQ): ví dụ 1.000
 */
export function formatNumber(num: number | null | undefined): string {
  if (num == null || !Number.isFinite(num)) return '—';
  return formatDotThousands(num);
}
