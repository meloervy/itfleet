import CustomSelect from '@/Components/CustomSelect';
import {
    RiArchiveLine,
    RiCheckboxCircleLine,
    RiErrorWarningLine,
    RiInformationLine,
    RiLoader4Line,
    RiSaveLine,
    RiSparklingLine,
    RiToolsLine,
    RiUser3Line,
} from 'react-icons/ri';

const conditionOptions = [
    { value: 'excellent', label: 'Excellent (Like New / Minimal Wear)', badge: 'Like New', icon: RiCheckboxCircleLine },
    { value: 'good', label: 'Good (Normal Operational Wear)', badge: 'Standard', icon: RiCheckboxCircleLine },
    { value: 'fair', label: 'Fair (Noticeable Scratches / Moderate Wear)', badge: 'Used', icon: RiInformationLine },
    { value: 'needs_repair', label: 'Needs Repair (Requires Servicing / Degraded)', badge: 'Needs Repair', icon: RiToolsLine },
    { value: 'retired', label: 'Retired (Decommissioned)', badge: 'Retired', icon: RiArchiveLine },
];

const statusOptions = [
    { value: 'available', label: 'Available in Pool Stock', badge: 'Stockroom', icon: RiCheckboxCircleLine },
    { value: 'assigned', label: 'Assigned to Employee', badge: 'In Use', icon: RiUser3Line },
    { value: 'in_repair', label: 'Under Servicing / In Repair', badge: 'Servicing', icon: RiToolsLine },
    { value: 'retired', label: 'Decommissioned / Retired', badge: 'Archived', icon: RiArchiveLine },
];

const fieldInputClasses =
    'w-full text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 py-2 px-3 focus:outline-none focus:border-[#026eff] focus:ring-0 transition';

