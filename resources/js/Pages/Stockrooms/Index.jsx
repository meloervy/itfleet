import CustomSelect from '@/Components/CustomSelect';
import Modal from '@/Components/Modal';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiAddLine,
    RiAlertLine,
    RiArrowLeftRightLine,
    RiCheckDoubleLine,
    RiCloseLine,
    RiDeleteBinLine,
    RiEditLine,
    RiMapPinLine,
    RiQrScan2Line,
    RiStore2Line,
} from 'react-icons/ri';

function formatDate(value) {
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

export default function StockroomsIndex({
    stockrooms = [],
    recent_transfers = [],
    recent_audits = [],
    devices = [],
    stats = {},
}) {
    const { auth } = usePage().props;
    const role = auth?.user?.role;
    const isAdminOrManager = ['admin', 'manager'].includes(role);
    const canScanAudit = ['admin', 'manager', 'technician'].includes(role);

    const [showRoomModal, setShowRoomModal] = useState(false);
    const [editingRoom, setEditingRoom] = useState(null);
    const [showTransferModal, setShowTransferModal] = useState(false);

    const roomForm = useForm({
        name: '',
        code: '',
        location: '',
        region: '',
        manager_name: '',
        min_stock_threshold: 5,
        is_active: true,
        notes: '',
    });

    const transferForm = useForm({
        device_id: '',
        to_stockroom_id: '',
        notes: '',
    });

    const scanForm = useForm({
        identifier: '',
        stockroom_id: stockrooms[0]?.id ? String(stockrooms[0].id) : '',
        reconcile: true,
    });

    const campaignStartForm = useForm({
        stockroom_id: stockrooms[0]?.id ? String(stockrooms[0].id) : '',
        notes: '',
    });

    const campaignScanForm = useForm({
        identifier: '',
        reconcile: false,
    });

    const activeAudit = recent_audits.find((a) => a.status === 'in_progress') || null;

    const submitStartAudit = (e) => {
        e.preventDefault();
        if (!campaignStartForm.data.stockroom_id) {
            return;
        }
        campaignStartForm.post(route('stockrooms.audits.start', campaignStartForm.data.stockroom_id), {
            preserveScroll: true,
            onSuccess: () => campaignStartForm.setData('notes', ''),
        });
    };

    const submitCampaignScan = (e) => {
        e.preventDefault();
        if (!activeAudit || !campaignScanForm.data.identifier) {
            return;
        }
        campaignScanForm.post(route('stockrooms.audits.scan', activeAudit.id), {
            preserveScroll: true,
            onSuccess: () => campaignScanForm.setData('identifier', ''),
        });
    };

    const openCreateRoom = () => {
        setEditingRoom(null);
        roomForm.reset();
        roomForm.setData({
            name: '',
            code: '',
            location: '',
            region: '',
            manager_name: '',
            min_stock_threshold: 5,
            is_active: true,
            notes: '',
        });
        setShowRoomModal(true);
    };

    const openEditRoom = (room) => {
        setEditingRoom(room);
        roomForm.setData({
            name: room.name || '',
            code: room.code || '',
            location: room.location || '',
            region: room.region || '',
            manager_name: room.manager_name || '',
            min_stock_threshold: room.min_stock_threshold ?? 5,
            is_active: Boolean(room.is_active),
            notes: room.notes || '',
        });
        setShowRoomModal(true);
    };

    const submitRoom = (e) => {
        e.preventDefault();
        if (editingRoom) {
            roomForm.put(route('stockrooms.update', editingRoom.id), {
                preserveScroll: true,
                onSuccess: () => setShowRoomModal(false),
            });
        } else {
            roomForm.post(route('stockrooms.store'), {
                preserveScroll: true,
                onSuccess: () => setShowRoomModal(false),
            });
        }
    };

    const submitTransfer = (e) => {
        e.preventDefault();
        transferForm.post(route('stockrooms.transfer'), {
            preserveScroll: true,
            onSuccess: () => {
                transferForm.reset();
                setShowTransferModal(false);
            },
        });
    };

    const submitScanAudit = (e) => {
        e.preventDefault();
        scanForm.post(route('stockrooms.scan-audit'), {
            preserveScroll: true,
            onSuccess: () => scanForm.setData('identifier', ''),
        });
    };

    const transferableDevices = devices.filter((d) => d.status !== 'assigned');

    return (
        <AuthenticatedLayout header="Stockrooms & Physical Audits">
            <Head title="Stockrooms" />

            <div className="space-y-6">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Total Stockrooms
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {stats.total_stockrooms ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Active Hubs
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {stats.active_stockrooms ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Low-Stock Alerts
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                            {stats.low_stock_rooms ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            In-Transit Transfers
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold text-[#026eff] dark:text-sky-400 tabular-nums">
                            {stats.in_transit_transfers ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Available Units
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {stats.total_stocked_devices ?? 0}
                        </div>
                    </div>
                </div>

                {/* Action Bar & Physical Barcode/QR Audit Scanner */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="lg:col-span-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                                <RiStore2Line className="w-4 h-4 text-[#026eff] dark:text-sky-400" />
                                <span>Depot &amp; Stockroom Operations</span>
                            </h2>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                                Manage warehouse stock thresholds, inter-depot transfers, and physical inventory reconciliation.
                            </p>
                        </div>
                        {isAdminOrManager && (
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setShowTransferModal(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700 transition cursor-pointer"
                                >
                                    <RiArrowLeftRightLine className="w-3.5 h-3.5" />
                                    <span>Transfer Asset</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={openCreateRoom}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#026eff] hover:bg-[#025ce0] text-white text-xs font-medium transition cursor-pointer"
                                >
                                    <RiAddLine className="w-3.5 h-3.5" />
                                    <span>New Stockroom</span>
                                </button>
                            </div>
                        )}
                    </div>

                    {canScanAudit && (
                        <form
                            onSubmit={submitScanAudit}
                            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4 space-y-2.5"
                        >
                            <div className="flex items-center justify-between">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5">
                                    <RiQrScan2Line className="w-4 h-4 text-[#026eff] dark:text-sky-400" />
                                    <span>Barcode / QR Audit Scan</span>
                                </h3>
                                <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={scanForm.data.reconcile}
                                        onChange={(e) => scanForm.setData('reconcile', e.target.checked)}
                                        className="rounded-sm border-zinc-300 dark:border-zinc-700 text-[#026eff]"
                                    />
                                    <span>Auto-reconcile</span>
                                </label>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                    type="text"
                                    value={scanForm.data.identifier}
                                    onChange={(e) => scanForm.setData('identifier', e.target.value)}
                                    placeholder="Scan barcode, tag, or serial..."
                                    className="w-full px-2.5 py-1.5 text-xs rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                                    required
                                />
                                <CustomSelect
                                    value={scanForm.data.stockroom_id}
                                    onChange={(val) => scanForm.setData('stockroom_id', val)}
                                    options={stockrooms.map((room) => ({
                                        value: String(room.id),
                                        label: `${room.code} — ${room.name}`,
                                    }))}
                                    placeholder="Select stockroom"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={scanForm.processing || stockrooms.length === 0}
                                className="w-full py-1.5 px-3 rounded-sm bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                            >
                                {scanForm.processing ? 'Recording Scan...' : 'Verify & Log Physical Audit'}
                            </button>
                        </form>
                    )}
                </div>

                {/* Stockroom Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {stockrooms.length === 0 ? (
                        <div className="md:col-span-2 xl:col-span-3 bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-sm p-8 text-center">
                            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                                No stockrooms configured yet.
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                                Create a physical or regional depot to track min-stock thresholds and audit scans.
                            </p>
                        </div>
                    ) : (
                        stockrooms.map((room) => (
                            <div
                                key={room.id}
                                className={`bg-white dark:bg-zinc-900 border rounded-sm p-4 space-y-3 ${
                                    room.is_low_stock
                                        ? 'border-amber-400/60 dark:border-amber-500/40'
                                        : 'border-zinc-200 dark:border-zinc-800'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="px-1.5 py-0.5 rounded-sm bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                                                {room.code}
                                            </span>
                                            {room.is_low_stock && (
                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-amber-500/10 border border-amber-500/20 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                                    <RiAlertLine className="w-3 h-3" />
                                                    Low Stock
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-1.5 truncate">
                                            {room.name}
                                        </h3>
                                        <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mt-0.5 truncate">
                                            <RiMapPinLine className="w-3.5 h-3.5 shrink-0" />
                                            <span>{room.location}{room.region ? ` (${room.region})` : ''}</span>
                                        </p>
                                    </div>

                                    {isAdminOrManager && (
                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => openEditRoom(room)}
                                                className="p-1.5 rounded-sm text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                                                title="Edit Stockroom"
                                            >
                                                <RiEditLine className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (window.confirm(`Delete stockroom ${room.name}?`)) {
                                                        router.delete(route('stockrooms.destroy', room.id), {
                                                            preserveScroll: true,
                                                        });
                                                    }
                                                }}
                                                className="p-1.5 rounded-sm text-zinc-400 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
                                                title="Delete Stockroom"
                                            >
                                                <RiDeleteBinLine className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs">
                                    <div>
                                        <div className="text-[10px] uppercase text-zinc-400">Available</div>
                                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                            {room.available_devices_count}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] uppercase text-zinc-400">Total Assigned</div>
                                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                            {room.devices_count}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] uppercase text-zinc-400">Min Threshold</div>
                                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                            {room.min_stock_threshold}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Physical Audit Campaigns */}
                {canScanAudit && (
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-3">
                            <div>
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                                    Physical Audit Campaigns
                                </h3>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                    Reconcile expected vs. scanned stockroom inventory and flag missing or custody-mismatched hardware.
                                </p>
                            </div>
                        </div>

                        {activeAudit ? (
                            <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                                            {activeAudit.audit_code}
                                        </span>
                                        <span className="text-zinc-500">
                                            {activeAudit.stockroom?.name} ({activeAudit.expected_count} expected)
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3 tabular-nums text-[11px]">
                                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                            Verified: {activeAudit.verified_count}
                                        </span>
                                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                                            Unexpected: {activeAudit.unexpected_count}
                                        </span>
                                        <span className="text-rose-600 dark:text-rose-400 font-medium">
                                            Custody Mismatch: {activeAudit.custody_mismatch_count}
                                        </span>
                                    </div>
                                </div>

                                <form onSubmit={submitCampaignScan} className="flex flex-col sm:flex-row gap-2">
                                    <input
                                        type="text"
                                        value={campaignScanForm.data.identifier}
                                        onChange={(e) => campaignScanForm.setData('identifier', e.target.value)}
                                        placeholder="Scan barcode, asset tag, or serial for active audit..."
                                        className="flex-1 px-2.5 py-1.5 text-xs rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                                        required
                                    />
                                    <button
                                        type="submit"
                                        disabled={campaignScanForm.processing}
                                        className="px-3 py-1.5 rounded-sm bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium cursor-pointer"
                                    >
                                        Log Scan
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            router.post(route('stockrooms.audits.complete', activeAudit.id), {}, { preserveScroll: true })
                                        }
                                        className="px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                                    >
                                        Finalize Audit
                                    </button>
                                </form>
                            </div>
                        ) : (
                            <form onSubmit={submitStartAudit} className="flex flex-col sm:flex-row gap-2">
                                <div className="sm:w-64">
                                    <CustomSelect
                                        value={campaignStartForm.data.stockroom_id}
                                        onChange={(val) => campaignStartForm.setData('stockroom_id', val)}
                                        options={stockrooms.map((room) => ({
                                            value: String(room.id),
                                            label: `${room.code} — ${room.name}`,
                                        }))}
                                        placeholder="Select stockroom"
                                    />
                                </div>
                                <input
                                    type="text"
                                    value={campaignStartForm.data.notes}
                                    onChange={(e) => campaignStartForm.setData('notes', e.target.value)}
                                    placeholder="Optional audit note (e.g. Q4 physical cycle count)..."
                                    className="flex-1 px-2.5 py-1.5 text-xs rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                                />
                                <button
                                    type="submit"
                                    disabled={campaignStartForm.processing || stockrooms.length === 0}
                                    className="px-3 py-1.5 rounded-sm bg-[#026eff] hover:bg-[#025ce0] text-white text-xs font-medium cursor-pointer"
                                >
                                    Start Audit Campaign
                                </button>
                            </form>
                        )}

                        {recent_audits.length > 0 && (
                            <div className="overflow-x-auto border-t border-zinc-100 dark:border-zinc-800 pt-3">
                                <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800 text-[11px]">
                                    <thead className="text-zinc-500 dark:text-zinc-400">
                                        <tr>
                                            <th className="py-1.5 pr-3 text-left font-medium">Audit</th>
                                            <th className="py-1.5 px-3 text-left font-medium">Stockroom</th>
                                            <th className="py-1.5 px-3 text-left font-medium">Status</th>
                                            <th className="py-1.5 px-3 text-right font-medium">Expected</th>
                                            <th className="py-1.5 px-3 text-right font-medium">Verified</th>
                                            <th className="py-1.5 px-3 text-right font-medium">Missing</th>
                                            <th className="py-1.5 pl-3 text-right font-medium">Mismatches</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 tabular-nums">
                                        {recent_audits.slice(0, 5).map((audit) => (
                                            <tr key={audit.id}>
                                                <td className="py-1.5 pr-3 font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                                                    {audit.audit_code}
                                                </td>
                                                <td className="py-1.5 px-3 text-zinc-600 dark:text-zinc-300">
                                                    {audit.stockroom?.name}
                                                </td>
                                                <td className="py-1.5 px-3 uppercase text-[10px]">
                                                    {audit.status.replace('_', ' ')}
                                                </td>
                                                <td className="py-1.5 px-3 text-right">{audit.expected_count}</td>
                                                <td className="py-1.5 px-3 text-right text-emerald-600 dark:text-emerald-400">
                                                    {audit.verified_count}
                                                </td>
                                                <td className="py-1.5 px-3 text-right text-rose-600 dark:text-rose-400">
                                                    {audit.missing_count}
                                                </td>
                                                <td className="py-1.5 pl-3 text-right text-amber-600 dark:text-amber-400">
                                                    {(audit.unexpected_count ?? 0) + (audit.custody_mismatch_count ?? 0)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {/* Recent Inter-Stockroom Transfers */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm overflow-hidden">
                    <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                            Recent Stockroom Transfers
                        </h3>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                            <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400">
                                <tr>
                                    <th className="px-4 py-2.5 text-left font-medium">Asset</th>
                                    <th className="px-4 py-2.5 text-left font-medium">From</th>
                                    <th className="px-4 py-2.5 text-left font-medium">To</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Status</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Shipped</th>
                                    <th className="px-4 py-2.5 text-right font-medium">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                {recent_transfers.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-4 py-6 text-center text-zinc-500 dark:text-zinc-400">
                                            No stockroom transfer orders recorded yet.
                                        </td>
                                    </tr>
                                ) : (
                                    recent_transfers.map((transfer) => (
                                        <tr key={transfer.id}>
                                            <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                                                {transfer.device?.asset_tag} — {transfer.device?.brand} {transfer.device?.model}
                                            </td>
                                            <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300">
                                                {transfer.from_stockroom?.name || 'Unassigned Pool'}
                                            </td>
                                            <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300">
                                                {transfer.to_stockroom?.name}
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <span
                                                    className={`px-1.5 py-0.5 rounded-sm border text-[10px] font-semibold uppercase ${
                                                        transfer.status === 'completed'
                                                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                                                            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                                                    }`}
                                                >
                                                    {transfer.status.replace('_', ' ')}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 text-zinc-500 dark:text-zinc-400">
                                                {formatDate(transfer.shipped_at || transfer.created_at)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                {isAdminOrManager && transfer.status === 'in_transit' ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.post(
                                                                route('stockrooms.transfers.complete', transfer.id),
                                                                {},
                                                                { preserveScroll: true }
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium transition cursor-pointer"
                                                    >
                                                        <RiCheckDoubleLine className="w-3.5 h-3.5" />
                                                        <span>Mark Received</span>
                                                    </button>
                                                ) : (
                                                    <span className="text-zinc-400">—</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Create / Edit Stockroom Modal */}
            <Modal show={showRoomModal} onClose={() => setShowRoomModal(false)} maxWidth="lg">
                <form onSubmit={submitRoom} className="p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {editingRoom ? `Edit ${editingRoom.name}` : 'Create Stockroom'}
                        </h3>
                        <button
                            type="button"
                            onClick={() => setShowRoomModal(false)}
                            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                        >
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                            <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">Name</label>
                            <input
                                type="text"
                                value={roomForm.data.name}
                                onChange={(e) => roomForm.setData('name', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                                required
                            />
                        </div>
                        <div>
                            <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">Code</label>
                            <input
                                type="text"
                                value={roomForm.data.code}
                                onChange={(e) => roomForm.setData('code', e.target.value)}
                                placeholder="STK-MNL-01"
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                                required
                            />
                        </div>
                        <div>
                            <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">Location</label>
                            <input
                                type="text"
                                value={roomForm.data.location}
                                onChange={(e) => roomForm.setData('location', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                                required
                            />
                        </div>
                        <div>
                            <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">Region</label>
                            <input
                                type="text"
                                value={roomForm.data.region}
                                onChange={(e) => roomForm.setData('region', e.target.value)}
                                placeholder="APAC / EMEA / NA"
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                            />
                        </div>
                        <div>
                            <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">Manager</label>
                            <input
                                type="text"
                                value={roomForm.data.manager_name}
                                onChange={(e) => roomForm.setData('manager_name', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                            />
                        </div>
                        <div>
                            <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Min Stock Threshold
                            </label>
                            <input
                                type="number"
                                min={0}
                                value={roomForm.data.min_stock_threshold}
                                onChange={(e) => roomForm.setData('min_stock_threshold', Number(e.target.value))}
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                                required
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <button
                            type="button"
                            onClick={() => setShowRoomModal(false)}
                            className="px-3 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={roomForm.processing}
                            className="px-3 py-1.5 rounded-sm bg-[#026eff] text-white text-xs font-medium cursor-pointer"
                        >
                            {editingRoom ? 'Save Changes' : 'Create Stockroom'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Transfer Modal */}
            <Modal show={showTransferModal} onClose={() => setShowTransferModal(false)} maxWidth="md">
                <form onSubmit={submitTransfer} className="p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            Initiate Inter-Stockroom Transfer
                        </h3>
                        <button
                            type="button"
                            onClick={() => setShowTransferModal(false)}
                            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                        >
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="space-y-3 text-xs">
                        <div>
                            <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">Asset</label>
                            <CustomSelect
                                value={transferForm.data.device_id}
                                onChange={(val) => transferForm.setData('device_id', val)}
                                options={transferableDevices.map((d) => ({
                                    value: String(d.id),
                                    label: `${d.asset_tag} — ${d.brand} ${d.model}`,
                                }))}
                                placeholder="Select available device"
                            />
                        </div>
                        <div>
                            <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Destination Stockroom
                            </label>
                            <CustomSelect
                                value={transferForm.data.to_stockroom_id}
                                onChange={(val) => transferForm.setData('to_stockroom_id', val)}
                                options={stockrooms.map((room) => ({
                                    value: String(room.id),
                                    label: `${room.code} — ${room.name}`,
                                }))}
                                placeholder="Select destination stockroom"
                            />
                        </div>
                        <div>
                            <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">Notes</label>
                            <textarea
                                rows={2}
                                value={transferForm.data.notes}
                                onChange={(e) => transferForm.setData('notes', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <button
                            type="button"
                            onClick={() => setShowTransferModal(false)}
                            className="px-3 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={transferForm.processing}
                            className="px-3 py-1.5 rounded-sm bg-[#026eff] text-white text-xs font-medium cursor-pointer"
                        >
                            Initiate Transfer
                        </button>
                    </div>
                </form>
            </Modal>
        </AuthenticatedLayout>
    );
}
