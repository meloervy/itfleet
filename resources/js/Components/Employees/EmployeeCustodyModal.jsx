import Modal from '@/Components/Modal';
import SecondaryButton from '@/Components/SecondaryButton';
import { Link, router } from '@inertiajs/react';
import { RiCloseLine, RiExchangeLine, RiFileDownloadLine } from 'react-icons/ri';

export default function EmployeeCustodyModal({
    custodyTarget,
    isAdminOrManager,
    onClose,
    onOpenOffboard,
}) {
    const hardwareItems = custodyTarget?.active_assignments || [];
    const licenseItems = custodyTarget?.active_license_assignments || [];

    return (
        <Modal show={Boolean(custodyTarget)} onClose={onClose} maxWidth="lg">
            <div className="p-6">
                <div className="flex items-start justify-between pb-4 border-b border-zinc-100 dark:border-zinc-800">
                    <div>
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                            Assets &amp; Licenses Custody &mdash; {custodyTarget?.name}
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {custodyTarget?.department} &bull;{' '}
                            {custodyTarget?.role_profile?.name || 'No Role Profile'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close custody modal"
                        className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition cursor-pointer"
                    >
                        <RiCloseLine className="w-4 h-4" />
                    </button>
                </div>

                <div className="mt-4 space-y-5 max-h-[65vh] overflow-y-auto pr-1">
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                                Assigned Hardware ({hardwareItems.length})
                            </h3>
                        </div>

                        {hardwareItems.length === 0 ? (
                            <p className="text-xs text-zinc-400 dark:text-zinc-500 py-3 rounded-md border border-dashed border-zinc-200 dark:border-zinc-800 text-center">
                                No hardware assets currently assigned.
                            </p>
                        ) : (
                            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-md border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                                {hardwareItems.map((asg) => (
                                    <div key={asg.id} className="p-3 flex items-center justify-between gap-3 bg-white dark:bg-zinc-950/40">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <Link
                                                    href={route('devices.show', asg.device?.id)}
                                                    className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:text-[#026eff] dark:hover:text-sky-400 truncate"
                                                >
                                                    {asg.device?.brand} {asg.device?.model}
                                                </Link>
                                                <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                                                    {asg.device?.asset_tag}
                                                </span>
                                                <span className="capitalize text-[11px] text-[#026eff] dark:text-sky-400">
                                                    {asg.device?.device_type}
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                                                {asg.device?.spec_summary}
                                            </div>
                                            {Array.isArray(asg.accessories) && asg.accessories.length > 0 && (
                                                <div className="flex flex-wrap gap-1 mt-1.5">
                                                    {asg.accessories.map((acc) => (
                                                        <span
                                                            key={acc}
                                                            className="px-1.5 py-0.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-[10px] text-zinc-600 dark:text-zinc-300"
                                                        >
                                                            {acc}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {isAdminOrManager && (
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <a
                                                    href={route('custody.receipt', asg.id)}
                                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-500 transition"
                                                    title="Download Custody Receipt PDF"
                                                >
                                                    <RiFileDownloadLine className="w-3 h-3" />
                                                    <span>Receipt</span>
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.post(
                                                            route('employees.unassign', custodyTarget.id),
                                                            { assignment_id: asg.id },
                                                            { preserveScroll: true }
                                                        )
                                                    }
                                                    className="px-2.5 py-1 rounded-md border border-rose-500/25 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                                                >
                                                    Unassign
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                                Software Licenses ({licenseItems.length})
                            </h3>
                            <Link
                                href={route('licenses.index')}
                                className="text-[11px] font-medium text-[#026eff] dark:text-sky-400 hover:underline"
                            >
                                Manage Licenses &rarr;
                            </Link>
                        </div>

                        {licenseItems.length === 0 ? (
                            <p className="text-xs text-zinc-400 dark:text-zinc-500 py-3 rounded-md border border-dashed border-zinc-200 dark:border-zinc-800 text-center">
                                No active software license seats assigned.
                            </p>
                        ) : (
                            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-md border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                                {licenseItems.map((licAsg) => (
                                    <div key={licAsg.id} className="p-3 flex items-center justify-between gap-3 bg-white dark:bg-zinc-950/40">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                                    {licAsg.license?.name}
                                                </span>
                                                <span className="capitalize text-[11px] text-zinc-500 dark:text-zinc-400">
                                                    &middot; {licAsg.license?.license_type}
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                                {licAsg.license?.vendor} &bull; {licAsg.license?.category}
                                            </div>
                                        </div>

                                        {isAdminOrManager && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.post(
                                                        route('licenses.revoke', licAsg.id),
                                                        {},
                                                        { preserveScroll: true }
                                                    )
                                                }
                                                className="px-2.5 py-1 rounded-md border border-rose-500/25 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer shrink-0"
                                            >
                                                Revoke
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <div>
                        {isAdminOrManager && (hardwareItems.length > 0 || licenseItems.length > 0) && (
                            <button
                                type="button"
                                onClick={() => onOpenOffboard(custodyTarget)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/15 text-xs font-medium transition cursor-pointer"
                            >
                                <RiExchangeLine className="w-3.5 h-3.5" />
                                <span>Offboard &amp; Reclaim All</span>
                            </button>
                        )}
                    </div>
                    <SecondaryButton type="button" onClick={onClose}>
                        Close
                    </SecondaryButton>
                </div>
            </div>
        </Modal>
    );
}
