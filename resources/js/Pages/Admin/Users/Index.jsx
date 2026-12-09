import Modal from '@/Components/Modal';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiAddLine,
    RiCheckLine,
    RiCloseLine,
    RiDeleteBinLine,
    RiEditLine,
    RiForbidLine,
    RiSearchLine,
    RiShieldCheckLine,
    RiShieldKeyholeLine,
    RiUserFollowLine,
} from 'react-icons/ri';

const ROLE_STYLES = {
    admin: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25',
    manager: 'bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 border-[#026eff]/25',
    technician: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
    viewer: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700',
};

const ROLE_LABELS = {
    admin: 'IT Administrator',
    manager: 'IT Asset Manager',
    technician: 'Hardware Technician',
    viewer: 'IT Auditor',
};

export default function AdminUsersIndex({
    users = [],
    stats = {},
    role_matrix = [],
    filters = {},
}) {
    const { auth } = usePage().props;
    const currentUserId = auth?.user?.id;

    const [search, setSearch] = useState(filters.search || '');
    const [roleFilter, setRoleFilter] = useState(filters.role || '');
    const [statusFilter, setStatusFilter] = useState(filters.status || '');
    const [showModal, setShowModal] = useState(false);
    const [editingUser, setEditingUser] = useState(null);

    const form = useForm({
        name: '',
        email: '',
        role: 'manager',
        department: '',
        job_title: '',
        phone: '',
        password: '',
        password_confirmation: '',
    });

    const applyFilters = (overrides = {}) => {
        router.get(
            route('users.index'),
            {
                search: overrides.search !== undefined ? overrides.search : search,
                role: overrides.role !== undefined ? overrides.role : roleFilter,
                status: overrides.status !== undefined ? overrides.status : statusFilter,
            },
            { preserveState: true, preserveScroll: true, replace: true }
        );
    };

    const openCreateModal = () => {
        setEditingUser(null);
        form.reset();
        form.clearErrors();
        form.setData({
            name: '',
            email: '',
            role: 'manager',
            department: '',
            job_title: '',
            phone: '',
            password: '',
            password_confirmation: '',
        });
        setShowModal(true);
    };

    const openEditModal = (u) => {
        setEditingUser(u);
        form.clearErrors();
        form.setData({
            name: u.name || '',
            email: u.email || '',
            role: u.role || 'viewer',
            department: u.department || '',
            job_title: u.job_title || '',
            phone: u.phone || '',
            password: '',
            password_confirmation: '',
        });
        setShowModal(true);
    };

    const submitUser = (e) => {
        e.preventDefault();
        if (editingUser) {
            form.put(route('users.update', editingUser.id), {
                preserveScroll: true,
                onSuccess: () => setShowModal(false),
            });
        } else {
            form.post(route('users.store'), {
                preserveScroll: true,
                onSuccess: () => setShowModal(false),
            });
        }
    };

    const toggleActive = (u) => {
        router.post(route('users.toggle-active', u.id), {}, { preserveScroll: true });
    };

    const deleteUser = (u) => {
        if (!window.confirm(`Permanently delete staff account "${u.name}" (${u.email})?`)) {
            return;
        }
        router.delete(route('users.destroy', u.id), { preserveScroll: true });
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                            Users &amp; RBAC Access Governance
                        </h1>
                        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                            Provision ITAM operator accounts, enforce role-based access controls, and suspend inactive credentials.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-xs font-medium text-white transition cursor-pointer shrink-0"
                    >
                        <RiAddLine className="w-3.5 h-3.5" />
                        <span>Provision Staff User</span>
                    </button>
                </div>
            }
        >
            <Head title="Users & RBAC - ITFleet" />

            <div className="space-y-5">
                {/* KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Total Staff Accounts</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                            {stats.total_users ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Active Accounts</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                            {stats.active_users ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">IT Administrators</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
                            {stats.admins_count ?? 0}
                        </div>
                    </div>
                    <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Deactivated</div>
                        <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-500 dark:text-zinc-400">
                            {stats.inactive_users ?? 0}
                        </div>
                    </div>
                </div>

                {/* Staff Directory Table */}
                <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                    <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                applyFilters({ search });
                            }}
                            className="relative flex-1 min-w-[200px] max-w-sm"
                        >
                            <RiSearchLine className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search name, email, department..."
                                className="w-full pl-8 pr-3 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 focus:border-[#026eff] focus:ring-0"
                            />
                        </form>

                        <div className="flex items-center gap-2">
                            <select
                                value={roleFilter}
                                onChange={(e) => {
                                    setRoleFilter(e.target.value);
                                    applyFilters({ role: e.target.value });
                                }}
                                className="px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-200"
                            >
                                <option value="">All Roles</option>
                                <option value="admin">IT Administrator</option>
                                <option value="manager">IT Asset Manager</option>
                                <option value="technician">Hardware Technician</option>
                                <option value="viewer">IT Auditor</option>
                            </select>

                            <select
                                value={statusFilter}
                                onChange={(e) => {
                                    setStatusFilter(e.target.value);
                                    applyFilters({ status: e.target.value });
                                }}
                                className="px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-200"
                            >
                                <option value="">All Status</option>
                                <option value="active">Active</option>
                                <option value="inactive">Deactivated</option>
                            </select>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                <tr>
                                    <th className="py-2.5 px-4">Operator</th>
                                    <th className="py-2.5 px-4">RBAC Role</th>
                                    <th className="py-2.5 px-4">Department &amp; Title</th>
                                    <th className="py-2.5 px-4">Access Status</th>
                                    <th className="py-2.5 px-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                {users.map((u) => {
                                    const isSelf = u.id === currentUserId;
                                    const isActive = u.is_active !== false;

                                    return (
                                        <tr
                                            key={u.id}
                                            className={`hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition ${
                                                !isActive ? 'opacity-65' : ''
                                            }`}
                                        >
                                            <td className="py-3 px-4">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-7 h-7 rounded-sm bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center text-xs font-semibold shrink-0">
                                                        {u.name?.charAt(0) || 'U'}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
                                                            <span className="truncate">{u.name}</span>
                                                            {isSelf && (
                                                                <span className="px-1.5 py-0.2 rounded-sm bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 border border-[#026eff]/20 text-[10px] font-medium">
                                                                    You
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-zinc-400 truncate">{u.email}</div>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="py-3 px-4">
                                                <span
                                                    className={`px-2 py-0.5 rounded-sm border text-[11px] font-medium ${
                                                        ROLE_STYLES[u.role] || ROLE_STYLES.viewer
                                                    }`}
                                                >
                                                    {ROLE_LABELS[u.role] || u.role}
                                                </span>
                                            </td>

                                            <td className="py-3 px-4">
                                                <div className="text-zinc-800 dark:text-zinc-200">{u.department || '—'}</div>
                                                <div className="text-[11px] text-zinc-400">{u.job_title || 'Standard Staff'}</div>
                                            </td>

                                            <td className="py-3 px-4">
                                                <span
                                                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border text-[11px] font-medium ${
                                                        isActive
                                                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                                                            : 'bg-zinc-200/70 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-500'
                                                    }`}
                                                >
                                                    <span
                                                        className={`w-1.5 h-1.5 rounded-full ${
                                                            isActive ? 'bg-emerald-500' : 'bg-zinc-400'
                                                        }`}
                                                    />
                                                    <span>{isActive ? 'Active' : 'Deactivated'}</span>
                                                </span>
                                            </td>

                                            <td className="py-3 px-4 text-right">
                                                <div className="inline-flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditModal(u)}
                                                        className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-[#026eff] hover:border-[#026eff] transition cursor-pointer"
                                                        title="Edit user & role"
                                                    >
                                                        <RiEditLine className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isSelf}
                                                        onClick={() => toggleActive(u)}
                                                        className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-amber-600 hover:border-amber-400 transition cursor-pointer disabled:opacity-40"
                                                        title={isActive ? 'Deactivate account' : 'Reactivate account'}
                                                    >
                                                        {isActive ? (
                                                            <RiForbidLine className="w-3.5 h-3.5" />
                                                        ) : (
                                                            <RiUserFollowLine className="w-3.5 h-3.5 text-emerald-600" />
                                                        )}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isSelf}
                                                        onClick={() => deleteUser(u)}
                                                        className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-rose-600 hover:border-rose-400 transition cursor-pointer disabled:opacity-40"
                                                        title="Delete user account"
                                                    >
                                                        <RiDeleteBinLine className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Enterprise RBAC Permission Matrix */}
                <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <RiShieldKeyholeLine className="w-4 h-4 text-[#026eff]" />
                            <div>
                                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                    Enterprise RBAC Permission Matrix
                                </h2>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                    Server-enforced capabilities across all ITFleet operational roles.
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                <tr>
                                    <th className="py-2.5 px-5">System Capability</th>
                                    <th className="py-2.5 px-4 text-center">IT Admin</th>
                                    <th className="py-2.5 px-4 text-center">Asset Manager</th>
                                    <th className="py-2.5 px-4 text-center">Technician</th>
                                    <th className="py-2.5 px-4 text-center">IT Auditor</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                {role_matrix.map((row) => (
                                    <tr key={row.capability}>
                                        <td className="py-2.5 px-5 font-medium text-zinc-800 dark:text-zinc-200">
                                            {row.capability}
                                        </td>
                                        {['admin', 'manager', 'technician', 'viewer'].map((roleKey) => (
                                            <td key={roleKey} className="py-2.5 px-4 text-center">
                                                {row[roleKey] ? (
                                                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-sm bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                                        <RiCheckLine className="w-3.5 h-3.5" />
                                                    </span>
                                                ) : (
                                                    <span className="text-zinc-300 dark:text-zinc-700">&mdash;</span>
                                                )}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Provision / Edit User Modal */}
            <Modal show={showModal} onClose={() => setShowModal(false)} maxWidth="lg">
                <form onSubmit={submitUser} className="p-6 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {editingUser ? `Edit Operator: ${editingUser.name}` : 'Provision New Staff Operator'}
                        </h3>
                        <button
                            type="button"
                            onClick={() => setShowModal(false)}
                            className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                        >
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Full Name *
                            </label>
                            <input
                                type="text"
                                required
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                            {form.errors.name && <p className="text-[11px] text-rose-500 mt-1">{form.errors.name}</p>}
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Work Email *
                            </label>
                            <input
                                type="email"
                                required
                                value={form.data.email}
                                onChange={(e) => form.setData('email', e.target.value)}
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                            {form.errors.email && <p className="text-[11px] text-rose-500 mt-1">{form.errors.email}</p>}
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                RBAC Role *
                            </label>
                            <select
                                value={form.data.role}
                                onChange={(e) => form.setData('role', e.target.value)}
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            >
                                <option value="admin">IT Administrator (Full Access)</option>
                                <option value="manager">IT Asset Manager (Operations &amp; Procurement)</option>
                                <option value="technician">Hardware Technician (Maintenance Only)</option>
                                <option value="viewer">IT Auditor (Read-Only &amp; Compliance)</option>
                            </select>
                            {form.errors.role && <p className="text-[11px] text-rose-500 mt-1">{form.errors.role}</p>}
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Department
                            </label>
                            <input
                                type="text"
                                value={form.data.department}
                                onChange={(e) => form.setData('department', e.target.value)}
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Job Title
                            </label>
                            <input
                                type="text"
                                value={form.data.job_title}
                                onChange={(e) => form.setData('job_title', e.target.value)}
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Phone
                            </label>
                            <input
                                type="text"
                                value={form.data.phone}
                                onChange={(e) => form.setData('phone', e.target.value)}
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                {editingUser ? 'New Password (leave blank to keep)' : 'Password *'}
                            </label>
                            <input
                                type="password"
                                required={!editingUser}
                                value={form.data.password}
                                onChange={(e) => form.setData('password', e.target.value)}
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                            {form.errors.password && (
                                <p className="text-[11px] text-rose-500 mt-1">{form.errors.password}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Confirm Password
                            </label>
                            <input
                                type="password"
                                required={!editingUser}
                                value={form.data.password_confirmation}
                                onChange={(e) => form.setData('password_confirmation', e.target.value)}
                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                        <button
                            type="button"
                            onClick={() => setShowModal(false)}
                            className="px-3.5 py-2 rounded-sm border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="px-4 py-2 rounded-sm border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                        >
                            {form.processing ? 'Saving...' : editingUser ? 'Save Changes' : 'Create User'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AuthenticatedLayout>
    );
}
