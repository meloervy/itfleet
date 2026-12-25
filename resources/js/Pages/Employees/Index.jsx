import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import CustomSelect from '@/Components/CustomSelect';
import DangerButton from '@/Components/DangerButton';
import Dropdown from '@/Components/Dropdown';
import EmployeeCustodyModal from '@/Components/Employees/EmployeeCustodyModal';
import EmployeeFormModal from '@/Components/Employees/EmployeeFormModal';
import EmployeeImportCsvModal from '@/Components/Employees/EmployeeImportCsvModal';
import EmployeeOffboardModal from '@/Components/Employees/EmployeeOffboardModal';
import Modal from '@/Components/Modal';
import Pagination from '@/Components/Pagination';
import ResizableTh from '@/Components/ResizableTh';
import SecondaryButton from '@/Components/SecondaryButton';
import { useResizableColumns } from '@/Hooks/useResizableColumns';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import { useEffect, useRef, useState } from 'react';
import {
    RiAddLine,
    RiArrowDownSLine,
    RiCloseLine,
    RiComputerLine,
    RiDownload2Line,
    RiEditLine,
    RiExchangeLine,
    RiExternalLinkLine,
    RiFilePdfLine,
    RiFilter3Line,
    RiKey2Line,
    RiLinkUnlink,
    RiMore2Fill,
    RiRefreshLine,
    RiSearchLine,
    RiShieldCheckLine,
    RiSparkling2Line,
    RiUpload2Line,
    RiUser3Line,
} from 'react-icons/ri';

const DEFAULT_AVATAR = '/user/default-profile-picture.png';

const resolveAvatarUrl = (emp) => {
    if (!emp) {
        return DEFAULT_AVATAR;
    }
    if (emp.profile_picture_url) {
        return emp.profile_picture_url;
    }
    if (emp.profile_picture?.startsWith('public/')) {
        return '/' + emp.profile_picture.slice(7);
    }
    return emp.profile_picture || DEFAULT_AVATAR;
};

