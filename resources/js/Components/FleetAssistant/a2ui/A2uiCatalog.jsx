import AssistantMarkdown from '@/Components/FleetAssistant/AssistantMarkdown';
import AssistantRecordCards from '@/Components/FleetAssistant/AssistantRecordCards';
import { Link } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import {
    RiAlertLine,
    RiArrowRightLine,
    RiCheckboxCircleLine,
    RiErrorWarningLine,
    RiInformationLine,
    RiSearchLine,
} from 'react-icons/ri';

export const A2UI_CATALOG_TYPES = new Set([
    'Column',
    'Row',
    'Card',
    'Text',
    'Badge',
    'Callout',
    'StatGrid',
    'DataTable',
    'KeyValueList',
    'BarList',
    'RecordList',
    'ActionRow',
    'Divider',
]);

const TONE_DOTS = {
    neutral: 'bg-zinc-400',
    info: 'bg-[#026eff] dark:bg-sky-400',
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
};

const BADGE_CLASSES = {
    neutral: 'border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300',
    info: 'border-[#026eff]/25 bg-[#026eff]/10 text-[#026eff] dark:text-sky-400',
    success: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    warning: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    danger: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
};

const STATUS_DOT_MATCHERS = [
    { re: /^(available|healthy|active|received|optimal|ok)$/i, dot: 'bg-emerald-500' },
    { re: /^(assigned|ordered|approved|in_use|preferred)$/i, dot: 'bg-[#026eff]' },
    { re: /^(in_repair|in_progress|scheduled|expiring|expiring_soon|over-provisioned|partially_received|submitted)$/i, dot: 'bg-amber-500' },
    { re: /^(low\s*stock|low_stock|under-provisioned|expired|overdue|cancelled|critical|below\s*threshold)$/i, dot: 'bg-rose-500' },
];

function formatTableCell(rawCell) {
    const text = String(rawCell ?? '').trim();
    if (!text) return '—';

    // Strip wrapping markdown backticks from schema output
    const unwrapped = text.replace(/^`([^`]+)`$/, '$1');

    if (/^(LAP|DSK|MON|MOB|PER|STK|PO|CTR|VND|FIN|EMP)-[A-Z0-9-]+$/i.test(unwrapped)) {
        return (
            <code className="whitespace-nowrap px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[11px] font-mono text-[#026eff] dark:text-sky-400">
                {unwrapped}
            </code>
        );
    }

    for (const matcher of STATUS_DOT_MATCHERS) {
        if (matcher.re.test(unwrapped)) {
            return (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-zinc-800 dark:text-zinc-200">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${matcher.dot}`} />
                    <span>{unwrapped.replace(/_/g, ' ')}</span>
                </span>
            );
        }
    }

    return unwrapped;
}

