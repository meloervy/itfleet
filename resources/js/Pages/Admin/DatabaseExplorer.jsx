import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import DangerButton from '@/Components/DangerButton';
import { Head } from '@inertiajs/react';
import axios from 'axios';
import { useEffect, useMemo, useState } from 'react';
import {
    RiAddLine,
    RiAlertLine,
    RiArrowDownSLine,
    RiArrowLeftSLine,
    RiArrowRightSLine,
    RiArrowUpDownLine,
    RiArrowUpSLine,
    RiCheckLine,
    RiCloseLine,
    RiDatabase2Line,
    RiDeleteBinLine,
    RiDownload2Line,
    RiEditLine,
    RiFileCopyLine,
    RiFilter3Line,
    RiHistoryLine,
    RiKey2Line,
    RiLockLine,
    RiPlayFill,
    RiRefreshLine,
    RiSearchLine,
    RiShieldCheckLine,
    RiTableLine,
    RiTerminalBoxLine,
} from 'react-icons/ri';

const FILTER_OPERATORS = [
    { value: 'contains', label: 'CONTAINS' },
    { value: '=', label: '=' },
    { value: '!=', label: '!=' },
    { value: 'starts_with', label: 'STARTS WITH' },
    { value: '>', label: '>' },
    { value: '>=', label: '>=' },
    { value: '<', label: '<' },
    { value: '<=', label: '<=' },
    { value: 'is_null', label: 'IS NULL' },
    { value: 'is_not_null', label: 'IS NOT NULL' },
];

const formatCellValue = (val) => {
    if (val === null || val === undefined) return null;
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
};