export default function EmployeesIndex({ employees, role_profiles = [], onboarding_kits = [], departments = [], stats = {}, filters = {} }) {
    const { auth } = usePage().props;
    const user = auth?.user;
    const isAdminOrManager = ['admin', 'manager'].includes(user?.role);

    const [search, setSearch] = useState(filters.search || '');
    const [department, setDepartment] = useState(filters.department || '');
    const [roleProfileId, setRoleProfileId] = useState(filters.role_profile_id ? String(filters.role_profile_id) : '');
    const [hardwareStatus, setHardwareStatus] = useState(filters.hardware_status || '');
    const [wrapText, setWrapText] = useState(false);
    const [openMenuId, setOpenMenuId] = useState(null);

    const [showModal, setShowModal] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [showKitModal, setShowKitModal] = useState(false);
    const kitForm = useForm({
        kit_id: onboarding_kits[0]?.id ? String(onboarding_kits[0].id) : '',
        employee_id: '',
    });

    const submitProvisionKit = (e) => {
        e.preventDefault();
        if (!kitForm.data.kit_id || !kitForm.data.employee_id) {
            return;
        }
        kitForm.post(route('onboarding-kits.provision', kitForm.data.kit_id), {
            preserveScroll: true,
            onSuccess: () => {
                setShowKitModal(false);
                kitForm.setData('employee_id', '');
            },
        });
    };
    const [editingEmp, setEditingEmp] = useState(null);
    const [filePreview, setFilePreview] = useState(null);
    const [unassignTarget, setUnassignTarget] = useState(null);
    const [custodyTargetId, setCustodyTargetId] = useState(null);
    const custodyTarget = employees.data.find((e) => e.id === custodyTargetId) || null;

    const [offboardTarget, setOffboardTarget] = useState(null);
    const [offboardForm, setOffboardForm] = useState({
        reason: 'resignation',
        condition: 'good',
        wipe_confirmed: false,
        revoke_licenses: true,
        notes: '',
    });
    const [offboardSubmitting, setOffboardSubmitting] = useState(false);
    const [offboardError, setOffboardError] = useState(null);
    const [offboardResult, setOffboardResult] = useState(null);

    const fileInputRef = useRef(null);
    const csvInputRef = useRef(null);
    const isFirstRender = useRef(true);

    const initialWidths = {
        employee: 205,
        department: 130,
        role_profile: 150,
        hardware: 225,
        specs: 165,
        date: 105,
        actions: 110,
    };

    const { widths, startResize, autoExpandCol, resetWidths, resizingCol } = useResizableColumns(
        initialWidths,
        'employees_table_v7'
    );

    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({
        name: '',
        department: '',
        role_profile_id: '',
        profile_picture: '',
        profile_picture_file: null,
        notes: '',
    });

    const { post: postUnassign, processing: unassigning } = useForm({});

    const {
        data: importData,
        setData: setImportData,
        post: postImport,
        processing: importingCsv,
        errors: importErrors,
        reset: resetImport,
        clearErrors: clearImportErrors,
    } = useForm({
        file: null,
    });

    const openImportModal = () => {
        resetImport();
        clearImportErrors();
        if (csvInputRef.current) {
            csvInputRef.current.value = '';
        }
        setShowImportModal(true);
    };

    const closeImportModal = () => {
        setShowImportModal(false);
        resetImport();
        clearImportErrors();
    };

    const handleImportSubmit = (e) => {
        e.preventDefault();
        postImport(route('employees.import.csv'), {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => closeImportModal(),
        });
    };

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }

        const timer = setTimeout(() => {
            router.get(
                route('employees.index'),
                {
                    search,
                    department,
                    role_profile_id: roleProfileId,
                    hardware_status: hardwareStatus,
                    sort: filters?.sort,
                    direction: filters?.direction,
                },
                { preserveState: true, replace: true, preserveScroll: true }
            );
        }, 300);

        return () => clearTimeout(timer);
    }, [search, department, roleProfileId, hardwareStatus]);

    useEffect(() => {
        if (!openMenuId) {
            return undefined;
        }
        const handleClickOutside = (e) => {
            if (!e.target.closest('[data-emp-menu]')) {
                setOpenMenuId(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [openMenuId]);

    const handleSort = (sortKey) => {
        const currentSort = filters.sort || 'name';
        const currentDirection = filters.direction || 'asc';
        const nextDirection = currentSort === sortKey && currentDirection === 'asc' ? 'desc' : 'asc';

        router.get(
            route('employees.index'),
            {
                search,
                department,
                role_profile_id: roleProfileId,
                hardware_status: hardwareStatus,
                sort: sortKey,
                direction: nextDirection,
            },
            { preserveState: true, replace: true }
        );
    };

    const handleFilter = (e) => {
        e?.preventDefault();
        router.get(
            route('employees.index'),
            {
                search,
                department,
                role_profile_id: roleProfileId,
                hardware_status: hardwareStatus,
                sort: filters?.sort,
                direction: filters?.direction,
            },
            { preserveState: true, replace: true }
        );
    };

    const clearFilters = () => {
        setSearch('');
        setDepartment('');
        setRoleProfileId('');
        setHardwareStatus('');
        router.get(route('employees.index'));
    };

    const openCreateModal = () => {
        setEditingEmp(null);
        reset();
        clearErrors();
        setFilePreview(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        setShowModal(true);
    };

    const openEditModal = (emp) => {
        setOpenMenuId(null);
        setEditingEmp(emp);
        clearErrors();
        setData({
            name: emp.name || '',
            department: emp.department || '',
            role_profile_id: emp.role_profile_id ? String(emp.role_profile_id) : '',
            profile_picture: emp.profile_picture || '',
            profile_picture_file: null,
            notes: emp.notes || '',
        });
        setFilePreview(resolveAvatarUrl(emp));
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        setShowModal(true);
    };

    const closeModal = () => {
        setShowModal(false);
        setEditingEmp(null);
        setFilePreview(null);
        reset();
        clearErrors();
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) {
            return;
        }
        setData('profile_picture_file', file);
        const reader = new FileReader();
        reader.onloadend = () => setFilePreview(reader.result);
        reader.readAsDataURL(file);
    };

    const handleClearAvatar = () => {
        setData((prev) => ({
            ...prev,
            profile_picture: 'public/user/default-profile-picture.png',
            profile_picture_file: null,
        }));
        setFilePreview(DEFAULT_AVATAR);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (editingEmp) {
            post(route('employees.update', editingEmp.id), {
                preserveScroll: true,
                forceFormData: true,
                onSuccess: () => closeModal(),
            });
        } else {
            post(route('employees.store'), {
                preserveScroll: true,
                forceFormData: true,
                onSuccess: () => closeModal(),
            });
        }
    };

    const confirmUnassign = () => {
        if (!unassignTarget) {
            return;
        }
        postUnassign(route('employees.unassign', unassignTarget.id), {
            preserveScroll: true,
            onSuccess: () => setUnassignTarget(null),
        });
    };

    const openOffboardModal = (emp) => {
        setOpenMenuId(null);
        setCustodyTargetId(null);
        setOffboardTarget(emp);
        setOffboardForm({
            reason: 'resignation',
            condition: 'good',
            wipe_confirmed: false,
            revoke_licenses: true,
            notes: '',
        });
        setOffboardError(null);
        setOffboardResult(null);
    };

    const closeOffboardModal = () => {
        setOffboardTarget(null);
        setOffboardError(null);
        setOffboardResult(null);
    };

    const handleOffboardSubmit = async (e) => {
        e.preventDefault();
        if (!offboardTarget || offboardSubmitting) {
            return;
        }

        setOffboardSubmitting(true);
        setOffboardError(null);

        try {
            const res = await axios.post(
                route('employees.offboard', offboardTarget.id),
                offboardForm,
                { headers: { Accept: 'application/json' } }
            );
            setOffboardResult(res.data);
            router.reload({ only: ['employees', 'stats'] });
        } catch (err) {
            const msg =
                err.response?.data?.message ||
                Object.values(err.response?.data?.errors || {})[0]?.[0] ||
                'Failed to offboard employee and reclaim assets.';
            setOffboardError(msg);
        } finally {
            setOffboardSubmitting(false);
        }
    };

    const activeFilterCount = [search, department, roleProfileId, hardwareStatus].filter(Boolean).length;

    const totalWorkforce = stats?.total ?? employees.total ?? 0;
    const assignedCount = stats?.assigned ?? 0;
    const assignedPct = stats?.assigned_percentage ?? 0;
    const unassignedCount = stats?.unassigned ?? 0;
    const profiledCount = stats?.with_profile ?? 0;

    return (
        <AuthenticatedLayout
            header={
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                            Employees
                        </h1>
                        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Workforce roster, workload profiles, and hardware custodianship.
                        </p>
                    </div>
                    {isAdminOrManager && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Dropdown>
                                <Dropdown.Trigger>
                                    <button
                                        type="button"
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                                    >
                                        <span>Import / Export</span>
                                        <RiArrowDownSLine className="w-3.5 h-3.5 text-zinc-400" />
                                    </button>
                                </Dropdown.Trigger>
                                <Dropdown.Content align="right" width="48">
                                    <Dropdown.Button icon={RiUpload2Line} onClick={openImportModal}>
                                        Import CSV
                                    </Dropdown.Button>
                                    <Dropdown.Divider />
                                    <a
                                        href={route('employees.export.csv')}
                                        className="flex items-center gap-2 w-full px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 rounded-sm transition"
                                    >
                                        <RiDownload2Line className="w-3.5 h-3.5 opacity-75" />
                                        <span>Export CSV</span>
                                    </a>
                                    <a
                                        href={route('employees.export.pdf')}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-2 w-full px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 rounded-sm transition"
                                    >
                                        <RiFilePdfLine className="w-3.5 h-3.5 opacity-75" />
                                        <span>Export PDF</span>
                                    </a>
                                </Dropdown.Content>
                            </Dropdown>

                            {onboarding_kits.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setShowKitModal(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                                >
                                    <RiShieldCheckLine className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span>Provision Kit</span>
                                </button>
                            )}

                            <Link
                                href={route('match.index')}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition"
                            >
                                <RiSparkling2Line className="w-3.5 h-3.5 text-[#026eff] dark:text-sky-400" />
                                <span>Smart Match</span>
                            </Link>
                            <button
                                type="button"
                                onClick={openCreateModal}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-xs font-medium text-white transition cursor-pointer"
                            >
                                <RiAddLine className="w-3.5 h-3.5" />
                                <span>Add Employee</span>
                            </button>
                        </div>
                    )}
                </div>
            }
        >
            <Head title="Employees - ITFleet" />

            {/* Unified Metric Strip */}
            <div className="bg-zinc-200 dark:bg-zinc-800 rounded-md border border-zinc-200 dark:border-zinc-800 grid grid-cols-2 lg:grid-cols-4 gap-px mb-5 overflow-hidden">
                <div className="p-4 bg-white dark:bg-zinc-900">
                    <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Total Workforce
                    </div>
                    <div className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums">
                        {totalWorkforce}
                    </div>
                    <div className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                        {departments.length} departments active
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => setHardwareStatus((prev) => (prev === 'assigned' ? '' : 'assigned'))}
                    className={`text-left p-4 transition cursor-pointer ${
                        hardwareStatus === 'assigned'
                            ? 'bg-emerald-50 dark:bg-emerald-950/30'
                            : 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                    }`}
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Assigned Hardware
                        </span>
                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {assignedPct}%
                        </span>
                    </div>
                    <div className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums">
                        {assignedCount}
                    </div>
                    <div className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                        {hardwareStatus === 'assigned' ? 'Filtered to assigned' : 'Click to filter assigned'}
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => setHardwareStatus((prev) => (prev === 'unassigned' ? '' : 'unassigned'))}
                    className={`text-left p-4 transition cursor-pointer ${
                        hardwareStatus === 'unassigned'
                            ? 'bg-amber-50 dark:bg-amber-950/30'
                            : 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                    }`}
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Awaiting Hardware
                        </span>
                        {unassignedCount > 0 && (
                            <span className="w-2 h-2 rounded-full bg-amber-500" />
                        )}
                    </div>
                    <div className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums">
                        {unassignedCount}
                    </div>
                    <div className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                        {hardwareStatus === 'unassigned' ? 'Filtered to unassigned' : 'Click to filter unassigned'}
                    </div>
                </button>

                <div className="p-4 bg-white dark:bg-zinc-900">
                    <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Role Profiled
                    </div>
                    <div className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums">
                        {profiledCount}
                    </div>
                    <div className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                        Across {role_profiles.length} workload profiles
                    </div>
                </div>
            </div>

            {/* Filter & Toolbar */}
            <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-4 mb-5">
                <form onSubmit={handleFilter}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-2 lg:col-span-4 relative">
                            <RiSearchLine className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search name, department, role, asset..."
                                className="w-full pl-9 pr-8 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-[#026eff] focus:ring-0"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                                    aria-label="Clear search"
                                >
                                    <RiCloseLine className="w-4 h-4" />
                                </button>
                            )}
                        </div>

                        <div className="lg:col-span-2">
                            <CustomSelect
                                value={department}
                                onChange={setDepartment}
                                placeholder="Department"
                                options={[
                                    { value: '', label: 'All departments' },
                                    ...departments.map((dept) => ({ value: dept, label: dept })),
                                ]}
                            />
                        </div>

                        <div className="lg:col-span-2">
                            <CustomSelect
                                value={roleProfileId}
                                onChange={setRoleProfileId}
                                placeholder="Role profile"
                                options={[
                                    { value: '', label: 'All profiles' },
                                    ...role_profiles.map((rp) => ({ value: String(rp.id), label: rp.name })),
                                ]}
                            />
                        </div>

                        <div className="lg:col-span-2">
                            <CustomSelect
                                value={hardwareStatus}
                                onChange={setHardwareStatus}
                                placeholder="Hardware"
                                options={[
                                    { value: '', label: 'All hardware' },
                                    { value: 'assigned', label: 'Assigned' },
                                    { value: 'unassigned', label: 'Unassigned' },
                                ]}
                            />
                        </div>

                        <div className="lg:col-span-2 flex items-center gap-1.5">
                            <button
                                type="submit"
                                className="flex-1 py-2 px-3 text-xs font-medium rounded-md border border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-white transition cursor-pointer flex items-center justify-center gap-1.5"
                            >
                                <RiFilter3Line className="w-3.5 h-3.5" />
                                <span>Filter</span>
                            </button>
                            {activeFilterCount > 0 && (
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    aria-label="Reset all filters"
                                    className="py-2 px-2.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                                    title="Reset all filters"
                                >
                                    <RiRefreshLine className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>
                </form>

                <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400 tabular-nums">
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {employees.total} Employees
                        </span>
                        <span className="text-zinc-300 dark:text-zinc-700">&bull;</span>
                        <span className="hidden sm:inline text-[11px]">
                            Drag column dividers to resize or click headers to sort
                        </span>
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                        <button
                            type="button"
                            onClick={() => setWrapText(!wrapText)}
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition cursor-pointer ${
                                wrapText
                                    ? 'bg-[#026eff]/10 text-[#026eff] border-[#026eff]/30 dark:text-sky-400'
                                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                            }`}
                        >
                            Wrap: {wrapText ? 'ON' : 'OFF'}
                        </button>
                        <button
                            type="button"
                            onClick={resetWidths}
                            className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 text-[11px] font-medium transition cursor-pointer"
                        >
                            Reset
                        </button>
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                {employees.data.length === 0 ? (
                    <div className="p-12 text-center">
                        <RiUser3Line className="w-8 h-8 text-zinc-300 dark:text-zinc-700 mx-auto mb-3" />
                        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">No employees found</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                            Try adjusting your search query or department filters.
                        </p>
                        {activeFilterCount > 0 && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="mt-4 px-3.5 py-1.5 rounded-md border border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:bg-zinc-800 dark:hover:bg-white transition cursor-pointer"
                            >
                                Clear filters
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table
                            className="w-full text-left text-xs table-fixed"
                            style={{ minWidth: `${Math.max(960, Object.values(widths).reduce((a, b) => a + b, 0))}px` }}
                        >
                            <thead className="bg-zinc-50/70 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800">
                                <tr>
                                    <ResizableTh
                                        colKey="employee"
                                        sortKey="name"
                                        sortable
                                        currentSort={filters.sort || 'name'}
                                        sortDirection={filters.direction || 'asc'}
                                        onSort={handleSort}
                                        width={widths.employee}
                                        onResizeStart={startResize}
                                        onAutoExpand={autoExpandCol}
                                        isResizing={resizingCol === 'employee'}
                                    >
                                        Employee
                                    </ResizableTh>
                                    <ResizableTh
                                        colKey="department"
                                        sortKey="department"
                                        sortable
                                        currentSort={filters.sort}
                                        sortDirection={filters.direction}
                                        onSort={handleSort}
                                        width={widths.department}
                                        onResizeStart={startResize}
                                        onAutoExpand={autoExpandCol}
                                        isResizing={resizingCol === 'department'}
                                    >
                                        Department
                                    </ResizableTh>
                                    <ResizableTh
                                        colKey="role_profile"
                                        width={widths.role_profile}
                                        onResizeStart={startResize}
                                        onAutoExpand={autoExpandCol}
                                        isResizing={resizingCol === 'role_profile'}
                                    >
                                        Role Profile
                                    </ResizableTh>
                                    <ResizableTh
                                        colKey="hardware"
                                        width={widths.hardware}
                                        onResizeStart={startResize}
                                        onAutoExpand={autoExpandCol}
                                        isResizing={resizingCol === 'hardware'}
                                    >
                                        Assigned Hardware
                                    </ResizableTh>
                                    <ResizableTh
                                        colKey="specs"
                                        width={widths.specs}
                                        onResizeStart={startResize}
                                        onAutoExpand={autoExpandCol}
                                        isResizing={resizingCol === 'specs'}
                                    >
                                        Hardware / Min Specs
                                    </ResizableTh>
                                    <ResizableTh
                                        colKey="date"
                                        sortKey="created_at"
                                        sortable
                                        currentSort={filters.sort}
                                        sortDirection={filters.direction}
                                        onSort={handleSort}
                                        width={widths.date}
                                        onResizeStart={startResize}
                                        onAutoExpand={autoExpandCol}
                                        isResizing={resizingCol === 'date'}
                                    >
                                        Registered
                                    </ResizableTh>
                                    <ResizableTh
                                        colKey="actions"
                                        align="right"
                                        resizable={false}
                                        width={widths.actions}
                                    >
                                        Actions
                                    </ResizableTh>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                {employees.data.map((emp, idx) => {
                                    const activeAssignment = emp.active_assignment;
                                    const activeAssignments = emp.active_assignments || (activeAssignment ? [activeAssignment] : []);
                                    const activeLicenses = emp.active_license_assignments || [];
                                    const extraGearCount = Math.max(0, activeAssignments.length - (activeAssignment ? 1 : 0));
                                    const device = activeAssignment?.device;
                                    const roleProfile = emp.role_profile;
                                    const isBottomRow = idx >= employees.data.length - 2 && employees.data.length > 3;

                                    return (
                                        <tr
                                            key={emp.id}
                                            className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                                        >
                                            <td className="py-3 px-4 align-middle">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <img
                                                        src={resolveAvatarUrl(emp)}
                                                        alt={emp.name}
                                                        onError={(e) => {
                                                            e.currentTarget.onerror = null;
                                                            e.currentTarget.src = DEFAULT_AVATAR;
                                                        }}
                                                        className="w-8 h-8 rounded-md object-cover bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shrink-0"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <div
                                                                className={`text-xs font-medium text-zinc-900 dark:text-zinc-100 ${
                                                                    wrapText ? 'whitespace-normal wrap-break-word' : 'truncate'
                                                                }`}
                                                            >
                                                                {emp.name}
                                                            </div>
                                                            {emp.is_anonymized && (
                                                                <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                                                                    (GDPR Anonymized)
                                                                </span>
                                                            )}
                                                            {emp.offboarded_at && (
                                                                <span className="px-1.5 py-0.5 rounded-sm border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                                                                    Offboarded
                                                                </span>
                                                            )}
                                                        </div>
                                                        {emp.notes && (
                                                            <div
                                                                className={`text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5 ${
                                                                    wrapText ? 'whitespace-normal wrap-break-word' : 'truncate'
                                                                }`}
                                                            >
                                                                {emp.notes}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="py-3 px-4 align-middle">
                                                <span
                                                    className={`inline-block text-xs text-zinc-700 dark:text-zinc-300 ${
                                                        wrapText ? 'whitespace-normal wrap-break-word' : 'truncate max-w-full'
                                                    }`}
                                                >
                                                    {emp.department}
                                                </span>
                                            </td>

                                            <td className="py-3 px-4 align-middle">
                                                {roleProfile ? (
                                                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                                                        {roleProfile.name}
                                                    </span>
                                                ) : (
                                                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                                                        No role profile
                                                    </span>
                                                )}
                                            </td>

                                            <td className="py-3 px-4 align-middle">
                                                {device ? (
                                                    <div className="min-w-0">
                                                        <Link
                                                            href={route('devices.show', device.id)}
                                                            className={`block font-medium text-zinc-900 dark:text-zinc-100 hover:text-[#026eff] dark:hover:text-sky-400 transition ${
                                                                wrapText ? 'whitespace-normal wrap-break-word' : 'truncate'
                                                            }`}
                                                        >
                                                            {device.brand} {device.model}
                                                        </Link>
                                                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                                                            <span className="font-mono tabular-nums">{device.asset_tag}</span>
                                                            {activeAssignment.match_score != null && (() => {
                                                                const fitPct = Math.round(
                                                                    activeAssignment.match_score <= 1
                                                                        ? activeAssignment.match_score * 100
                                                                        : activeAssignment.match_score
                                                                );
                                                                const fitColor =
                                                                    fitPct >= 80
                                                                        ? 'text-emerald-700 dark:text-emerald-400'
                                                                        : fitPct >= 65
                                                                        ? 'text-[#026eff] dark:text-sky-400'
                                                                        : 'text-rose-600 dark:text-rose-400';

                                                                return (
                                                                    <span className={`${fitColor} font-medium tabular-nums`}>
                                                                        {fitPct}% fit
                                                                    </span>
                                                                );
                                                            })()}
                                                            {(extraGearCount > 0 || activeLicenses.length > 0) && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setCustodyTargetId(emp.id)}
                                                                    className="text-[#026eff] dark:text-sky-400 font-medium hover:underline cursor-pointer"
                                                                    title="Inspect all assigned gear and licenses"
                                                                >
                                                                    {extraGearCount > 0 && `+${extraGearCount} gear`}
                                                                    {extraGearCount > 0 && activeLicenses.length > 0 && ' · '}
                                                                    {activeLicenses.length > 0 && `${activeLicenses.length} lic`}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                ) : emp.offboarded_at ? (
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                                                            Offboarded
                                                        </span>
                                                        {activeLicenses.length > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setCustodyTargetId(emp.id)}
                                                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#026eff] dark:text-sky-400 hover:underline cursor-pointer"
                                                            >
                                                                <RiKey2Line className="w-3 h-3" />
                                                                <span>{activeLicenses.length} lic</span>
                                                            </button>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                                            Unassigned
                                                        </span>
                                                        {activeLicenses.length > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setCustodyTargetId(emp.id)}
                                                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#026eff] dark:text-sky-400 hover:underline cursor-pointer"
                                                            >
                                                                <RiKey2Line className="w-3 h-3" />
                                                                <span>{activeLicenses.length} lic</span>
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </td>

                                            <td className="py-3 px-4 align-middle">
                                                {device ? (
                                                    ['laptop', 'desktop'].includes(device.device_type) ? (
                                                        <div className="text-[11px] text-zinc-600 dark:text-zinc-300 font-mono tabular-nums">
                                                            <span className="uppercase">{device.cpu_tier || 'N/A'}</span>
                                                            <span className="mx-1 text-zinc-300 dark:text-zinc-700">/</span>
                                                            <span>{device.ram_gb || 0}GB</span>
                                                            <span className="mx-1 text-zinc-300 dark:text-zinc-700">/</span>
                                                            <span>{device.storage_gb || 0}GB</span>
                                                        </div>
                                                    ) : (
                                                        <div className="text-[11px] text-zinc-600 dark:text-zinc-300 truncate">
                                                            {device.spec_summary || device.device_type}
                                                        </div>
                                                    )
                                                ) : roleProfile ? (
                                                    <div className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                                                        Min: <span className="uppercase font-mono">{roleProfile.min_cpu_tier}</span> /{' '}
                                                        {roleProfile.min_ram_gb}GB / {roleProfile.min_storage_gb}GB
                                                    </div>
                                                ) : (
                                                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500">—</span>
                                                )}
                                            </td>

                                            <td className="py-3 px-4 align-middle text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                                {emp.created_at
                                                    ? new Date(emp.created_at).toLocaleDateString('en-US', {
                                                          month: 'short',
                                                          day: 'numeric',
                                                          year: 'numeric',
                                                      })
                                                    : '—'}
                                            </td>

                                            <td className="py-3 px-4 align-middle text-right">
                                                <div className="inline-flex items-center justify-end gap-1" data-emp-menu>
                                                    {isAdminOrManager && (
                                                        <Link
                                                            href={route('match.index', { employee_id: emp.id })}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:border-[#026eff] hover:text-[#026eff] dark:hover:text-sky-400 transition"
                                                            title="Match hardware for employee"
                                                        >
                                                            <RiSparkling2Line className="w-3 h-3 text-[#026eff] dark:text-sky-400" />
                                                            <span>Match</span>
                                                        </Link>
                                                    )}

                                                    <div className="relative">
                                                        <button
                                                            type="button"
                                                            onClick={() => setOpenMenuId((prev) => (prev === emp.id ? null : emp.id))}
                                                            className="p-1.5 rounded-md border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                                                            aria-label={`Actions for ${emp.name}`}
                                                        >
                                                            <RiMore2Fill className="w-4 h-4" />
                                                        </button>

                                                        {openMenuId === emp.id && (
                                                            <div
                                                                className={`absolute right-0 w-44 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-lg py-1 z-30 text-left ${
                                                                    isBottomRow ? 'bottom-full mb-1' : 'top-full mt-1'
                                                                }`}
                                                            >
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setOpenMenuId(null);
                                                                        setCustodyTargetId(emp.id);
                                                                    }}
                                                                    className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                                                                >
                                                                    <RiComputerLine className="w-3.5 h-3.5 text-zinc-400" />
                                                                    <span>Assets &amp; Licenses</span>
                                                                </button>

                                                                {device && (
                                                                    <Link
                                                                        href={route('devices.show', device.id)}
                                                                        className="flex items-center gap-2 px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition"
                                                                        onClick={() => setOpenMenuId(null)}
                                                                    >
                                                                        <RiExternalLinkLine className="w-3.5 h-3.5 text-zinc-400" />
                                                                        <span>Inspect Device</span>
                                                                    </Link>
                                                                )}

                                                                {isAdminOrManager && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditModal(emp)}
                                                                        className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                                                                    >
                                                                        <RiEditLine className="w-3.5 h-3.5 text-zinc-400" />
                                                                        <span>Edit Employee</span>
                                                                    </button>
                                                                )}

                                                                {isAdminOrManager && (activeAssignments.length > 0 || activeLicenses.length > 0) && (
                                                                    <>
                                                                        <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => openOffboardModal(emp)}
                                                                            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition cursor-pointer"
                                                                        >
                                                                            <RiExchangeLine className="w-3.5 h-3.5" />
                                                                            <span>Offboard &amp; Reclaim</span>
                                                                        </button>
                                                                    </>
                                                                )}

                                                                {isAdminOrManager && activeAssignment && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setOpenMenuId(null);
                                                                            setUnassignTarget(emp);
                                                                        }}
                                                                        className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                                                                    >
                                                                        <RiLinkUnlink className="w-3.5 h-3.5" />
                                                                        <span>Unassign Device</span>
                                                                    </button>
                                                                )}

                                                                {user?.role === 'admin' && !emp.is_anonymized && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setOpenMenuId(null);
                                                                            if (window.confirm(`Anonymize PII for ${emp.name} under GDPR Right-to-Erasure? Historical assignments and audit logs will be preserved.`)) {
                                                                                router.post(route('employees.anonymize', emp.id), {}, { preserveScroll: true });
                                                                            }
                                                                        }}
                                                                        className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                                                                    >
                                                                        <RiShieldCheckLine className="w-3.5 h-3.5" />
                                                                        <span>Anonymize (GDPR)</span>
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <Pagination
                links={employees.links}
                from={employees.from}
                to={employees.to}
                total={employees.total}
                label="employees"
            />

            <EmployeeFormModal
                show={showModal}
                editingEmp={editingEmp}
                data={data}
                setData={setData}
                errors={errors}
                processing={processing}
                filePreview={filePreview}
                defaultAvatar={DEFAULT_AVATAR}
                fileInputRef={fileInputRef}
                departments={departments}
                roleProfiles={role_profiles}
                onClose={closeModal}
                onSubmit={handleSubmit}
                onFileChange={handleFileChange}
                onClearAvatar={handleClearAvatar}
            />

            {/* Unassign Hardware Confirmation Modal */}
            <Modal show={Boolean(unassignTarget)} onClose={() => setUnassignTarget(null)} maxWidth="sm">
                <div className="p-6">
                    <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-md border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                            <RiComputerLine className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                                Unassign Hardware
                            </h2>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                                Return{' '}
                                <span className="font-medium text-zinc-800 dark:text-zinc-200">
                                    {unassignTarget?.active_assignment?.device?.brand}{' '}
                                    {unassignTarget?.active_assignment?.device?.model}
                                </span>{' '}
                                ({unassignTarget?.active_assignment?.device?.asset_tag}) from{' '}
                                <span className="font-medium text-zinc-800 dark:text-zinc-200">
                                    {unassignTarget?.name}
                                </span>{' '}
                                back into available stockroom inventory?
                            </p>
                        </div>
                    </div>

                    <div className="mt-5 flex items-center justify-end gap-2">
                        <SecondaryButton type="button" onClick={() => setUnassignTarget(null)}>
                            Cancel
                        </SecondaryButton>
                        <DangerButton type="button" onClick={confirmUnassign} disabled={unassigning}>
                            {unassigning ? 'Unassigning...' : 'Confirm Unassign'}
                        </DangerButton>
                    </div>
                </div>
            </Modal>

            <EmployeeImportCsvModal
                show={showImportModal}
                csvInputRef={csvInputRef}
                importData={importData}
                setImportData={setImportData}
                importErrors={importErrors}
                importingCsv={importingCsv}
                onClose={closeImportModal}
                onSubmit={handleImportSubmit}
            />

            <EmployeeCustodyModal
                custodyTarget={custodyTarget}
                isAdminOrManager={isAdminOrManager}
                onClose={() => setCustodyTargetId(null)}
                onOpenOffboard={openOffboardModal}
            />

            <EmployeeOffboardModal
                offboardTarget={offboardTarget}
                offboardForm={offboardForm}
                setOffboardForm={setOffboardForm}
                offboardSubmitting={offboardSubmitting}
                offboardError={offboardError}
                offboardResult={offboardResult}
                onClose={closeOffboardModal}
                onSubmit={handleOffboardSubmit}
            />

            <Modal show={showKitModal} onClose={() => setShowKitModal(false)} maxWidth="md">
                <form onSubmit={submitProvisionKit} className="p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                        <div>
                            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                                Provision Onboarding Kit
                            </h2>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                Atomically assign hardware, software seats, and consumable items.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowKitModal(false)}
                            className="p-1 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                        >
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="space-y-3">
                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Onboarding Kit
                            </label>
                            <CustomSelect
                                value={kitForm.data.kit_id}
                                onChange={(val) => kitForm.setData('kit_id', val)}
                                options={onboarding_kits.map((kit) => ({
                                    value: String(kit.id),
                                    label: kit.name,
                                }))}
                                placeholder="Select kit..."
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                Employee
                            </label>
                            <CustomSelect
                                value={kitForm.data.employee_id}
                                onChange={(val) => kitForm.setData('employee_id', val)}
                                options={(employees?.data || [])
                                    .filter((emp) => !emp.offboarded_at && !emp.is_anonymized)
                                    .map((emp) => ({
                                        value: String(emp.id),
                                        label: `${emp.name} (${emp.department})`,
                                    }))}
                                placeholder="Select employee..."
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                        <SecondaryButton type="button" onClick={() => setShowKitModal(false)}>
                            Cancel
                        </SecondaryButton>
                        <button
                            type="submit"
                            disabled={kitForm.processing || !kitForm.data.kit_id || !kitForm.data.employee_id}
                            className="px-4 py-2 rounded-sm bg-[#026eff] hover:bg-[#0258d1] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                        >
                            {kitForm.processing ? 'Provisioning...' : 'Provision Kit'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AuthenticatedLayout>
    );
}