function A2uiDataTable({ node, dataModel, resolve }) {
    const [filter, setFilter] = useState('');
    const title = resolve(node.title, dataModel);
    const columns = Array.isArray(node.columns) ? node.columns : [];
    const rows = Array.isArray(node.rows) ? node.rows : [];

    const filteredRows = useMemo(() => {
        const q = filter.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter((row) =>
            Array.isArray(row) && row.some((cell) => String(cell ?? '').toLowerCase().includes(q))
        );
    }, [rows, filter]);

    if (columns.length === 0 && rows.length === 0) {
        return null;
    }

    return (
        <div className="space-y-1.5">
            {(title || rows.length >= 6) && (
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    {title ? (
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{title}</div>
                    ) : (
                        <span />
                    )}
                    {rows.length >= 6 && (
                        <div className="relative">
                            <RiSearchLine className="w-3 h-3 text-zinc-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={filter}
                                onChange={(e) => setFilter(e.target.value)}
                                placeholder="Filter rows..."
                                className="pl-6 pr-2 py-1 text-[11px] rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 focus:outline-none focus:border-[#026eff] w-36"
                            />
                        </div>
                    )}
                </div>
            )}

            <div className="overflow-x-auto rounded-md border border-zinc-200 dark:border-zinc-800">
                <table className="w-full text-left border-collapse text-xs">
                    {columns.length > 0 && (
                        <thead>
                            <tr className="bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200">
                                {columns.map((col, idx) => (
                                    <th key={idx} className="px-2.5 py-2 font-medium whitespace-nowrap">
                                        {col}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                    )}
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 bg-white dark:bg-zinc-900">
                        {filteredRows.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={Math.max(1, columns.length)}
                                    className="px-2.5 py-3 text-center text-zinc-400 dark:text-zinc-500"
                                >
                                    No matching rows.
                                </td>
                            </tr>
                        ) : (
                            filteredRows.map((row, rIdx) => (
                                <tr
                                    key={rIdx}
                                    className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                                >
                                    {(Array.isArray(row) ? row : []).map((cell, cIdx) => (
                                        <td
                                            key={cIdx}
                                            className="px-2.5 py-2 text-zinc-600 dark:text-zinc-300 tabular-nums"
                                        >
                                            {formatTableCell(cell)}
                                        </td>
                                    ))}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

export function renderA2uiNode({
    nodeId,
    surface,
    processor,
    visited,
    isAdminOrManager,
    onNavigate,
    onPrompt,
}) {
    if (!nodeId || visited.has(nodeId)) {
        return null;
    }

    const node = surface.nodes.get(nodeId);
    if (!node) {
        return null;
    }

    const nextVisited = new Set(visited);
    nextVisited.add(nodeId);

    const resolve = (val) => processor.resolveValue(val, surface.dataModel);
    const renderChild = (childId) =>
        renderA2uiNode({
            nodeId: childId,
            surface,
            processor,
            visited: nextVisited,
            isAdminOrManager,
            onNavigate,
            onPrompt,
        });

    const type = node.component;

    if (type === 'Column') {
        const children = Array.isArray(node.children) ? node.children : [];
        return (
            <div key={node.id} className="space-y-3">
                {children.map((cid) => renderChild(cid))}
            </div>
        );
    }

    if (type === 'Row') {
        const children = Array.isArray(node.children) ? node.children : [];
        return (
            <div key={node.id} className="flex flex-wrap items-center gap-2">
                {children.map((cid) => renderChild(cid))}
            </div>
        );
    }

    if (type === 'Card') {
        const title = resolve(node.title);
        const children = Array.isArray(node.children) ? node.children : [];
        return (
            <div
                key={node.id}
                className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 p-3 space-y-2.5"
            >
                {title && (
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{title}</div>
                )}
                {children.map((cid) => renderChild(cid))}
            </div>
        );
    }

    if (type === 'Divider') {
        return <hr key={node.id} className="border-zinc-200/80 dark:border-zinc-800" />;
    }

    if (type === 'Text') {
        const text = resolve(node.text);
        if (!text) return null;
        const variant = node.variant || 'body';

        if (variant === 'headline') {
            return (
                <h3 key={node.id} className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {text}
                </h3>
            );
        }
        if (variant === 'subheading') {
            return (
                <h4 key={node.id} className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    {text}
                </h4>
            );
        }
        if (variant === 'caption') {
            return (
                <p key={node.id} className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {text}
                </p>
            );
        }

        return <AssistantMarkdown key={node.id} content={text} onNavigate={onNavigate} />;
    }

    if (type === 'Badge') {
        const text = resolve(node.text) || resolve(node.title);
        if (!text) return null;
        const tone = node.tone || 'neutral';
        return (
            <span
                key={node.id}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                    BADGE_CLASSES[tone] || BADGE_CLASSES.neutral
                }`}
            >
                <span className={`w-1.5 h-1.5 rounded-full ${TONE_DOTS[tone] || TONE_DOTS.neutral}`} />
                <span>{text}</span>
            </span>
        );
    }

    if (type === 'Callout') {
        const tone = node.tone || 'info';
        const title = resolve(node.title);
        const text = resolve(node.text);

        const toneMap = {
            info: {
                box: 'border-[#026eff]/30 bg-[#026eff]/5 text-zinc-800 dark:text-zinc-200',
                icon: 'text-[#026eff] dark:text-sky-400',
                Icon: RiInformationLine,
            },
            success: {
                box: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200',
                icon: 'text-emerald-600 dark:text-emerald-400',
                Icon: RiCheckboxCircleLine,
            },
            warning: {
                box: 'border-amber-500/35 bg-amber-500/10 text-amber-950 dark:text-amber-200',
                icon: 'text-amber-600 dark:text-amber-400',
                Icon: RiAlertLine,
            },
            danger: {
                box: 'border-rose-500/35 bg-rose-500/10 text-rose-950 dark:text-rose-200',
                icon: 'text-rose-600 dark:text-rose-400',
                Icon: RiErrorWarningLine,
            },
            neutral: {
                box: 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300',
                icon: 'text-zinc-500 dark:text-zinc-400',
                Icon: RiInformationLine,
            },
        };

        const cfg = toneMap[tone] || toneMap.info;
        const CalloutIcon = cfg.Icon;

        return (
            <div key={node.id} className={`rounded-md border px-3 py-2.5 text-xs ${cfg.box}`}>
                <div className="flex items-start gap-2">
                    <CalloutIcon className={`w-4 h-4 shrink-0 mt-0.5 ${cfg.icon}`} />
                    <div className="min-w-0 flex-1 space-y-1">
                        {title && <div className="font-semibold">{title}</div>}
                        {text && <AssistantMarkdown content={text} onNavigate={onNavigate} />}
                    </div>
                </div>
            </div>
        );
    }

    if (type === 'StatGrid') {
        const stats = Array.isArray(node.stats) ? node.stats : [];
        if (stats.length === 0) return null;

        const colsClass =
            stats.length === 1
                ? 'grid-cols-1'
                : stats.length === 2
                ? 'grid-cols-2'
                : stats.length === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-2 sm:grid-cols-4';

        return (
            <div key={node.id} className="space-y-1.5">
                {node.title && (
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{node.title}</div>
                )}
                <div
                    className={`grid ${colsClass} gap-px bg-zinc-200 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-md overflow-hidden`}
                >
                    {stats.map((stat, idx) => (
                        <div key={idx} className="bg-white dark:bg-zinc-900 px-3 py-2.5">
                            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                                {stat.tone && (
                                    <span
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                            TONE_DOTS[stat.tone] || TONE_DOTS.neutral
                                        }`}
                                    />
                                )}
                                <span className="truncate">{stat.label}</span>
                            </div>
                            <div className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                {stat.value}
                            </div>
                            {stat.subtext && (
                                <div className="mt-0.5 text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                                    {stat.subtext}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (type === 'DataTable') {
        return <A2uiDataTable key={node.id} node={node} dataModel={surface.dataModel} resolve={resolve} />;
    }

    if (type === 'KeyValueList') {
        const entries = Array.isArray(node.entries) ? node.entries : [];
        if (entries.length === 0) return null;

        return (
            <div key={node.id} className="space-y-1.5">
                {node.title && (
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{node.title}</div>
                )}
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 bg-white dark:bg-zinc-900">
                    {entries.map((entry, idx) => (
                        <div key={idx} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                            <span className="text-zinc-500 dark:text-zinc-400 shrink-0">{entry.label}</span>
                            <span className="font-medium text-zinc-900 dark:text-zinc-100 text-right tabular-nums break-all">
                                {entry.value}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (type === 'BarList') {
        const bars = Array.isArray(node.bars) ? node.bars : [];
        if (bars.length === 0) return null;

        const barFill = {
            neutral: 'bg-zinc-500',
            info: 'bg-[#026eff] dark:bg-sky-400',
            success: 'bg-emerald-500',
            warning: 'bg-amber-500',
            danger: 'bg-rose-500',
        };

        return (
            <div key={node.id} className="space-y-2">
                {node.title && (
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{node.title}</div>
                )}
                <div className="space-y-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 p-3">
                    {bars.map((bar, idx) => {
                        const max = Number(bar.max) > 0 ? Number(bar.max) : 100;
                        const pct = Math.max(0, Math.min(100, (Number(bar.value) / max) * 100));
                        return (
                            <div key={idx} className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                        {bar.label}
                                    </span>
                                    <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                                        {bar.display}
                                    </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                                    <div
                                        className={`h-full rounded-full ${barFill[bar.tone] || barFill.info}`}
                                        style={{ width: `${pct}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    }

    if (type === 'RecordList') {
        const records = Array.isArray(node.records) ? node.records : [];
        if (records.length === 0) return null;

        const mappedCards = records.map((r) => ({
            type: String(r.entityType || 'device').toLowerCase(),
            id: r.id ?? null,
            asset_tag: r.tag || '',
            name: r.title || 'Record',
            specs: r.subtitle || '',
            location: r.location || '',
            status: String(r.status || '').toLowerCase(),
            action_url: r.href || null,
            meta: r.meta || '',
        }));

        return (
            <AssistantRecordCards
                key={node.id}
                cards={mappedCards}
                isAdminOrManager={isAdminOrManager}
                onNavigate={onNavigate}
            />
        );
    }

    if (type === 'ActionRow') {
        const actions = Array.isArray(node.actions) ? node.actions : [];
        if (actions.length === 0) return null;

        return (
            <div key={node.id} className="flex flex-wrap items-center gap-2 pt-1">
                {actions.map((act, idx) => {
                    const cls =
                        act.variant === 'primary'
                            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#026eff] hover:bg-[#0258d1] text-white text-xs font-medium transition-colors cursor-pointer'
                            : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition-colors cursor-pointer';

                    if (act.href && act.href.startsWith('/')) {
                        return (
                            <Link key={idx} href={act.href} onClick={() => onNavigate?.()} className={cls}>
                                <span>{act.label}</span>
                                <RiArrowRightLine className="w-3.5 h-3.5" />
                            </Link>
                        );
                    }

                    if (act.prompt) {
                        return (
                            <button
                                key={idx}
                                type="button"
                                onClick={() => onPrompt?.(act.prompt)}
                                className={cls}
                            >
                                <span>{act.label}</span>
                                <RiArrowRightLine className="w-3.5 h-3.5" />
                            </button>
                        );
                    }

                    return null;
                })}
            </div>
        );
    }

    return null;
}
