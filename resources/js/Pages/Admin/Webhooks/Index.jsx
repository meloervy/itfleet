import Modal from '@/Components/Modal';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiAddLine,
    RiCloseLine,
    RiDeleteBinLine,
    RiSendPlaneLine,
    RiWebhookLine,
} from 'react-icons/ri';

export default function WebhooksIndex({ webhooks = [], supported_events = [] }) {
    const { flash } = usePage().props;
    const [showModal, setShowModal] = useState(false);

    const form = useForm({
        name: '',
        url: '',
        secret: '',
        events: ['asset.state_changed', 'stockroom.low_stock'],
        is_active: true,
    });

    const toggleEvent = (event) => {
        const list = form.data.events || [];
        if (list.includes(event)) {
            form.setData(
                'events',
                list.filter((e) => e !== event)
            );
        } else {
            form.setData('events', [...list, event]);
        }
    };

    const submit = (e) => {
        e.preventDefault();
        form.post(route('webhooks.store'), {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setShowModal(false);
            },
        });
    };

    return (
        <AuthenticatedLayout header="Outbound Signed Webhooks">
            <Head title="Webhooks" />

            <div className="space-y-6">
                {flash?.webhook_secret && (
                    <div className="p-3.5 rounded-sm border border-emerald-500/40 bg-emerald-500/10 text-xs space-y-1">
                        <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                            Signing Secret (HMAC-SHA256) — Copy now, it is stored encrypted and will not be shown again:
                        </div>
                        <code className="block font-mono text-zinc-900 dark:text-zinc-100 break-all">
                            {flash.webhook_secret}
                        </code>
                    </div>
                )}

                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                            <RiWebhookLine className="w-4 h-4 text-[#026eff] dark:text-sky-400" />
                            <span>Webhook Event Subscriptions</span>
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Deliveries are queued with exponential backoff and signed via <code className="px-1 bg-zinc-100 dark:bg-zinc-800">X-ITFleet-Signature</code> (HMAC-SHA256).
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#026eff] hover:bg-[#025ce0] text-white text-xs font-medium cursor-pointer"
                    >
                        <RiAddLine className="w-3.5 h-3.5" />
                        <span>Add Webhook</span>
                    </button>
                </div>

                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                            <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400">
                                <tr>
                                    <th className="px-4 py-2.5 text-left font-medium">Name &amp; Endpoint</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Subscribed Events</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Status</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Last Delivery</th>
                                    <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                {webhooks.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                                            No outbound webhook endpoints configured yet.
                                        </td>
                                    </tr>
                                ) : (
                                    webhooks.map((hook) => (
                                        <tr key={hook.id}>
                                            <td className="px-4 py-2.5">
                                                <div className="font-medium text-zinc-900 dark:text-zinc-100">{hook.name}</div>
                                                <div className="text-[11px] font-mono text-zinc-500 truncate max-w-md">{hook.url}</div>
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <div className="flex flex-wrap gap-1">
                                                    {(hook.events || []).map((ev) => (
                                                        <span
                                                            key={ev}
                                                            className="px-1.5 py-0.5 rounded-sm bg-zinc-100 dark:bg-zinc-800 font-mono text-[10px] text-zinc-700 dark:text-zinc-300"
                                                        >
                                                            {ev}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <span
                                                    className={`px-1.5 py-0.5 rounded-sm border text-[10px] font-semibold uppercase ${
                                                        hook.is_active
                                                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                                                            : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                                                    }`}
                                                >
                                                    {hook.is_active ? 'Active' : 'Paused'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 text-zinc-500">
                                                {hook.last_status_code ? `HTTP ${hook.last_status_code}` : 'Never'}
                                                {hook.failure_count > 0 ? ` (${hook.failure_count} failures)` : ''}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => router.post(route('webhooks.test', hook.id), {}, { preserveScroll: true })}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-zinc-200 dark:border-zinc-700 text-[11px] hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                                                        title="Send Test Delivery"
                                                    >
                                                        <RiSendPlaneLine className="w-3 h-3" />
                                                        <span>Test</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (window.confirm(`Delete webhook "${hook.name}"?`)) {
                                                                router.delete(route('webhooks.destroy', hook.id), { preserveScroll: true });
                                                            }
                                                        }}
                                                        className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                                                    >
                                                        <RiDeleteBinLine className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <Modal show={showModal} onClose={() => setShowModal(false)} maxWidth="md">
                <form onSubmit={submit} className="p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Register Outbound Webhook</h3>
                        <button type="button" onClick={() => setShowModal(false)} className="p-1 text-zinc-400 cursor-pointer">
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="space-y-3 text-xs">
                        <div>
                            <label className="block font-medium mb-1">Name</label>
                            <input
                                type="text"
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                placeholder="e.g. ServiceNow CMDB Listener"
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                required
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Target URL</label>
                            <input
                                type="url"
                                value={form.data.url}
                                onChange={(e) => form.setData('url', e.target.value)}
                                placeholder="https://hooks.example.com/itfleet"
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                required
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Signing Secret (Optional, auto-generated if empty)</label>
                            <input
                                type="text"
                                value={form.data.secret}
                                onChange={(e) => form.setData('secret', e.target.value)}
                                placeholder="Min 16 characters"
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono"
                            />
                        </div>
                        <div>
                            <span className="block font-medium mb-1">Subscribed Events</span>
                            <div className="flex flex-wrap gap-1.5">
                                {supported_events.map((ev) => {
                                    const active = (form.data.events || []).includes(ev);
                                    return (
                                        <label
                                            key={ev}
                                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm border font-mono text-[11px] cursor-pointer ${
                                                active
                                                    ? 'bg-[#026eff]/10 border-[#026eff]/40 text-[#026eff]'
                                                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-500'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={active}
                                                onChange={() => toggleEvent(ev)}
                                                className="rounded-sm"
                                            />
                                            <span>{ev}</span>
                                        </label>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                        <button type="button" onClick={() => setShowModal(false)} className="px-3 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 text-xs cursor-pointer">
                            Cancel
                        </button>
                        <button type="submit" disabled={form.processing} className="px-3 py-1.5 rounded-sm bg-[#026eff] text-white text-xs font-medium cursor-pointer">
                            Save Subscription
                        </button>
                    </div>
                </form>
            </Modal>
        </AuthenticatedLayout>
    );
}
