import CustomSelect from '@/Components/CustomSelect';
import Modal from '@/Components/Modal';
import Pagination from '@/Components/Pagination';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiAlertLine,
    RiArrowLeftRightLine,
    RiCalendarEventLine,
    RiCheckboxCircleLine,
    RiCheckLine,
    RiCloseLine,
    RiComputerLine,
    RiExchangeBoxLine,
    RiFileDownloadLine,
    RiHistoryLine,
    RiLoginBoxLine,
    RiLogoutBoxLine,
    RiSearchLine,
    RiTimeLine,
} from 'react-icons/ri';

const CONDITION_BADGES = {
    excellent: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
    good: 'bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 border-[#026eff]/20',
    fair: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
    needs_repair: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
};

function formatDate(value) {
    if (!value) {
        return '—';
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
        return '—';
    }
    return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function CustodyIndex({
    active_assignments,
    recent_history = [],
    available_devices = [],
    employees = [],
    stats = {},
    accessory_presets = [],
    filters = {},
}) {
    const { auth } = usePage().props;
    const isAdminOrManager = ['admin', 'manager'].includes(auth?.user?.role);

    const [activeView, setActiveView] = useState('active');
    const [search, setSearch] = useState(filters.search || '');
    const [filter, setFilter] = useState(filters.filter || 'all');
    const [deviceType, setDeviceType] = useState(filters.device_type || '');
    const [showCheckoutModal, setShowCheckoutModal] = useState(false);
    const [checkinTarget, setCheckinTarget] = useState(null);

    const checkoutForm = useForm({
        device_id: '',
        employee_id: '',
        checkout_condition: 'excellent',
        expected_return_at: '',
        accessories: ['Power Adapter / Charger'],
        checkout_notes: '',
    });

    const checkinForm = useForm({
        checkin_condition: 'good',
        return_destination: 'available',
        checkin_notes: '',
    });

    const applyFilters = (overrides = {}) => {
        const next = {
            search: overrides.search !== undefined ? overrides.search : search,
            filter: overrides.filter !== undefined ? overrides.filter : filter,
            device_type: overrides.device_type !== undefined ? overrides.device_type : deviceType,
        };
        router.get(route('custody.index'), next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const toggleAccessory = (label) => {
        const list = checkoutForm.data.accessories || [];
        if (list.includes(label)) {
            checkoutForm.setData(
                'accessories',
                list.filter((item) => item !== label)
            );
        } else {
            checkoutForm.setData('accessories', [...list, label]);
        }
    };

    const submitCheckout = (e) => {
        e.preventDefault();
        checkoutForm.post(route('custody.checkout'), {
            preserveScroll: true,
            onSuccess: () => {
                setShowCheckoutModal(false);
                checkoutForm.reset();
                checkoutForm.setData('accessories', ['Power Adapter / Charger']);
            },
        });
    };

    const openCheckinModal = (assignment) => {
        setCheckinTarget(assignment);
        checkinForm.setData({
            checkin_condition: assignment.device?.condition === 'needs_repair' ? 'needs_repair' : 'good',
            return_destination: 'available',
            checkin_notes: '',
        });
    };

    const submitCheckin = (e) => {
        e.preventDefault();
        if (!checkinTarget) {
            return;
        }
        checkinForm.post(route('custody.checkin', checkinTarget.id), {
            preserveScroll: true,
            onSuccess: () => {
                setCheckinTarget(null);
                checkinForm.reset();
            },
        });
    };

    const activeRows = active_assignments?.data || [];

    return (
        <AuthenticatedLayout
            header={
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                            Check-In / Check-Out &amp; Custody Hub
                        </h1>
                        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                            Issue hardware with condition checklists, track scheduled loaner returns, and process inspected stockroom check-ins.
                        </p>
                    </div>
                    {isAdminOrManager && (
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => setShowCheckoutModal(true)}
                                disabled={available_devices.length === 0}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-xs font-medium text-white transition cursor-pointer disabled:opacity-50"
                            >
                                <RiLogoutBoxLine className="w-4 h-4" />
                                <span>Check Out Asset</span>
                            </button>
                        </div>
                    )}
                </div>
            }
        >
            <Head title="Check-In / Check-Out Custody - ITFleet" />

            <div className="space-y-5">
                {/* KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Active Custody
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                            {stats.active_deployments ?? 0}
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-400">Deployed to staff</div>
                    </div>

                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Stockroom Ready
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                            {stats.available_pool ?? 0}
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-400">Available for check-out</div>
                    </div>

                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Tracked Loaners
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#026eff] dark:text-sky-400">
                            {stats.active_loaners ?? 0}
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-400">With return due dates</div>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            const next = filter === 'overdue' ? 'all' : 'overdue';
                            setFilter(next);
                            setActiveView('active');
                            applyFilters({ filter: next });
                        }}
                        className={`text-left rounded-sm border p-4 transition cursor-pointer ${
                            (stats.overdue_returns ?? 0) > 0
                                ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60 hover:border-rose-400'
                                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                        }`}
                    >
                        <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            <span>Overdue Returns</span>
                            {(stats.overdue_returns ?? 0) > 0 && (
                                <RiAlertLine className="w-3.5 h-3.5 text-rose-500" />
                            )}
                        </div>
                        <div
                            className={`mt-1.5 text-2xl font-semibold tracking-tight tabular-nums ${
                                (stats.overdue_returns ?? 0) > 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-zinc-900 dark:text-zinc-50'
                            }`}
                        >
                            {stats.overdue_returns ?? 0}
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-400">Click to filter overdue</div>
                    </button>

                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4 col-span-2 lg:col-span-1">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Check-Ins (30d)
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                            {stats.checkins_last_30d ?? 0}
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-400">Processed returns</div>
                    </div>
                </div>

                {/* Main Card */}
                <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                    <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-center gap-1 p-1 rounded-sm bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-800 w-fit">
                            <button
                                type="button"
                                onClick={() => setActiveView('active')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition cursor-pointer ${
                                    activeView === 'active'
                                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                                }`}
                            >
                                <RiExchangeBoxLine className="w-3.5 h-3.5" />
                                <span>Active Deployments</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveView('history')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition cursor-pointer ${
                                    activeView === 'history'
                                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                                }`}
                            >
                                <RiHistoryLine className="w-3.5 h-3.5" />
                                <span>Recent Check-Ins ({recent_history.length})</span>
                            </button>
                        </div>

                        {activeView === 'active' && (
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
                                        placeholder="Asset tag, custodian..."
                                        className="pl-8 pr-3 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 focus:border-[#026eff] focus:ring-0 w-48 sm:w-56"
                                    />
                                </form>

                                <div className="inline-flex rounded-sm border border-zinc-200 dark:border-zinc-700 overflow-hidden bg-white dark:bg-zinc-950 text-xs">
                                    {[
                                        { key: 'all', label: 'All' },
                                        { key: 'loaners', label: 'Loaners' },
                                        { key: 'overdue', label: 'Overdue' },
                                    ].map((opt) => (
                                        <button
                                            key={opt.key}
                                            type="button"
                                            onClick={() => {
                                                setFilter(opt.key);
                                                applyFilters({ filter: opt.key });
                                            }}
                                            className={`px-2.5 py-1.5 font-medium border-r last:border-r-0 border-zinc-200 dark:border-zinc-700 transition cursor-pointer ${
                                                filter === opt.key
                                                    ? 'bg-[#026eff] text-white'
                                                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>

                                <select
                                    value={deviceType}
                                    onChange={(e) => {
                                        setDeviceType(e.target.value);
                                        applyFilters({ device_type: e.target.value });
                                    }}
                                    className="px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-200 focus:border-[#026eff] focus:ring-0"
                                >
                                    <option value="">All Categories</option>
                                    <option value="laptop">Laptops</option>
                                    <option value="desktop">Desktops</option>
                                    <option value="monitor">Monitors</option>
                                    <option value="mobile">Mobiles</option>
                                    <option value="peripheral">Peripherals</option>
                                </select>
                            </div>
                        )}
                    </div>

                    {activeView === 'active' ? (
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                        <tr>
                                            <th className="py-2.5 px-4">Hardware Asset</th>
                                            <th className="py-2.5 px-4">Custodian</th>
                                            <th className="py-2.5 px-4">Issued / Due Date</th>
                                            <th className="py-2.5 px-4">Condition &amp; Accessories</th>
                                            <th className="py-2.5 px-4 text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                        {activeRows.length === 0 ? (
                                            <tr>
                                                <td colSpan="5" className="py-12 text-center text-zinc-400 dark:text-zinc-500">
                                                    No active custody assignments match your filter.
                                                </td>
                                            </tr>
                                        ) : (
                                            activeRows.map((asg) => (
                                                <tr
                                                    key={asg.id}
                                                    className={`hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors ${
                                                        asg.is_overdue ? 'bg-rose-50/30 dark:bg-rose-950/15' : ''
                                                    }`}
                                                >
                                                    <td className="py-3 px-4">
                                                        {asg.device ? (
                                                            <>
                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                    <Link
                                                                        href={route('devices.show', asg.device.id)}
                                                                        className="font-mono font-semibold text-[#026eff] dark:text-sky-400 hover:underline"
                                                                    >
                                                                        {asg.device.asset_tag}
                                                                    </Link>
                                                                    {asg.device.status === 'in_repair' && (
                                                                        <span className="px-1.5 py-0.5 rounded-sm border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10px] font-medium">
                                                                            In Repair
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                                                                    {asg.device.brand} {asg.device.model}
                                                                </div>
                                                                <div className="text-[11px] text-zinc-400 capitalize">
                                                                    {asg.device.device_type}
                                                                    {asg.device.serial_number ? ` · SN ${asg.device.serial_number}` : ''}
                                                                </div>
                                                            </>
                                                        ) : (
                                                            <span className="text-zinc-400">Unknown device</span>
                                                        )}
                                                    </td>

                                                    <td className="py-3 px-4">
                                                        <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                                            {asg.employee?.name || 'Unknown'}
                                                        </div>
                                                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                                            {asg.employee?.department || 'General'}
                                                            {asg.employee?.role_profile?.name
                                                                ? ` · ${asg.employee.role_profile.name}`
                                                                : ''}
                                                        </div>
                                                    </td>

                                                    <td className="py-3 px-4 tabular-nums">
                                                        <div className="text-zinc-700 dark:text-zinc-200">
                                                            Out: {formatDate(asg.assigned_at)}
                                                        </div>
                                                        {asg.expected_return_at ? (
                                                            <div
                                                                className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border text-[10px] font-medium ${
                                                                    asg.is_overdue
                                                                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-400'
                                                                        : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400'
                                                                }`}
                                                            >
                                                                <RiCalendarEventLine className="w-3 h-3" />
                                                                <span>
                                                                    {asg.is_overdue ? 'Overdue' : 'Due'}: {formatDate(asg.expected_return_at)}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <div className="text-[11px] text-zinc-400 mt-0.5">Standard deployment</div>
                                                        )}
                                                    </td>

                                                    <td className="py-3 px-4">
                                                        <div className="flex flex-wrap items-center gap-1">
                                                            <span
                                                                className={`px-1.5 py-0.5 rounded-sm border text-[10px] font-medium capitalize ${
                                                                    CONDITION_BADGES[asg.checkout_condition || asg.device?.condition || 'good'] ||
                                                                    CONDITION_BADGES.good
                                                                }`}
                                                            >
                                                                {(asg.checkout_condition || asg.device?.condition || 'good').replace('_', ' ')}
                                                            </span>
                                                            {Array.isArray(asg.accessories) &&
                                                                asg.accessories.map((acc) => (
                                                                    <span
                                                                        key={acc}
                                                                        className="px-1.5 py-0.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-[10px] text-zinc-600 dark:text-zinc-300"
                                                                    >
                                                                        {acc}
                                                                    </span>
                                                                ))}
                                                        </div>
                                                        {asg.checkout_notes && (
                                                            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1 max-w-xs truncate" title={asg.checkout_notes}>
                                                                {asg.checkout_notes}
                                                            </p>
                                                        )}
                                                    </td>

                                                    <td className="py-3 px-4 text-right">
                                                        {isAdminOrManager ? (
                                                            <div className="inline-flex items-center gap-1.5">
                                                                <a
                                                                    href={route('custody.receipt', asg.id)}
                                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-zinc-400 dark:hover:border-zinc-500 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition"
                                                                    title="Download Custody Receipt PDF"
                                                                >
                                                                    <RiFileDownloadLine className="w-3.5 h-3.5" />
                                                                    <span>Receipt</span>
                                                                </a>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openCheckinModal(asg)}
                                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-[#026eff] hover:text-[#026eff] dark:hover:text-sky-400 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition cursor-pointer"
                                                                >
                                                                    <RiLoginBoxLine className="w-3.5 h-3.5" />
                                                                    <span>Check In</span>
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <Link
                                                                href={asg.device ? route('devices.show', asg.device.id) : '#'}
                                                                className="text-xs font-medium text-[#026eff] dark:text-sky-400 hover:underline"
                                                            >
                                                                Inspect
                                                            </Link>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            {active_assignments?.links && (
                                <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800">
                                    <Pagination links={active_assignments.links} />
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                    <tr>
                                        <th className="py-2.5 px-4">Asset</th>
                                        <th className="py-2.5 px-4">Former Custodian</th>
                                        <th className="py-2.5 px-4">Checked Out</th>
                                        <th className="py-2.5 px-4">Checked In</th>
                                        <th className="py-2.5 px-4">Return Inspection</th>
                                        {isAdminOrManager && <th className="py-2.5 px-4 text-right">Action</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                    {recent_history.length === 0 ? (
                                        <tr>
                                            <td colSpan={isAdminOrManager ? 6 : 5} className="py-12 text-center text-zinc-400">
                                                No completed check-ins recorded yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        recent_history.map((item) => (
                                            <tr key={item.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30">
                                                <td className="py-3 px-4">
                                                    {item.device ? (
                                                        <Link
                                                            href={route('devices.show', item.device.id)}
                                                            className="font-mono font-medium text-[#026eff] dark:text-sky-400 hover:underline"
                                                        >
                                                            {item.device.asset_tag}
                                                        </Link>
                                                    ) : (
                                                        '—'
                                                    )}
                                                    <div className="text-zinc-600 dark:text-zinc-300 mt-0.5">
                                                        {item.device ? `${item.device.brand} ${item.device.model}` : 'Removed'}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-4">
                                                    <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                                        {item.employee?.name || '—'}
                                                    </div>
                                                    <div className="text-[11px] text-zinc-400">{item.employee?.department}</div>
                                                </td>
                                                <td className="py-3 px-4 tabular-nums text-zinc-500">
                                                    {formatDate(item.assigned_at)}
                                                </td>
                                                <td className="py-3 px-4 tabular-nums text-zinc-700 dark:text-zinc-200">
                                                    <div>{formatDate(item.unassigned_at)}</div>
                                                    {item.checked_in_by?.name && (
                                                        <div className="text-[10px] text-zinc-400">by {item.checked_in_by.name}</div>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4">
                                                    {item.checkin_condition && (
                                                        <span
                                                            className={`px-1.5 py-0.5 rounded-sm border text-[10px] font-medium capitalize ${
                                                                CONDITION_BADGES[item.checkin_condition] || CONDITION_BADGES.good
                                                            }`}
                                                        >
                                                            {item.checkin_condition.replace('_', ' ')}
                                                        </span>
                                                    )}
                                                    {item.checkin_notes && (
                                                        <div className="text-[11px] text-zinc-400 mt-1">{item.checkin_notes}</div>
                                                    )}
                                                </td>
                                                {isAdminOrManager && (
                                                    <td className="py-3 px-4 text-right">
                                                        <a
                                                            href={route('custody.receipt', item.id)}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-zinc-400 dark:hover:border-zinc-500 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition"
                                                            title="Download Return Custody Receipt PDF"
                                                        >
                                                            <RiFileDownloadLine className="w-3.5 h-3.5" />
                                                            <span>Receipt</span>
                                                        </a>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Check-Out Modal */}
            <Modal show={showCheckoutModal} onClose={() => setShowCheckoutModal(false)} maxWidth="lg">
                <form onSubmit={submitCheckout} className="p-6 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center gap-2">
                            <RiLogoutBoxLine className="w-4 h-4 text-[#026eff]" />
                            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                Check Out Hardware Asset
                            </h3>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowCheckoutModal(false)}
                            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                        >
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Available Asset *
                            </label>
                            <CustomSelect
                                value={checkoutForm.data.device_id}
                                onChange={(val) => checkoutForm.setData('device_id', val)}
                                placeholder="Select stockroom unit..."
                                options={available_devices.map((d) => ({
                                    value: String(d.id),
                                    label: `${d.asset_tag} · ${d.brand} ${d.model} (${d.device_type})`,
                                }))}
                            />
                            {checkoutForm.errors.device_id && (
                                <p className="text-[11px] text-rose-500 mt-1">{checkoutForm.errors.device_id}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Target Custodian *
                            </label>
                            <CustomSelect
                                value={checkoutForm.data.employee_id}
                                onChange={(val) => checkoutForm.setData('employee_id', val)}
                                placeholder="Select employee..."
                                options={employees.map((emp) => ({
                                    value: String(emp.id),
                                    label: `${emp.name} (${emp.department})`,
                                }))}
                            />
                            {checkoutForm.errors.employee_id && (
                                <p className="text-[11px] text-rose-500 mt-1">{checkoutForm.errors.employee_id}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Handover Condition *
                            </label>
                            <select
                                value={checkoutForm.data.checkout_condition}
                                onChange={(e) => checkoutForm.setData('checkout_condition', e.target.value)}
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                            >
                                <option value="excellent">Excellent (Like New)</option>
                                <option value="good">Good (Normal Wear)</option>
                                <option value="fair">Fair (Minor Cosmetic Wear)</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Expected Return Date (Optional Loaner)
                            </label>
                            <input
                                type="date"
                                value={checkoutForm.data.expected_return_at}
                                onChange={(e) => checkoutForm.setData('expected_return_at', e.target.value)}
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                            />
                            {checkoutForm.errors.expected_return_at && (
                                <p className="text-[11px] text-rose-500 mt-1">{checkoutForm.errors.expected_return_at}</p>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Included Accessories Checklist
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {accessory_presets.map((acc) => {
                                const selected = (checkoutForm.data.accessories || []).includes(acc);
                                return (
                                    <button
                                        key={acc}
                                        type="button"
                                        onClick={() => toggleAccessory(acc)}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border text-[11px] font-medium transition cursor-pointer ${
                                            selected
                                                ? 'bg-[#026eff]/10 border-[#026eff] text-[#026eff] dark:text-sky-400'
                                                : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:border-zinc-400'
                                        }`}
                                    >
                                        {selected && <RiCheckLine className="w-3 h-3" />}
                                        <span>{acc}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Custody Handoff Notes
                        </label>
                        <textarea
                            rows={2}
                            value={checkoutForm.data.checkout_notes}
                            onChange={(e) => checkoutForm.setData('checkout_notes', e.target.value)}
                            placeholder="Asset tag verified, MDM enrolled, signed custody receipt..."
                            className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                        <button
                            type="button"
                            onClick={() => setShowCheckoutModal(false)}
                            className="px-3.5 py-2 rounded-sm border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={checkoutForm.processing || !checkoutForm.data.device_id || !checkoutForm.data.employee_id}
                            className="px-4 py-2 rounded-sm border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-xs font-medium text-white transition cursor-pointer disabled:opacity-50"
                        >
                            {checkoutForm.processing ? 'Processing...' : 'Confirm Check-Out'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Check-In Inspection Modal */}
            <Modal show={Boolean(checkinTarget)} onClose={() => setCheckinTarget(null)} maxWidth="md">
                {checkinTarget && (
                    <form onSubmit={submitCheckin} className="p-6 space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                            <div className="flex items-center gap-2">
                                <RiLoginBoxLine className="w-4 h-4 text-emerald-600" />
                                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                    Check In {checkinTarget.device?.asset_tag}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setCheckinTarget(null)}
                                className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                            >
                                <RiCloseLine className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-3 rounded-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs">
                            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                                {checkinTarget.device?.brand} {checkinTarget.device?.model}
                            </div>
                            <div className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                                Returning from {checkinTarget.employee?.name} ({checkinTarget.employee?.department})
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                    Return Inspection Condition *
                                </label>
                                <select
                                    value={checkinForm.data.checkin_condition}
                                    onChange={(e) => checkinForm.setData('checkin_condition', e.target.value)}
                                    className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                                >
                                    <option value="excellent">Excellent</option>
                                    <option value="good">Good</option>
                                    <option value="fair">Fair</option>
                                    <option value="needs_repair">Needs Repair</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                    Post-Return Routing *
                                </label>
                                <select
                                    value={checkinForm.data.return_destination}
                                    onChange={(e) => checkinForm.setData('return_destination', e.target.value)}
                                    className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                                >
                                    <option value="available">Reclaimed Stockroom (Available)</option>
                                    <option value="in_repair">Send to Maintenance Queue</option>
                                    <option value="retired">Retire / Decommission</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Return Inspection &amp; Sanitization Notes
                            </label>
                            <textarea
                                rows={3}
                                value={checkinForm.data.checkin_notes}
                                onChange={(e) => checkinForm.setData('checkin_notes', e.target.value)}
                                placeholder="Accessories returned intact, disk wiped, ready for re-deployment..."
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                            <button
                                type="button"
                                onClick={() => setCheckinTarget(null)}
                                className="px-3.5 py-2 rounded-sm border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={checkinForm.processing}
                                className="px-4 py-2 rounded-sm border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white transition cursor-pointer disabled:opacity-50"
                            >
                                {checkinForm.processing ? 'Checking In...' : 'Complete Check-In'}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>
        </AuthenticatedLayout>
    );
}
