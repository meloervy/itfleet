import Modal from '@/Components/Modal';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiAlertLine,
    RiCheckDoubleLine,
    RiCloseLine,
    RiComputerLine,
    RiKey2Line,
    RiMacbookLine,
} from 'react-icons/ri';

function formatDate(value) {
    if (!value) {
        return '—';
    }
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
        return '—';
    }
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function SelfServiceIndex({ employee, assigned_devices = [], assigned_licenses = [] }) {
    const [reportTarget, setReportTarget] = useState(null);

    const reportForm = useForm({
        loss_incident_id: '',
        notes: '',
    });

    const submitReport = (e) => {
        e.preventDefault();
        if (!reportTarget) {
            return;
        }
        reportForm.post(route('self-service.report-lost', reportTarget.id), {
            preserveScroll: true,
            onSuccess: () => {
                reportForm.reset();
                setReportTarget(null);
            },
        });
    };

    return (
        <AuthenticatedLayout header="My Assets & Self-Service">
            <Head title="My Assets" />

            <div className="space-y-6">
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                            <RiMacbookLine className="w-4 h-4 text-[#026eff] dark:text-sky-400" />
                            <span>Employee Asset Portal</span>
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                            {employee
                                ? `${employee.name} · ${employee.department}${employee.role_profile ? ` · ${employee.role_profile.name}` : ''}`
                                : 'No employee directory profile is currently linked to this account.'}
                        </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                        <div>
                            <span className="text-zinc-400 block text-[11px]">Hardware</span>
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                {assigned_devices.length} Assigned
                            </span>
                        </div>
                        <div className="h-6 w-px bg-zinc-200 dark:bg-zinc-800" />
                        <div>
                            <span className="text-zinc-400 block text-[11px]">Software</span>
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                {assigned_licenses.length} Active Seats
                            </span>
                        </div>
                    </div>
                </div>

                {/* Assigned Hardware */}
                <div className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                        <RiComputerLine className="w-4 h-4" />
                        <span>Assigned Hardware</span>
                    </h3>

                    {assigned_devices.length === 0 ? (
                        <div className="bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-sm p-6 text-center text-xs text-zinc-500">
                            No hardware devices are currently checked out to you.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {assigned_devices.map(({ assignment_id, assigned_at, device }) => (
                                <div
                                    key={assignment_id}
                                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4 space-y-3"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="px-1.5 py-0.5 rounded-sm bg-zinc-100 dark:bg-zinc-800 font-mono text-[10px] font-semibold text-zinc-700 dark:text-zinc-300">
                                                    {device?.asset_tag}
                                                </span>
                                                <span className="text-[11px] uppercase text-zinc-500">
                                                    {device?.device_type}
                                                </span>
                                            </div>
                                            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-1">
                                                {device?.brand} {device?.model}
                                            </h4>
                                            <p className="text-[11px] text-zinc-500 mt-0.5">
                                                Serial: {device?.serial_number || '—'} · Assigned {formatDate(assigned_at)}
                                            </p>
                                        </div>
                                        {device?.loss_incident_id && (
                                            <span className="px-2 py-0.5 rounded-sm bg-rose-500/10 border border-rose-500/30 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                                Incident: {device.loss_incident_id}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 text-xs">
                                        <span className="text-[11px] text-zinc-500">
                                            Last Attested: {formatDate(device?.last_attested_at)}
                                        </span>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.post(route('self-service.attest', device.id), {}, { preserveScroll: true })
                                                }
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium cursor-pointer"
                                            >
                                                <RiCheckDoubleLine className="w-3.5 h-3.5" />
                                                <span>Confirm Possession</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setReportTarget(device)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-medium cursor-pointer"
                                            >
                                                <RiAlertLine className="w-3.5 h-3.5" />
                                                <span>Report Lost / Stolen</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Assigned Software Licenses */}
                <div className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                        <RiKey2Line className="w-4 h-4" />
                        <span>Assigned Software &amp; SaaS Seats</span>
                    </h3>

                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm overflow-hidden">
                        <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                            <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400">
                                <tr>
                                    <th className="px-4 py-2.5 text-left font-medium">Software</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Vendor</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Type</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Assigned</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                {assigned_licenses.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                                            No software seats assigned.
                                        </td>
                                    </tr>
                                ) : (
                                    assigned_licenses.map((item) => (
                                        <tr key={item.id}>
                                            <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                                                {item.license?.name}
                                            </td>
                                            <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300">
                                                {item.license?.vendor}
                                            </td>
                                            <td className="px-4 py-2.5 uppercase font-mono text-[11px] text-zinc-500">
                                                {item.license?.license_type}
                                            </td>
                                            <td className="px-4 py-2.5 text-zinc-500 tabular-nums">
                                                {formatDate(item.assigned_at)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <Modal show={Boolean(reportTarget)} onClose={() => setReportTarget(null)} maxWidth="md">
                <form onSubmit={submitReport} className="p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                        <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">
                            Report Lost or Stolen Asset &mdash; {reportTarget?.asset_tag}
                        </h3>
                        <button type="button" onClick={() => setReportTarget(null)} className="p-1 text-zinc-400 cursor-pointer">
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="space-y-3 text-xs">
                        <div>
                            <label className="block font-medium mb-1">Incident Reference ID (Optional)</label>
                            <input
                                type="text"
                                value={reportForm.data.loss_incident_id}
                                onChange={(e) => reportForm.setData('loss_incident_id', e.target.value)}
                                placeholder="Auto-generated if left blank"
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono"
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Details / Last Known Location</label>
                            <textarea
                                rows={3}
                                value={reportForm.data.notes}
                                onChange={(e) => reportForm.setData('notes', e.target.value)}
                                placeholder="Describe when and where the device was last seen..."
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                required
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                        <button type="button" onClick={() => setReportTarget(null)} className="px-3 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 text-xs cursor-pointer">
                            Cancel
                        </button>
                        <button type="submit" disabled={reportForm.processing} className="px-3 py-1.5 rounded-sm bg-rose-600 text-white text-xs font-medium cursor-pointer">
                            Submit Security Incident
                        </button>
                    </div>
                </form>
            </Modal>
        </AuthenticatedLayout>
    );
}
