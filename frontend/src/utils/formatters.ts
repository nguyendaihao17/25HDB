/**
 * Formatters chuẩn hóa toàn ứng dụng VIETBIZ GENESIS
 * Tuân thủ quy chuẩn số liệu tài chính Việt Nam (vi-VN).
 */

/**
 * Định dạng tiền tệ VND nguyên đồng: ví dụ 65.000.000 ₫
 */
export function formatVnd(amount: number | null | undefined): string {
  if (amount == null || isNaN(amount)) return '0 ₫';
  const rounded = Math.round(amount);
  return `${new Intl.NumberFormat('vi-VN').format(rounded)} ₫`;
}

/**
 * Định dạng tiền tệ VND rút gọn cho trục biểu đồ:
 * Ví dụ: 40 tr, 1,2 tỷ, -3 tr (Tuyệt đối KHÔNG dùng "M" hay "k")
 */
export function formatCompactVnd(amount: number | null | undefined): string {
  if (amount == null || isNaN(amount)) return '0 đ';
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
  return `${sign}${abs} đ`;
}

/**
 * Định dạng tỷ lệ phần trăm: ví dụ 121,7% hoặc 15,0%
 */
export function formatPct(val: number | null | undefined, digits: number = 1): string {
  if (val == null || isNaN(val)) return '0%';
  const formatted = val.toFixed(digits).replace('.', ',');
  return `${formatted}%`;
}

/**
 * Định dạng số ngày: ví dụ "14 ngày" hoặc "Ngày 14"
 */
export function formatDays(d: number | null | undefined, prefix: boolean = false): string {
  if (d == null || isNaN(d)) return '0 ngày';
  if (prefix) return `Ngày ${d}`;
  return `${d} ngày`;
}

/**
 * Định dạng số nguyên thông thường (SL, MOQ): ví dụ 1.000 hộp
 */
export function formatNumber(num: number | null | undefined): string {
  if (num == null || isNaN(num)) return '0';
  return new Intl.NumberFormat('vi-VN').format(Math.round(num));
}
