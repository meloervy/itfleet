import Modal from '@/Components/Modal';
import { formatPhp } from '@/lib/formatters';
import { RiAddLine, RiCloseLine, RiDeleteBinLine } from 'react-icons/ri';

export default function CreatePurchaseOrderModal({
    show,
    orderForm,
    vendorOptions = [],
    draftOrderTotal,
    onClose,
    onSubmit,
    onAddItem,
    onUpdateItem,
    onRemoveItem,
}) {
    return (
        <Modal show={show} onClose={onClose} maxWidth="2xl">
            <form onSubmit={onSubmit} className="p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        Create Purchase Order
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close create purchase order modal"
                        className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                        <RiCloseLine className="w-4 h-4" />
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Purchase Order Title *
                        </label>
                        <input
                            type="text"
                            required
                            value={orderForm.data.title}
                            onChange={(e) => orderForm.setData('title', e.target.value)}
                            placeholder="e.g., Q1 Engineering Laptop Replenishment"
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Vendor *
                        </label>
                        <select
                            required
                            value={orderForm.data.vendor_id}
                            onChange={(e) => orderForm.setData('vendor_id', e.target.value)}
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                        >
                            {vendorOptions.map((v) => (
                                <option key={v.id} value={v.id}>
                                    {v.name} ({v.code})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Initial Workflow State
                        </label>
                        <select
                            value={orderForm.data.status}
                            onChange={(e) => orderForm.setData('status', e.target.value)}
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                        >
                            <option value="submitted">Submitted for Approval</option>
                            <option value="draft">Save as Draft</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Department
                        </label>
                        <input
                            type="text"
                            value={orderForm.data.department}
                            onChange={(e) => orderForm.setData('department', e.target.value)}
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Expected Delivery Date
                        </label>
                        <input
                            type="date"
                            value={orderForm.data.expected_delivery_date}
                            onChange={(e) => orderForm.setData('expected_delivery_date', e.target.value)}
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5 focus:border-[#026eff] focus:ring-0"
                        />
                    </div>
                </div>

                {/* Line Items */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                            Order Line Items
                        </span>
                        <button
                            type="button"
                            onClick={onAddItem}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#026eff] dark:text-sky-400 hover:underline cursor-pointer"
                        >
                            <RiAddLine className="w-3.5 h-3.5" />
                            <span>Add Line Item</span>
                        </button>
                    </div>

                    <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1">
                        {orderForm.data.items.map((item, idx) => (
                            <div
                                key={idx}
                                className="p-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 grid grid-cols-12 gap-2 items-end"
                            >
                                <div className="col-span-6 sm:col-span-3">
                                    <label className="block text-[10px] text-zinc-500 mb-0.5">Type</label>
                                    <select
                                        value={item.item_type}
                                        onChange={(e) => onUpdateItem(idx, 'item_type', e.target.value)}
                                        className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs py-1.5 px-2"
                                    >
                                        <option value="hardware">Hardware</option>
                                        <option value="software">Software Seats</option>
                                    </select>
                                </div>
                                {item.item_type === 'hardware' && (
                                    <div className="col-span-6 sm:col-span-3">
                                        <label className="block text-[10px] text-zinc-500 mb-0.5">Category</label>
                                        <select
                                            value={item.device_type}
                                            onChange={(e) => onUpdateItem(idx, 'device_type', e.target.value)}
                                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs py-1.5 px-2"
                                        >
                                            <option value="laptop">Laptop</option>
                                            <option value="desktop">Desktop</option>
                                            <option value="monitor">Monitor</option>
                                            <option value="mobile">Mobile</option>
                                            <option value="peripheral">Peripheral</option>
                                        </select>
                                    </div>
                                )}
                                <div className="col-span-5 sm:col-span-2">
                                    <label className="block text-[10px] text-zinc-500 mb-0.5">Brand</label>
                                    <input
                                        type="text"
                                        value={item.brand}
                                        onChange={(e) => onUpdateItem(idx, 'brand', e.target.value)}
                                        placeholder="Dell"
                                        className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs py-1.5 px-2"
                                    />
                                </div>
                                <div className={item.item_type === 'hardware' ? 'col-span-7 sm:col-span-4' : 'col-span-7 sm:col-span-7'}>
                                    <label className="block text-[10px] text-zinc-500 mb-0.5">Model / License Title *</label>
                                    <input
                                        type="text"
                                        required
                                        value={item.model}
                                        onChange={(e) => onUpdateItem(idx, 'model', e.target.value)}
                                        placeholder="Latitude 7450 / Figma Org"
                                        className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs py-1.5 px-2"
                                    />
                                </div>
                                <div className="col-span-4 sm:col-span-3">
                                    <label className="block text-[10px] text-zinc-500 mb-0.5">Qty / Seats *</label>
                                    <input
                                        type="number"
                                        min="1"
                                        required
                                        value={item.quantity}
                                        onChange={(e) => onUpdateItem(idx, 'quantity', Number(e.target.value))}
                                        className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs py-1.5 px-2 tabular-nums"
                                    />
                                </div>
                                <div className="col-span-5 sm:col-span-5">
                                    <label className="block text-[10px] text-zinc-500 mb-0.5">Unit Cost (PHP) *</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        required
                                        value={item.unit_cost}
                                        onChange={(e) => onUpdateItem(idx, 'unit_cost', Number(e.target.value))}
                                        className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs py-1.5 px-2 tabular-nums"
                                    />
                                </div>
                                <div className="col-span-3 sm:col-span-3">
                                    <label className="block text-[10px] text-zinc-500 mb-0.5">Warranty (mos)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={item.warranty_months}
                                        onChange={(e) => onUpdateItem(idx, 'warranty_months', Number(e.target.value))}
                                        className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs py-1.5 px-2 tabular-nums"
                                    />
                                </div>
                                <div className="col-span-12 sm:col-span-1 flex justify-end">
                                    {orderForm.data.items.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => onRemoveItem(idx)}
                                            aria-label="Remove line item"
                                            className="p-1.5 text-zinc-400 hover:text-rose-500 cursor-pointer"
                                            title="Remove item"
                                        >
                                            <RiDeleteBinLine className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="text-xs text-zinc-500">
                        Estimated Total:{' '}
                        <strong className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {formatPhp(draftOrderTotal)}
                        </strong>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-3.5 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={orderForm.processing}
                            className="px-4 py-2 rounded-md border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                        >
                            {orderForm.processing ? 'Creating...' : 'Create PO'}
                        </button>
                    </div>
                </div>
            </form>
        </Modal>
    );
}
