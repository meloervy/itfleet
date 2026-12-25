import BrandLogo from '@/Components/Devices/BrandLogo';
import { resolveOsLogo } from '@/lib/brandLogos';
import { Link } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiApps2Line,
    RiArrowRightLine,
    RiCheckLine,
    RiFileCopyLine,
    RiKey2Line,
    RiSearchLine,
} from 'react-icons/ri';

export default function DeviceSoftwarePanel({
    device,
    compact = false,
    onViewAllSoftware,
    copiedField,
    onCopy,
}) {
    const sw = device.software_info || {};
    const status = device.system_status || {};
    const apps = Array.isArray(sw.installed_apps) ? sw.installed_apps : [];
    const licenseAssignments = Array.isArray(
        device.active_assignment?.employee?.active_license_assignments
    )
        ? device.active_assignment.employee.active_license_assignments
        : [];

    const [appSearch, setAppSearch] = useState('');

    if (!device.software_info && licenseAssignments.length === 0) {
        return null;
    }

    const osLogo = resolveOsLogo(sw.os_name);
    const filteredApps = apps.filter((app) => {
        if (!appSearch.trim()) {
            return true;
        }
        const q = appSearch.toLowerCase();
        return (
            String(app.name || '').toLowerCase().includes(q) ||
            String(app.vendor || '').toLowerCase().includes(q) ||
            String(app.version || '').toLowerCase().includes(q)
        );
    });

    const uptimeDisplay = status.uptime_hours !== undefined && status.uptime_hours !== null
        ? `${status.uptime_hours}h`
        : '—';

    return (
        <div className="space-y-5">
            <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-5">
                <div className="flex items-center justify-between pb-3.5 border-b border-zinc-100 dark:border-zinc-800 mb-4 gap-3">
                    <div>
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            Software Information
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Operating system build, license identifier, installations, and runtime uptime
                        </p>
                    </div>
                    {compact && onViewAllSoftware && (
                        <button
                            type="button"
                            onClick={onViewAllSoftware}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#026eff] dark:text-sky-400 hover:underline shrink-0 cursor-pointer"
                        >
                            <span>View all software</span>
                            <RiArrowRightLine className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                {/* Top OS + Stat Callouts */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
                    <div className="flex items-center gap-3 min-w-0">
                        <BrandLogo
                            src={osLogo.src}
                            alt={sw.os_name || 'Operating System'}
                            fallbackLabel={osLogo.label}
                            size="lg"
                        />
                        <div className="min-w-0">
                            <span className="text-[11px] text-zinc-400 dark:text-zinc-500 block">
                                {osLogo.label}
                            </span>
                            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {sw.os_name || 'Not Reported'}
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {sw.os_edition || sw.os_architecture || 'Enterprise OS'}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 md:border-l md:border-zinc-100 dark:md:border-zinc-800 md:pl-4">
                        <span className="text-2xl font-semibold tabular-nums text-[#026eff] dark:text-sky-400 leading-none">
                            {sw.installations_count ?? apps.length}
                        </span>
                        <div>
                            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                Installations
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                {sw.dependencies_count !== undefined && sw.dependencies_count !== null
                                    ? `${sw.dependencies_count} Dependencies`
                                    : `${apps.length} cataloged apps`}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 md:border-l md:border-zinc-100 dark:md:border-zinc-800 md:pl-4">
                        <span className="text-2xl font-semibold tabular-nums text-[#026eff] dark:text-sky-400 leading-none">
                            {uptimeDisplay}
                        </span>
                        <div>
                            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                Uptime
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                {status.uptime_label || (status.connectivity === 'offline' ? 'Endpoint offline' : 'Active')}
                            </p>
                        </div>
                    </div>
                </div>

                {/* OS Metadata Grid */}
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 text-xs">
                    <div className="min-w-0">
                        <dt className="text-[11px] text-zinc-400 dark:text-zinc-500">OS Version / Build</dt>
                        <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100 mt-1 truncate">
                            {sw.os_version || '—'}
                        </dd>
                    </div>

                    <div className="min-w-0">
                        <dt className="text-[11px] text-zinc-400 dark:text-zinc-500">OS Serial / License ID</dt>
                        <dd className="mt-1 flex items-center gap-1.5 min-w-0">
                            <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                {sw.os_serial || '—'}
                            </span>
                            {sw.os_serial && onCopy && (
                                <button
                                    type="button"
                                    onClick={() => onCopy(sw.os_serial, 'os_serial')}
                                    aria-label="Copy OS serial"
                                    className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer shrink-0"
                                >
                                    {copiedField === 'os_serial' ? (
                                        <RiCheckLine className="w-3.5 h-3.5 text-emerald-500" />
                                    ) : (
                                        <RiFileCopyLine className="w-3.5 h-3.5" />
                                    )}
                                </button>
                            )}
                        </dd>
                    </div>

                    <div className="min-w-0">
                        <dt className="text-[11px] text-zinc-400 dark:text-zinc-500">Computer Description</dt>
                        <dd className="font-medium text-zinc-900 dark:text-zinc-100 mt-1 line-clamp-2">
                            {sw.description || '—'}
                        </dd>
                    </div>
                </dl>
            </div>

            {!compact && (
                <>
                    {/* Installed Software Inventory */}
                    <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        <div className="p-5 border-b border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <RiApps2Line className="w-4 h-4 text-zinc-400 shrink-0" />
                                <div>
                                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                        Installed Software Inventory ({apps.length})
                                    </h3>
                                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                        Key packages reported by endpoint agent
                                    </p>
                                </div>
                            </div>
                            {apps.length > 5 && (
                                <div className="relative w-full sm:w-56">
                                    <RiSearchLine className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={appSearch}
                                        onChange={(e) => setAppSearch(e.target.value)}
                                        placeholder="Filter applications..."
                                        className="w-full text-xs pl-8 pr-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-[#026eff]"
                                    />
                                </div>
                            )}
                        </div>

                        {filteredApps.length === 0 ? (
                            <div className="py-8 text-center text-xs text-zinc-400 dark:text-zinc-500">
                                {apps.length === 0
                                    ? 'No installed applications reported for this device.'
                                    : 'No applications match your filter.'}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                                    <thead className="bg-zinc-50/70 dark:bg-zinc-950/40">
                                        <tr>
                                            <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                                Application
                                            </th>
                                            <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                                Vendor
                                            </th>
                                            <th className="px-5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                                Version
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                                        {filteredApps.map((app, idx) => (
                                            <tr key={`${app.name}-${idx}`} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 transition">
                                                <td className="px-5 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                                                    {app.name}
                                                </td>
                                                <td className="px-5 py-2.5 text-zinc-600 dark:text-zinc-400">
                                                    {app.vendor || '—'}
                                                </td>
                                                <td className="px-5 py-2.5 font-mono text-zinc-600 dark:text-zinc-300 tabular-nums">
                                                    {app.version || '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    {/* Assigned Custodian Software Licenses */}
                    <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-5">
                        <div className="flex items-center justify-between pb-3.5 border-b border-zinc-100 dark:border-zinc-800 mb-3 gap-2">
                            <div className="flex items-center gap-2">
                                <RiKey2Line className="w-4 h-4 text-[#026eff] dark:text-sky-400 shrink-0" />
                                <div>
                                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                        Assigned Custodian Licenses ({licenseAssignments.length})
                                    </h3>
                                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                        {device.active_assignment?.employee
                                            ? `Active SaaS & volume entitlements assigned to ${device.active_assignment.employee.name}`
                                            : 'Assign a custodian to view linked software license seats'}
                                    </p>
                                </div>
                            </div>
                            <Link
                                href={route('licenses.index')}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#026eff] dark:text-sky-400 hover:underline shrink-0"
                            >
                                <span>Manage licenses</span>
                                <RiArrowRightLine className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {licenseAssignments.length === 0 ? (
                            <p className="text-xs text-zinc-400 dark:text-zinc-500 py-4 text-center">
                                {device.active_assignment?.employee
                                    ? 'No software license seats are currently assigned to this custodian.'
                                    : 'No active custodian assigned to this asset.'}
                            </p>
                        ) : (
                            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                                {licenseAssignments.map((assignment) => {
                                    const lic = assignment.license;
                                    if (!lic) {
                                        return null;
                                    }
                                    return (
                                        <div key={assignment.id} className="py-2.5 flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                                    {lic.name}
                                                </p>
                                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5 capitalize">
                                                    {lic.vendor} &middot; {lic.category}
                                                </p>
                                            </div>
                                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0 capitalize">
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                                {lic.status || 'active'}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
