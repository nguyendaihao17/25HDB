const VN_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const VN_UNITS = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function readThreeDigits(num: number, showZeroHundreds: boolean): string {
  const hundreds = Math.floor(num / 100);
  const tens = Math.floor((num % 100) / 10);
  const ones = num % 10;
  const parts: string[] = [];

  if (hundreds > 0 || showZeroHundreds) {
    parts.push(`${VN_DIGITS[hundreds]} trăm`);
  }

  if (tens === 0 && ones > 0 && (hundreds > 0 || showZeroHundreds)) {
    parts.push('linh');
  } else if (tens === 1) {
    parts.push('mười');
  } else if (tens > 1) {
    parts.push(`${VN_DIGITS[tens]} mươi`);
  }

  if (ones > 0) {
    if (ones === 1 && tens >= 2) {
      parts.push('mốt');
    } else if (ones === 4 && tens >= 2) {
      parts.push('tư');
    } else if (ones === 5 && tens >= 1) {
      parts.push('lăm');
    } else {
      parts.push(VN_DIGITS[ones]);
    }
  }

  return parts.join(' ');
}

/**
 * Chuyển đổi số tiền nguyên VND sang chuỗi tiếng Việt chuẩn chứng từ kế toán.
 */
export function readMoneyInVietnameseWords(amountVnd: number): string {
  const rounded = Math.round(Number(amountVnd) || 0);
  if (rounded === 0) return 'Không đồng.';

  const isNegative = rounded < 0;
  let remaining = Math.abs(rounded);
  const groups: number[] = [];

  while (remaining > 0) {
    groups.push(remaining % 1000);
    remaining = Math.floor(remaining / 1000);
  }

  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const grp = groups[i];
    if (grp === 0) continue;
    const showZeroHundreds = i < groups.length - 1;
    const text = readThreeDigits(grp, showZeroHundreds);
    const unit = VN_UNITS[i] ?? '';
    parts.push(unit ? `${text} ${unit}` : text);
  }

  const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
  const capitalized = joined.charAt(0).toUpperCase() + joined.slice(1);
  return `${isNegative ? 'Âm ' : ''}${capitalized} đồng chẵn.`;
}
