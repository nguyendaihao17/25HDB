import type { ReactNode } from 'react';

const statusLabels: Record<string, string> = {
  CONDITIONAL: 'Kết luận có điều kiện',
  DATA_INCOMPLETE: 'Thiếu dữ liệu',
  REJECTED: 'Bị từ chối',
};

const INTERNAL_TOOL_PATTERN =
  /`?\b(?:navigate_workspace|analyze_runway|run_shock_test|evaluate_survival_levers|calculate_true_margin|compare_confirmed_quotes|analyze_cfo_health|analyze_market_workbench|query_market_quant_screener|web_market_research)\b(?:\s*\([^)]*\))?`?/gi;
const INTERNAL_TAG_NAMES = [
  'ui_actions',
  'ket_qua_cong_cu_may_chu',
  'boi_canh_tai_chinh_doanh_nghiep',
  'tri_thuc_thi_truong_rag',
  'ket_qua_tim_kiem_web',
  'danh_sach_bao_gia_da_xac_nhan',
  'du_lieu_morphos_da_xac_nhan',
];

function sanitizeDisplayText(raw: string): string {
  let cleaned = raw;
  for (const tag of INTERNAL_TAG_NAMES) {
    cleaned = cleaned.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi'), '');
    cleaned = cleaned.replace(new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi'), '');
  }
  cleaned = cleaned.replace(/`?\[ui_actions(?::[^\]]*)?\]`?/gi, '');
  cleaned = cleaned.replace(/`?\bui_actions\b`?/gi, '');
  cleaned = cleaned.replace(INTERNAL_TOOL_PATTERN, '');
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

function formatLatex(expr: string): string {
  let s = expr.trim();
  // Unwrap \text{...}, \mathrm{...}, \textbf{...}, \mathbf{...}
  for (let pass = 0; pass < 3; pass++) {
    s = s.replace(/\\(?:text|mathrm|textbf|mathbf|mathit|operatorname)\{([^{}]*)\}/g, '$1');
  }
  // Convert \frac{a}{b} -> a / b (or (a) / (b) when compound)
  for (let pass = 0; pass < 3; pass++) {
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, num: string, den: string) => {
      const n = /[+\-*/]/.test(num.trim()) ? `(${num.trim()})` : num.trim();
      const d = /[+\-*/]/.test(den.trim()) ? `(${den.trim()})` : den.trim();
      return `${n} / ${d}`;
    });
  }
  return s
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\div\b/g, '÷')
    .replace(/\\pm\b/g, '±')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\neq\b/g, '≠')
    .replace(/\\leq?\b/g, '≤')
    .replace(/\\geq?\b/g, '≥')
    .replace(/\\(?:rightarrow|to)\b/g, '→')
    .replace(/\\Rightarrow\b/g, '⇒')
    .replace(/\\left([(\[{])/g, '$1')
    .replace(/\\right([)\]}])/g, '$1')
    .replace(/\\%/g, '%')
    .replace(/\\([{}_])/g, '$1')
    .replace(/\\(?:quad|qquad|,|;|!)/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function parseTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map(cell => cell.trim());
}

function isTableSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = parseTableCells(trimmed);
  return cells.length > 0 && cells.every(cell => /^:?-{2,}:?$/.test(cell));
}

function parseTableAlignments(line: string): Array<'left' | 'center' | 'right'> {
  return parseTableCells(line).map(cell => {
    const startsColon = cell.startsWith(':');
    const endsColon = cell.endsWith(':');
    if (startsColon && endsColon) return 'center';
    if (endsColon) return 'right';
    return 'left';
  });
}

