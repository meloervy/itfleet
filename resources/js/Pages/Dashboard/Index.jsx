import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import HardwareImage from '@/Components/HardwareImage';
import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { RiAddLine, RiArrowRightLine } from 'react-icons/ri';

export default function Dashboard({
    metrics = {},
    recent_assignments = [],
    available_fleet = [],
}) {
    const { auth } = usePage().props;
    const user = auth?.user;
    const isAdminOrManager = ['admin'].includes(user?.role);
    const canViewFinancials = !metrics?.financials_restricted && user?.role !== 'technician';

    const [activeTab, setActiveTab] = useState('assignments');

    const totalActive = metrics?.total_devices ?? 0;
    const assignedCount = metrics?.assigned_devices ?? 0;
    const availableCount = metrics?.idle_devices ?? 0;
    const inRepairCount = metrics?.in_repair_devices ?? 0;
    const retiredCount = metrics?.retired_devices ?? 0;
    const totalInventory = totalActive + retiredCount;
    const utilizationRate = Number(metrics?.utilization_rate ?? 0);

    const software = metrics?.software_licenses || {};
    const licenseRenewalsCount = (software.expiring_soon_count ?? 0) + (software.expired_count ?? 0);
    const warrantyExpiringCount = metrics?.expiring_warranties_count ?? 0;
    const warrantyExpiredCount = metrics?.expired_warranties_count ?? 0;
    const warrantyAttentionCount = warrantyExpiringCount + warrantyExpiredCount;
    const mismatchCount = metrics?.mismatch_count ?? 0;
    const activeMaintenanceCount = metrics?.active_maintenance_count ?? 0;

    const statusSegments = [
        { key: 'assigned', label: 'Assigned', count: assignedCount, color: 'bg-[#4fad27]', href: route('devices.index', { status: 'assigned' }) },
        { key: 'available', label: 'Available', count: availableCount, color: 'bg-[#0e87cc]', href: route('devices.index', { status: 'available' }) },
        { key: 'in_repair', label: 'In Repair', count: inRepairCount, color: 'bg-amber-500', href: route('devices.index', { status: 'in_repair' }) },
        { key: 'retired', label: 'Retired', count: retiredCount, color: 'bg-zinc-400', href: route('devices.index', { status: 'retired' }) },
    ];

    const categoryRows = [
        { key: 'laptop', label: 'Laptops', count: metrics?.category_breakdown?.laptop ?? 0 },
        { key: 'desktop', label: 'Desktops', count: metrics?.category_breakdown?.desktop ?? 0 },
        { key: 'monitor', label: 'Monitors', count: metrics?.category_breakdown?.monitor ?? 0 },
        { key: 'mobile', label: 'Mobiles', count: metrics?.category_breakdown?.mobile ?? 0 },
        { key: 'peripheral', label: 'Peripherals', count: metrics?.category_breakdown?.peripheral ?? 0 },
    ];

    const actionQueue = [
        {
            key: 'mismatches',
            label: 'Role-Hardware Mismatches',
            detail: mismatchCount > 0 ? 'Units below role profile benchmark' : 'All compute assignments fit benchmarks',
            count: mismatchCount,
            tone: mismatchCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-400',
            href: route('mismatches.index'),
        },
        {
            key: 'warranties',
            label: 'Warranty Coverage',
            detail: warrantyAttentionCount > 0 ? `${warrantyExpiringCount} expiring · ${warrantyExpiredCount} expired` : 'All active assets covered',
            count: warrantyAttentionCount,
            tone: warrantyAttentionCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-400',
            href: route('devices.index', { warranty: 'expiring_soon' }),
        },
        {
            key: 'licenses',
            label: 'License Renewals',
            detail: licenseRenewalsCount > 0 ? `${software.expiring_soon_count ?? 0} expiring · ${software.expired_count ?? 0} expired` : 'All software subscriptions current',
            count: licenseRenewalsCount,
            tone: licenseRenewalsCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-400',
            href: route('licenses.index'),
        },
        {
            key: 'maintenance',
            label: 'Open Maintenance',
            detail: activeMaintenanceCount > 0 ? 'Scheduled or in-progress repairs' : 'No open service tickets',
            count: activeMaintenanceCount,
            tone: activeMaintenanceCount > 0 ? 'text-[#0b71ac] dark:text-sky-400' : 'text-zinc-400',
            href: route('maintenance.index'),
        },
    ];

    return (
        <AuthenticatedLayout
            header={
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                            Overview
                        </h1>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Asset inventory, custody activity, software seats, and compliance queue
                        </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {isAdminOrManager ? (
                            <>
                                <Link
                                    href={route('match.index')}
                                    className="px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 hover:border-[#4fad27]/60 dark:hover:border-[#78cf52]/50 transition-colors"
                                >
                                    Hardware Match
                                </Link>
                                <Link
                                    href={route('devices.create')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0b71ac] hover:bg-[#095d8e] text-xs font-medium text-white transition"
                                >
                                    <RiAddLine className="w-3.5 h-3.5" />
                                    <span>Register Asset</span>
                                </Link>
                            </>
                        ) : (
                            <Link
                                href={route('devices.index')}
                                className="px-3 py-1.5 rounded-md bg-[#0b71ac] hover:bg-[#095d8e] text-xs font-medium text-white transition"
                            >
                                View Inventory
                            </Link>
                        )}
                    </div>
                </div>
            }
        >
            <Head title="Overview — ITFleet" />

            <div className="space-y-6">
                {/* Unified Operational Metrics Strip */}
                <section
                    aria-label="Key metrics"
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800"
                >
                    <div className="p-4 sm:p-5">
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">Active Hardware</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                            {totalActive}
                        </div>
                        <div className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {assignedCount} assigned &middot; {availableCount} available
                        </div>
                    </div>

                    <div className="p-4 sm:p-5">
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">Fleet Utilization</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                            {utilizationRate}%
                        </div>
                        <div className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {inRepairCount} in repair &middot; {retiredCount} retired
                        </div>
                    </div>

                    <div className="p-4 sm:p-5">
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">Software Seats</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                            {software.assigned_seats ?? 0}
                            <span className="text-base font-normal text-zinc-400 dark:text-zinc-500">
                                {' '}/ {software.total_seats ?? 0}
                            </span>
                        </div>
                        <div className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {software.seat_utilization_pct ?? 0}% utilized across {software.active_licenses ?? 0} licenses
                        </div>
                    </div>

                    {canViewFinancials ? (
                        <div className="p-4 sm:p-5">
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">Net Book Value</div>
                            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                                ₱{Number(metrics?.current_book_value || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                            </div>
                            <div className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums truncate">
                                ₱{Number(metrics?.total_acquisition_cost || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })} acquired
                            </div>
                        </div>
                    ) : (
                        <div className="p-4 sm:p-5">
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">Open Maintenance</div>
                            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                                {activeMaintenanceCount}
                            </div>
                            <div className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                                {inRepairCount} units currently in servicing
                            </div>
                        </div>
                    )}
                </section>

                {/* Primary 12-Column Operations Workspace */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left (8 cols): Recent Custody & Ready Stockroom Pool */}
                    <section className="lg:col-span-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md overflow-hidden">
                        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-4 text-xs font-medium">
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('assignments')}
                                    className={`pb-0.5 border-b-2 transition cursor-pointer ${
                                        activeTab === 'assignments'
                                            ? 'border-[#0e87cc] text-zinc-900 dark:text-zinc-50'
                                            : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                                    }`}
                                >
                                    Recent Assignments
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('available')}
                                    className={`pb-0.5 border-b-2 transition cursor-pointer tabular-nums ${
                                        activeTab === 'available'
                                            ? 'border-[#0e87cc] text-zinc-900 dark:text-zinc-50'
                                            : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                                    }`}
                                >
                                    Ready to Deploy ({availableCount})
                                </button>
                            </div>

                            <Link
                                href={activeTab === 'assignments' ? route('custody.index') : route('devices.index', { status: 'available' })}
                                className="text-xs font-medium text-[#0b71ac] dark:text-sky-400 hover:underline shrink-0"
                            >
                                View all
                            </Link>
                        </div>

                        <div className="overflow-x-auto">
                            {activeTab === 'assignments' ? (
                                <table key="recent-assignments-table" className="w-full min-w-[600px] table-fixed text-left text-xs">
                                    <colgroup>
                                        <col className="w-[30%]" />
                                        <col className="w-[24%]" />
                                        <col className="w-[18%]" />
                                        <col className="w-[12%]" />
                                        <col className="w-[16%]" />
                                    </colgroup>
                                    <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                        <tr>
                                            <th className="py-2.5 px-4">Asset</th>
                                            <th className="py-2.5 px-4">Custodian</th>
                                            <th className="py-2.5 px-4">Department</th>
                                            <th className="py-2.5 px-4">Fit</th>
                                            <th className="py-2.5 px-4 text-right">Assigned</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                        {recent_assignments.length === 0 ? (
                                            <tr>
                                                <td colSpan={5} className="py-10 text-center text-zinc-500">
                                                    No recent assignments recorded.
                                                </td>
                                            </tr>
                                        ) : (
                                            recent_assignments.map((asg) => (
                                                <tr key={asg.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors">
                                                    <td className="py-2.5 px-4">
                                                        {asg.device ? (
                                                            <Link
                                                                href={route('devices.show', asg.device.id)}
                                                                title={asg.device.asset_tag}
                                                                className="block truncate font-mono font-medium text-[#0b71ac] dark:text-sky-400 hover:underline"
                                                            >
                                                                {asg.device.asset_tag}
                                                            </Link>
                                                        ) : (
                                                            <span className="font-mono text-zinc-400">—</span>
                                                        )}
                                                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[200px]">
                                                            {asg.device ? `${asg.device.brand} ${asg.device.model}` : 'Unassigned'}
                                                        </div>
                                                    </td>
                                                    <td className="py-2.5 px-4 font-medium text-zinc-900 dark:text-zinc-100 truncate" title={asg.employee?.name || 'Unknown'}>
                                                        {asg.employee?.name || 'Unknown'}
                                                    </td>
                                                    <td className="py-2.5 px-4 text-zinc-600 dark:text-zinc-300 truncate" title={asg.employee?.department || ''}>
                                                        {asg.employee?.department || '—'}
                                                    </td>
                                                    <td className="py-2.5 px-4 tabular-nums">
                                                        {asg.match_score ? (
                                                            <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                                                                <span
                                                                    className={`w-1.5 h-1.5 rounded-full ${
                                                                        asg.match_score >= 0.8
                                                                            ? 'bg-emerald-500'
                                                                            : asg.match_score >= 0.65
                                                                            ? 'bg-[#0b71ac]'
                                                                            : 'bg-rose-500'
                                                                    }`}
                                                                />
                                                                <span>{Math.round(asg.match_score * 100)}%</span>
                                                            </span>
                                                        ) : (
                                                            <span className="text-zinc-400">—</span>
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 px-4 text-right text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                                                        {asg.assigned_at
                                                            ? new Date(asg.assigned_at).toLocaleDateString('en-US', {
                                                                  month: 'short',
                                                                  day: 'numeric',
                                                                  year: 'numeric',
                                                              })
                                                            : '—'}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            ) : (
                                <table key="available-fleet-table" className="w-full min-w-[600px] table-fixed text-left text-xs">
                                    <colgroup>
                                        <col className="w-[34%]" />
                                        <col className="w-[14%]" />
                                        <col className="w-[36%]" />
                                        <col className="w-[16%]" />
                                    </colgroup>
                                    <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                        <tr>
                                            <th className="py-2.5 px-4">Asset</th>
                                            <th className="py-2.5 px-4">Type</th>
                                            <th className="py-2.5 px-4">Specification</th>
                                            <th className="py-2.5 px-4">Condition</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                        {available_fleet.length === 0 ? (
                                            <tr>
                                                <td colSpan={4} className="py-10 text-center text-zinc-500">
                                                    No idle hardware currently available.
                                                </td>
                                            </tr>
                                        ) : (
                                            available_fleet.map((device) => (
                                                <tr key={device.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors">
                                                    <td className="py-2.5 px-4">
                                                        <div className="flex items-center gap-2.5">
                                                            <div className="w-7 h-7 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shrink-0 overflow-hidden">
                                                                <HardwareImage
                                                                    src={device.image_clip_url || device.image_url}
                                                                    alt={`${device.brand} ${device.model}`}
                                                                    deviceType={device.device_type}
                                                                    className="w-full h-full object-cover"
                                                                />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <Link
                                                                    href={route('devices.show', device.id)}
                                                                    title={device.asset_tag}
                                                                    className="block truncate font-mono font-medium text-[#0b71ac] dark:text-sky-400 hover:underline"
                                                                >
                                                                    {device.asset_tag}
                                                                </Link>
                                                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[180px]">
                                                                    {device.brand} {device.model}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="py-2.5 px-4 capitalize text-zinc-600 dark:text-zinc-300">
                                                        {device.device_type}
                                                    </td>
                                                    <td className="py-2.5 px-4 text-zinc-600 dark:text-zinc-300 tabular-nums truncate">
                                                        {['laptop', 'desktop'].includes(device.device_type)
                                                            ? `${device.cpu || 'Standard'} · ${device.ram_gb}GB · ${device.storage_gb}GB`
                                                            : device.serial_number || '—'}
                                                    </td>
                                                    <td className="py-2.5 px-4 capitalize text-zinc-700 dark:text-zinc-300">
                                                        <span className="inline-flex items-center gap-1.5">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                                            <span>{(device.condition || 'good').replace('_', ' ')}</span>
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </section>

                    {/* Right (4 cols): Action Queue & Flat Fleet Breakdown */}
                    <div className="lg:col-span-4 space-y-6">
                        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md">
                            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                                <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                    Action Queue
                                </h2>
                            </div>
                            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                {actionQueue.map((item) => (
                                    <li key={item.key}>
                                        <Link
                                            href={item.href}
                                            className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition group"
                                        >
                                            <div className="min-w-0">
                                                <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#0b71ac] dark:group-hover:text-sky-400 truncate">
                                                    {item.label}
                                                </div>
                                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                                    {item.detail}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className={`text-sm font-semibold tabular-nums ${item.tone}`}>
                                                    {item.count}
                                                </span>
                                                <RiArrowRightLine className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#0b71ac]" />
                                            </div>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </section>

                        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md p-4 space-y-4">
                            <div className="flex items-center justify-between">
                                <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                    Fleet Breakdown
                                </h2>
                                <Link
                                    href={route('devices.index')}
                                    className="text-xs font-medium text-[#0b71ac] dark:text-sky-400 hover:underline"
                                >
                                    Catalog
                                </Link>
                            </div>

                            <div className="space-y-2">
                                <div className="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden flex gap-0.5">
                                    {statusSegments.map((seg) =>
                                        seg.count > 0 ? (
                                            <div
                                                key={seg.key}
                                                className={`${seg.color} h-full`}
                                                style={{ width: `${(seg.count / (totalInventory || 1)) * 100}%` }}
                                                title={`${seg.label}: ${seg.count}`}
                                            />
                                        ) : null
                                    )}
                                </div>
                                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                    {statusSegments.map((seg) => (
                                        <Link
                                            key={seg.key}
                                            href={seg.href}
                                            className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 tabular-nums"
                                        >
                                            <span className={`w-1.5 h-1.5 rounded-full ${seg.color}`} />
                                            <span>{seg.label}</span>
                                            <span className="font-medium text-zinc-700 dark:text-zinc-300">{seg.count}</span>
                                        </Link>
                                    ))}
                                </div>
                            </div>

                            <ul className="pt-3 border-t border-zinc-100 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                                {categoryRows.map((cat) => (
                                    <li key={cat.key}>
                                        <Link
                                            href={route('devices.index', { device_type: cat.key })}
                                            className="py-1.5 flex items-center justify-between hover:text-[#0b71ac] dark:hover:text-sky-400 transition"
                                        >
                                            <span className="text-zinc-600 dark:text-zinc-300">{cat.label}</span>
                                            <span className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                                                {cat.count}
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    </div>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
