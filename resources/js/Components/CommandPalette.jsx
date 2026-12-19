import { router } from '@inertiajs/react';
import axios from 'axios';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    RiAddLine,
    RiAlertLine,
    RiArrowRightLine,
    RiBuilding2Line,
    RiCloseLine,
    RiComputerLine,
    RiCornerDownLeftLine,
    RiDashboard3Line,
    RiExchangeBoxLine,
    RiFileList3Line,
    RiHistoryLine,
    RiKey2Line,
    RiLoader4Line,
    RiSearchLine,
    RiShieldKeyholeLine,
    RiShieldUserLine,
    RiSparkling2Line,
    RiSparklingLine,
    RiTeamLine,
    RiToolsLine,
} from 'react-icons/ri';

const STATUS_BADGES = {
    available: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
    assigned: 'bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 border-[#026eff]/20',
    in_repair: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
    retired: 'bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 border-zinc-300 dark:border-zinc-700',
    active: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
    preferred: 'bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 border-[#026eff]/20',
    ordered: 'bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 border-[#026eff]/20',
    approved: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20',
    submitted: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
    received: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
    partially_received: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
    cancelled: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
};

export default function CommandPalette({
    isOpen,
    onClose,
    onOpenAssistant,
    isAdminOrManager,
    isAdmin,
}) {
    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState({
        devices: [],
        employees: [],
        licenses: [],
        vendors: [],
        purchase_orders: [],
    });
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef(null);

    const quickNavItems = useMemo(() => {
        const items = [
            {
                id: 'nav-dashboard',
                group: 'Navigate',
                title: 'Dashboard Overview',
                subtitle: 'Fleet KPIs, compliance queue & custody metrics',
                icon: RiDashboard3Line,
                href: route('dashboard'),
            },
            {
                id: 'nav-devices',
                group: 'Navigate',
                title: 'Hardware Inventory',
                subtitle: 'Browse all laptops, desktops, monitors & peripherals',
                icon: RiComputerLine,
                href: route('devices.index'),
            },
            {
                id: 'nav-custody',
                group: 'Navigate',
                title: 'Check-In / Check-Out Custody',
                subtitle: 'Issue assets, track loaners & process hardware returns',
                icon: RiExchangeBoxLine,
                href: route('custody.index'),
            },
            {
                id: 'nav-procurement',
                group: 'Navigate',
                title: 'Procurement & Vendors',
                subtitle: 'Purchase orders, vendor SLAs & stockroom receiving',
                icon: RiFileList3Line,
                href: route('procurement.index'),
            },
            {
                id: 'nav-licenses',
                group: 'Navigate',
                title: 'Software Licenses & SaaS',
                subtitle: 'Manage seat allocations & renewal schedules',
                icon: RiKey2Line,
                href: route('licenses.index'),
            },
            {
                id: 'nav-maintenance',
                group: 'Navigate',
                title: 'Maintenance & Repairs',
                subtitle: 'Active service tickets & hardware diagnostics',
                icon: RiToolsLine,
                href: route('maintenance.index'),
            },
            {
                id: 'nav-employees',
                group: 'Navigate',
                title: 'Employees & Custody Directory',
                subtitle: 'Workforce roster, offboarding & assigned equipment',
                icon: RiTeamLine,
                href: route('employees.index'),
            },
            {
                id: 'nav-roles',
                group: 'Navigate',
                title: 'Role Hardware Baselines',
                subtitle: 'Minimum CPU, RAM & GPU specifications by job role',
                icon: RiShieldUserLine,
                href: route('role-profiles.index'),
            },
            {
                id: 'nav-mismatches',
                group: 'Navigate',
                title: 'Hardware Mismatch Audit',
                subtitle: 'Identify under-provisioned & over-provisioned setups',
                icon: RiAlertLine,
                href: route('mismatches.index'),
            },
            {
                id: 'nav-audit',
                group: 'Navigate',
                title: 'Enterprise Audit Log Trail',
                subtitle: 'Immutable governance & change history ledger',
                icon: RiHistoryLine,
                href: route('audit-logs.index'),
            },
        ];

        if (isAdminOrManager) {
            items.unshift(
                {
                    id: 'action-register',
                    group: 'Quick Actions',
                    title: 'Register New Hardware Asset',
                    subtitle: 'Add a laptop, desktop, monitor, mobile, or peripheral',
                    icon: RiAddLine,
                    href: route('devices.create'),
                },
                {
                    id: 'action-match',
                    group: 'Quick Actions',
                    title: 'Run AI Match Pipeline',
                    subtitle: 'Extract specs & rank optimal inventory candidates',
                    icon: RiSparkling2Line,
                    href: route('match.index'),
                }
            );
        }

        if (isAdmin) {
            items.push({
                id: 'nav-users',
                group: 'Administration',
                title: 'Users & RBAC Access Management',
                subtitle: 'Manage staff roles, status & enterprise permission matrix',
                icon: RiShieldKeyholeLine,
                href: route('users.index'),
            });
        }

        items.push({
            id: 'action-ai',
            group: 'Quick Actions',
            title: 'Open Fleet Assistant',
            subtitle: 'Ask about IT assets, custody, stockrooms, licenses & contracts (⌘K)',
            icon: RiSparklingLine,
            action: () => {
                onClose();
                onOpenAssistant();
            },
        });

        return items;
    }, [isAdminOrManager, isAdmin, onClose, onOpenAssistant]);

    useEffect(() => {
        if (!isOpen) {
            setQuery('');
            setActiveIndex(0);
            return;
        }
        const timer = setTimeout(() => {
            inputRef.current?.focus();
        }, 25);
        return () => clearTimeout(timer);
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) {
            return;
        }
        const trimmed = query.trim();
        if (trimmed.length === 0) {
            setResults({
                devices: [],
                employees: [],
                licenses: [],
                vendors: [],
                purchase_orders: [],
            });
            setLoading(false);
            setActiveIndex(0);
            return;
        }

        let cancelled = false;
        setLoading(true);
        const timer = setTimeout(async () => {
            try {
                const res = await axios.get(route('search.quick'), {
                    params: { q: trimmed },
                });
                if (!cancelled && res.data?.results) {
                    setResults(res.data.results);
                    setActiveIndex(0);
                }
            } catch (e) {
                if (!cancelled) {
                    setResults({
                        devices: [],
                        employees: [],
                        licenses: [],
                        vendors: [],
                        purchase_orders: [],
                    });
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }, 160);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [query, isOpen]);

    const flatItems = useMemo(() => {
        const trimmed = query.trim().toLowerCase();

        if (!trimmed) {
            return quickNavItems;
        }

        const matchedNav = quickNavItems.filter(
            (item) =>
                item.title.toLowerCase().includes(trimmed) ||
                item.subtitle.toLowerCase().includes(trimmed)
        );

        return [
            ...results.devices.map((item) => ({
                id: `dev-${item.id}`,
                group: 'Hardware Assets',
                title: item.title,
                subtitle: item.subtitle,
                status: item.status,
                icon: RiComputerLine,
                href: item.href,
            })),
            ...results.employees.map((item) => ({
                id: `emp-${item.id}`,
                group: 'Employees',
                title: item.title,
                subtitle: item.subtitle,
                icon: RiTeamLine,
                href: item.href,
            })),
            ...results.purchase_orders.map((item) => ({
                id: `po-${item.id}`,
                group: 'Purchase Orders',
                title: item.title,
                subtitle: item.subtitle,
                status: item.status,
                icon: RiFileList3Line,
                href: item.href,
            })),
            ...results.vendors.map((item) => ({
                id: `vnd-${item.id}`,
                group: 'Vendors',
                title: item.title,
                subtitle: item.subtitle,
                status: item.status,
                icon: RiBuilding2Line,
                href: item.href,
            })),
            ...results.licenses.map((item) => ({
                id: `lic-${item.id}`,
                group: 'Software Licenses',
                title: item.title,
                subtitle: item.subtitle,
                status: item.status,
                icon: RiKey2Line,
                href: item.href,
            })),
            ...matchedNav,
        ];
    }, [query, results, quickNavItems]);

    const executeItem = (item) => {
        if (!item) {
            return;
        }
        if (typeof item.action === 'function') {
            item.action();
            return;
        }
        onClose();
        if (item.href) {
            router.visit(item.href);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
            return;
        }
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) => (flatItems.length > 0 ? (prev + 1) % flatItems.length : 0));
            return;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) =>
                flatItems.length > 0 ? (prev - 1 + flatItems.length) % flatItems.length : 0
            );
            return;
        }
        if (e.key === 'Enter' && flatItems[activeIndex]) {
            e.preventDefault();
            executeItem(flatItems[activeIndex]);
        }
    };

    if (!isOpen) {
        return null;
    }

    const grouped = [];
    const seen = new Map();
    flatItems.forEach((item, flatIdx) => {
        if (!seen.has(item.group)) {
            const bucket = { name: item.group, items: [] };
            seen.set(item.group, bucket);
            grouped.push(bucket);
        }
        seen.get(item.group).items.push({ ...item, flatIdx });
    });

    return (
        <div
            className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-zinc-950/60 backdrop-blur-[2px]"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="Global Enterprise Search"
        >
            <div
                className="w-full max-w-2xl bg-white dark:bg-zinc-900 rounded-sm border border-zinc-300 dark:border-zinc-700 shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={handleKeyDown}
            >
                {/* Search Input Header */}
                <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                    {loading ? (
                        <RiLoader4Line className="w-4 h-4 text-[#026eff] animate-spin shrink-0" />
                    ) : (
                        <RiSearchLine className="w-4 h-4 text-zinc-400 shrink-0" />
                    )}
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search asset tags, serials, employees, POs, vendors, licenses, or pages..."
                        className="flex-1 bg-transparent border-0 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-0"
                    />
                    {query && (
                        <button
                            type="button"
                            onClick={() => setQuery('')}
                            className="p-1 rounded-sm text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                            aria-label="Clear search"
                        >
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    )}
                    <kbd className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded-sm bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-500">
                        ESC
                    </kbd>
                </div>

                {/* Results Body */}
                <div className="max-h-[60vh] overflow-y-auto custom-scrollbar p-2 space-y-3">
                    {grouped.length === 0 ? (
                        <div className="py-12 text-center">
                            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                {loading ? 'Searching ITAM records...' : `No matching records found for "${query}"`}
                            </p>
                            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">
                                Try searching by asset tag (e.g. LAP-001), employee name, vendor, or PO number.
                            </p>
                        </div>
                    ) : (
                        grouped.map((group) => (
                            <div key={group.name}>
                                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                                    {group.name}
                                </div>
                                <div className="space-y-0.5">
                                    {group.items.map((item) => {
                                        const IconComponent = item.icon;
                                        const isActive = item.flatIdx === activeIndex;

                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onMouseEnter={() => setActiveIndex(item.flatIdx)}
                                                onClick={() => executeItem(item)}
                                                className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-sm text-left transition cursor-pointer ${
                                                    isActive
                                                        ? 'bg-[#026eff]/10 dark:bg-[#026eff]/20 text-[#026eff] dark:text-sky-300'
                                                        : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <IconComponent
                                                        className={`w-4 h-4 shrink-0 ${
                                                            isActive
                                                                ? 'text-[#026eff] dark:text-sky-400'
                                                                : 'text-zinc-400 dark:text-zinc-500'
                                                        }`}
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="text-xs font-medium truncate">
                                                            {item.title}
                                                        </div>
                                                        {item.subtitle && (
                                                            <div className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                                                                {item.subtitle}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    {item.status && (
                                                        <span
                                                            className={`px-1.5 py-0.5 rounded-sm border text-[10px] font-medium capitalize ${
                                                                STATUS_BADGES[item.status] ||
                                                                'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border-zinc-200 dark:border-zinc-700'
                                                            }`}
                                                        >
                                                            {item.status.replace('_', ' ')}
                                                        </span>
                                                    )}
                                                    <RiArrowRightLine
                                                        className={`w-3.5 h-3.5 transition ${
                                                            isActive ? 'opacity-100 text-[#026eff]' : 'opacity-0'
                                                        }`}
                                                    />
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Footer Shortcut Hints */}
                <div className="px-4 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
                    <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                            <kbd className="px-1 py-0.5 rounded-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-mono text-[10px]">
                                ↑↓
                            </kbd>
                            Navigate
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <kbd className="px-1 py-0.5 rounded-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 font-mono text-[10px]">
                                <RiCornerDownLeftLine className="w-2.5 h-2.5 inline" />
                            </kbd>
                            Open
                        </span>
                    </div>
                    <span>ITFleet Enterprise Quick Search</span>
                </div>
            </div>
        </div>
    );
}
