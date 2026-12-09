import Pagination from '@/Components/Pagination';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, usePage } from '@inertiajs/react';
import { Fragment, useState } from 'react';
import {
    RiArrowDownSLine,
    RiArrowRightSLine,
    RiDownload2Line,
    RiHistoryLine,
    RiSearchLine,
    RiShieldCheckLine,
} from 'react-icons/ri';

const CATEGORY_STYLES = {
    asset: 'bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 border-[#026eff]/25',
    custody: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    procurement: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/25',
    vendor: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/25',
    license: 'bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/25',
    maintenance: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
    rbac: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25',
    system: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700',
};

function formatTimestamp(value) {
    if (!value) {
        return '—';
    }
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
        return '—';
    }
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function AuditLogsIndex({
    logs,
    stats = {},
    category_counts = {},
    categories = [],
    filters = {},
}) {
    const { auth } = usePage().props;
    const canExport = ['admin', 'manager', 'viewer'].includes(auth?.user?.role);

    const [search, setSearch] = useState(filters.search || '');
    const [category, setCategory] = useState(filters.category || '');
    const [actorRole, setActorRole] = useState(filters.actor_role || '');
    const [dateFrom, setDateFrom] = useState(filters.date_from || '');
    const [dateTo, setDateTo] = useState(filters.date_to || '');
    const [expandedId, setExpandedId] = useState(null);

    const applyFilters = (overrides = {}) => {
        router.get(
            route('audit-logs.index'),
            {
                search: overrides.search !== undefined ? overrides.search : search,
                category: overrides.category !== undefined ? overrides.category : category,
                actor_role: overrides.actor_role !== undefined ? overrides.actor_role : actorRole,
                date_from: overrides.date_from !== undefined ? overrides.date_from : dateFrom,
                date_to: overrides.date_to !== undefined ? overrides.date_to : dateTo,
            },
            { preserveState: true, preserveScroll: true, replace: true }
        );
    };

    const exportHref = route('audit-logs.export.csv', {
        ...(search ? { search } : {}),
        ...(category ? { category } : {}),
        ...(actorRole ? { actor_role: actorRole } : {}),
        ...(dateFrom ? { date_from: dateFrom } : {}),
        ...(dateTo ? { date_to: dateTo } : {}),
    });

    const rows = logs?.data || [];

    return (
        <AuthenticatedLayout
            header={
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                            Enterprise Audit Log Trail
                        </h1>
                        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                            Immutable compliance ledger recording custody handoffs, procurement approvals, inventory receipts, and RBAC changes.
                        </p>
                    </div>
                    {canExport && (
                        <a
                            href={exportHref}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition shrink-0"
                        >
                            <RiDownload2Line className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Export Compliance CSV</span>
                        </a>
                    )}
                </div>
            }
        >
            <Head title="Audit Log Trail - ITFleet" />

            <div className="space-y-5">
                {/* KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Total Ledger Events</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                            {stats.total_events ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Events (Last 24h)</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#026eff] dark:text-sky-400">
                            {stats.last_24h ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Events (Last 7d)</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                            {stats.last_7d ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Distinct Operators</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                            {stats.unique_actors ?? 0}
                        </div>
                    </div>
                </div>

                {/* Filters & Ledger */}
                <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                    <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setCategory('');
                                    applyFilters({ category: '' });
                                }}
                                className={`px-2.5 py-1 rounded-sm border text-[11px] font-medium transition cursor-pointer ${
                                    category === ''
                                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                                        : 'bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400'
                                }`}
                            >
                                All ({stats.total_events ?? 0})
                            </button>
                            {categories.map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => {
                                        setCategory(cat);
                                        applyFilters({ category: cat });
                                    }}
                                    className={`px-2.5 py-1 rounded-sm border text-[11px] font-medium capitalize transition cursor-pointer tabular-nums ${
                                        category === cat
                                            ? 'bg-[#026eff] text-white border-[#026eff]'
                                            : 'bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400'
                                    }`}
                                >
                                    {cat} ({category_counts[cat] ?? 0})
                                </button>
                            ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    applyFilters({ search });
                                }}
                                className="relative flex-1 min-w-[200px]"
                            >
                                <RiSearchLine className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search summary, actor, subject, action code..."
                                    className="w-full pl-8 pr-3 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 focus:border-[#026eff] focus:ring-0"
                                />
                            </form>

                            <select
                                value={actorRole}
                                onChange={(e) => {
                                    setActorRole(e.target.value);
                                    applyFilters({ actor_role: e.target.value });
                                }}
                                className="px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-200"
                            >
                                <option value="">All Roles</option>
                                <option value="admin">Admin</option>
                                <option value="manager">Manager</option>
                                <option value="technician">Technician</option>
                                <option value="viewer">Auditor</option>
                            </select>

                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => {
                                    setDateFrom(e.target.value);
                                    applyFilters({ date_from: e.target.value });
                                }}
                                title="From date"
                                className="px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-200"
                            />
                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => {
                                    setDateTo(e.target.value);
                                    applyFilters({ date_to: e.target.value });
                                }}
                                title="To date"
                                className="px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-200"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                <tr>
                                    <th className="py-2.5 px-4 w-8" />
                                    <th className="py-2.5 px-4">Timestamp</th>
                                    <th className="py-2.5 px-4">Actor</th>
                                    <th className="py-2.5 px-4">Category &amp; Action</th>
                                    <th className="py-2.5 px-4">Event Summary</th>
                                    <th className="py-2.5 px-4 text-right">IP</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                {rows.length === 0 ? (
                                    <tr>
                                        <td colSpan="6" className="py-12 text-center text-zinc-400">
                                            No audit log events match your current filters.
                                        </td>
                                    </tr>
                                ) : (
                                    rows.map((log) => {
                                        const hasMeta = log.metadata && Object.keys(log.metadata).length > 0;
                                        const isExpanded = expandedId === log.id;

                                        return (
                                            <Fragment key={log.id}>
                                                <tr
                                                    onClick={() => hasMeta && setExpandedId(isExpanded ? null : log.id)}
                                                    className={`hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition ${
                                                        hasMeta ? 'cursor-pointer' : ''
                                                    }`}
                                                >
                                                    <td className="py-3 pl-4 pr-1 text-zinc-400">
                                                        {hasMeta &&
                                                            (isExpanded ? (
                                                                <RiArrowDownSLine className="w-4 h-4" />
                                                            ) : (
                                                                <RiArrowRightSLine className="w-4 h-4" />
                                                            ))}
                                                    </td>
                                                    <td className="py-3 px-4 whitespace-nowrap tabular-nums text-zinc-500 dark:text-zinc-400">
                                                        {formatTimestamp(log.created_at)}
                                                    </td>
                                                    <td className="py-3 px-4 whitespace-nowrap">
                                                        <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                                            {log.actor_name || 'System'}
                                                        </div>
                                                        <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                                                            {log.actor_role || 'system'}
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-4 whitespace-nowrap">
                                                        <div className="flex items-center gap-1.5">
                                                            <span
                                                                className={`px-1.5 py-0.5 rounded-sm border text-[10px] font-semibold capitalize ${
                                                                    CATEGORY_STYLES[log.category] || CATEGORY_STYLES.system
                                                                }`}
                                                            >
                                                                {log.category}
                                                            </span>
                                                            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                                                                {log.action}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-4">
                                                        <div className="text-zinc-800 dark:text-zinc-200">{log.summary}</div>
                                                        {log.subject_label && (
                                                            <div className="text-[11px] text-zinc-400 mt-0.5">
                                                                {log.subject_type ? `${log.subject_type}: ` : ''}
                                                                {log.subject_label}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="py-3 px-4 text-right font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                                                        {log.ip_address || '—'}
                                                    </td>
                                                </tr>
                                                {isExpanded && hasMeta && (
                                                    <tr key={`${log.id}-meta`} className="bg-zinc-50/80 dark:bg-zinc-950/70">
                                                        <td colSpan="6" className="px-6 py-3">
                                                            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                                                                Structured Audit Payload
                                                            </div>
                                                            <pre className="text-[11px] font-mono text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-3 overflow-x-auto">
                                                                {JSON.stringify(log.metadata, null, 2)}
                                                            </pre>
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {logs?.links && (
                        <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800">
                            <Pagination links={logs.links} />
                        </div>
                    )}
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