export default function DatabaseExplorer({
    tables: initialTables = [],
    initialTable = 'devices',
    initialData = null,
    starterQueries = [],
}) {
    const [activeMode, setActiveMode] = useState('table'); // 'table' | 'terminal'
    const [tables, setTables] = useState(initialTables);
    const [tableSearch, setTableSearch] = useState('');
    const [showSystemTables, setShowSystemTables] = useState(false);

    // Table Browser State
    const [selectedTable, setSelectedTable] = useState(initialTable);
    const [tableData, setTableData] = useState(initialData);
    const [isLoadingTable, setIsLoadingTable] = useState(false);
    const [tableError, setTableError] = useState('');
    const [tableSuccess, setTableSuccess] = useState('');
    const [showSchema, setShowSchema] = useState(false);

    // Filters & Pagination
    const [search, setSearch] = useState('');
    const [filterColumn, setFilterColumn] = useState('');
    const [filterOperator, setFilterOperator] = useState('contains');
    const [filterValue, setFilterValue] = useState('');
    const [sortColumn, setSortColumn] = useState('');
    const [sortDirection, setSortDirection] = useState('desc');
    const [perPage, setPerPage] = useState(25);
    const [page, setPage] = useState(1);

    // CRUD Modals
    const [rowModalMode, setRowModalMode] = useState(null); // 'create' | 'edit' | null
    const [editingRowId, setEditingRowId] = useState(null);
    const [rowFormValues, setRowFormValues] = useState({});
    const [isSavingRow, setIsSavingRow] = useState(false);
    const [rowModalError, setRowModalError] = useState('');
    const [deleteTargetRow, setDeleteTargetRow] = useState(null);
    const [isDeletingRow, setIsDeletingRow] = useState(false);

    // SQL Terminal State
    const [sqlInput, setSqlInput] = useState(
        starterQueries[0]?.sql || 'SELECT id, asset_tag, brand, model, status FROM devices LIMIT 25'
    );
    const [allowMutations, setAllowMutations] = useState(false);
    const [isRunningSql, setIsRunningSql] = useState(false);
    const [sqlResult, setSqlResult] = useState(null);
    const [sqlError, setSqlError] = useState('');
    const [queryHistory, setQueryHistory] = useState([]);
    const [copiedJson, setCopiedJson] = useState(false);

    const coreTables = useMemo(
        () =>
            tables.filter(
                (t) =>
                    !t.is_system &&
                    (!tableSearch.trim() || t.name.toLowerCase().includes(tableSearch.trim().toLowerCase()))
            ),
        [tables, tableSearch]
    );

    const systemTables = useMemo(
        () =>
            tables.filter(
                (t) =>
                    t.is_system &&
                    (!tableSearch.trim() || t.name.toLowerCase().includes(tableSearch.trim().toLowerCase()))
            ),
        [tables, tableSearch]
    );

    const fetchTable = async (targetTable = selectedTable, overrides = {}) => {
        setIsLoadingTable(true);
        setTableError('');

        const params = {
            search: overrides.search ?? search,
            filter_column: overrides.filter_column ?? filterColumn,
            filter_operator: overrides.filter_operator ?? filterOperator,
            filter_value: overrides.filter_value ?? filterValue,
            sort_column: overrides.sort_column ?? sortColumn,
            sort_direction: overrides.sort_direction ?? sortDirection,
            per_page: overrides.per_page ?? perPage,
            page: overrides.page ?? page,
        };

        try {
            const { data } = await axios.get(route('database.table', { table: targetTable }), { params });
            if (data?.data) {
                setTableData(data.data);
            }
            if (Array.isArray(data?.tables)) {
                setTables(data.tables);
            }
        } catch (err) {
            setTableError(err?.response?.data?.message || 'Unable to load table records.');
        } finally {
            setIsLoadingTable(false);
        }
    };

    const handleSelectTable = (tableName) => {
        setSelectedTable(tableName);
        setSearch('');
        setFilterColumn('');
        setFilterOperator('contains');
        setFilterValue('');
        setSortColumn('');
        setSortDirection('desc');
        setPage(1);
        setTableSuccess('');
        setActiveMode('table');
        fetchTable(tableName, {
            search: '',
            filter_column: '',
            filter_operator: 'contains',
            filter_value: '',
            sort_column: '',
            sort_direction: 'desc',
            page: 1,
        });
    };

    const handleSort = (colName) => {
        const nextDir = sortColumn === colName && sortDirection === 'asc' ? 'desc' : 'asc';
        setSortColumn(colName);
        setSortDirection(nextDir);
        setPage(1);
        fetchTable(selectedTable, { sort_column: colName, sort_direction: nextDir, page: 1 });
    };

    const handleApplyFilters = (e) => {
        e?.preventDefault();
        setPage(1);
        fetchTable(selectedTable, { page: 1 });
    };

    const handleClearFilters = () => {
        setSearch('');
        setFilterColumn('');
        setFilterOperator('contains');
        setFilterValue('');
        setPage(1);
        fetchTable(selectedTable, {
            search: '',
            filter_column: '',
            filter_operator: 'contains',
            filter_value: '',
            page: 1,
        });
    };

    const openCreateModal = () => {
        const initial = {};
        (tableData?.columns || []).forEach((col) => {
            if (col.is_primary && col.auto_increment) return;
            if (col.name === 'created_at' || col.name === 'updated_at') return;
            initial[col.name] = '';
        });
        setRowFormValues(initial);
        setEditingRowId(null);
        setRowModalError('');
        setRowModalMode('create');
    };

    const openEditModal = (row) => {
        const pk = tableData?.primary_key;
        if (!pk) return;
        const values = {};
        (tableData?.columns || []).forEach((col) => {
            const raw = row[col.name];
            if (raw === null || raw === undefined) {
                values[col.name] = '';
            } else if (typeof raw === 'object') {
                values[col.name] = JSON.stringify(raw);
            } else {
                values[col.name] = String(raw);
            }
        });
        setRowFormValues(values);
        setEditingRowId(row[pk]);
        setRowModalError('');
        setRowModalMode('edit');
    };

    const handleSaveRow = async (e) => {
        e.preventDefault();
        setIsSavingRow(true);
        setRowModalError('');

        try {
            if (rowModalMode === 'create') {
                const { data } = await axios.post(route('database.rows.store', { table: selectedTable }), {
                    values: rowFormValues,
                });
                setTableSuccess(data?.message || 'Row inserted successfully.');
            } else {
                const { data } = await axios.put(
                    route('database.rows.update', { table: selectedTable, rowId: String(editingRowId) }),
                    { values: rowFormValues }
                );
                setTableSuccess(data?.message || 'Row updated successfully.');
            }
            setRowModalMode(null);
            await fetchTable(selectedTable);
        } catch (err) {
            setRowModalError(err?.response?.data?.message || 'Failed to save row.');
        } finally {
            setIsSavingRow(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTargetRow || !tableData?.primary_key) return;
        setIsDeletingRow(true);
        setTableError('');

        try {
            const rowId = deleteTargetRow[tableData.primary_key];
            const { data } = await axios.delete(
                route('database.rows.destroy', { table: selectedTable, rowId: String(rowId) })
            );
            setTableSuccess(data?.message || 'Row deleted.');
            setDeleteTargetRow(null);
            await fetchTable(selectedTable);
        } catch (err) {
            setTableError(err?.response?.data?.message || 'Failed to delete row.');
            setDeleteTargetRow(null);
        } finally {
            setIsDeletingRow(false);
        }
    };

    const handleRunSql = async (sqlOverride = null) => {
        const statement = (sqlOverride ?? sqlInput).trim();
        if (!statement || isRunningSql) return;

        setIsRunningSql(true);
        setSqlError('');

        try {
            const { data } = await axios.post(route('database.query'), {
                sql: statement,
                allow_mutations: allowMutations,
            });
            setSqlResult(data);
            setQueryHistory((prev) => [
                {
                    sql: statement,
                    verb: data.verb,
                    duration_ms: data.duration_ms,
                    summary:
                        data.statement_type === 'write'
                            ? `${data.affected_rows} row(s) affected`
                            : `${data.row_count} row(s)`,
                    at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                },
                ...prev.filter((h) => h.sql !== statement).slice(0, 14),
            ]);

            if (data.statement_type === 'write') {
                fetchTable(selectedTable);
            }
        } catch (err) {
            setSqlError(err?.response?.data?.message || 'SQL execution failed.');
            setSqlResult(null);
        } finally {
            setIsRunningSql(false);
        }
    };

    const handleCopyResultJson = async () => {
        if (!sqlResult?.rows) return;
        try {
            await navigator.clipboard.writeText(JSON.stringify(sqlResult.rows, null, 2));
            setCopiedJson(true);
            setTimeout(() => setCopiedJson(false), 1800);
        } catch {
            // ignore clipboard failure
        }
    };

    const exportUrl = useMemo(() => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (filterColumn) {
            params.set('filter_column', filterColumn);
            params.set('filter_operator', filterOperator);
            if (filterValue) params.set('filter_value', filterValue);
        }
        if (sortColumn) {
            params.set('sort_column', sortColumn);
            params.set('sort_direction', sortDirection);
        }
        const qs = params.toString();
        return route('database.export', { table: selectedTable }) + (qs ? `?${qs}` : '');
    }, [selectedTable, search, filterColumn, filterOperator, filterValue, sortColumn, sortDirection]);

    useEffect(() => {
        if (!tableSuccess) return;
        const timer = setTimeout(() => setTableSuccess(''), 4000);
        return () => clearTimeout(timer);
    }, [tableSuccess]);

    const columns = tableData?.columns || [];
    const rows = tableData?.rows || [];
    const pagination = tableData?.pagination || { total: 0, current_page: 1, last_page: 1, from: 0, to: 0 };
    const isReadOnly = Boolean(tableData?.is_read_only);
    const primaryKey = tableData?.primary_key;

    return (
        <AuthenticatedLayout
            header={
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                                Database Studio
                            </h1>
                            <span className="px-2 py-0.5 rounded-sm border border-[#0e87cc]/30 bg-[#0e87cc]/10 text-[#0b71ac] dark:text-sky-400 text-[10px] font-mono font-semibold uppercase">
                                {tableData?.driver || 'SQL'}
                            </span>
                        </div>
                        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                            MySQL-style structured table explorer, filtered CRUD editor, and audited SQL terminal for IT Administrators.
                        </p>
                    </div>

                    <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 p-1 rounded-sm shrink-0">
                        <button
                            type="button"
                            onClick={() => setActiveMode('table')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition cursor-pointer ${
                                activeMode === 'table'
                                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs border border-zinc-200 dark:border-zinc-700'
                                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                            }`}
                        >
                            <RiTableLine className="w-3.5 h-3.5" />
                            <span>Table Explorer</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveMode('terminal')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition cursor-pointer ${
                                activeMode === 'terminal'
                                    ? 'bg-zinc-900 dark:bg-zinc-950 text-emerald-400 shadow-xs border border-zinc-700'
                                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                            }`}
                        >
                            <RiTerminalBoxLine className="w-3.5 h-3.5" />
                            <span>SQL Terminal</span>
                        </button>
                    </div>
                </div>
            }
        >
            <Head title="Database Studio - ITFleet" />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* LEFT PANE: Table Explorer Sidebar */}
                <aside className="lg:col-span-3 bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                    <div className="p-3 border-b border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                <RiDatabase2Line className="w-3.5 h-3.5 text-[#0b71ac] dark:text-sky-400" />
                                <span>Tables ({tables.length})</span>
                            </span>
                            <button
                                type="button"
                                onClick={() => fetchTable(selectedTable)}
                                className="p-1 rounded-sm text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                title="Refresh tables"
                            >
                                <RiRefreshLine className={`w-3.5 h-3.5 ${isLoadingTable ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                        <div className="relative">
                            <RiSearchLine className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={tableSearch}
                                onChange={(e) => setTableSearch(e.target.value)}
                                placeholder="Filter tables..."
                                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-sm border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-[#0e87cc] focus:ring-0"
                            />
                        </div>
                    </div>

                    <div className="max-h-[560px] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
                        <div className="p-1.5 space-y-0.5">
                            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                                Core ITAM Tables
                            </div>
                            {coreTables.map((tbl) => {
                                const isActive = activeMode === 'table' && selectedTable === tbl.name;
                                return (
                                    <button
                                        key={tbl.name}
                                        type="button"
                                        onClick={() => handleSelectTable(tbl.name)}
                                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm text-xs transition cursor-pointer ${
                                            isActive
                                                ? 'bg-[#0e87cc]/12 text-[#0b71ac] dark:text-sky-400 font-semibold border border-[#0e87cc]/30'
                                                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 border border-transparent'
                                        }`}
                                    >
                                        <span className="inline-flex items-center gap-1.5 min-w-0">
                                            <RiTableLine className="w-3.5 h-3.5 shrink-0 opacity-75" />
                                            <span className="font-mono text-[11px] truncate">{tbl.name}</span>
                                            {tbl.is_read_only && (
                                                <RiLockLine
                                                    className="w-3 h-3 text-amber-500 shrink-0"
                                                    title="Read-only protected table"
                                                />
                                            )}
                                        </span>
                                        <span className="px-1.5 py-0.2 rounded-sm bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                                            {tbl.row_count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {systemTables.length > 0 && (
                            <div className="p-1.5">
                                <button
                                    type="button"
                                    onClick={() => setShowSystemTables((prev) => !prev)}
                                    className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer"
                                >
                                    <span>System Tables ({systemTables.length})</span>
                                    {showSystemTables ? (
                                        <RiArrowUpSLine className="w-3.5 h-3.5" />
                                    ) : (
                                        <RiArrowDownSLine className="w-3.5 h-3.5" />
                                    )}
                                </button>
                                {showSystemTables && (
                                    <div className="mt-0.5 space-y-0.5">
                                        {systemTables.map((tbl) => {
                                            const isActive = activeMode === 'table' && selectedTable === tbl.name;
                                            return (
                                                <button
                                                    key={tbl.name}
                                                    type="button"
                                                    onClick={() => handleSelectTable(tbl.name)}
                                                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm text-xs transition cursor-pointer ${
                                                        isActive
                                                            ? 'bg-[#0e87cc]/12 text-[#0b71ac] dark:text-sky-400 font-semibold border border-[#0e87cc]/30'
                                                            : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 border border-transparent'
                                                    }`}
                                                >
                                                    <span className="inline-flex items-center gap-1.5 min-w-0">
                                                        <RiLockLine className="w-3 h-3 shrink-0 opacity-70" />
                                                        <span className="font-mono text-[11px] truncate">{tbl.name}</span>
                                                    </span>
                                                    <span className="px-1.5 py-0.2 rounded-sm bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                                                        {tbl.row_count}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </aside>

                {/* RIGHT PANE: Table Explorer OR SQL Terminal */}
                <section className="lg:col-span-9 space-y-4 min-w-0">
                    {activeMode === 'table' ? (
                        <>
                            {/* Table Header & Controls */}
                            <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                                        <span className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                                            {selectedTable}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300 tabular-nums">
                                            {pagination.total} rows &bull; {columns.length} cols
                                        </span>
                                        {isReadOnly ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border border-amber-500/30 bg-amber-500/10 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                                <RiLockLine className="w-3 h-3" />
                                                <span>Read-Only Protected</span>
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border border-emerald-500/30 bg-emerald-500/10 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                                                <RiShieldCheckLine className="w-3 h-3" />
                                                <span>Audited CRUD</span>
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setShowSchema((prev) => !prev)}
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border text-xs font-medium transition cursor-pointer ${
                                                showSchema
                                                    ? 'border-[#0e87cc] bg-[#0e87cc]/10 text-[#0b71ac] dark:text-sky-400'
                                                    : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                                            }`}
                                        >
                                            <RiKey2Line className="w-3.5 h-3.5" />
                                            <span>Schema</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSqlInput(`SELECT * FROM ${selectedTable} LIMIT 50`);
                                                setActiveMode('terminal');
                                            }}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                                        >
                                            <RiTerminalBoxLine className="w-3.5 h-3.5" />
                                            <span>Query in SQL</span>
                                        </button>
                                        <a
                                            href={exportUrl}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition"
                                        >
                                            <RiDownload2Line className="w-3.5 h-3.5" />
                                            <span>CSV</span>
                                        </a>
                                        {!isReadOnly && (
                                            <button
                                                type="button"
                                                onClick={openCreateModal}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-[#0e87cc] bg-[#0b71ac] hover:bg-[#095d8e] text-xs font-medium text-white transition cursor-pointer"
                                            >
                                                <RiAddLine className="w-3.5 h-3.5" />
                                                <span>Insert Row</span>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Column Schema Inspector */}
                                {showSchema && (
                                    <div className="rounded-sm border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3">
                                        <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 mb-2">
                                            Column Structure ({columns.length} fields)
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                                            {columns.map((col) => (
                                                <div
                                                    key={col.name}
                                                    className="flex items-center justify-between gap-2 px-2 py-1 rounded-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono"
                                                >
                                                    <span className="truncate text-zinc-800 dark:text-zinc-200">
                                                        {col.is_primary && (
                                                            <span className="text-amber-500 mr-1" title="Primary Key">
                                                                PK
                                                            </span>
                                                        )}
                                                        {col.name}
                                                    </span>
                                                    <span className="text-[10px] text-zinc-400 shrink-0">
                                                        {col.type_name}
                                                        {col.nullable ? '?' : ''}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Structured Filter & Search Form */}
                                <form
                                    onSubmit={handleApplyFilters}
                                    className="pt-2 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-1 md:grid-cols-12 gap-2"
                                >
                                    <div className="md:col-span-4 relative">
                                        <RiSearchLine className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            placeholder={`Search all text columns in ${selectedTable}...`}
                                            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-sm border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-[#0e87cc] focus:ring-0"
                                        />
                                    </div>

                                    <div className="md:col-span-3">
                                        <select
                                            value={filterColumn}
                                            onChange={(e) => setFilterColumn(e.target.value)}
                                            className="w-full py-1.5 px-2 text-xs rounded-sm border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#0e87cc] focus:ring-0 font-mono"
                                        >
                                            <option value="">Filter column...</option>
                                            {columns
                                                .filter((c) => !c.is_masked)
                                                .map((c) => (
                                                    <option key={c.name} value={c.name}>
                                                        {c.name}
                                                    </option>
                                                ))}
                                        </select>
                                    </div>

                                    <div className="md:col-span-2">
                                        <select
                                            value={filterOperator}
                                            onChange={(e) => setFilterOperator(e.target.value)}
                                            disabled={!filterColumn}
                                            className="w-full py-1.5 px-2 text-xs rounded-sm border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#0e87cc] focus:ring-0 font-mono disabled:opacity-50"
                                        >
                                            {FILTER_OPERATORS.map((op) => (
                                                <option key={op.value} value={op.value}>
                                                    {op.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="md:col-span-3 flex items-center gap-1.5">
                                        <input
                                            type="text"
                                            value={filterValue}
                                            onChange={(e) => setFilterValue(e.target.value)}
                                            disabled={!filterColumn || ['is_null', 'is_not_null'].includes(filterOperator)}
                                            placeholder="Value..."
                                            className="flex-1 min-w-0 py-1.5 px-2.5 text-xs rounded-sm border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-[#0e87cc] focus:ring-0 disabled:opacity-40"
                                        />
                                        <button
                                            type="submit"
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-zinc-800 dark:border-zinc-200 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium cursor-pointer shrink-0"
                                        >
                                            <RiFilter3Line className="w-3.5 h-3.5" />
                                            <span>Run</span>
                                        </button>
                                        {(search || filterColumn) && (
                                            <button
                                                type="button"
                                                onClick={handleClearFilters}
                                                className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer shrink-0"
                                                title="Reset filters"
                                            >
                                                <RiCloseLine className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </form>
                            </div>

                            {tableSuccess && (
                                <div className="rounded-sm border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                                    {tableSuccess}
                                </div>
                            )}

                            {tableError && (
                                <div className="rounded-sm border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300 font-medium">
                                    {tableError}
                                </div>
                            )}

                            {/* Structured Data Table */}
                            <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                                <div className="overflow-x-auto max-h-[540px]">
                                    <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                                        <thead className="bg-zinc-50 dark:bg-zinc-950 sticky top-0 z-10">
                                            <tr>
                                                {columns.map((col) => (
                                                    <th
                                                        key={col.name}
                                                        scope="col"
                                                        className="px-3 py-2.5 text-left font-mono text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 whitespace-nowrap border-b border-zinc-200 dark:border-zinc-800"
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSort(col.name)}
                                                            className="inline-flex items-center gap-1 hover:text-[#0b71ac] dark:hover:text-sky-400 cursor-pointer"
                                                        >
                                                            {col.is_primary && (
                                                                <RiKey2Line className="w-3 h-3 text-amber-500" />
                                                            )}
                                                            <span>{col.name}</span>
                                                            <RiArrowUpDownLine
                                                                className={`w-3 h-3 ${
                                                                    sortColumn === col.name
                                                                        ? 'text-[#0b71ac] dark:text-sky-400'
                                                                        : 'opacity-40'
                                                                }`}
                                                            />
                                                        </button>
                                                    </th>
                                                ))}
                                                {!isReadOnly && primaryKey && (
                                                    <th
                                                        scope="col"
                                                        className="px-3 py-2.5 text-right font-sans text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 sticky right-0 bg-zinc-50 dark:bg-zinc-950 border-b border-l border-zinc-200 dark:border-zinc-800"
                                                    >
                                                        Actions
                                                    </th>
                                                )}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                            {rows.length === 0 ? (
                                                <tr>
                                                    <td
                                                        colSpan={columns.length + (!isReadOnly && primaryKey ? 1 : 0)}
                                                        className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400"
                                                    >
                                                        {isLoadingTable
                                                            ? 'Loading table records...'
                                                            : 'No rows match the current filter.'}
                                                    </td>
                                                </tr>
                                            ) : (
                                                rows.map((row, rowIdx) => (
                                                    <tr
                                                        key={primaryKey ? String(row[primaryKey]) : rowIdx}
                                                        className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                                                    >
                                                        {columns.map((col) => {
                                                            const formatted = formatCellValue(row[col.name]);
                                                            return (
                                                                <td
                                                                    key={col.name}
                                                                    className="px-3 py-2 whitespace-nowrap max-w-[240px] truncate font-mono text-[11px] text-zinc-700 dark:text-zinc-300 tabular-nums"
                                                                    title={formatted ?? 'NULL'}
                                                                >
                                                                    {formatted === null ? (
                                                                        <span className="italic text-zinc-400 dark:text-zinc-600">
                                                                            NULL
                                                                        </span>
                                                                    ) : (
                                                                        formatted
                                                                    )}
                                                                </td>
                                                            );
                                                        })}
                                                        {!isReadOnly && primaryKey && (
                                                            <td className="px-3 py-2 whitespace-nowrap text-right sticky right-0 bg-white dark:bg-zinc-900 border-l border-zinc-100 dark:border-zinc-800">
                                                                <div className="inline-flex items-center gap-1">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditModal(row)}
                                                                        className="p-1 rounded-sm text-zinc-500 hover:text-[#0b71ac] dark:hover:text-sky-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                                                        title="Edit row"
                                                                    >
                                                                        <RiEditLine className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setDeleteTargetRow(row)}
                                                                        className="p-1 rounded-sm text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                                                        title="Delete row"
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

                                {/* Pagination Bar */}
                                <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                                        Showing <strong>{pagination.from}</strong>–<strong>{pagination.to}</strong> of{' '}
                                        <strong>{pagination.total}</strong> rows
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <select
                                            value={perPage}
                                            onChange={(e) => {
                                                const next = Number(e.target.value);
                                                setPerPage(next);
                                                setPage(1);
                                                fetchTable(selectedTable, { per_page: next, page: 1 });
                                            }}
                                            className="py-1 px-2 text-xs rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200"
                                        >
                                            <option value={25}>25 / page</option>
                                            <option value={50}>50 / page</option>
                                            <option value={100}>100 / page</option>
                                        </select>
                                        <div className="inline-flex items-center gap-1">
                                            <button
                                                type="button"
                                                disabled={pagination.current_page <= 1 || isLoadingTable}
                                                onClick={() => {
                                                    const prev = Math.max(1, pagination.current_page - 1);
                                                    setPage(prev);
                                                    fetchTable(selectedTable, { page: prev });
                                                }}
                                                className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 disabled:opacity-40 cursor-pointer"
                                            >
                                                <RiArrowLeftSLine className="w-3.5 h-3.5" />
                                            </button>
                                            <span className="px-2 text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                                                {pagination.current_page} / {pagination.last_page}
                                            </span>
                                            <button
                                                type="button"
                                                disabled={pagination.current_page >= pagination.last_page || isLoadingTable}
                                                onClick={() => {
                                                    const next = Math.min(pagination.last_page, pagination.current_page + 1);
                                                    setPage(next);
                                                    fetchTable(selectedTable, { page: next });
                                                }}
                                                className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 disabled:opacity-40 cursor-pointer"
                                            >
                                                <RiArrowRightSLine className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </>
                    ) : (
                        /* SQL TERMINAL MODE */
                        <div className="space-y-4">
                            <div className="rounded-sm border border-zinc-800 bg-zinc-950 text-zinc-100 overflow-hidden shadow-lg">
                                {/* Terminal Top Bar */}
                                <div className="px-4 py-2.5 border-b border-zinc-800 bg-zinc-900/90 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 font-mono text-xs">
                                        <RiTerminalBoxLine className="w-4 h-4 text-emerald-400" />
                                        <span className="text-zinc-200 font-semibold">
                                            itfleet@{tableData?.driver || 'sql'}&gt;
                                        </span>
                                        <span className="text-[10px] text-zinc-500">
                                            Ctrl+Enter to execute &bull; Single-statement guarded
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-sm border border-zinc-700 bg-zinc-950 text-[11px] cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                checked={allowMutations}
                                                onChange={(e) => setAllowMutations(e.target.checked)}
                                                className="rounded-xs border-zinc-600 bg-zinc-900 text-amber-500 focus:ring-0"
                                            />
                                            <span className={allowMutations ? 'text-amber-400 font-semibold' : 'text-zinc-400'}>
                                                {allowMutations ? 'Write Mode ON (INSERT/UPDATE/DELETE)' : 'Read-Only Mode'}
                                            </span>
                                        </label>

                                        <button
                                            type="button"
                                            onClick={() => handleRunSql()}
                                            disabled={isRunningSql || !sqlInput.trim()}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-40"
                                        >
                                            <RiPlayFill className="w-3.5 h-3.5" />
                                            <span>{isRunningSql ? 'Running...' : 'Run SQL'}</span>
                                        </button>
                                    </div>
                                </div>

                                {allowMutations && (
                                    <div className="px-4 py-2 border-b border-amber-500/30 bg-amber-500/10 flex items-center gap-2 text-[11px] text-amber-300">
                                        <RiAlertLine className="w-3.5 h-3.5 shrink-0" />
                                        <span>
                                            Write Mode enabled: INSERT, UPDATE, and DELETE are permitted (WHERE required on UPDATE/DELETE; DDL &amp; protected tables remain blocked; all writes are logged to Audit Trail).
                                        </span>
                                    </div>
                                )}

                                {/* Monospace Editor */}
                                <div className="p-3">
                                    <textarea
                                        rows={6}
                                        value={sqlInput}
                                        onChange={(e) => setSqlInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                                e.preventDefault();
                                                handleRunSql();
                                            }
                                        }}
                                        spellCheck={false}
                                        placeholder="SELECT * FROM devices WHERE status = 'available' LIMIT 25;"
                                        className="w-full rounded-sm border border-zinc-800 bg-zinc-900/70 text-emerald-300 placeholder-zinc-600 font-mono text-xs leading-relaxed p-3 focus:outline-none focus:border-sky-500 focus:ring-0"
                                    />
                                </div>

                                {/* Starter Snippets */}
                                {starterQueries.length > 0 && (
                                    <div className="px-4 py-2.5 border-t border-zinc-800 bg-zinc-900/60 flex flex-wrap items-center gap-1.5">
                                        <span className="text-[10px] font-mono uppercase text-zinc-500 mr-1">
                                            Snippets:
                                        </span>
                                        {starterQueries.map((snippet, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                onClick={() => {
                                                    setSqlInput(snippet.sql);
                                                    if (snippet.mode === 'read') {
                                                        handleRunSql(snippet.sql);
                                                    }
                                                }}
                                                className="px-2 py-0.5 rounded-sm border border-zinc-700 bg-zinc-800/80 hover:border-sky-500 text-[11px] text-zinc-300 hover:text-white transition cursor-pointer"
                                            >
                                                {snippet.label}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* SQL Error */}
                            {sqlError && (
                                <div className="rounded-sm border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs font-mono text-rose-700 dark:text-rose-300">
                                    {sqlError}
                                </div>
                            )}

                            {/* SQL Result Table */}
                            {sqlResult && (
                                <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                                    <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <div className="flex items-center gap-2 font-mono tabular-nums">
                                            <span className="px-2 py-0.5 rounded-sm bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold">
                                                {sqlResult.verb} OK
                                            </span>
                                            {sqlResult.statement_type === 'write' ? (
                                                <span className="text-zinc-700 dark:text-zinc-200">
                                                    {sqlResult.affected_rows} row(s) affected
                                                </span>
                                            ) : (
                                                <span className="text-zinc-700 dark:text-zinc-200">
                                                    {sqlResult.displayed_count} of {sqlResult.row_count} row(s)
                                                    {sqlResult.truncated ? ' (capped at 500)' : ''}
                                                </span>
                                            )}
                                            <span className="text-zinc-400">&bull; {sqlResult.duration_ms} ms</span>
                                        </div>

                                        {sqlResult.rows?.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={handleCopyResultJson}
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-zinc-200 dark:border-zinc-700 text-[11px] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                            >
                                                {copiedJson ? (
                                                    <>
                                                        <RiCheckLine className="w-3.5 h-3.5 text-emerald-500" />
                                                        <span>Copied JSON</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <RiFileCopyLine className="w-3.5 h-3.5" />
                                                        <span>Copy JSON</span>
                                                    </>
                                                )}
                                            </button>
                                        )}
                                    </div>

                                    {sqlResult.statement_type === 'read' && (
                                        <div className="overflow-x-auto max-h-[420px]">
                                            {sqlResult.rows?.length === 0 ? (
                                                <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                                                    Query succeeded and returned 0 rows.
                                                </div>
                                            ) : (
                                                <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                                                    <thead className="bg-zinc-50 dark:bg-zinc-950 sticky top-0">
                                                        <tr>
                                                            {(sqlResult.columns || []).map((col) => (
                                                                <th
                                                                    key={col}
                                                                    className="px-3 py-2 text-left font-mono text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 whitespace-nowrap"
                                                                >
                                                                    {col}
                                                                </th>
                                                            ))}
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                                        {sqlResult.rows.map((r, i) => (
                                                            <tr
                                                                key={i}
                                                                className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                                                            >
                                                                {(sqlResult.columns || []).map((col) => {
                                                                    const formatted = formatCellValue(r[col]);
                                                                    return (
                                                                        <td
                                                                            key={col}
                                                                            className="px-3 py-1.5 whitespace-nowrap max-w-[260px] truncate font-mono text-[11px] text-zinc-700 dark:text-zinc-300 tabular-nums"
                                                                            title={formatted ?? 'NULL'}
                                                                        >
                                                                            {formatted === null ? (
                                                                                <span className="italic text-zinc-400 dark:text-zinc-600">
                                                                                    NULL
                                                                                </span>
                                                                            ) : (
                                                                                formatted
                                                                            )}
                                                                        </td>
                                                                    );
                                                                })}
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Session Command History */}
                            {queryHistory.length > 0 && (
                                <div className="bg-white dark:bg-zinc-900 rounded-sm border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2">
                                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                                        <RiHistoryLine className="w-3.5 h-3.5" />
                                        <span>Session Query History</span>
                                    </div>
                                    <div className="space-y-1">
                                        {queryHistory.map((item, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                onClick={() => setSqlInput(item.sql)}
                                                className="w-full text-left px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 hover:border-[#0e87cc] flex items-center justify-between gap-3 cursor-pointer"
                                            >
                                                <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 truncate">
                                                    {item.sql}
                                                </span>
                                                <span className="text-[10px] font-mono text-zinc-400 shrink-0 tabular-nums">
                                                    {item.summary} &bull; {item.duration_ms}ms
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </section>
            </div>

            {/* Insert / Edit Row Modal */}
            <Modal
                show={Boolean(rowModalMode)}
                onClose={() => !isSavingRow && setRowModalMode(null)}
                maxWidth="2xl"
            >
                <form onSubmit={handleSaveRow} className="p-6">
                    <div className="flex items-center justify-between gap-2 pb-4 border-b border-zinc-100 dark:border-zinc-800">
                        <div>
                            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                                {rowModalMode === 'create'
                                    ? `Insert Row into ${selectedTable}`
                                    : `Edit ${selectedTable} (#${editingRowId})`}
                            </h2>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                Changes are wrapped in a database transaction and recorded in the Audit Trail.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => !isSavingRow && setRowModalMode(null)}
                            className="p-1.5 rounded-sm text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                        >
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>

                    {rowModalError && (
                        <div className="mt-4 rounded-sm border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300 font-mono">
                            {rowModalError}
                        </div>
                    )}

                    <div className="mt-4 max-h-[55vh] overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {columns
                            .filter((col) => {
                                if (col.is_primary && col.auto_increment && rowModalMode === 'create') return false;
                                if (col.name === 'created_at' || col.name === 'updated_at') return false;
                                return true;
                            })
                            .map((col) => {
                                const disabled = (col.is_primary && rowModalMode === 'edit') || col.is_masked;
                                const typeLower = (col.type_name || '').toLowerCase();
                                const isLongText = typeLower.includes('text') || typeLower.includes('json');

                                return (
                                    <div key={col.name} className={isLongText ? 'sm:col-span-2' : ''}>
                                        <label className="flex items-center justify-between text-[11px] font-mono text-zinc-700 dark:text-zinc-300 mb-1">
                                            <span>
                                                {col.name}
                                                {!col.nullable && !col.auto_increment && (
                                                    <span className="text-rose-500 ml-0.5">*</span>
                                                )}
                                            </span>
                                            <span className="text-[10px] text-zinc-400">{col.type_name}</span>
                                        </label>
                                        {isLongText ? (
                                            <textarea
                                                rows={2}
                                                disabled={disabled}
                                                value={rowFormValues[col.name] ?? ''}
                                                onChange={(e) =>
                                                    setRowFormValues((prev) => ({
                                                        ...prev,
                                                        [col.name]: e.target.value,
                                                    }))
                                                }
                                                placeholder={col.nullable ? 'NULL' : ''}
                                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-900 dark:text-zinc-100 px-2.5 py-1.5 focus:outline-none focus:border-[#0e87cc] focus:ring-0 disabled:opacity-50"
                                            />
                                        ) : (
                                            <input
                                                type="text"
                                                disabled={disabled}
                                                value={rowFormValues[col.name] ?? ''}
                                                onChange={(e) =>
                                                    setRowFormValues((prev) => ({
                                                        ...prev,
                                                        [col.name]: e.target.value,
                                                    }))
                                                }
                                                placeholder={col.is_masked ? 'Protected field' : col.nullable ? 'NULL' : ''}
                                                className="w-full rounded-sm border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-900 dark:text-zinc-100 px-2.5 py-1.5 focus:outline-none focus:border-[#0e87cc] focus:ring-0 disabled:opacity-50"
                                            />
                                        )}
                                    </div>
                                );
                            })}
                    </div>

                    <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2">
                        <SecondaryButton type="button" onClick={() => setRowModalMode(null)} disabled={isSavingRow}>
                            Cancel
                        </SecondaryButton>
                        <PrimaryButton type="submit" disabled={isSavingRow}>
                            {isSavingRow
                                ? 'Saving...'
                                : rowModalMode === 'create'
                                ? 'Insert Row'
                                : 'Save Changes'}
                        </PrimaryButton>
                    </div>
                </form>
            </Modal>

            {/* Delete Row Confirmation Modal */}
            <Modal
                show={Boolean(deleteTargetRow)}
                onClose={() => !isDeletingRow && setDeleteTargetRow(null)}
                maxWidth="sm"
            >
                <div className="p-6">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                        Delete Row from <span className="font-mono">{selectedTable}</span>?
                    </h3>
                    <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        Permanently delete record{' '}
                        <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                            {primaryKey}={deleteTargetRow?.[primaryKey]}
                        </span>
                        ? This action is audited and cannot be undone.
                    </p>
                    <div className="mt-5 flex items-center justify-end gap-2">
                        <SecondaryButton
                            type="button"
                            onClick={() => setDeleteTargetRow(null)}
                            disabled={isDeletingRow}
                        >
                            Cancel
                        </SecondaryButton>
                        <DangerButton type="button" onClick={handleConfirmDelete} disabled={isDeletingRow}>
                            {isDeletingRow ? 'Deleting...' : 'Delete Row'}
                        </DangerButton>
                    </div>
                </div>
            </Modal>
        </AuthenticatedLayout>
    );
}
