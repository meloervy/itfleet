import Modal from '@/Components/Modal';
import { RiCloseLine } from 'react-icons/ri';

export default function VendorFormModal({ show, editingVendor, vendorForm, onClose, onSubmit }) {
    return (
        <Modal show={show} onClose={onClose} maxWidth="lg">
            <form onSubmit={onSubmit} className="p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {editingVendor ? `Edit Vendor: ${editingVendor.name}` : 'Register Approved Vendor'}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close vendor modal"
                        className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                        <RiCloseLine className="w-4 h-4" />
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Vendor Name *
                        </label>
                        <input
                            type="text"
                            required
                            value={vendorForm.data.name}
                            onChange={(e) => vendorForm.setData('name', e.target.value)}
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                        />
                        {vendorForm.errors.name && (
                            <p className="text-[11px] text-rose-500 mt-1">{vendorForm.errors.name}</p>
                        )}
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Vendor Code
                        </label>
                        <input
                            type="text"
                            value={vendorForm.data.code}
                            onChange={(e) => vendorForm.setData('code', e.target.value)}
                            placeholder="Auto-generated if blank"
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5 font-mono"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Category *
                        </label>
                        <select
                            value={vendorForm.data.category}
                            onChange={(e) => vendorForm.setData('category', e.target.value)}
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                        >
                            <option value="hardware">Hardware OEM</option>
                            <option value="software">Software / SaaS</option>
                            <option value="reseller">VAR / Reseller</option>
                            <option value="maintenance">Maintenance / Depot</option>
                            <option value="telecom">Telecom / Carrier</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Status *
                        </label>
                        <select
                            value={vendorForm.data.status}
                            onChange={(e) => vendorForm.setData('status', e.target.value)}
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                        >
                            <option value="preferred">Preferred Partner</option>
                            <option value="active">Active</option>
                            <option value="suspended">Suspended</option>
                            <option value="inactive">Inactive</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Account Manager
                        </label>
                        <input
                            type="text"
                            value={vendorForm.data.contact_name}
                            onChange={(e) => vendorForm.setData('contact_name', e.target.value)}
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Contact Email
                        </label>
                        <input
                            type="email"
                            value={vendorForm.data.contact_email}
                            onChange={(e) => vendorForm.setData('contact_email', e.target.value)}
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Contract SLA
                        </label>
                        <input
                            type="text"
                            value={vendorForm.data.contract_sla}
                            onChange={(e) => vendorForm.setData('contract_sla', e.target.value)}
                            placeholder="Next-Business-Day Onsite"
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Payment Terms
                        </label>
                        <input
                            type="text"
                            value={vendorForm.data.payment_terms}
                            onChange={(e) => vendorForm.setData('payment_terms', e.target.value)}
                            placeholder="Net 30"
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs py-2 px-2.5"
                        />
                    </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3.5 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={vendorForm.processing}
                        className="px-4 py-2 rounded-md border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                    >
                        {vendorForm.processing ? 'Saving...' : editingVendor ? 'Update Vendor' : 'Register Vendor'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
