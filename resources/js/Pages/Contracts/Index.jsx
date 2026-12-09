import CustomSelect from '@/Components/CustomSelect';
import Modal from '@/Components/Modal';
import Pagination from '@/Components/Pagination';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatPhp } from '@/lib/formatters';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiAddLine,
    RiCloseLine,
    RiDeleteBinLine,
    RiEditLine,
    RiFileTextLine,
    RiSearchLine,
} from 'react-icons/ri';

const STATUS_BADGES = {
    draft: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
    active: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
    expiring_soon: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
    expired: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20',
    cancelled: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border-zinc-200 dark:border-zinc-700',
};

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

export default function ContractsIndex({ contracts, vendors = [], owners = [], stats = {}, filters = {} }) {
    const { auth } = usePage().props;
    const isAdminOrManager = ['admin', 'manager'].includes(auth?.user?.role);

    const [search, setSearch] = useState(filters.search || '');
    const [status, setStatus] = useState(filters.status || '');
    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState(null);

    const form = useForm({
        contract_number: '',
        title: '',
        vendor_id: '',
        contract_type: 'msa',
        status: 'active',
        start_date: new Date().toISOString().split('T')[0],
        end_date: '',
        notice_days: 60,
        auto_renew: false,
        annual_value: 0,
        owner_user_id: auth?.user?.id ? String(auth.user.id) : '',
        notes: '',
    });

    const applyFilters = (overrides = {}) => {
        router.get(
            route('contracts.index'),
            {
                search: overrides.search !== undefined ? overrides.search : search,
                status: overrides.status !== undefined ? overrides.status : status,
            },
            { preserveState: true, preserveScroll: true, replace: true }
        );
    };

    const openCreate = () => {
        setEditing(null);
        form.reset();
        form.setData({
            contract_number: '',
            title: '',
            vendor_id: '',
            contract_type: 'msa',
            status: 'active',
            start_date: new Date().toISOString().split('T')[0],
            end_date: '',
            notice_days: 60,
            auto_renew: false,
            annual_value: 0,
            owner_user_id: auth?.user?.id ? String(auth.user.id) : '',
            notes: '',
        });
        setShowModal(true);
    };

    const openEdit = (contract) => {
        setEditing(contract);
        form.setData({
            contract_number: contract.contract_number || '',
            title: contract.title || '',
            vendor_id: contract.vendor_id ? String(contract.vendor_id) : '',
            contract_type: contract.contract_type || 'msa',
            status: contract.status || 'active',
            start_date: contract.start_date ? String(contract.start_date).slice(0, 10) : '',
            end_date: contract.end_date ? String(contract.end_date).slice(0, 10) : '',
            notice_days: contract.notice_days ?? 60,
            auto_renew: Boolean(contract.auto_renew),
            annual_value: contract.annual_value ?? 0,
            owner_user_id: contract.owner_user_id ? String(contract.owner_user_id) : '',
            notes: contract.notes || '',
        });
        setShowModal(true);
    };

    const submit = (e) => {
        e.preventDefault();
        if (editing) {
            form.put(route('contracts.update', editing.id), {
                preserveScroll: true,
                onSuccess: () => setShowModal(false),
            });
        } else {
            form.post(route('contracts.store'), {
                preserveScroll: true,
                onSuccess: () => setShowModal(false),
            });
        }
    };

    return (
        <AuthenticatedLayout header="Contract Lifecycle Management">
            <Head title="Contracts" />

            <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Total Contracts</div>
                        <div className="mt-1.5 text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {stats.total_contracts ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Active</div>
                        <div className="mt-1.5 text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {stats.active_contracts ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">In Notice Window</div>
                        <div className="mt-1.5 text-2xl font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                            {stats.expiring_soon ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Annual Value</div>
                        <div className="mt-1.5 text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {stats.financials_restricted ? 'Restricted' : formatPhp(stats.total_annual_value ?? 0)}
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <RiSearchLine className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
                                placeholder="Search contract #, title, or vendor..."
                                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                            />
                        </div>
                        <div className="w-44">
                            <CustomSelect
                                value={status}
                                onChange={(val) => {
                                    setStatus(val);
                                    applyFilters({ status: val });
                                }}
                                options={[
                                    { value: '', label: 'All Statuses' },
                                    { value: 'active', label: 'Active' },
                                    { value: 'expiring_soon', label: 'Expiring Soon' },
                                    { value: 'draft', label: 'Draft' },
                                    { value: 'expired', label: 'Expired' },
                                    { value: 'cancelled', label: 'Cancelled' },
                                ]}
                            />
                        </div>
                    </div>
                    {isAdminOrManager && (
                        <button
                            type="button"
                            onClick={openCreate}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#026eff] hover:bg-[#025ce0] text-white text-xs font-medium cursor-pointer"
                        >
                            <RiAddLine className="w-3.5 h-3.5" />
                            <span>New Contract</span>
                        </button>
                    )}
                </div>

                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                            <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400">
                                <tr>
                                    <th className="px-4 py-2.5 text-left font-medium">Contract</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Type</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Vendor</th>
                                    <th className="px-4 py-2.5 text-left font-medium">End Date / Opt-Out</th>
                                    <th className="px-4 py-2.5 text-left font-medium">Status</th>
                                    {!stats.financials_restricted && (
                                        <th className="px-4 py-2.5 text-right font-medium">Annual Value</th>
                                    )}
                                    {isAdminOrManager && <th className="px-4 py-2.5 text-right font-medium">Actions</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                {(contracts?.data || []).length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                                            No contracts recorded yet.
                                        </td>
                                    </tr>
                                ) : (
                                    contracts.data.map((contract) => (
                                        <tr key={contract.id}>
                                            <td className="px-4 py-2.5">
                                                <div className="font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                                                    <RiFileTextLine className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                                    <span>{contract.title}</span>
                                                </div>
                                                <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                                                    {contract.contract_number}
                                                    {contract.auto_renew ? ' · Auto-Renew' : ''}
                                                </div>
                                            </td>
                                            <td className="px-4 py-2.5 uppercase font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                                                {contract.contract_type}
                                            </td>
                                            <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300">
                                                {contract.vendor?.name || '—'}
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <div className="text-zinc-900 dark:text-zinc-100 tabular-nums">
                                                    {formatDate(contract.end_date)}
                                                </div>
                                                {contract.opt_out_deadline && (
                                                    <div className="text-[11px] text-zinc-500 tabular-nums">
                                                        Notice by {formatDate(contract.opt_out_deadline)} ({contract.notice_days}d)
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <span
                                                    className={`px-1.5 py-0.5 rounded-sm border text-[10px] font-semibold uppercase ${
                                                        STATUS_BADGES[contract.status] || STATUS_BADGES.active
                                                    }`}
                                                >
                                                    {contract.status.replace('_', ' ')}
                                                </span>
                                            </td>
                                            {!stats.financials_restricted && (
                                                <td className="px-4 py-2.5 text-right font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">
                                                    {formatPhp(contract.annual_value ?? 0)}
                                                </td>
                                            )}
                                            {isAdminOrManager && (
                                                <td className="px-4 py-2.5 text-right">
                                                    <div className="inline-flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEdit(contract)}
                                                            className="p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                                                        >
                                                            <RiEditLine className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (window.confirm(`Delete ${contract.contract_number}?`)) {
                                                                    router.delete(route('contracts.destroy', contract.id), {
                                                                        preserveScroll: true,
                                                                    });
                                                                }
                                                            }}
                                                            className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                                                        >
                                                            <RiDeleteBinLine className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    {contracts?.links && (
                        <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800">
                            <Pagination links={contracts.links} />
                        </div>
                    )}
                </div>
            </div>

            <Modal show={showModal} onClose={() => setShowModal(false)} maxWidth="lg">
                <form onSubmit={submit} className="p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {editing ? `Edit ${editing.contract_number}` : 'New Legal / Vendor Contract'}
                        </h3>
                        <button type="button" onClick={() => setShowModal(false)} className="p-1 text-zinc-400 cursor-pointer">
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                            <label className="block font-medium mb-1">Contract Number (Optional)</label>
                            <input
                                type="text"
                                value={form.data.contract_number}
                                onChange={(e) => form.setData('contract_number', e.target.value)}
                                placeholder="Auto-generated if blank"
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Title</label>
                            <input
                                type="text"
                                value={form.data.title}
                                onChange={(e) => form.setData('title', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                required
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Vendor</label>
                            <CustomSelect
                                value={form.data.vendor_id}
                                onChange={(val) => form.setData('vendor_id', val)}
                                options={[
                                    { value: '', label: 'Select vendor...' },
                                    ...vendors.map((v) => ({ value: String(v.id), label: v.name })),
                                ]}
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Contract Type</label>
                            <CustomSelect
                                value={form.data.contract_type}
                                onChange={(val) => form.setData('contract_type', val)}
                                options={[
                                    { value: 'msa', label: 'MSA' },
                                    { value: 'ela', label: 'ELA' },
                                    { value: 'lease', label: 'Hardware Lease' },
                                    { value: 'warranty', label: 'Warranty' },
                                    { value: 'support', label: 'Support' },
                                    { value: 'saas', label: 'SaaS Subscription' },
                                ]}
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Start Date</label>
                            <input
                                type="date"
                                value={form.data.start_date}
                                onChange={(e) => form.setData('start_date', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                required
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">End Date</label>
                            <input
                                type="date"
                                value={form.data.end_date}
                                onChange={(e) => form.setData('end_date', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Opt-Out Notice Window (Days)</label>
                            <input
                                type="number"
                                min={0}
                                max={365}
                                value={form.data.notice_days}
                                onChange={(e) => form.setData('notice_days', Number(e.target.value))}
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Annual Value</label>
                            <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={form.data.annual_value}
                                onChange={(e) => form.setData('annual_value', Number(e.target.value))}
                                className="w-full px-2.5 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                            />
                        </div>
                        <div>
                            <label className="block font-medium mb-1">Owner</label>
                            <CustomSelect
                                value={form.data.owner_user_id}
                                onChange={(val) => form.setData('owner_user_id', val)}
                                options={owners.map((u) => ({ value: String(u.id), label: u.name }))}
                            />
                        </div>
                        <div className="flex items-center pt-5">
                            <label className="inline-flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.data.auto_renew}
                                    onChange={(e) => form.setData('auto_renew', e.target.checked)}
                                    className="rounded-sm border-zinc-300 text-[#026eff]"
                                />
                                <span>Auto-renews unless cancelled within notice window</span>
                            </label>
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                        <button
                            type="button"
                            onClick={() => setShowModal(false)}
                            className="px-3 py-1.5 rounded-sm border border-zinc-300 dark:border-zinc-700 text-xs cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="px-3 py-1.5 rounded-sm bg-[#026eff] text-white text-xs font-medium cursor-pointer"
                        >
                            {editing ? 'Save Contract' : 'Create Contract'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AuthenticatedLayout>
    );
}
