import Pagination from '@/Components/Pagination';
import CreatePurchaseOrderModal from '@/Components/Procurement/CreatePurchaseOrderModal';
import ReceiveOrderModal from '@/Components/Procurement/ReceiveOrderModal';
import VendorFormModal from '@/Components/Procurement/VendorFormModal';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDisplayDate, formatPhp } from '@/lib/formatters';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiAddLine,
    RiBuilding2Line,
    RiCheckLine,
    RiDeleteBinLine,
    RiEditLine,
    RiFileList3Line,
    RiInboxArchiveLine,
    RiSearchLine,
    RiTruckLine,
} from 'react-icons/ri';

const PO_STATUS_META = {
    draft: { dot: 'bg-zinc-400', text: 'text-zinc-600 dark:text-zinc-300' },
    submitted: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400' },
    approved: { dot: 'bg-indigo-500', text: 'text-indigo-700 dark:text-indigo-400' },
    ordered: { dot: 'bg-[#026eff] dark:bg-sky-400', text: 'text-[#026eff] dark:text-sky-400' },
    partially_received: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300' },
    received: { dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400' },
    cancelled: { dot: 'bg-rose-500', text: 'text-rose-700 dark:text-rose-400' },
};

const VENDOR_STATUS_META = {
    preferred: { dot: 'bg-[#026eff] dark:bg-sky-400', text: 'text-[#026eff] dark:text-sky-400' },
    active: { dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400' },
    suspended: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400' },
    inactive: { dot: 'bg-zinc-400', text: 'text-zinc-500 dark:text-zinc-400' },
};

export default function ProcurementIndex({
    orders,
    vendors = [],
    vendor_options = [],
    stockroom_options = [],
    stats = {},
    filters = {},
}) {
    const { auth } = usePage().props;
    const isAdminOrManager = ['admin', 'manager'].includes(auth?.user?.role);
    const canViewFinancials = !stats.financials_restricted;

    const [activeTab, setActiveTab] = useState(filters.tab || 'orders');
    const [search, setSearch] = useState(filters.search || '');
    const [statusFilter, setStatusFilter] = useState(filters.status || '');
    const [expandedOrderId, setExpandedOrderId] = useState(null);

    const [showOrderModal, setShowOrderModal] = useState(false);
    const [receiveTarget, setReceiveTarget] = useState(null);
    const [showVendorModal, setShowVendorModal] = useState(false);
    const [editingVendor, setEditingVendor] = useState(null);

    const orderForm = useForm({
        vendor_id: vendor_options[0] ? String(vendor_options[0].id) : '',
        title: '',
        department: 'Engineering',
        cost_center: '',
        status: 'submitted',
        expected_delivery_date: '',
        notes: '',
        items: [
            {
                item_type: 'hardware',
                device_type: 'laptop',
                brand: 'Apple',
                model: '',
                description: '',
                quantity: 1,
                unit_cost: 75000,
                warranty_months: 36,
            },
        ],
    });

    const receiveForm = useForm({
        stockroom_id: stockroom_options[0] ? String(stockroom_options[0].id) : '',
        location: stockroom_options[0]?.location || stockroom_options[0]?.name || 'Central Receiving Stockroom',
        quantities: {},
        serials: {},
        barcodes: {},
    });

    const vendorForm = useForm({
        name: '',
        code: '',
        category: 'hardware',
        contact_name: '',
        contact_email: '',
        contact_phone: '',
        website: '',
        account_number: '',
        contract_sla: '',
        payment_terms: 'Net 30',
        status: 'active',
        notes: '',
    });

    const applyFilters = (overrides = {}) => {
        router.get(
            route('procurement.index'),
            {
                tab: overrides.tab !== undefined ? overrides.tab : activeTab,
                search: overrides.search !== undefined ? overrides.search : search,
                status: overrides.status !== undefined ? overrides.status : statusFilter,
            },
            { preserveState: true, preserveScroll: true, replace: true }
        );
    };

    const addOrderLineItem = () => {
        orderForm.setData('items', [
            ...orderForm.data.items,
            {
                item_type: 'hardware',
                device_type: 'monitor',
                brand: 'Dell',
                model: '',
                description: '',
                quantity: 1,
                unit_cost: 25000,
                warranty_months: 36,
            },
        ]);
    };

    const updateOrderLineItem = (idx, key, value) => {
        const updated = orderForm.data.items.map((item, i) =>
            i === idx ? { ...item, [key]: value } : item
        );
        orderForm.setData('items', updated);
    };

    const removeOrderLineItem = (idx) => {
        if (orderForm.data.items.length <= 1) {
            return;
        }
        orderForm.setData(
            'items',
            orderForm.data.items.filter((_, i) => i !== idx)
        );
    };

    const draftOrderTotal = orderForm.data.items.reduce(
        (sum, it) => sum + Number(it.quantity || 0) * Number(it.unit_cost || 0),
        0
    );

    const submitOrder = (e) => {
        e.preventDefault();
        orderForm.post(route('purchase-orders.store'), {
            preserveScroll: true,
            onSuccess: () => {
                setShowOrderModal(false);
                orderForm.reset('title', 'cost_center', 'expected_delivery_date', 'notes');
            },
        });
    };

    const transitionOrderStatus = (orderId, nextStatus) => {
        router.post(
            route('purchase-orders.status', orderId),
            { status: nextStatus },
            { preserveScroll: true }
        );
    };

    const openReceiveModal = (order) => {
        const initialQuantities = {};
        (order.items || []).forEach((item) => {
            const rem = Math.max(0, Number(item.quantity) - Number(item.received_quantity || 0));
            initialQuantities[String(item.id)] = rem;
        });
        const defaultStockroom = stockroom_options[0] || null;
        receiveForm.setData({
            stockroom_id: defaultStockroom ? String(defaultStockroom.id) : '',
            location: defaultStockroom?.location || defaultStockroom?.name || 'Central Receiving Stockroom',
            quantities: initialQuantities,
            serials: {},
            barcodes: {},
        });
        setReceiveTarget(order);
    };

    const submitReceive = (e) => {
        e.preventDefault();
        if (!receiveTarget) {
            return;
        }
        receiveForm.post(route('purchase-orders.receive', receiveTarget.id), {
            preserveScroll: true,
            onSuccess: () => {
                setReceiveTarget(null);
            },
        });
    };

    const openCreateVendor = () => {
        setEditingVendor(null);
        vendorForm.reset();
        vendorForm.setData({
            name: '',
            code: '',
            category: 'hardware',
            contact_name: '',
            contact_email: '',
            contact_phone: '',
            website: '',
            account_number: '',
            contract_sla: '',
            payment_terms: 'Net 30',
            status: 'active',
            notes: '',
        });
        setShowVendorModal(true);
    };

    const openEditVendor = (vendor) => {
        setEditingVendor(vendor);
        vendorForm.setData({
            name: vendor.name || '',
            code: vendor.code || '',
            category: vendor.category || 'hardware',
            contact_name: vendor.contact_name || '',
            contact_email: vendor.contact_email || '',
            contact_phone: vendor.contact_phone || '',
            website: vendor.website || '',
            account_number: vendor.account_number || '',
            contract_sla: vendor.contract_sla || '',
            payment_terms: vendor.payment_terms || '',
            status: vendor.status || 'active',
            notes: vendor.notes || '',
        });
        setShowVendorModal(true);
    };

    const submitVendor = (e) => {
        e.preventDefault();
        if (editingVendor) {
            vendorForm.put(route('vendors.update', editingVendor.id), {
                preserveScroll: true,
                onSuccess: () => setShowVendorModal(false),
            });
        } else {
            vendorForm.post(route('vendors.store'), {
                preserveScroll: true,
                onSuccess: () => setShowVendorModal(false),
            });
        }
    };

    const deleteVendor = (vendor) => {
        if (!window.confirm(`Delete vendor "${vendor.name}"?`)) {
            return;
        }
        router.delete(route('vendors.destroy', vendor.id), { preserveScroll: true });
    };

    const orderRows = orders?.data || [];

    return (
        <AuthenticatedLayout
            header={
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                            Procurement
                        </h1>
                        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Approved vendors, purchase order approvals, and stockroom receiving.
                        </p>
                    </div>
                    {isAdminOrManager && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={openCreateVendor}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                            >
                                <RiBuilding2Line className="w-3.5 h-3.5" />
                                <span>Add Vendor</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowOrderModal(true)}
                                disabled={vendor_options.length === 0}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-xs font-medium text-white transition cursor-pointer disabled:opacity-50"
                            >
                                <RiAddLine className="w-3.5 h-3.5" />
                                <span>New Purchase Order</span>
                            </button>
                        </div>
                    )}
                </div>
            }
        >
            <Head title="Procurement & Vendors - ITFleet" />

            <div className="space-y-5">
                {/* Unified Metric Strip */}
                <div className="bg-zinc-200 dark:bg-zinc-800 rounded-md border border-zinc-200 dark:border-zinc-800 grid grid-cols-2 lg:grid-cols-5 gap-px overflow-hidden">
                    <div className="p-4 bg-white dark:bg-zinc-900">
                        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Open Orders</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#026eff] dark:text-sky-400">
                            {stats.open_orders ?? 0}
                        </div>
                    </div>
                    <div className="p-4 bg-white dark:bg-zinc-900">
                        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Pending Approval</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-amber-600 dark:text-amber-400">
                            {stats.pending_approval ?? 0}
                        </div>
                    </div>
                    <div className="p-4 bg-white dark:bg-zinc-900">
                        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Received Orders</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                            {stats.received_orders ?? 0}
                        </div>
                    </div>
                    <div className="p-4 bg-white dark:bg-zinc-900">
                        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Active Vendors</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                            {stats.active_vendors ?? 0}
                        </div>
                    </div>
                    <div className="p-4 bg-white dark:bg-zinc-900 col-span-2 lg:col-span-1">
                        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Committed Spend</div>
                        <div className="mt-1.5 text-lg sm:text-xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50 truncate">
                            {canViewFinancials ? formatPhp(stats.total_po_spend) : 'Restricted'}
                        </div>
                    </div>
                </div>

                {/* Main Tabbed Surface */}
                <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                    <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-1 p-1 rounded-md bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-800 w-fit max-w-full overflow-x-auto">
                            <button
                                type="button"
                                onClick={() => {
                                    setActiveTab('orders');
                                    setStatusFilter('');
                                    applyFilters({ tab: 'orders', status: '' });
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                                    activeTab === 'orders'
                                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                                }`}
                            >
                                <RiFileList3Line className="w-3.5 h-3.5 shrink-0" />
                                <span>Purchase Orders</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setActiveTab('vendors');
                                    setStatusFilter('');
                                    applyFilters({ tab: 'vendors', status: '' });
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                                    activeTab === 'vendors'
                                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                                }`}
                            >
                                <RiBuilding2Line className="w-3.5 h-3.5 shrink-0" />
                                <span>Vendors ({vendors.length})</span>
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    applyFilters({ search });
                                }}
                                className="relative"
                            >
                                <RiSearchLine className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder={activeTab === 'orders' ? 'PO number, title, vendor...' : 'Vendor name, code, contact...'}
                                    className="pl-8 pr-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 focus:border-[#026eff] focus:ring-0 w-52"
                                />
                            </form>

                            {activeTab === 'orders' ? (
                                <select
                                    value={statusFilter}
                                    aria-label="Filter purchase orders by status"
                                    onChange={(e) => {
                                        setStatusFilter(e.target.value);
                                        applyFilters({ status: e.target.value });
                                    }}
                                    className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-200 focus:border-[#026eff] focus:ring-0"
                                >
                                    <option value="">All Statuses</option>
                                    <option value="draft">Draft</option>
                                    <option value="submitted">Submitted</option>
                                    <option value="approved">Approved</option>
                                    <option value="ordered">Ordered</option>
                                    <option value="partially_received">Partially Received</option>
                                    <option value="received">Received</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>
                            ) : (
                                <select
                                    value={statusFilter}
                                    aria-label="Filter vendors by status"
                                    onChange={(e) => {
                                        setStatusFilter(e.target.value);
                                        applyFilters({ status: e.target.value });
                                    }}
                                    className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-200 focus:border-[#026eff] focus:ring-0"
                                >
                                    <option value="">All Statuses</option>
                                    <option value="preferred">Preferred</option>
                                    <option value="active">Active</option>
                                    <option value="suspended">Suspended</option>
                                    <option value="inactive">Inactive</option>
                                </select>
                            )}
                        </div>
                    </div>

                    {activeTab === 'orders' ? (
                        <>
                            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                {orderRows.length === 0 ? (
                                    <div className="py-12 text-center text-xs text-zinc-400">
                                        No purchase orders found.
                                    </div>
                                ) : (
                                    orderRows.map((order) => {
                                        const isExpanded = expandedOrderId === order.id;
                                        const totalQty = (order.items || []).reduce((s, it) => s + Number(it.quantity || 0), 0);
                                        const recvQty = (order.items || []).reduce((s, it) => s + Number(it.received_quantity || 0), 0);
                                        const canReceive =
                                            isAdminOrManager &&
                                            ['approved', 'ordered', 'partially_received'].includes(order.status) &&
                                            recvQty < totalQty;
                                        const statusMeta = PO_STATUS_META[order.status] || PO_STATUS_META.draft;

                                        return (
                                            <div key={order.id} className="p-4 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/20 transition">
                                                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-2.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                                                                className="font-mono text-xs font-semibold text-[#026eff] dark:text-sky-400 hover:underline cursor-pointer"
                                                            >
                                                                {order.po_number}
                                                            </button>
                                                            <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium capitalize ${statusMeta.text}`}>
                                                                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                                                                <span>{order.status.replace('_', ' ')}</span>
                                                            </span>
                                                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                                                {order.title}
                                                            </span>
                                                        </div>

                                                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                                            <span>Vendor: <strong className="font-medium text-zinc-700 dark:text-zinc-300">{order.vendor?.name || '—'}</strong></span>
                                                            {order.department && <span>Dept: {order.department}</span>}
                                                            {order.cost_center && <span className="font-mono">{order.cost_center}</span>}
                                                            <span>Received: {recvQty}/{totalQty} units</span>
                                                            {order.expected_delivery_date && (
                                                                <span>ETA: {formatDisplayDate(order.expected_delivery_date)}</span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                        {canViewFinancials && (
                                                            <div className="text-right mr-2">
                                                                <div className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                                                                    {formatPhp(order.total_amount)}
                                                                </div>
                                                                <div className="text-[10px] text-zinc-400">
                                                                    {(order.items || []).length} line item(s)
                                                                </div>
                                                            </div>
                                                        )}

                                                        <button
                                                            type="button"
                                                            onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                                                            className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                                                        >
                                                            {isExpanded ? 'Hide Items' : 'View Items'}
                                                        </button>

                                                        {isAdminOrManager && order.status === 'draft' && (
                                                            <button
                                                                type="button"
                                                                onClick={() => transitionOrderStatus(order.id, 'submitted')}
                                                                className="px-2.5 py-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-medium hover:bg-amber-500/20 cursor-pointer"
                                                            >
                                                                Submit
                                                            </button>
                                                        )}
                                                        {isAdminOrManager && order.status === 'submitted' && (
                                                            <button
                                                                type="button"
                                                                onClick={() => transitionOrderStatus(order.id, 'approved')}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-medium hover:bg-indigo-500/20 cursor-pointer"
                                                            >
                                                                <RiCheckLine className="w-3.5 h-3.5" />
                                                                <span>Approve</span>
                                                            </button>
                                                        )}
                                                        {isAdminOrManager && order.status === 'approved' && (
                                                            <button
                                                                type="button"
                                                                onClick={() => transitionOrderStatus(order.id, 'ordered')}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#026eff]/30 bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 text-xs font-medium hover:bg-[#026eff]/20 cursor-pointer"
                                                            >
                                                                <RiTruckLine className="w-3.5 h-3.5" />
                                                                <span>Mark Ordered</span>
                                                            </button>
                                                        )}
                                                        {canReceive && (
                                                            <button
                                                                type="button"
                                                                onClick={() => openReceiveModal(order)}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                                                            >
                                                                <RiInboxArchiveLine className="w-3.5 h-3.5" />
                                                                <span>Receive into Inventory</span>
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                {isExpanded && (
                                                    <div className="mt-3 pt-3 border-t border-zinc-200/80 dark:border-zinc-800 overflow-x-auto">
                                                        <table className="w-full text-left text-xs">
                                                            <thead className="text-[10px] uppercase tracking-wider text-zinc-400">
                                                                <tr>
                                                                    <th className="py-1.5 pr-4">Type</th>
                                                                    <th className="py-1.5 pr-4">Item Specification</th>
                                                                    <th className="py-1.5 pr-4">Qty Received</th>
                                                                    <th className="py-1.5 pr-4">Warranty</th>
                                                                    {canViewFinancials && <th className="py-1.5 text-right">Unit / Line Total</th>}
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                                                                {(order.items || []).map((item) => (
                                                                    <tr key={item.id}>
                                                                        <td className="py-2 pr-4 capitalize text-zinc-500">
                                                                            {item.item_type === 'hardware' ? item.device_type || 'hardware' : 'software'}
                                                                        </td>
                                                                        <td className="py-2 pr-4">
                                                                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                                                                {item.brand ? `${item.brand} ` : ''}
                                                                                {item.model}
                                                                            </div>
                                                                            {item.description && (
                                                                                <div className="text-[11px] text-zinc-400">{item.description}</div>
                                                                            )}
                                                                        </td>
                                                                        <td className="py-2 pr-4 tabular-nums font-medium text-zinc-700 dark:text-zinc-300">
                                                                            {item.received_quantity} / {item.quantity}
                                                                        </td>
                                                                        <td className="py-2 pr-4 tabular-nums text-zinc-500">
                                                                            {item.warranty_months ? `${item.warranty_months} mos` : '—'}
                                                                        </td>
                                                                        {canViewFinancials && (
                                                                            <td className="py-2 text-right tabular-nums">
                                                                                <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                                                                    {formatPhp(item.quantity * item.unit_cost)}
                                                                                </div>
                                                                                <div className="text-[10px] text-zinc-400">
                                                                                    {formatPhp(item.unit_cost)} ea
                                                                                </div>
                                                                            </td>
                                                                        )}
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                        {order.notes && (
                                                            <p className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
                                                                <span className="font-medium text-zinc-700 dark:text-zinc-300">Note:</span> {order.notes}
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                            {orders?.links && (
                                <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800">
                                    <Pagination links={orders.links} />
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                    <tr>
                                        <th className="py-2.5 px-4">Vendor</th>
                                        <th className="py-2.5 px-4">Category &amp; Status</th>
                                        <th className="py-2.5 px-4">Account Contact</th>
                                        <th className="py-2.5 px-4">SLA &amp; Terms</th>
                                        <th className="py-2.5 px-4 text-right">PO Volume</th>
                                        {isAdminOrManager && <th className="py-2.5 px-4 text-right">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                    {vendors.length === 0 ? (
                                        <tr>
                                            <td colSpan={isAdminOrManager ? 6 : 5} className="py-12 text-center text-zinc-400">
                                                No vendors found.
                                            </td>
                                        </tr>
                                    ) : (
                                        vendors.map((vendor) => {
                                            const vMeta = VENDOR_STATUS_META[vendor.status] || VENDOR_STATUS_META.active;
                                            return (
                                                <tr key={vendor.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition">
                                                    <td className="py-3 px-4">
                                                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                                                            {vendor.name}
                                                        </div>
                                                        <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                                                            {vendor.code || '—'}
                                                            {vendor.account_number ? ` · Acct ${vendor.account_number}` : ''}
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-4">
                                                        <div className="flex items-center gap-2">
                                                            <span className="capitalize text-zinc-700 dark:text-zinc-300 font-medium">
                                                                {vendor.category}
                                                            </span>
                                                            <span className={`inline-flex items-center gap-1 text-[11px] font-medium capitalize ${vMeta.text}`}>
                                                                <span className={`w-1.5 h-1.5 rounded-full ${vMeta.dot}`} />
                                                                <span>{vendor.status}</span>
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-4">
                                                        <div className="text-zinc-800 dark:text-zinc-200">
                                                            {vendor.contact_name || '—'}
                                                        </div>
                                                        <div className="text-[11px] text-zinc-400">
                                                            {vendor.contact_email || vendor.contact_phone || 'No contact email'}
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-4">
                                                        <div className="text-zinc-700 dark:text-zinc-200 max-w-xs truncate" title={vendor.contract_sla || ''}>
                                                            {vendor.contract_sla || 'Standard Commercial'}
                                                        </div>
                                                        <div className="text-[11px] text-zinc-400">
                                                            {vendor.payment_terms || 'Net 30'}
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-4 text-right tabular-nums">
                                                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                                                            {vendor.purchase_orders_count} PO(s)
                                                        </div>
                                                        {canViewFinancials && (
                                                            <div className="text-[11px] text-zinc-400">
                                                                {formatPhp(vendor.total_spend)}
                                                            </div>
                                                        )}
                                                    </td>
                                                    {isAdminOrManager && (
                                                        <td className="py-3 px-4 text-right">
                                                            <div className="inline-flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openEditVendor(vendor)}
                                                                    aria-label={`Edit vendor ${vendor.name}`}
                                                                    className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-[#026eff] hover:border-[#026eff] transition cursor-pointer"
                                                                    title="Edit vendor"
                                                                >
                                                                    <RiEditLine className="w-3.5 h-3.5" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => deleteVendor(vendor)}
                                                                    disabled={vendor.purchase_orders_count > 0}
                                                                    aria-label={`Delete vendor ${vendor.name}`}
                                                                    className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-rose-600 hover:border-rose-400 transition cursor-pointer disabled:opacity-40"
                                                                    title={
                                                                        vendor.purchase_orders_count > 0
                                                                            ? 'Cannot delete vendor with purchase orders'
                                                                            : 'Delete vendor'
                                                                    }
                                                                >
                                                                    <RiDeleteBinLine className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            <CreatePurchaseOrderModal
                show={showOrderModal}
                orderForm={orderForm}
                vendorOptions={vendor_options}
                draftOrderTotal={draftOrderTotal}
                onClose={() => setShowOrderModal(false)}
                onSubmit={submitOrder}
                onAddItem={addOrderLineItem}
                onUpdateItem={updateOrderLineItem}
                onRemoveItem={removeOrderLineItem}
            />

            <ReceiveOrderModal
                receiveTarget={receiveTarget}
                receiveForm={receiveForm}
                stockroomOptions={stockroom_options}
                onClose={() => setReceiveTarget(null)}
                onSubmit={submitReceive}
            />

            <VendorFormModal
                show={showVendorModal}
                editingVendor={editingVendor}
                vendorForm={vendorForm}
                onClose={() => setShowVendorModal(false)}
                onSubmit={submitVendor}
            />
        </AuthenticatedLayout>
    );
}
