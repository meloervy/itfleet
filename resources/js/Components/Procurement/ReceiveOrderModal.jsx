import Modal from '@/Components/Modal';
import { RiCloseLine, RiInboxArchiveLine } from 'react-icons/ri';

export default function ReceiveOrderModal({ receiveTarget, receiveForm, onClose, onSubmit }) {
    return (
        <Modal show={Boolean(receiveTarget)} onClose={onClose} maxWidth="lg">
            {receiveTarget && (
                <form onSubmit={onSubmit} className="p-6 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center gap-2">
                            <RiInboxArchiveLine className="w-4 h-4 text-emerald-600" />
                            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                Receive {receiveTarget.po_number} into Live Inventory
                            </h2>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close receive modal"
                            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                        >
                            <RiCloseLine className="w-4 h-4" />
                        </button>
                    </div>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Receiving generates unique asset tags for hardware items (with warranty &amp; vendor metadata) or provisions active software license contracts automatically.
                    </p>

                    <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                            Receiving Stockroom Location
                        </label>
                        <input
                            type="text"
                            value={receiveForm.data.location}
                            onChange={(e) => receiveForm.setData('location', e.target.value)}
                            className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5"
                        />
                    </div>

                    <div className="space-y-2">
                        {(receiveTarget.items || []).map((item) => {
                            const rem = Math.max(0, Number(item.quantity) - Number(item.received_quantity || 0));
                            return (
                                <div
                                    key={item.id}
                                    className="flex items-center justify-between gap-3 p-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 text-xs"
                                >
                                    <div className="min-w-0">
                                        <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                            {item.brand ? `${item.brand} ` : ''}
                                            {item.model}
                                        </div>
                                        <div className="text-[11px] text-zinc-400 capitalize">
                                            {item.item_type} &middot; Remaining: {rem} of {item.quantity}
                                        </div>
                                    </div>
                                    <input
                                        type="number"
                                        min="0"
                                        max={rem}
                                        disabled={rem === 0}
                                        value={receiveForm.data.quantities[String(item.id)] ?? 0}
                                        onChange={(e) =>
                                            receiveForm.setData('quantities', {
                                                ...receiveForm.data.quantities,
                                                [String(item.id)]: Number(e.target.value),
                                            })
                                        }
                                        className="w-20 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs py-1.5 px-2 text-right tabular-nums"
                                    />
                                </div>
                            );
                        })}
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
                            disabled={receiveForm.processing}
                            className="px-4 py-2 rounded-md border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                        >
                            {receiveForm.processing ? 'Receiving...' : 'Confirm & Provision Assets'}
                        </button>
                    </div>
                </form>
            )}
        </Modal>
    );
}
