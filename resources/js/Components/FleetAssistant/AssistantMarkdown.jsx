import { Link } from '@inertiajs/react';

function renderInline(text, onNavigate) {
    if (!text) return '';

    const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
    const parts = String(text).split(tokenRegex);

    return parts.map((part, idx) => {
        if (!part) return null;

        if (part.startsWith('**') && part.endsWith('**')) {
            return (
                <strong key={idx} className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {part.slice(2, -2)}
                </strong>
            );
        }

        if (part.startsWith('`') && part.endsWith('`')) {
            return (
                <code
                    key={idx}
                    className="whitespace-nowrap px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[11px] font-mono text-[#026eff] dark:text-sky-400"
                >
                    {part.slice(1, -1)}
                </code>
            );
        }

        const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (linkMatch) {
            const [, label, rawHref] = linkMatch;
            const href = rawHref.trim();

            if (href.startsWith('/')) {
                return (
                    <Link
                        key={idx}
                        href={href}
                        onClick={() => onNavigate?.()}
                        className="font-medium text-[#026eff] dark:text-sky-400 underline underline-offset-2 hover:opacity-80"
                    >
                        {label}
                    </Link>
                );
            }

            if (/^https?:\/\//i.test(href)) {
                return (
                    <a
                        key={idx}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[#026eff] dark:text-sky-400 underline underline-offset-2 hover:opacity-80"
                    >
                        {label}
                    </a>
                );
            }

            return label;
        }

        return part;
    });
}

export default function AssistantMarkdown({ content, onNavigate }) {
    if (!content) return null;

    const lines = String(content).split('\n');
    const blocks = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) {
            i++;
            continue;
        }

        if (trimmed.startsWith('```')) {
            const lang = trimmed.slice(3).trim();
            const codeLines = [];
            i++;
            while (i < lines.length && !lines[i].trim().startsWith('```')) {
                codeLines.push(lines[i]);
                i++;
            }
            if (i < lines.length) {
                i++;
            }
            blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
            continue;
        }

        if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
            const tableLines = [];
            while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
                tableLines.push(lines[i].trim());
                i++;
            }

            if (tableLines.length >= 2) {
                const headers = tableLines[0]
                    .split('|')
                    .slice(1, -1)
                    .map((c) => c.trim());
                const startRow = tableLines[1].includes('---') ? 2 : 1;
                const rows = [];
                for (let r = startRow; r < tableLines.length; r++) {
                    rows.push(
                        tableLines[r]
                            .split('|')
                            .slice(1, -1)
                            .map((c) => c.trim())
                    );
                }
                blocks.push({ type: 'table', headers, rows });
                continue;
            }
        }

        if (trimmed.startsWith('> ') || trimmed === '>') {
            const quoteLines = [];
            while (
                i < lines.length &&
                (lines[i].trim().startsWith('>') ||
                    (quoteLines.length > 0 &&
                        lines[i].trim() !== '' &&
                        !lines[i].trim().startsWith('#') &&
                        !lines[i].trim().startsWith('|')))
            ) {
                quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
                i++;
            }
            blocks.push({ type: 'blockquote', text: quoteLines.join(' ') });
            continue;
        }

        if (trimmed.startsWith('### ')) {
            blocks.push({ type: 'h4', text: trimmed.replace(/^###\s+/, '') });
            i++;
            continue;
        }

        if (trimmed.startsWith('## ')) {
            blocks.push({ type: 'h3', text: trimmed.replace(/^##\s+/, '') });
            i++;
            continue;
        }

        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
            const items = [];
            while (i < lines.length && (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))) {
                items.push(lines[i].trim().substring(2));
                i++;
            }
            blocks.push({ type: 'ul', items });
            continue;
        }

        if (/^\d+\.\s+/.test(trimmed)) {
            const items = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
                items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
                i++;
            }
            blocks.push({ type: 'ol', items });
            continue;
        }

        if (trimmed === '---') {
            blocks.push({ type: 'hr' });
            i++;
            continue;
        }

        blocks.push({ type: 'p', text: trimmed });
        i++;
    }

    return (
        <div className="space-y-2.5 text-[13px] leading-relaxed text-zinc-700 dark:text-zinc-300">
            {blocks.map((block, bIdx) => {
                if (block.type === 'code') {
                    return (
                        <pre
                            key={bIdx}
                            className="overflow-x-auto rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-[11px] font-mono text-zinc-800 dark:text-zinc-200"
                        >
                            <code>{block.code}</code>
                        </pre>
                    );
                }

                if (block.type === 'table') {
                    return (
                        <div
                            key={bIdx}
                            className="overflow-x-auto my-2 rounded-md border border-zinc-200 dark:border-zinc-800"
                        >
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200">
                                        {block.headers.map((h, hIdx) => (
                                            <th key={hIdx} className="px-2.5 py-2 font-medium whitespace-nowrap">
                                                {renderInline(h, onNavigate)}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 bg-white dark:bg-zinc-900">
                                    {block.rows.map((row, rIdx) => (
                                        <tr
                                            key={rIdx}
                                            className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                                        >
                                            {row.map((cell, cIdx) => (
                                                <td
                                                    key={cIdx}
                                                    className="px-2.5 py-2 text-zinc-600 dark:text-zinc-300 tabular-nums"
                                                >
                                                    {renderInline(cell, onNavigate)}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    );
                }

                if (block.type === 'blockquote') {
                    return (
                        <div
                            key={bIdx}
                            className="px-3 py-2 rounded-md bg-amber-500/10 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 leading-normal"
                        >
                            {renderInline(block.text, onNavigate)}
                        </div>
                    );
                }

                if (block.type === 'h4') {
                    return (
                        <h4
                            key={bIdx}
                            className="font-semibold text-[13px] text-zinc-900 dark:text-zinc-100 pt-1"
                        >
                            {renderInline(block.text, onNavigate)}
                        </h4>
                    );
                }

                if (block.type === 'h3') {
                    return (
                        <h3
                            key={bIdx}
                            className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 pt-1"
                        >
                            {renderInline(block.text, onNavigate)}
                        </h3>
                    );
                }

                if (block.type === 'ul') {
                    return (
                        <ul key={bIdx} className="space-y-1 pl-1">
                            {block.items.map((item, itemIdx) => (
                                <li key={itemIdx} className="flex items-start gap-2">
                                    <span className="mt-2 w-1 h-1 rounded-full bg-[#026eff] dark:bg-sky-400 shrink-0" />
                                    <span className="flex-1">{renderInline(item, onNavigate)}</span>
                                </li>
                            ))}
                        </ul>
                    );
                }

                if (block.type === 'ol') {
                    return (
                        <ol key={bIdx} className="space-y-1 pl-1">
                            {block.items.map((item, itemIdx) => (
                                <li key={itemIdx} className="flex items-start gap-2">
                                    <span className="font-mono text-[11px] font-medium text-[#026eff] dark:text-sky-400 shrink-0 tabular-nums mt-0.5">
                                        {itemIdx + 1}.
                                    </span>
                                    <span className="flex-1">{renderInline(item, onNavigate)}</span>
                                </li>
                            ))}
                        </ol>
                    );
                }

                if (block.type === 'hr') {
                    return <hr key={bIdx} className="border-zinc-200/80 dark:border-zinc-800 my-2" />;
                }

                return <p key={bIdx}>{renderInline(block.text, onNavigate)}</p>;
            })}
        </div>
    );
}
