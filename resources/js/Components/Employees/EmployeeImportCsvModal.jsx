import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import { RiCloseLine } from 'react-icons/ri';

export default function EmployeeImportCsvModal({
    show,
    csvInputRef,
    importData,
    setImportData,
    importErrors,
    importingCsv,
    onClose,
    onSubmit,
}) {
    return (
        <Modal show={show} onClose={onClose} maxWidth="md">
            <form onSubmit={onSubmit} className="p-6">
                <div className="flex items-start justify-between pb-4 border-b border-zinc-100 dark:border-zinc-800">
                    <div>
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                            Import Employees from CSV
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Bulk add or update staff records matched by name and department.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close CSV import modal"
                        className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition cursor-pointer"
                    >
                        <RiCloseLine className="w-4 h-4" />
                    </button>
                </div>

                <div className="mt-4 space-y-4">
                    <div className="p-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-xs text-zinc-600 dark:text-zinc-300 space-y-1">
                        <div className="font-medium text-zinc-800 dark:text-zinc-200">Expected CSV Columns</div>
                        <code className="block font-mono text-[11px] text-[#026eff] dark:text-sky-400">
                            name, department, role_profile, notes
                        </code>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span className="font-medium">name</span> and <span className="font-medium">department</span> are required. Matching <span className="font-medium">role_profile</span> names are linked automatically.
                        </p>
                    </div>

                    <div>
                        <InputLabel htmlFor="employees_csv_file" value="CSV File *" />
                        <input
                            ref={csvInputRef}
                            id="employees_csv_file"
                            type="file"
                            accept=".csv,text/csv"
                            onChange={(e) => setImportData('file', e.target.files?.[0] || null)}
                            required
                            className="mt-1.5 block w-full rounded-md text-xs text-zinc-700 dark:text-zinc-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-zinc-200 dark:file:border-zinc-700 file:text-xs file:font-medium file:bg-white dark:file:bg-zinc-900 file:text-zinc-700 dark:file:text-zinc-200 hover:file:bg-zinc-50 dark:hover:file:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 p-1.5 bg-white dark:bg-zinc-950 cursor-pointer"
                        />
                        <InputError message={importErrors.file} className="mt-1.5" />
                    </div>
                </div>

                <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2">
                    <SecondaryButton type="button" onClick={onClose}>
                        Cancel
                    </SecondaryButton>
                    <PrimaryButton type="submit" disabled={importingCsv || !importData.file}>
                        {importingCsv ? 'Importing...' : 'Import CSV'}
                    </PrimaryButton>
                </div>
            </form>
        </Modal>
    );
}