export default function DeviceEditForm({
    device,
    editData,
    setEditData,
    editErrors,
    updateProcessing,
    stockrooms = [],
    fetchingPhoto,
    photoNotice,
    onFetchHardwarePhoto,
    onSubmit,
    onCancel,
}) {
    return (
        <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-5">
            <div className="border-b border-zinc-100 dark:border-zinc-800 pb-3.5 mb-5">
                <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        Edit Asset Record
                    </h2>
                    <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                        {device.asset_tag}
                    </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Update physical tagging, serial number, barcode, stockroom assignment, condition, and dates.
                </p>
            </div>

            <form id="edit-device-form" onSubmit={onSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Asset Tag <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={editData.asset_tag}
                            onChange={(e) => setEditData('asset_tag', e.target.value.toUpperCase())}
                            placeholder="e.g. LAP-023"
                            className={`${fieldInputClasses} font-mono ${editErrors.asset_tag ? 'border-rose-400 dark:border-rose-600' : ''}`}
                            required
                        />
                        {editErrors.asset_tag && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                                <RiErrorWarningLine className="w-3.5 h-3.5 shrink-0" />
                                <span>{editErrors.asset_tag}</span>
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Serial Number
                        </label>
                        <input
                            type="text"
                            value={editData.serial_number}
                            onChange={(e) => setEditData('serial_number', e.target.value)}
                            placeholder="e.g. C02G45XP19F3"
                            className={`${fieldInputClasses} font-mono ${editErrors.serial_number ? 'border-rose-400 dark:border-rose-600' : ''}`}
                        />
                        {editErrors.serial_number && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                                <RiErrorWarningLine className="w-3.5 h-3.5 shrink-0" />
                                <span>{editErrors.serial_number}</span>
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Barcode
                        </label>
                        <input
                            type="text"
                            value={editData.barcode}
                            onChange={(e) => setEditData('barcode', e.target.value)}
                            placeholder="e.g. 748291038472"
                            className={`${fieldInputClasses} font-mono ${editErrors.barcode ? 'border-rose-400 dark:border-rose-600' : ''}`}
                        />
                        {editErrors.barcode && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                                <RiErrorWarningLine className="w-3.5 h-3.5 shrink-0" />
                                <span>{editErrors.barcode}</span>
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Physical Location
                        </label>
                        <input
                            type="text"
                            value={editData.location}
                            onChange={(e) => setEditData('location', e.target.value)}
                            placeholder="e.g. Floor 3 - IT Room"
                            className={`${fieldInputClasses} ${editErrors.location ? 'border-rose-400 dark:border-rose-600' : ''}`}
                        />
                        {editErrors.location && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                                <RiErrorWarningLine className="w-3.5 h-3.5 shrink-0" />
                                <span>{editErrors.location}</span>
                            </p>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Stockroom
                        </label>
                        <CustomSelect
                            value={String(editData.stockroom_id || '')}
                            onChange={(val) => setEditData('stockroom_id', val)}
                            options={[
                                { value: '', label: 'None / Direct Deployment' },
                                ...stockrooms.map((room) => ({
                                    value: String(room.id),
                                    label: `${room.code} — ${room.name}`,
                                })),
                            ]}
                            size="md"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            End-of-Life (EOL) Date
                        </label>
                        <input
                            type="date"
                            value={editData.eol_date}
                            onChange={(e) => setEditData('eol_date', e.target.value)}
                            className={fieldInputClasses}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            End-of-Support (EOS) Date
                        </label>
                        <input
                            type="date"
                            value={editData.eos_date}
                            onChange={(e) => setEditData('eos_date', e.target.value)}
                            className={fieldInputClasses}
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Physical Condition <span className="text-rose-500">*</span>
                        </label>
                        <CustomSelect
                            value={editData.condition}
                            onChange={(val) => setEditData('condition', val)}
                            options={conditionOptions}
                            placeholder="Select physical condition..."
                            size="md"
                        />
                        {editErrors.condition && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{editErrors.condition}</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Fleet Availability Status <span className="text-rose-500">*</span>
                        </label>
                        <CustomSelect
                            value={editData.status}
                            onChange={(val) => setEditData('status', val)}
                            options={statusOptions}
                            placeholder="Select fleet status..."
                            size="md"
                        />
                        {editErrors.status && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{editErrors.status}</p>
                        )}
                    </div>
                </div>

                <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Device Image URL
                        </label>
                        <button
                            type="button"
                            onClick={onFetchHardwarePhoto}
                            disabled={fetchingPhoto}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#026eff]/30 bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 hover:bg-[#026eff]/15 text-xs font-medium transition disabled:opacity-50 cursor-pointer self-start sm:self-auto"
                        >
                            <RiSparklingLine className="w-3.5 h-3.5" />
                            <span>{fetchingPhoto ? 'Searching...' : 'Auto-Fetch Photo'}</span>
                        </button>
                    </div>
                    <input
                        type="url"
                        value={editData.image_url}
                        onChange={(e) => setEditData('image_url', e.target.value)}
                        placeholder="https://... (Auto-fetch photo or enter custom URL)"
                        className={fieldInputClasses}
                    />
                    {photoNotice && (
                        <p className={`text-xs ${
                            photoNotice.type === 'success'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : photoNotice.type === 'error'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                        }`}>
                            {photoNotice.message}
                        </p>
                    )}
                    {editErrors.image_url && (
                        <p className="text-xs text-rose-600 dark:text-rose-400">{editErrors.image_url}</p>
                    )}
                </div>

                <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Internal Audit Notes
                    </label>
                    <textarea
                        rows={3}
                        value={editData.notes}
                        onChange={(e) => setEditData('notes', e.target.value)}
                        placeholder="Peripheral serial numbers, physical condition notes, or intake remarks..."
                        className={fieldInputClasses}
                    />
                    {editErrors.notes && (
                        <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{editErrors.notes}</p>
                    )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="px-3.5 py-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                    >
                        Discard
                    </button>
                    <button
                        type="submit"
                        disabled={updateProcessing}
                        className="px-4 py-2 rounded-md border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-white text-xs font-medium transition disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
                    >
                        {updateProcessing ? (
                            <>
                                <RiLoader4Line className="animate-spin h-3.5 w-3.5" />
                                <span>Saving...</span>
                            </>
                        ) : (
                            <>
                                <RiSaveLine className="w-3.5 h-3.5" />
                                <span>Save Changes</span>
                            </>
                        )}
                    </button>
                </div>
            </form>
        </div>
    );
}
