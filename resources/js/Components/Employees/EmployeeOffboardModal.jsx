import Checkbox from '@/Components/Checkbox';
import CustomSelect from '@/Components/CustomSelect';
import DangerButton from '@/Components/DangerButton';
import InputLabel from '@/Components/InputLabel';
import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import { Link } from '@inertiajs/react';
import {
    RiAlertLine,
    RiCheckLine,
    RiCloseLine,
    RiKey2Line,
    RiShieldCheckLine,
    RiSparkling2Line,
} from 'react-icons/ri';

export default function EmployeeOffboardModal({
    offboardTarget,
    offboardForm,
    setOffboardForm,
    offboardSubmitting,
    offboardError,
    offboardResult,
    onClose,
    onSubmit,
}) {
    return (
        <Modal show={Boolean(offboardTarget)} onClose={onClose} maxWidth="lg">
            <div className="p-6">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
                    <div>
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                            Offboard &amp; Reclaim Assets &mdash; {offboardTarget?.name}
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {offboardTarget?.department} &bull;{' '}
                            {offboardTarget?.role_profile?.name || 'No Role Profile'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition cursor-pointer"
                        aria-label="Close offboarding modal"
                    >
                        <RiCloseLine className="w-4 h-4" />
                    </button>
                </div>

                {!offboardResult ? (
                    <form onSubmit={onSubmit} className="mt-4 space-y-4">
                        <div className="p-3.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 space-y-2.5 text-xs">
                            <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                                Custody Items to Reclaim
                            </div>
                            {(offboardTarget?.active_assignments?.length || 0) > 0 && (
                                <div className="space-y-1.5">
                                    <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                                        Hardware Assets ({offboardTarget.active_assignments.length})
                                    </div>
                                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
                                        {offboardTarget.active_assignments.map((asg) => (
                                            <div
                                                key={asg.id}
                                                className="flex items-center justify-between gap-2 px-3 py-2"
                                            >
                                                <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                                    {asg.device?.brand} {asg.device?.model}
                                                </span>
                                                <div className="flex items-center gap-2 shrink-0 text-[11px]">
                                                    <span className="capitalize text-[#026eff] dark:text-sky-400">
                                                        {asg.device?.device_type}
                                                    </span>
                                                    <span className="font-mono text-zinc-500 dark:text-zinc-400">
                                                        {asg.device?.asset_tag}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {(offboardTarget?.active_license_assignments?.length || 0) > 0 && (
                                <div className="space-y-1.5 pt-1">
                                    <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                                        Active Software Seats ({offboardTarget.active_license_assignments.length})
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {offboardTarget.active_license_assignments.map((licAsg) => (
                                            <span
                                                key={licAsg.id}
                                                className="inline-flex items-center gap-1 text-[11px] text-zinc-700 dark:text-zinc-300"
                                            >
                                                <RiKey2Line className="w-3 h-3 text-[#026eff] dark:text-sky-400" />
                                                <span>{licAsg.license?.name}</span>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <InputLabel value="Offboarding Reason *" className="mb-1.5" />
                                <CustomSelect
                                    value={offboardForm.reason}
                                    onChange={(val) => setOffboardForm((prev) => ({ ...prev, reason: val }))}
                                    options={[
                                        { value: 'resignation', label: 'Resignation / Separation' },
                                        { value: 'role_transition', label: 'Role Transition / Transfer' },
                                        { value: 'hardware_upgrade', label: 'Hardware Refresh / Upgrade' },
                                        { value: 'contract_end', label: 'Contract End' },
                                        { value: 'other', label: 'Other' },
                                    ]}
                                />
                            </div>
                            <div>
                                <InputLabel value="Returned Hardware Condition *" className="mb-1.5" />
                                <CustomSelect
                                    value={offboardForm.condition}
                                    onChange={(val) => setOffboardForm((prev) => ({ ...prev, condition: val }))}
                                    options={[
                                        { value: 'excellent', label: 'Excellent (Like New)' },
                                        { value: 'good', label: 'Good (Ready for Recirculation)' },
                                        { value: 'fair', label: 'Fair (Functional / Minor Wear)' },
                                        { value: 'needs_repair', label: 'Needs Repair (Route to Maintenance)' },
                                    ]}
                                />
                            </div>
                        </div>

                        {offboardForm.condition === 'needs_repair' && (
                            <div className="p-3 rounded-md border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                                <RiAlertLine className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>
                                    Hardware marked <span className="font-semibold">Needs Repair</span> will be routed directly to the{' '}
                                    <span className="font-semibold">Maintenance</span> stage with status{' '}
                                    <span className="font-mono">in_repair</span> rather than the available stockroom pool.
                                </span>
                            </div>
                        )}

                        <div className="space-y-2.5 p-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/40">
                            <label className="flex items-center gap-2.5 cursor-pointer text-xs text-zinc-700 dark:text-zinc-200">
                                <Checkbox
                                    checked={offboardForm.wipe_confirmed}
                                    onChange={(e) =>
                                        setOffboardForm((prev) => ({ ...prev, wipe_confirmed: e.target.checked }))
                                    }
                                />
                                <span>Data wipe &amp; sanitization verified (NIST SP 800-88 / ISO 19770-1)</span>
                            </label>

                            {(offboardTarget?.active_license_assignments?.length || 0) > 0 && (
                                <label className="flex items-center gap-2.5 cursor-pointer text-xs text-zinc-700 dark:text-zinc-200">
                                    <Checkbox
                                        checked={offboardForm.revoke_licenses}
                                        onChange={(e) =>
                                            setOffboardForm((prev) => ({ ...prev, revoke_licenses: e.target.checked }))
                                        }
                                    />
                                    <span>
                                        Revoke all active software license seats ({offboardTarget.active_license_assignments.length})
                                    </span>
                                </label>
                            )}
                        </div>

                        <div>
                            <InputLabel htmlFor="offboard_notes" value="Offboarding Audit Notes" />
                            <textarea
                                id="offboard_notes"
                                rows={2}
                                value={offboardForm.notes}
                                onChange={(e) => setOffboardForm((prev) => ({ ...prev, notes: e.target.value }))}
                                placeholder="Charger returned, SSD sanitized, accessories accounted for..."
                                className="mt-1.5 block w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 py-2 px-3 focus:outline-none focus:border-[#026eff] focus:ring-0"
                            />
                        </div>

                        {offboardError && (
                            <div className="p-3 rounded-md border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
                                {offboardError}
                            </div>
                        )}

                        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2">
                            <SecondaryButton type="button" onClick={onClose}>
                                Cancel
                            </SecondaryButton>
                            <DangerButton type="submit" disabled={offboardSubmitting}>
                                {offboardSubmitting ? 'Reclaiming...' : 'Confirm Offboard & Reclaim'}
                            </DangerButton>
                        </div>
                    </form>
                ) : (
                    <div className="mt-4 space-y-4">
                        <div className="p-3.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
                            <RiCheckLine className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                            <div>
                                <div className="font-semibold">Offboarding Complete</div>
                                <div className="mt-0.5">{offboardResult.message}</div>
                            </div>
                        </div>

                        {(offboardResult.reclaimed_devices?.length || 0) > 0 && (
                            <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                                    Reclaimed Hardware ({offboardResult.reclaimed_devices.length})
                                </div>
                                <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-md overflow-hidden">
                                    {offboardResult.reclaimed_devices.map((dev) => (
                                        <div key={dev.id} className="p-2.5 flex items-center justify-between gap-2 text-xs bg-white dark:bg-zinc-950/40">
                                            <div className="min-w-0">
                                                <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 mr-2">
                                                    {dev.asset_tag}
                                                </span>
                                                <span className="text-zinc-700 dark:text-zinc-300">
                                                    {dev.brand} {dev.model}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0 text-[11px]">
                                                <span className="capitalize font-medium text-emerald-700 dark:text-emerald-400">
                                                    {dev.lifecycle_stage}
                                                </span>
                                                <span className="capitalize text-zinc-500 dark:text-zinc-400">
                                                    &middot; {dev.status.replace('_', ' ')}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {(offboardResult.revoked_licenses?.length || 0) > 0 && (
                            <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                                    Revoked Software Seats ({offboardResult.revoked_licenses.length})
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {offboardResult.revoked_licenses.map((lic) => (
                                        <span
                                            key={lic.assignment_id}
                                            className="inline-flex items-center gap-1 text-[11px] text-zinc-700 dark:text-zinc-300"
                                        >
                                            <RiShieldCheckLine className="w-3.5 h-3.5 text-emerald-500" />
                                            <span>{lic.license_name}</span>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {(offboardResult.circulation_matches?.length || 0) > 0 && (
                            <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                                    Immediate Recirculation Opportunities
                                </div>
                                <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-md max-h-48 overflow-y-auto">
                                    {offboardResult.circulation_matches.map((m) => (
                                        <div key={m.employee_id} className="p-2.5 flex items-center justify-between gap-3 text-xs bg-white dark:bg-zinc-950/40">
                                            <div className="min-w-0">
                                                <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                                    {m.name}
                                                </div>
                                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                                    {m.department} &bull; {m.role_name} &bull; {m.priority_reason}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="text-[#026eff] dark:text-sky-400 text-[11px] font-semibold tabular-nums">
                                                    {Math.round(m.match_score * 100)}% fit
                                                </span>
                                                <Link
                                                    href={route('match.index', { employee_id: m.employee_id })}
                                                    onClick={onClose}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#026eff] hover:bg-[#0258d1] text-white text-[11px] font-medium transition"
                                                >
                                                    <RiSparkling2Line className="w-3 h-3" />
                                                    <span>Reassign</span>
                                                </Link>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex justify-end">
                            <PrimaryButton type="button" onClick={onClose}>
                                Done
                            </PrimaryButton>
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
}
