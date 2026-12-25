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

const connectivityOptions = [
    { value: 'online', label: 'Online (Reporting)' },
    { value: 'offline', label: 'Offline (Unreachable)' },
];

const healthStatusOptions = [
    { value: 'healthy', label: 'Healthy / Optimal' },
    { value: 'warning', label: 'Warning (Needs Attention)' },
    { value: 'critical', label: 'Critical (Action Required)' },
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
    const updateProfile = (group, key, value) => {
        setEditData(group, {
            ...(editData[group] || {}),
            [key]: value,
        });
    };

    const sw = editData.software_info || {};
    const sys = editData.system_status || {};
    const idInfo = editData.identification_info || {};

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

                {/* Software, System Status & Identification Telemetry */}
                <details className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 p-4 group">
                    <summary className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 cursor-pointer select-none flex items-center justify-between">
                        <span>Software, System Status &amp; Identification Details</span>
                        <span className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 group-open:hidden">
                            Expand to edit telemetry
                        </span>
                    </summary>

                    <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-5">
                        {/* Software Information */}
                        <div className="space-y-3">
                            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Software Information
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        OS Name
                                    </label>
                                    <input
                                        type="text"
                                        value={sw.os_name || ''}
                                        onChange={(e) => updateProfile('software_info', 'os_name', e.target.value)}
                                        placeholder="e.g. Windows 11 Pro"
                                        className={fieldInputClasses}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        OS Edition
                                    </label>
                                    <input
                                        type="text"
                                        value={sw.os_edition || ''}
                                        onChange={(e) => updateProfile('software_info', 'os_edition', e.target.value)}
                                        placeholder="e.g. 24H2 (Corporate)"
                                        className={fieldInputClasses}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        OS Version / Build
                                    </label>
                                    <input
                                        type="text"
                                        value={sw.os_version || ''}
                                        onChange={(e) => updateProfile('software_info', 'os_version', e.target.value)}
                                        placeholder="e.g. 10.0.26100.2454"
                                        className={`${fieldInputClasses} font-mono`}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        OS Serial / License ID
                                    </label>
                                    <input
                                        type="text"
                                        value={sw.os_serial || ''}
                                        onChange={(e) => updateProfile('software_info', 'os_serial', e.target.value)}
                                        placeholder="00331-20000-AAOEM"
                                        className={`${fieldInputClasses} font-mono`}
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                    Computer Description
                                </label>
                                <input
                                    type="text"
                                    value={sw.description || ''}
                                    onChange={(e) => updateProfile('software_info', 'description', e.target.value)}
                                    placeholder="e.g. Standard company managed Notebook endpoint."
                                    className={fieldInputClasses}
                                />
                            </div>
                        </div>

                        {/* System Status */}
                        <div className="space-y-3 pt-4 border-t border-zinc-200/70 dark:border-zinc-800">
                            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                System Status &amp; Security
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        Connectivity
                                    </label>
                                    <CustomSelect
                                        value={sys.connectivity || ''}
                                        onChange={(val) => updateProfile('system_status', 'connectivity', val)}
                                        options={connectivityOptions}
                                        placeholder="Select status..."
                                        size="md"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        Health Status
                                    </label>
                                    <CustomSelect
                                        value={sys.health_status || ''}
                                        onChange={(val) => updateProfile('system_status', 'health_status', val)}
                                        options={healthStatusOptions}
                                        placeholder="Select health..."
                                        size="md"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        Antivirus Name
                                    </label>
                                    <input
                                        type="text"
                                        value={sys.antivirus_name || ''}
                                        onChange={(e) => updateProfile('system_status', 'antivirus_name', e.target.value)}
                                        placeholder="Windows Defender"
                                        className={fieldInputClasses}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        Firewall Name
                                    </label>
                                    <input
                                        type="text"
                                        value={sys.firewall_name || ''}
                                        onChange={(e) => updateProfile('system_status', 'firewall_name', e.target.value)}
                                        placeholder="Windows Defender Firewall"
                                        className={fieldInputClasses}
                                    />
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-zinc-700 dark:text-zinc-300">
                                <label className="inline-flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={Boolean(sys.antivirus_enabled)}
                                        onChange={(e) => updateProfile('system_status', 'antivirus_enabled', e.target.checked)}
                                        className="rounded border-zinc-300 dark:border-zinc-700 text-[#026eff] focus:ring-[#026eff]"
                                    />
                                    <span>Antivirus Enabled</span>
                                </label>
                                <label className="inline-flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={Boolean(sys.firewall_enabled)}
                                        onChange={(e) => updateProfile('system_status', 'firewall_enabled', e.target.checked)}
                                        className="rounded border-zinc-300 dark:border-zinc-700 text-[#026eff] focus:ring-[#026eff]"
                                    />
                                    <span>Firewall Enabled</span>
                                </label>
                            </div>
                        </div>

                        {/* Identification & Network */}
                        <div className="space-y-3 pt-4 border-t border-zinc-200/70 dark:border-zinc-800">
                            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Identification &amp; Network
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        Device Name
                                    </label>
                                    <input
                                        type="text"
                                        value={idInfo.device_name || ''}
                                        onChange={(e) => updateProfile('identification_info', 'device_name', e.target.value)}
                                        placeholder="MNL-LAP-001"
                                        className={`${fieldInputClasses} font-mono`}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        DNS Name / FQDN
                                    </label>
                                    <input
                                        type="text"
                                        value={idInfo.dns_name || ''}
                                        onChange={(e) => updateProfile('identification_info', 'dns_name', e.target.value)}
                                        placeholder="mnl-lap-001.corp.itfleet.ph"
                                        className={`${fieldInputClasses} font-mono`}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        IP Address
                                    </label>
                                    <input
                                        type="text"
                                        value={idInfo.ip_address || ''}
                                        onChange={(e) => updateProfile('identification_info', 'ip_address', e.target.value)}
                                        placeholder="10.24.12.40"
                                        className={`${fieldInputClasses} font-mono`}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        MAC Address
                                    </label>
                                    <input
                                        type="text"
                                        value={idInfo.mac_address || ''}
                                        onChange={(e) => updateProfile('identification_info', 'mac_address', e.target.value)}
                                        placeholder="B8:CA:3A:12:45:67"
                                        className={`${fieldInputClasses} font-mono`}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        Domain / Workgroup
                                    </label>
                                    <input
                                        type="text"
                                        value={idInfo.domain_workgroup || ''}
                                        onChange={(e) => updateProfile('identification_info', 'domain_workgroup', e.target.value)}
                                        placeholder="corp.itfleet.ph"
                                        className={`${fieldInputClasses} font-mono`}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        Motherboard
                                    </label>
                                    <input
                                        type="text"
                                        value={idInfo.motherboard || ''}
                                        onChange={(e) => updateProfile('identification_info', 'motherboard', e.target.value)}
                                        placeholder="Gigabyte TRX50 AERO D"
                                        className={fieldInputClasses}
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                        Memory Details
                                    </label>
                                    <input
                                        type="text"
                                        value={idInfo.memory_details || ''}
                                        onChange={(e) => updateProfile('identification_info', 'memory_details', e.target.value)}
                                        placeholder="Kingston / 32 GB DDR5-5200 (2x16 GB)"
                                        className={fieldInputClasses}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </details>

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