export function AnalysisText({ text, citationTarget }: { text: string; citationTarget?: (reference: string) => string | undefined }) {
  const normalizedText = sanitizeDisplayText(text);

  function inline(line: string): ReactNode[] {
    const tokenRegex =
      /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[(?:REF|WEB)-\d+\]|\\\([^)]+\\\)|\$(?!\d[\d.,]*(?:\s|$))[^$\n]+\$)/g;
    return line.split(tokenRegex).map((part, index) => {
      if (!part) return null;
      if (part.startsWith('***') && part.endsWith('***') && part.length > 6) {
        return <strong key={index} className="font-semibold italic">{part.slice(3, -3)}</strong>;
      }
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return <strong key={index} className="font-semibold">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return <em key={index} className="italic">{part.slice(1, -1)}</em>;
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return <code key={index} className="rounded bg-surface-2 px-1 text-caption">{part.slice(1, -1)}</code>;
      }
      if ((part.startsWith('\\(') && part.endsWith('\\)')) || (part.startsWith('$') && part.endsWith('$'))) {
        const inner = part.startsWith('\\(') ? part.slice(2, -2) : part.slice(1, -1);
        return (
          <span key={index} className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.9em] text-fg">
            {formatLatex(inner)}
          </span>
        );
      }
      const target = /^\[(?:REF|WEB)-\d+\]$/.test(part) && citationTarget?.(part.slice(1, -1));
      if (target) return <a key={index} href={`#${target}`} onClick={event => {
        const destination = document.getElementById(target);
        if (!destination) return;
        event.preventDefault();
        const details = destination.closest('details');
        if (details) details.open = true;
        destination.scrollIntoView({ block: 'center' });
        destination.focus({ preventScroll: true });
      }} className="rounded bg-primary/10 px-1.5 py-0.5 text-caption font-semibold text-primary hover:underline">{part}</a>;
      return part;
    });
  }

  const blocks: ReactNode[] = [];
  let list: { items: ReactNode[]; ordered: boolean } | undefined;
  function finishList() {
    if (!list) return;
    const Tag = list.ordered ? 'ol' : 'ul';
    blocks.push(<Tag key={blocks.length} className={`${list.ordered ? 'list-decimal' : 'list-disc'} space-y-1 pl-5`}>{list.items}</Tag>);
    list = undefined;
  }

  const lines = normalizedText.split('\n').map(line => line.trim());
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Block LaTeX math: $$...$$ or \[...\] (single-line or multi-line)
    if (line.startsWith('$$') || line.startsWith('\\[')) {
      const isBracket = line.startsWith('\\[');
      const closeToken = isBracket ? '\\]' : '$$';
      const innerStart = line.slice(2);
      if (innerStart.includes(closeToken) && innerStart.trim().length > 0) {
        finishList();
        const expr = innerStart.slice(0, innerStart.lastIndexOf(closeToken));
        blocks.push(
          <div key={blocks.length} className="my-2 overflow-x-auto rounded-control border border-border/80 bg-surface px-3 py-2 font-mono text-xs text-fg sm:text-sm">
            {formatLatex(expr)}
          </div>,
        );
        continue;
      }
      const mathLines: string[] = [innerStart];
      let j = i + 1;
      let closed = false;
      while (j < lines.length) {
        if (lines[j].includes(closeToken)) {
          mathLines.push(lines[j].slice(0, lines[j].indexOf(closeToken)));
          closed = true;
          break;
        }
        mathLines.push(lines[j]);
        j++;
      }
      if (closed) {
        finishList();
        blocks.push(
          <div key={blocks.length} className="my-2 overflow-x-auto rounded-control border border-border/80 bg-surface px-3 py-2 font-mono text-xs text-fg sm:text-sm">
            {formatLatex(mathLines.join(' '))}
          </div>,
        );
        i = j;
        continue;
      }
    }

    // Horizontal rule
    if (/^-{3,}$/.test(line)) {
      finishList();
      blocks.push(<hr key={blocks.length} className="my-2 border-border/70" />);
      continue;
    }

    // Markdown table block: header row + separator row + optional body rows
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorRow(lines[i + 1])
    ) {
      finishList();
      const headers = parseTableCells(line);
      const alignments = parseTableAlignments(lines[i + 1]);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].includes('|') && !isTableSeparatorRow(lines[j])) {
        rows.push(parseTableCells(lines[j]));
        j++;
      }
      blocks.push(
        <div key={blocks.length} className="my-2 overflow-x-auto rounded-control border border-border bg-surface">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead className="bg-surface-2 text-fg">
              <tr className="border-b border-border">
                {headers.map((header, colIdx) => {
                  const align = alignments[colIdx] ?? 'left';
                  return (
                    <th
                      key={colIdx}
                      scope="col"
                      className={`whitespace-nowrap px-3 py-2 font-semibold ${
                        align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
                      }`}
                    >
                      {inline(header)}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {rows.map((cells, rowIdx) => (
                <tr key={rowIdx} className="transition-colors hover:bg-surface-2/60">
                  {headers.map((_, colIdx) => {
                    const align = alignments[colIdx] ?? 'left';
                    const cellText = cells[colIdx] ?? '';
                    return (
                      <td
                        key={colIdx}
                        className={`px-3 py-2 align-top tabular-nums text-fg ${
                          align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
                        }`}
                      >
                        {inline(cellText)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      i = j - 1;
      continue;
    }

    const item = line.match(/^(\d+\.|[-•*])\s+(.+)$/);
    if (item) {
      const ordered = /\d/.test(item[1]);
      if (list?.ordered !== ordered) finishList();
      list ??= { ordered, items: [] };
      list.items.push(<li key={list.items.length}>{inline(item[2])}</li>);
      continue;
    }
    finishList();
    if (!line) continue;
    const heading = line.match(/^#{1,4}\s+(.+)$|^\*\*(.+)\*\*$/);
    blocks.push(heading
      ? <h3 key={blocks.length} className="pt-1 text-body font-semibold">{inline(heading[1] ?? heading[2])}</h3>
      : <p key={blocks.length}>{inline(Object.prototype.hasOwnProperty.call(statusLabels, line) ? statusLabels[line] : line)}</p>);
  }
  finishList();

  return <div className="space-y-2.5 break-words text-body">{blocks}</div>;
}
