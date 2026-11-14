import type { ReactNode } from 'react';

const statusLabels: Record<string, string> = {
  CONDITIONAL: 'Kết luận có điều kiện',
  DATA_INCOMPLETE: 'Thiếu dữ liệu',
  REJECTED: 'Bị từ chối',
};

export function AnalysisText({ text, citationTarget }: { text: string; citationTarget?: (reference: string) => string | undefined }) {
  function inline(line: string) {
    return line.split(/(\*\*[^*]+\*\*|`[^`]+`|\[REF-\d+\])/g).map((part, index) => {
      if (part.startsWith('**') && part.endsWith('**')) return <strong key={index} className="font-semibold">{part.slice(2, -2)}</strong>;
      if (part.startsWith('`') && part.endsWith('`')) return <code key={index} className="rounded bg-surface-2 px-1 text-caption">{part.slice(1, -1)}</code>;
      const target = /^\[REF-\d+\]$/.test(part) && citationTarget?.(part.slice(1, -1));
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

  for (const line of text.split('\n').map(line => line.trim())) {
    const item = line.match(/^(\d+\.|[-•])\s+(.+)$/);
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
