import CustomSelect from '@/Components/CustomSelect';
import { formatDisplayDate, formatPhp } from '@/lib/formatters';
import { Link } from '@inertiajs/react';
import {
    RiArchiveLine,
    RiCheckLine,
    RiEqualizerLine,
    RiExchangeLine,
    RiToolsLine,
    RiUser3Line,
} from 'react-icons/ri';

const fitTextClass = (score) => {
    const s = Number(score);
    if (s >= 0.8) {
        return 'text-emerald-700 dark:text-emerald-400';
    }
    if (s >= 0.65) {
        return 'text-[#026eff] dark:text-sky-400';
    }
    return 'text-rose-700 dark:text-rose-400';
};

export default function DeviceCustodySidebar({
    device,
    employees = [],
    isAdminOrManager,
    isCompute,
    canViewFinancials,
    assignData,
    setAssignData,
    assignProcessing,
    unassignProcessing,
    onDirectAssign,
    onDirectUnassign,
    onOpenReclaim,
}) {
    const custodian = device.active_assignment?.employee;

    return (
        <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-20 self-start">
            <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-5">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 pb-3 border-b border-zinc-100 dark:border-zinc-800 mb-4">
                    Current Custodian
                </h2>
                {custodian ? (
                    <div className="space-y-3">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold flex items-center justify-center text-xs shrink-0">
                                {custodian.name?.substring(0, 2).toUpperCase() || 'EM'}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm truncate">
                                    {custodian.name}
                                </div>
                                <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                    {custodian.department}
                                </div>
                            </div>
                        </div>

                        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs gap-2">
                            <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                                Assigned {formatDisplayDate(device.active_assignment.assigned_at)}
                            </span>
                            {device.active_assignment.match_score !== null && device.active_assignment.match_score !== undefined && (
                                <span className={`font-medium text-xs tabular-nums ${fitTextClass(device.active_assignment.match_score)}`}>
                                    {Math.round(device.active_assignment.match_score * 100)}% Fit
                                    {Number(device.active_assignment.match_score) < 0.65 ? ' · Mismatch' : ''}
                                </span>
                            )}
                        </div>

                        {isAdminOrManager && (
                            <div className="space-y-2 pt-1">
                                <button
                                    type="button"
                                    onClick={onOpenReclaim}
                                    className="w-full py-2 px-3 rounded-md border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-medium transition cursor-pointer inline-flex items-center justify-center gap-1.5"
                                >
                                    <RiExchangeLine className="w-3.5 h-3.5" />
                                    <span>Reclaim &amp; Sanitize</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={onDirectUnassign}
                                    disabled={unassignProcessing}
                                    className="w-full py-2 px-3 rounded-md border border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-medium transition cursor-pointer disabled:opacity-50"
                                >
                                    {unassignProcessing ? 'Unassigning...' : 'Unassign from Custodian'}
                                </button>
                            </div>
                        )}
                    </div>
                ) : device.status === 'retired' ? (
                    <div className="py-2 text-center space-y-2.5">
                        <div className="w-9 h-9 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 flex items-center justify-center mx-auto">
                            <RiArchiveLine className="w-4 h-4" />
                        </div>
                        <div>
                            <div className="font-medium text-zinc-900 dark:text-zinc-100 text-sm">Decommissioned</div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                Asset retired from active circulation and not assignable.
                            </p>
                        </div>
                    </div>
                ) : device.status === 'in_repair' ? (
                    <div className="py-2 text-center space-y-2.5">
                        <div className="w-9 h-9 rounded-md border border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                            <RiToolsLine className="w-4 h-4" />
                        </div>
                        <div>
                            <div className="font-medium text-zinc-900 dark:text-zinc-100 text-sm">Under Servicing</div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                Currently in maintenance queue and unavailable for checkout.
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="py-2 text-center space-y-3">
                        <div className="w-9 h-9 rounded-md border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                            <RiCheckLine className="w-4 h-4" />
                        </div>
                        <div>
                            <div className="font-medium text-zinc-900 dark:text-zinc-100 text-sm">Available in Pool</div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                Idle in stockroom inventory and unassigned.
                            </p>
                        </div>
                        {isAdminOrManager && device.status === 'available' && employees.length > 0 && (
                            <form onSubmit={onDirectAssign} className="pt-2 space-y-2 text-left">
                                <CustomSelect
                                    value={assignData.employee_id}
                                    onChange={(val) => setAssignData('employee_id', val)}
                                    placeholder="Select employee to assign..."
                                    options={employees.map((emp) => ({
                                        value: String(emp.id),
                                        label: `${emp.name} (${emp.department})`,
                                    }))}
                                />
                                <button
                                    type="submit"
                                    disabled={assignProcessing || !assignData.employee_id}
                                    className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-md border border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-white text-xs font-medium transition disabled:opacity-50 cursor-pointer"
                                >
                                    <RiUser3Line className="w-3.5 h-3.5" />
                                    <span>{assignProcessing ? 'Assigning...' : 'Assign Directly'}</span>
                                </button>
                            </form>
                        )}
                        {isAdminOrManager && isCompute && (
                            <Link
                                href={route('match.index')}
                                className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-md border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-white text-xs font-medium transition"
                            >
                                <RiEqualizerLine className="w-3.5 h-3.5" />
                                <span>Assign via Match Engine</span>
                            </Link>
                        )}
                    </div>
                )}
            </div>

            <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-5">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 pb-3 border-b border-zinc-100 dark:border-zinc-800 mb-3">
                    Quick Asset Summary
                </h2>
                <dl className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                    <div className="py-2 flex items-center justify-between gap-2">
                        <dt className="text-zinc-500 dark:text-zinc-400">Category</dt>
                        <dd className="font-medium text-zinc-900 dark:text-zinc-100 capitalize">{device.device_type}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                        <dt className="text-zinc-500 dark:text-zinc-400">Lifecycle Phase</dt>
                        <dd className="font-medium text-zinc-900 dark:text-zinc-100 capitalize">{device.lifecycle_stage}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                        <dt className="text-zinc-500 dark:text-zinc-400">Physical Condition</dt>
                        <dd className="font-medium text-zinc-900 dark:text-zinc-100 capitalize">{(device.condition || 'good').replace('_', ' ')}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                        <dt className="text-zinc-500 dark:text-zinc-400">Warranty</dt>
                        <dd className="font-medium text-zinc-900 dark:text-zinc-100 capitalize tabular-nums">
                            {device.warranty_expiry
                                ? formatDisplayDate(device.warranty_expiry)
                                : (device.warranty_status || 'None').replace('_', ' ')}
                        </dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                        <dt className="text-zinc-500 dark:text-zinc-400">Location</dt>
                        <dd className="font-medium text-zinc-900 dark:text-zinc-100 text-right truncate max-w-[170px]">
                            {device.location || 'Pool Stock'}
                        </dd>
                    </div>
                    {device.stockroom && (
                        <div className="py-2 flex items-center justify-between gap-2">
                            <dt className="text-zinc-500 dark:text-zinc-400">Stockroom</dt>
                            <dd className="font-medium text-zinc-900 dark:text-zinc-100 text-right truncate max-w-[170px]">
                                {device.stockroom.code} &mdash; {device.stockroom.name}
                            </dd>
                        </div>
                    )}
                    {device.asset_uuid && (
                        <div className="py-2 flex items-center justify-between gap-2">
                            <dt className="text-zinc-500 dark:text-zinc-400">Asset UUID</dt>
                            <dd className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 truncate max-w-[160px]" title={device.asset_uuid}>
                                {device.asset_uuid}
                            </dd>
                        </div>
                    )}
                    {device.eol_date && (
                        <div className="py-2 flex items-center justify-between gap-2">
                            <dt className="text-zinc-500 dark:text-zinc-400">End of Life (EOL)</dt>
                            <dd className="font-medium text-zinc-900 dark:text-zinc-100 tabular-nums flex items-center gap-1.5">
                                <span>{formatDisplayDate(device.eol_date)}</span>
                                {device.eol_status && device.eol_status !== 'none' && (
                                    <span className={`text-[11px] font-medium capitalize ${
                                        device.eol_status === 'expired'
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : device.eol_status === 'expiring_soon'
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-emerald-600 dark:text-emerald-400'
                                    }`}>
                                        ({device.eol_status.replace('_', ' ')})
                                    </span>
                                )}
                            </dd>
                        </div>
                    )}
                    {device.eos_date && (
                        <div className="py-2 flex items-center justify-between gap-2">
                            <dt className="text-zinc-500 dark:text-zinc-400">End of Support</dt>
                            <dd className="font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">
                                {formatDisplayDate(device.eos_date)}
                            </dd>
                        </div>
                    )}
                    {device.last_audited_at && (
                        <div className="py-2 flex items-center justify-between gap-2">
                            <dt className="text-zinc-500 dark:text-zinc-400">Last Physical Audit</dt>
                            <dd className="font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">
                                {formatDisplayDate(device.last_audited_at)}
                            </dd>
                        </div>
                    )}
                    {device.sanitization_certificate && (
                        <div className="py-2 flex items-center justify-between gap-2">
                            <dt className="text-zinc-500 dark:text-zinc-400">Sanitization Cert</dt>
                            <dd className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 truncate max-w-[160px]" title={device.sanitization_certificate}>
                                {device.sanitization_certificate}
                            </dd>
                        </div>
                    )}
                    {device.loss_incident_id && (
                        <div className="py-2 flex items-center justify-between gap-2">
                            <dt className="text-zinc-500 dark:text-zinc-400">Loss Incident ID</dt>
                            <dd className="font-mono text-[11px] text-rose-700 dark:text-rose-400 truncate max-w-[160px]" title={device.loss_incident_id}>
                                {device.loss_incident_id}
                            </dd>
                        </div>
                    )}
                    <div className="py-2 flex items-center justify-between gap-2">
                        <dt className="text-zinc-500 dark:text-zinc-400">Acquired</dt>
                        <dd className="font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {device.purchase_date ? formatDisplayDate(device.purchase_date) : (device.year_acquired || '—')}
                        </dd>
                    </div>
                    {canViewFinancials && (
                        <div className="pt-2.5 flex items-center justify-between gap-2">
                            <dt className="text-zinc-500 dark:text-zinc-400">Book Value</dt>
                            <dd className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {formatPhp(device.current_book_value)}
                            </dd>
                        </div>
                    )}
                </dl>
            </div>
        </div>
    );
}
