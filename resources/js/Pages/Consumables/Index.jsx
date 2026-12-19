import CustomSelect from '@/Components/CustomSelect';
import Modal from '@/Components/Modal';
import Pagination from '@/Components/Pagination';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDisplayDate, formatPhp } from '@/lib/formatters';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiAddLine,
    RiAlertLine,
    RiCloseLine,
    RiDeleteBinLine,
    RiEditLine,
    RiHistoryLine,
    RiMapPinLine,
    RiSearchLine,
    RiStackLine,
    RiSubtractLine,
    RiUser3Line,
} from 'react-icons/ri';

const CATEGORY_LABELS = {
    charger: 'Chargers & Power',
    mouse: 'Mice',
    keyboard: 'Keyboards',
    cable: 'Cables & Video',
    dongle: 'Dongles & Hubs',
    audio: 'Headsets & Audio',
    bag: 'Sleeves & Bags',
    other: 'Other Accessories',
};

const TX_BADGES = {
    issue: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
    restock: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
    return: 'bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 border-[#026eff]/20',
};

export default function ConsumablesIndex({
    consumables,
    recent_transactions = [],
    stockrooms = [],
    employees = [],
    categories = [],
    stats = {},
    filters = {},
}) {
    const { auth } = usePage().props;
    const role = auth?.user?.role;
    const isAdminOrManager = ['admin', 'manager'].includes(role);
    const canAdjust = ['admin', 'manager', 'technician'].includes(role);
    const canViewFinancials = !stats.financials_restricted;

    const [activeView, setActiveView] = useState('catalog');
    const [search, setSearch] = useState(filters.search || '');
    const [category, setCategory] = useState(filters.category || '');
    const [stockroomId, setStockroomId] = useState(filters.stockroom_id || '');
    const [lowStock, setLowStock] = useState(Boolean(filters.low_stock));

    const [showItemModal, setShowItemModal] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [adjustTarget, setAdjustTarget] = useState(null);

    const itemForm = useForm({
        sku: '',
        name: '',
        category: 'charger',
        brand: '',
        stockroom_id: stockrooms[0] ? String(stockrooms[0].id) : '',
        location: stockrooms[0]?.location || stockrooms[0]?.name || '',
        qty_on_hand: 10,
        min_threshold: 3,
        unit_cost: '',
        notes: '',
    });

    const adjustForm = useForm({
        type: 'issue',
        quantity: 1,
        employee_id: '',
        notes: '',
    });

    const rows = consumables?.data || [];

    const applyFilters = (overrides = {}) => {
        router.get(
            route('consumables.index'),
            {
                search,
                category,
                stockroom_id: stockroomId,
                low_stock: lowStock ? 1 : '',
                ...overrides,
            },
            { preserveState: true, replace: true }
        );
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        applyFilters();
    };

    const openCreateModal = () => {
        setEditingItem(null);
        itemForm.clearErrors();
        const defaultSr = stockrooms[0] || null;
        itemForm.setData({
            sku: '',
            name: '',
            category: 'charger',
            brand: '',
            stockroom_id: defaultSr ? String(defaultSr.id) : '',
            location: defaultSr?.location || defaultSr?.name || '',
            qty_on_hand: 10,
            min_threshold: 3,
            unit_cost: '',
            notes: '',
        });
        setShowItemModal(true);
    };

    const openEditModal = (item) => {
        setEditingItem(item);
        itemForm.clearErrors();
        itemForm.setData({
            sku: item.sku || '',
            name: item.name || '',
            category: item.category || 'other',
            brand: item.brand || '',
            stockroom_id: item.stockroom_id ? String(item.stockroom_id) : '',
            location: item.location || '',
            qty_on_hand: item.qty_on_hand ?? 0,
            min_threshold: item.min_threshold ?? 5,
            unit_cost: item.unit_cost ?? '',
            notes: item.notes || '',
        });
        setShowItemModal(true);
    };

    const handleItemStockroomChange = (val) => {
        const sr = stockrooms.find((s) => String(s.id) === String(val));
        itemForm.setData((prev) => ({
            ...prev,
            stockroom_id: val,
            location: sr ? sr.location || sr.name : prev.location,
        }));
    };

    const submitItemForm = (e) => {
        e.preventDefault();
        if (editingItem) {
            itemForm.put(route('consumables.update', editingItem.id), {
                preserveScroll: true,
                onSuccess: () => setShowItemModal(false),
            });
            return;
        }
        itemForm.post(route('consumables.store'), {
            preserveScroll: true,
            onSuccess: () => setShowItemModal(false),
        });
    };

    const handleDeleteItem = (item) => {
        if (!confirm(`Remove consumable ${item.sku} (${item.name}) and its transaction history?`)) {
            return;
        }
        router.delete(route('consumables.destroy', item.id), { preserveScroll: true });
    };

    const handleQuickRestockOne = (item) => {
        router.post(
            route('consumables.adjust', item.id),
            {
                type: 'restock',
                quantity: 1,
                notes: 'Quick +1 stockroom replenishment',
            },
            { preserveScroll: true }
        );
    };

    const openAdjustModal = (item, defaultType = 'issue') => {
        adjustForm.clearErrors();
        adjustForm.setData({
            type: defaultType,
            quantity: 1,
            employee_id: '',
            notes: '',
        });
        setAdjustTarget(item);
    };

    const submitAdjust = (e) => {
        e.preventDefault();
        if (!adjustTarget) {
            return;
        }
        adjustForm.post(route('consumables.adjust', adjustTarget.id), {
            preserveScroll: true,
            onSuccess: () => setAdjustTarget(null),
        });
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                            Consumables &amp; Accessories
                        </h1>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Quantity-tracked chargers, cables, dongles, and peripherals with reorder thresholds and employee issue logs.
                        </p>
                    </div>
                    {isAdminOrManager && (
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-white text-xs font-medium transition cursor-pointer self-start sm:self-auto"
                        >
                            <RiAddLine className="w-4 h-4" />
                            <span>Add Consumable</span>
                        </button>
                    )}
                </div>
            }
        >
            <Head title="Consumables & Accessories" />

            <div className="space-y-5">
                {/* 5-Card KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Tracked SKUs
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums">
                            {stats.total_skus ?? 0}
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-400">Accessory &amp; supply lines</div>
                    </div>

                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Units On Hand
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums">
                            {stats.total_units ?? 0}
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-400">Total stockroom quantity</div>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            const next = !lowStock;
                            setLowStock(next);
                            setActiveView('catalog');
                            applyFilters({ low_stock: next ? 1 : '' });
                        }}
                        className={`text-left rounded-sm border p-4 transition cursor-pointer ${
                            lowStock
                                ? 'bg-amber-500/10 border-amber-500/40'
                                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-amber-400'
                        }`}
                    >
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-amber-700 dark:text-amber-400">
                                Low Stock Alerts
                            </span>
                            {(stats.low_stock_count ?? 0) > 0 && (
                                <RiAlertLine className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            )}
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                            {stats.low_stock_count ?? 0}
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {stats.out_of_stock_count ?? 0} out of stock &middot; Click to filter
                        </div>
                    </button>

                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Issued (30d)
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold text-[#026eff] dark:text-sky-400 tabular-nums">
                            {stats.issued_30d ?? 0}
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-400">Distributed to employees</div>
                    </div>

                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4 col-span-2 lg:col-span-1">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Inventory Value
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums">
                            {canViewFinancials ? formatPhp(stats.total_value ?? 0) : 'Restricted'}
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-400">
                            {canViewFinancials ? 'On-hand unit valuation' : 'Financials hidden for role'}
                        </div>
                    </div>
                </div>

                {/* Main Workspace Card */}
                <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                    <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                        <div className="inline-flex rounded-sm border border-zinc-200 dark:border-zinc-700 overflow-hidden bg-zinc-50 dark:bg-zinc-950 p-0.5 self-start">
                            <button
                                type="button"
                                onClick={() => setActiveView('catalog')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition cursor-pointer ${
                                    activeView === 'catalog'
                                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-2xs'
                                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                                }`}
                            >
                                <RiStackLine className="w-3.5 h-3.5" />
                                <span>Stock Catalog</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveView('transactions')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition cursor-pointer ${
                                    activeView === 'transactions'
                                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-2xs'
                                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                                }`}
                            >
                                <RiHistoryLine className="w-3.5 h-3.5" />
                                <span>Recent Transactions ({recent_transactions.length})</span>
                            </button>
                        </div>

                        {activeView === 'catalog' && (
                            <div className="flex flex-wrap items-center gap-2">
                                <form onSubmit={handleSearchSubmit} className="relative">
                                    <RiSearchLine className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <label htmlFor="consumables-search" className="sr-only">
                                        Search consumables
                                    </label>
                                    <input
                                        id="consumables-search"
                                        name="search"
                                        type="text"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        placeholder="Search SKU, item, brand..."
                                        className="pl-8 pr-3 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:border-[#026eff] focus:ring-0 w-48"
                                    />
                                </form>

                                <label htmlFor="consumables-category-filter" className="sr-only">
                                    Filter by category
                                </label>
                                <select
                                    id="consumables-category-filter"
                                    name="category"
                                    value={category}
                                    onChange={(e) => {
                                        setCategory(e.target.value);
                                        applyFilters({ category: e.target.value });
                                    }}
                                    className="px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-200 focus:border-[#026eff] focus:ring-0"
                                >
                                    <option value="">All Categories</option>
                                    {categories.map((cat) => (
                                        <option key={cat} value={cat}>
                                            {CATEGORY_LABELS[cat] || cat}
                                        </option>
                                    ))}
                                </select>

                                <label htmlFor="consumables-stockroom-filter" className="sr-only">
                                    Filter by stockroom
                                </label>
                                <select
                                    id="consumables-stockroom-filter"
                                    name="stockroom_id"
                                    value={stockroomId}
                                    onChange={(e) => {
                                        setStockroomId(e.target.value);
                                        applyFilters({ stockroom_id: e.target.value });
                                    }}
                                    className="px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-200 focus:border-[#026eff] focus:ring-0"
                                >
                                    <option value="">All Stockrooms</option>
                                    {stockrooms.map((sr) => (
                                        <option key={sr.id} value={String(sr.id)}>
                                            {sr.code} &mdash; {sr.name}
                                        </option>
                                    ))}
                                </select>

                                <button
                                    type="button"
                                    onClick={() => {
                                        const next = !lowStock;
                                        setLowStock(next);
                                        applyFilters({ low_stock: next ? 1 : '' });
                                    }}
                                    className={`px-2.5 py-1.5 rounded-sm border text-xs font-medium transition cursor-pointer ${
                                        lowStock
                                            ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                                    }`}
                                >
                                    Low Stock Only
                                </button>
                            </div>
                        )}
                    </div>

                    {activeView === 'catalog' ? (
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                        <tr>
                                            <th className="py-2.5 px-4">SKU &amp; Item</th>
                                            <th className="py-2.5 px-4">Category</th>
                                            <th className="py-2.5 px-4">Stockroom / Location</th>
                                            <th className="py-2.5 px-4">Stock Level</th>
                                            {canViewFinancials && <th className="py-2.5 px-4">Unit Cost</th>}
                                            <th className="py-2.5 px-4 text-right">Quick Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                        {rows.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={canViewFinancials ? 6 : 5}
                                                    className="py-12 text-center text-zinc-400 dark:text-zinc-500"
                                                >
                                                    No consumable SKUs found. Add chargers, cables, mice, or dongles to begin quantity tracking.
                                                </td>
                                            </tr>
                                        ) : (
                                            rows.map((item) => {
                                                const isOut = item.qty_on_hand === 0;
                                                const isLow = item.qty_on_hand <= item.min_threshold;

                                                return (
                                                    <tr
                                                        key={item.id}
                                                        className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                                                    >
                                                        <td className="py-3 px-4">
                                                            <div className="font-mono text-[11px] font-semibold text-[#026eff] dark:text-sky-400">
                                                                {item.sku}
                                                            </div>
                                                            <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                                                                {item.name}
                                                            </div>
                                                            {item.brand && (
                                                                <div className="text-[11px] text-zinc-400 dark:text-zinc-500">
                                                                    {item.brand}
                                                                </div>
                                                            )}
                                                        </td>

                                                        <td className="py-3 px-4">
                                                            <span className="px-2 py-0.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                                                                {CATEGORY_LABELS[item.category] || item.category}
                                                            </span>
                                                        </td>

                                                        <td className="py-3 px-4">
                                                            <div className="font-medium text-zinc-800 dark:text-zinc-200">
                                                                {item.stockroom ? `${item.stockroom.code} · ${item.stockroom.name}` : 'General Supply'}
                                                            </div>
                                                            {item.location && (
                                                                <div className="flex items-center gap-1 text-[11px] text-zinc-400 mt-0.5">
                                                                    <RiMapPinLine className="w-3 h-3 shrink-0" />
                                                                    <span>{item.location}</span>
                                                                </div>
                                                            )}
                                                        </td>

                                                        <td className="py-3 px-4 tabular-nums">
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                                                                    {item.qty_on_hand}
                                                                </span>
                                                                <span className="text-[11px] text-zinc-400">
                                                                    / min {item.min_threshold}
                                                                </span>
                                                                {isOut ? (
                                                                    <span className="px-1.5 py-0.5 rounded-sm border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400 text-[10px] font-medium">
                                                                        Out of Stock
                                                                    </span>
                                                                ) : isLow ? (
                                                                    <span className="px-1.5 py-0.5 rounded-sm border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10px] font-medium">
                                                                        Low Stock
                                                                    </span>
                                                                ) : (
                                                                    <span className="px-1.5 py-0.5 rounded-sm border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[10px] font-medium">
                                                                        Healthy
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>

                                                        {canViewFinancials && (
                                                            <td className="py-3 px-4 tabular-nums text-zinc-700 dark:text-zinc-300">
                                                                {item.unit_cost !== null && item.unit_cost !== undefined
                                                                    ? formatPhp(item.unit_cost)
                                                                    : '—'}
                                                            </td>
                                                        )}

                                                        <td className="py-3 px-4 text-right">
                                                            <div className="inline-flex items-center gap-1.5">
                                                                {canAdjust && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleQuickRestockOne(item)}
                                                                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-sm border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold transition cursor-pointer tabular-nums"
                                                                            title="Quick +1 restock"
                                                                        >
                                                                            <RiAddLine className="w-3 h-3" />
                                                                            <span>1</span>
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            disabled={item.qty_on_hand === 0}
                                                                            onClick={() => openAdjustModal(item, 'issue')}
                                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#026eff]/30 bg-[#026eff]/10 hover:bg-[#026eff]/20 text-[#026eff] dark:text-sky-400 text-[11px] font-medium transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                                            title="Issue to employee (-1 or bulk)"
                                                                        >
                                                                            <RiSubtractLine className="w-3 h-3" />
                                                                            <span>1 Issue</span>
                                                                        </button>
                                                                    </>
                                                                )}
                                                                {isAdminOrManager && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => openEditModal(item)}
                                                                            aria-label={`Edit ${item.name}`}
                                                                            className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                                                                        >
                                                                            <RiEditLine className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleDeleteItem(item)}
                                                                            aria-label={`Delete ${item.name}`}
                                                                            className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                                                                        >
                                                                            <RiDeleteBinLine className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            {consumables?.links && (
                                <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800">
                                    <Pagination links={consumables.links} />
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                    <tr>
                                        <th className="py-2.5 px-4">Date</th>
                                        <th className="py-2.5 px-4">Consumable</th>
                                        <th className="py-2.5 px-4">Action</th>
                                        <th className="py-2.5 px-4">Recipient / Employee</th>
                                        <th className="py-2.5 px-4">Qty Delta &amp; Balance</th>
                                        <th className="py-2.5 px-4">Logged By</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                    {recent_transactions.length === 0 ? (
                                        <tr>
                                            <td colSpan="6" className="py-12 text-center text-zinc-400">
                                                No consumable stock transactions recorded yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        recent_transactions.map((tx) => (
                                            <tr key={tx.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30">
                                                <td className="py-3 px-4 tabular-nums text-zinc-500 dark:text-zinc-400">
                                                    {formatDisplayDate(tx.created_at)}
                                                </td>
                                                <td className="py-3 px-4">
                                                    <div className="font-mono text-[11px] font-semibold text-[#026eff] dark:text-sky-400">
                                                        {tx.consumable?.sku || '—'}
                                                    </div>
                                                    <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                                        {tx.consumable?.name || 'Removed SKU'}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-4">
                                                    <span
                                                        className={`px-2 py-0.5 rounded-sm border text-[10px] font-medium uppercase ${
                                                            TX_BADGES[tx.type] || TX_BADGES.restock
                                                        }`}
                                                    >
                                                        {tx.type}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4">
                                                    {tx.employee ? (
                                                        <div className="flex items-center gap-1.5">
                                                            <RiUser3Line className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                                            <div>
                                                                <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                                                    {tx.employee.name}
                                                                </div>
                                                                <div className="text-[11px] text-zinc-400">
                                                                    {tx.employee.department}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="text-zinc-400">—</span>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4 tabular-nums">
                                                    <span
                                                        className={`font-semibold ${
                                                            tx.quantity_delta > 0
                                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                                : 'text-amber-700 dark:text-amber-400'
                                                        }`}
                                                    >
                                                        {tx.quantity_delta > 0 ? `+${tx.quantity_delta}` : tx.quantity_delta}
                                                    </span>
                                                    <span className="text-[11px] text-zinc-400 ml-2">
                                                        (after: {tx.qty_after})
                                                    </span>
                                                    {tx.notes && (
                                                        <div className="text-[11px] text-zinc-400 mt-0.5">{tx.notes}</div>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4 text-zinc-600 dark:text-zinc-300">
                                                    {tx.performed_by?.name || 'System'}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Add / Edit Consumable Modal */}
            <Modal show={showItemModal} onClose={() => setShowItemModal(false)} maxWidth="lg">
                <form onSubmit={submitItemForm} className="p-6 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {editingItem ? `Edit Consumable — ${editingItem.sku}` : 'Add Consumable / Accessory SKU'}
                        </h3>
                        <button
                            type="button"
                            onClick={() => setShowItemModal(false)}
                            aria-label="Close consumable modal"
                            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                        >
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2">
                            <label htmlFor="consumable-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Item Name *
                            </label>
                            <input
                                id="consumable-name"
                                name="name"
                                type="text"
                                required
                                placeholder="e.g. USB-C Charger 65W"
                                value={itemForm.data.name}
                                onChange={(e) => itemForm.setData('name', e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                            {itemForm.errors.name && <p className="text-[11px] text-rose-600 mt-1">{itemForm.errors.name}</p>}
                        </div>

                        <div>
                            <label htmlFor="consumable-sku" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                SKU {editingItem ? '*' : '(Auto-generated if blank)'}
                            </label>
                            <input
                                id="consumable-sku"
                                name="sku"
                                type="text"
                                required={Boolean(editingItem)}
                                placeholder="e.g. CON-USBC-65W"
                                value={itemForm.data.sku}
                                onChange={(e) => itemForm.setData('sku', e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5 font-mono"
                            />
                            {itemForm.errors.sku && <p className="text-[11px] text-rose-600 mt-1">{itemForm.errors.sku}</p>}
                        </div>

                        <div>
                            <label htmlFor="consumable-category" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Category *
                            </label>
                            <select
                                id="consumable-category"
                                name="category"
                                value={itemForm.data.category}
                                onChange={(e) => itemForm.setData('category', e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            >
                                {categories.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {CATEGORY_LABELS[cat] || cat}
                                    </option>
                                ))}
                            </select>
                            {itemForm.errors.category && <p className="text-[11px] text-rose-600 mt-1">{itemForm.errors.category}</p>}
                        </div>

                        <div>
                            <label htmlFor="consumable-brand" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Brand / Manufacturer
                            </label>
                            <input
                                id="consumable-brand"
                                name="brand"
                                type="text"
                                placeholder="e.g. Anker, Dell, Logitech"
                                value={itemForm.data.brand}
                                onChange={(e) => itemForm.setData('brand', e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                        </div>

                        <div>
                            <label htmlFor="consumable-unit-cost" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Unit Cost (₱)
                            </label>
                            <input
                                id="consumable-unit-cost"
                                name="unit_cost"
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="0.00"
                                value={itemForm.data.unit_cost}
                                onChange={(e) => itemForm.setData('unit_cost', e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5 tabular-nums"
                            />
                        </div>

                        <div>
                            <label htmlFor="consumable-stockroom" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Stockroom
                            </label>
                            <select
                                id="consumable-stockroom"
                                name="stockroom_id"
                                value={itemForm.data.stockroom_id}
                                onChange={(e) => handleItemStockroomChange(e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            >
                                <option value="">None / General Storage</option>
                                {stockrooms.map((sr) => (
                                    <option key={sr.id} value={String(sr.id)}>
                                        {sr.code} &mdash; {sr.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="consumable-location" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Bin / Shelf Location
                            </label>
                            <input
                                id="consumable-location"
                                name="location"
                                type="text"
                                placeholder="e.g. Manila HQ - Shelf B2"
                                value={itemForm.data.location}
                                onChange={(e) => itemForm.setData('location', e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                        </div>

                        {!editingItem && (
                            <div>
                                <label htmlFor="consumable-qty" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                    Initial Qty On Hand *
                                </label>
                                <input
                                    id="consumable-qty"
                                    name="qty_on_hand"
                                    type="number"
                                    min="0"
                                    required
                                    value={itemForm.data.qty_on_hand}
                                    onChange={(e) => itemForm.setData('qty_on_hand', Number(e.target.value))}
                                    className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5 tabular-nums"
                                />
                                {itemForm.errors.qty_on_hand && <p className="text-[11px] text-rose-600 mt-1">{itemForm.errors.qty_on_hand}</p>}
                            </div>
                        )}

                        <div>
                            <label htmlFor="consumable-threshold" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Min Reorder Threshold *
                            </label>
                            <input
                                id="consumable-threshold"
                                name="min_threshold"
                                type="number"
                                min="0"
                                required
                                value={itemForm.data.min_threshold}
                                onChange={(e) => itemForm.setData('min_threshold', Number(e.target.value))}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5 tabular-nums"
                            />
                            {itemForm.errors.min_threshold && <p className="text-[11px] text-rose-600 mt-1">{itemForm.errors.min_threshold}</p>}
                        </div>

                        <div className="sm:col-span-2">
                            <label htmlFor="consumable-notes" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Notes
                            </label>
                            <textarea
                                id="consumable-notes"
                                name="notes"
                                rows={2}
                                value={itemForm.data.notes}
                                onChange={(e) => itemForm.setData('notes', e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                        <button
                            type="button"
                            onClick={() => setShowItemModal(false)}
                            className="px-3.5 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={itemForm.processing}
                            className="px-4 py-2 rounded-md border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                            {itemForm.processing ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Consumable'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Issue / Restock / Return Stock Modal */}
            <Modal show={Boolean(adjustTarget)} onClose={() => setAdjustTarget(null)} maxWidth="md">
                {adjustTarget && (
                    <form onSubmit={submitAdjust} className="p-6 space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                            <div>
                                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                    Adjust Stock &mdash; {adjustTarget.name}
                                </h3>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                    {adjustTarget.sku} &middot; Current Qty On Hand: {adjustTarget.qty_on_hand}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAdjustTarget(null)}
                                aria-label="Close stock adjustment modal"
                                className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                            >
                                <RiCloseLine className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label htmlFor="adjust-type" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                    Transaction Type *
                                </label>
                                <select
                                    id="adjust-type"
                                    name="type"
                                    value={adjustForm.data.type}
                                    onChange={(e) => adjustForm.setData('type', e.target.value)}
                                    className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                                >
                                    <option value="issue">Issue to Employee (-)</option>
                                    <option value="restock">Restock / Receive (+)</option>
                                    <option value="return">Return from Employee (+)</option>
                                </select>
                            </div>

                            <div>
                                <label htmlFor="adjust-qty" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                    Quantity *
                                </label>
                                <input
                                    id="adjust-qty"
                                    name="quantity"
                                    type="number"
                                    min="1"
                                    max={adjustForm.data.type === 'issue' ? Math.max(1, adjustTarget.qty_on_hand) : 10000}
                                    required
                                    value={adjustForm.data.quantity}
                                    onChange={(e) => adjustForm.setData('quantity', Number(e.target.value))}
                                    className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5 tabular-nums"
                                />
                                {adjustForm.errors.quantity && (
                                    <p className="text-[11px] text-rose-600 mt-1">{adjustForm.errors.quantity}</p>
                                )}
                            </div>
                        </div>

                        {(adjustForm.data.type === 'issue' || adjustForm.data.type === 'return') && (
                            <div>
                                <label htmlFor="adjust-employee" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                    Employee {adjustForm.data.type === 'issue' ? '*' : '(Optional)'}
                                </label>
                                <CustomSelect
                                    value={adjustForm.data.employee_id}
                                    onChange={(val) => adjustForm.setData('employee_id', val)}
                                    placeholder="Select employee..."
                                    options={employees.map((emp) => ({
                                        value: String(emp.id),
                                        label: `${emp.name} (${emp.department})`,
                                    }))}
                                />
                                {adjustForm.errors.employee_id && (
                                    <p className="text-[11px] text-rose-600 mt-1">{adjustForm.errors.employee_id}</p>
                                )}
                            </div>
                        )}

                        <div>
                            <label htmlFor="adjust-notes" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Notes
                            </label>
                            <input
                                id="adjust-notes"
                                name="notes"
                                type="text"
                                placeholder="e.g. Onboarding accessory kit / replacement charger"
                                value={adjustForm.data.notes}
                                onChange={(e) => adjustForm.setData('notes', e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                            <button
                                type="button"
                                onClick={() => setAdjustTarget(null)}
                                className="px-3.5 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={
                                    adjustForm.processing ||
                                    (adjustForm.data.type === 'issue' && !adjustForm.data.employee_id)
                                }
                                className="px-4 py-2 rounded-md border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                            >
                                {adjustForm.processing
                                    ? 'Updating...'
                                    : adjustForm.data.type === 'issue'
                                    ? 'Confirm Issue'
                                    : 'Confirm Adjustment'}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>
        </AuthenticatedLayout>
    );
}
