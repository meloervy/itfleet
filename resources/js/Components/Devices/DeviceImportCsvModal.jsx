import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import { router } from '@inertiajs/react';
import axios from 'axios';
import { useRef, useState } from 'react';
import { RiCloseLine, RiDownload2Line, RiEyeLine, RiUpload2Line } from 'react-icons/ri';

export default function DeviceImportCsvModal({ show, onClose }) {
    const fileInputRef = useRef(null);
    const [file, setFile] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [preview, setPreview] = useState(null);
    const [result, setResult] = useState(null);

    const resetState = () => {
        setFile(null);
        setBusy(false);
        setError('');
        setPreview(null);
        setResult(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleClose = () => {
        resetState();
        onClose();
    };

    const handlePreview = async () => {
        if (!file) {
            return;
        }

        setBusy(true);
        setError('');
        setResult(null);

        try {
            const formData = new FormData();
            formData.append('file', file);
            const { data } = await axios.post(route('devices.import.csv.preview'), formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setPreview(data);
        } catch (err) {
            setError(err?.response?.data?.message || 'Unable to validate CSV file.');
        } finally {
            setBusy(false);
        }
    };

    const handleCommit = async () => {
        if (!file) {
            return;
        }

        setBusy(true);
        setError('');

        try {
            const formData = new FormData();
            formData.append('file', file);
            const { data } = await axios.post(route('devices.import.csv'), formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setResult(data);
            setPreview(null);
            router.reload({ only: ['devices', 'category_counts'] });
        } catch (err) {
            setError(err?.response?.data?.message || 'Bulk CSV import failed.');
        } finally {
            setBusy(false);
        }
    };

    const downloadErrorsCsv = (errors) => {
        if (!errors || errors.length === 0) {
            return;
        }

        const csvLines = ['row,asset_tag,errors'];
        for (const item of errors) {
            const msg = (item.messages || []).join('; ').replaceAll('"', '""');
            const tag = String(item.asset_tag || '').replaceAll('"', '""');
            csvLines.push(`${item.row},"${tag}","${msg}"`);
        }

        const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', 'itfleet-hardware-import-errors.csv');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const activeErrors = result?.errors ?? preview?.errors ?? [];

    return (
        <Modal show={show} onClose={handleClose} maxWidth="2xl">
            <div className="p-6 space-y-4">
                <div className="flex items-start justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
                    <div>
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                            Bulk Import Hardware Assets (CSV)
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Dry-run validate rows, review conflicts, and import clean hardware assets atomically.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label="Close hardware CSV import modal"
                        className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer"
                    >
                        <RiCloseLine className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-3 rounded-sm border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-xs text-zinc-600 dark:text-zinc-300 space-y-1">
                    <div className="font-medium text-zinc-800 dark:text-zinc-200">Required &amp; Optional Columns</div>
                    <code className="block font-mono text-[11px] text-[#026eff] dark:text-sky-400 break-all">
                        asset_tag, device_type, brand, model, serial_number, barcode, cpu, cpu_tier, ram_gb, storage_type, storage_gb, gpu_tier, year_acquired, purchase_cost, stockroom_code, warranty_expiry
                    </code>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Compute types (<code>laptop</code>, <code>desktop</code>) require <code>cpu</code>, <code>cpu_tier</code>, <code>ram_gb</code>, <code>storage_type</code>, and <code>storage_gb</code>.
                    </p>
                </div>

                <div>
                    <InputLabel htmlFor="devices_csv_file" value="Hardware CSV File *" />
                    <input
                        ref={fileInputRef}
                        id="devices_csv_file"
                        type="file"
                        accept=".csv,text/csv"
                        onChange={(e) => {
                            setFile(e.target.files?.[0] || null);
                            setPreview(null);
                            setResult(null);
                            setError('');
                        }}
                        className="mt-1.5 block w-full rounded-sm text-xs text-zinc-700 dark:text-zinc-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-sm file:border file:border-zinc-200 dark:file:border-zinc-700 file:text-xs file:font-medium file:bg-white dark:file:bg-zinc-900 file:text-zinc-700 dark:file:text-zinc-200 border border-zinc-200 dark:border-zinc-800 p-1.5 bg-white dark:bg-zinc-950 cursor-pointer"
                    />
                    <InputError message={error} className="mt-1.5" />
                </div>

                {preview && (
                    <div className="p-3 rounded-sm border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                                Dry-Run Preview ({preview.total_rows} rows)
                            </span>
                            <div className="flex items-center gap-3 tabular-nums">
                                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                    {preview.valid_count} valid
                                </span>
                                <span className="text-rose-600 dark:text-rose-400 font-medium">
                                    {preview.error_count} errors
                                </span>
                            </div>
                        </div>
                    </div>
                )}

                {result && (
                    <div className="p-3 rounded-sm border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
                        Imported <strong>{result.imported_count}</strong> asset(s); skipped <strong>{result.skipped_count}</strong> invalid row(s).
                    </div>
                )}

                {activeErrors.length > 0 && (
                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-rose-700 dark:text-rose-400">
                                Row Validation Issues ({activeErrors.length})
                            </span>
                            <button
                                type="button"
                                onClick={() => downloadErrorsCsv(activeErrors)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#026eff] dark:text-sky-400 hover:underline cursor-pointer"
                            >
                                <RiDownload2Line className="w-3.5 h-3.5" />
                                <span>Download Error CSV</span>
                            </button>
                        </div>
                        <div className="max-h-40 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-sm divide-y divide-zinc-100 dark:divide-zinc-800 text-[11px]">
                            {activeErrors.slice(0, 30).map((err, idx) => (
                                <div key={`${err.row}-${idx}`} className="px-3 py-2 flex items-start gap-2">
                                    <span className="font-mono text-zinc-500 shrink-0">Row {err.row}</span>
                                    <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300 shrink-0">
                                        {err.asset_tag || '—'}
                                    </span>
                                    <span className="text-rose-600 dark:text-rose-400">
                                        {(err.messages || []).join(' ')}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-end gap-2">
                    <SecondaryButton type="button" onClick={handleClose}>
                        Close
                    </SecondaryButton>
                    <button
                        type="button"
                        onClick={handlePreview}
                        disabled={busy || !file}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                    >
                        <RiEyeLine className="w-3.5 h-3.5" />
                        <span>{busy ? 'Checking...' : 'Preview / Dry-Run'}</span>
                    </button>
                    <PrimaryButton
                        type="button"
                        onClick={handleCommit}
                        disabled={busy || !file || (preview !== null && preview.valid_count === 0)}
                    >
                        <span className="inline-flex items-center gap-1.5">
                            <RiUpload2Line className="w-3.5 h-3.5" />
                            <span>{busy ? 'Importing...' : 'Confirm Import'}</span>
                        </span>
                    </PrimaryButton>
                </div>
            </div>
        </Modal>
    );
}
