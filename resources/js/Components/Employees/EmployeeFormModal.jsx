import CustomSelect from '@/Components/CustomSelect';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TextInput from '@/Components/TextInput';
import { RiCloseLine, RiDeleteBinLine, RiUpload2Line } from 'react-icons/ri';

export default function EmployeeFormModal({
    show,
    editingEmp,
    data,
    setData,
    errors,
    processing,
    filePreview,
    defaultAvatar,
    fileInputRef,
    departments = [],
    roleProfiles = [],
    onClose,
    onSubmit,
    onFileChange,
    onClearAvatar,
}) {
    return (
        <Modal show={show} onClose={onClose} maxWidth="lg">
            <form onSubmit={onSubmit} className="p-6">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
                    <div>
                        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                            {editingEmp ? `Edit ${editingEmp.name}` : 'Register Employee'}
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {editingEmp
                                ? 'Update profile photo, department, and baseline workload role.'
                                : 'Add a team member to assign workstation hardware.'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close employee modal"
                        className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition cursor-pointer"
                    >
                        <RiCloseLine className="w-4 h-4" />
                    </button>
                </div>

                <div className="mt-4 space-y-4">
                    <div className="flex items-center gap-4">
                        <img
                            src={filePreview || defaultAvatar}
                            alt="Avatar preview"
                            onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = defaultAvatar;
                            }}
                            className="w-14 h-14 rounded-md object-cover bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                                Profile Picture
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                PNG, JPG, WebP, or GIF up to 5MB.
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    onChange={onFileChange}
                                    className="hidden"
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                                >
                                    <RiUpload2Line className="w-3.5 h-3.5" />
                                    <span>Upload photo</span>
                                </button>
                                {(filePreview && filePreview !== defaultAvatar) && (
                                    <button
                                        type="button"
                                        onClick={onClearAvatar}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-500/20 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                                    >
                                        <RiDeleteBinLine className="w-3.5 h-3.5" />
                                        <span>Reset</span>
                                    </button>
                                )}
                            </div>
                            <InputError message={errors.profile_picture_file || errors.profile_picture} className="mt-1.5" />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <InputLabel htmlFor="emp_name" value="Full Name *" />
                            <TextInput
                                id="emp_name"
                                type="text"
                                value={data.name}
                                onChange={(e) => setData('name', e.target.value)}
                                className="mt-1.5 block w-full text-xs rounded-md"
                                placeholder="e.g. Elena Rostova"
                                required
                            />
                            <InputError message={errors.name} className="mt-1" />
                        </div>

                        <div>
                            <InputLabel htmlFor="emp_dept" value="Department *" />
                            <TextInput
                                id="emp_dept"
                                type="text"
                                list="emp-departments-list"
                                value={data.department}
                                onChange={(e) => setData('department', e.target.value)}
                                className="mt-1.5 block w-full text-xs rounded-md"
                                placeholder="e.g. Engineering"
                                required
                            />
                            <datalist id="emp-departments-list">
                                {departments.map((d) => (
                                    <option key={d} value={d} />
                                ))}
                            </datalist>
                            <InputError message={errors.department} className="mt-1" />
                        </div>
                    </div>

                    <div>
                        <InputLabel htmlFor="emp_role_profile" value="Role Profile (Workload Baseline)" />
                        <div className="mt-1.5">
                            <CustomSelect
                                value={data.role_profile_id}
                                onChange={(val) => setData('role_profile_id', val)}
                                placeholder="Select role profile..."
                                options={[
                                    { value: '', label: 'None / Custom evaluation only' },
                                    ...roleProfiles.map((rp) => ({
                                        value: String(rp.id),
                                        label: `${rp.name} (${rp.min_cpu_tier?.toUpperCase()} / ${rp.min_ram_gb}GB RAM)`,
                                    })),
                                ]}
                            />
                        </div>
                        <InputError message={errors.role_profile_id} className="mt-1" />
                    </div>

                    <div>
                        <InputLabel htmlFor="emp_notes" value="Workstation & Custodian Notes" />
                        <textarea
                            id="emp_notes"
                            rows={3}
                            value={data.notes}
                            onChange={(e) => setData('notes', e.target.value)}
                            placeholder="Optional seating location, accessory preferences, or accessibility needs..."
                            className="mt-1.5 block w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 py-2 px-3 focus:outline-none focus:border-[#026eff] focus:ring-0"
                        />
                        <InputError message={errors.notes} className="mt-1" />
                    </div>
                </div>

                <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2">
                    <SecondaryButton type="button" onClick={onClose}>
                        Cancel
                    </SecondaryButton>
                    <PrimaryButton type="submit" disabled={processing}>
                        {processing ? 'Saving...' : editingEmp ? 'Save Changes' : 'Register Employee'}
                    </PrimaryButton>
                </div>
            </form>
        </Modal>
    );
}
