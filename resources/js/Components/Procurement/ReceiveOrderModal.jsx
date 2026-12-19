import Modal from '@/Components/Modal';
import { useState } from 'react';
import { RiBarcodeLine, RiCloseLine, RiInboxArchiveLine } from 'react-icons/ri';

export default function ReceiveOrderModal({
    receiveTarget,
    receiveForm,
    stockroomOptions = [],
    onClose,
    onSubmit,
}) {
    const [expandedSerialItems, setExpandedSerialItems] = useState({});

    const toggleSerialCapture = (itemId) => {
        setExpandedSerialItems((prev) => ({
            ...prev,
            [String(itemId)]: !prev[String(itemId)],
        }));
    };

    const handleStockroomChange = (stockroomId) => {
        const selected = stockroomOptions.find((sr) => String(sr.id) === String(stockroomId));
        receiveForm.setData((prev) => ({
            ...prev,
            stockroom_id: stockroomId,
            location: selected ? (selected.location || selected.name) : prev.location,
        }));
    };

    const updateUnitIdentifier = (field, itemId, index, value) => {
        const key = String(itemId);
        const currentGroup = Array.isArray(receiveForm.data[field]?.[key])
            ? [...receiveForm.data[field][key]]
            : [];
        currentGroup[index] = value;

        receiveForm.setData(field, {
            ...(receiveForm.data[field] || {}),
            [key]: currentGroup,
        });
    };

    return (
        <Modal show={Boolean(receiveTarget)} onClose={onClose} maxWidth="2xl">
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label
                                htmlFor="receive-stockroom"
                                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                            >
                                Receiving Stockroom
                            </label>
                            <select
                                id="receive-stockroom"
                                name="stockroom_id"
                                value={receiveForm.data.stockroom_id || ''}
                                onChange={(e) => handleStockroomChange(e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5"
                            >
                                <option value="">None / Direct Deployment</option>
                                {stockroomOptions.map((sr) => (
                                    <option key={sr.id} value={String(sr.id)}>
                                        {sr.code} &mdash; {sr.name}
                                    </option>
                                ))}
                            </select>
                            {receiveForm.errors.stockroom_id && (
                                <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                    {receiveForm.errors.stockroom_id}
                                </p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="receive-location"
                                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                            >
                                Physical Location Label
                            </label>
                            <input
                                id="receive-location"
                                name="location"
                                type="text"
                                value={receiveForm.data.location}
                                onChange={(e) => receiveForm.setData('location', e.target.value)}
                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 py-2 px-2.5"
                            />
                            {receiveForm.errors.location && (
                                <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                    {receiveForm.errors.location}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="space-y-2.5 max-h-[45vh] overflow-y-auto pr-1">
                        {(receiveTarget.items || []).map((item) => {
                            const itemKey = String(item.id);
                            const rem = Math.max(0, Number(item.quantity) - Number(item.received_quantity || 0));
                            const qtyToReceive = Math.min(
                                rem,
                                Math.max(0, Number(receiveForm.data.quantities[itemKey] ?? 0))
                            );
                            const isHardware = item.item_type === 'hardware';
                            const hasIdentifierError = Object.keys(receiveForm.errors || {}).some(
                                (errKey) =>
                                    errKey.startsWith(`serials.${itemKey}.`) ||
                                    errKey.startsWith(`barcodes.${itemKey}.`)
                            );
                            const showSerials =
                                isHardware &&
                                qtyToReceive > 0 &&
                                (Boolean(expandedSerialItems[itemKey]) || hasIdentifierError);
                            const qtyInputId = `receive-qty-${item.id}`;

                            return (
                                <div
                                    key={item.id}
                                    className="p-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 text-xs space-y-2.5"
                                >
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                                                {item.brand ? `${item.brand} ` : ''}
                                                {item.model}
                                            </div>
                                            <div className="text-[11px] text-zinc-400 capitalize">
                                                {item.item_type} &middot; Remaining: {rem} of {item.quantity}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            {isHardware && qtyToReceive > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => toggleSerialCapture(item.id)}
                                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:border-[#026eff] hover:text-[#026eff] dark:hover:text-sky-400 transition cursor-pointer"
                                                >
                                                    <RiBarcodeLine className="w-3.5 h-3.5" />
                                                    <span>
                                                        {showSerials ? 'Hide Serials' : 'Scan Serial / Barcode'}
                                                    </span>
                                                </button>
                                            )}

                                            <label htmlFor={qtyInputId} className="sr-only">
                                                Quantity to receive for {item.model}
                                            </label>
                                            <input
                                                id={qtyInputId}
                                                name={`quantities[${itemKey}]`}
                                                type="number"
                                                min="0"
                                                max={rem}
                                                disabled={rem === 0}
                                                value={receiveForm.data.quantities[itemKey] ?? 0}
                                                onChange={(e) =>
                                                    receiveForm.setData('quantities', {
                                                        ...receiveForm.data.quantities,
                                                        [itemKey]: Number(e.target.value),
                                                    })
                                                }
                                                className="w-20 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs py-1.5 px-2 text-right tabular-nums"
                                            />
                                        </div>
                                    </div>

                                    {showSerials && (
                                        <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2">
                                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                                Optional: capture manufacturer serial numbers and physical barcodes at intake.
                                            </div>
                                            {Array.from({ length: qtyToReceive }).map((_, idx) => {
                                                const serialErr = receiveForm.errors[`serials.${itemKey}.${idx}`];
                                                const barcodeErr = receiveForm.errors[`barcodes.${itemKey}.${idx}`];
                                                const serialId = `receive-serial-${item.id}-${idx}`;
                                                const barcodeId = `receive-barcode-${item.id}-${idx}`;

                                                return (
                                                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                                                        <div className="sm:col-span-2 pt-2 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                                            Unit #{idx + 1}
                                                        </div>
                                                        <div className="sm:col-span-5">
                                                            <label htmlFor={serialId} className="sr-only">
                                                                Unit #{idx + 1} Serial Number
                                                            </label>
                                                            <input
                                                                id={serialId}
                                                                name={`serials[${itemKey}][${idx}]`}
                                                                type="text"
                                                                placeholder={`Serial #${idx + 1} (optional)`}
                                                                value={receiveForm.data.serials?.[itemKey]?.[idx] ?? ''}
                                                                onChange={(e) =>
                                                                    updateUnitIdentifier('serials', itemKey, idx, e.target.value)
                                                                }
                                                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 py-1.5 px-2 font-mono"
                                                            />
                                                            {serialErr && (
                                                                <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                                                    {serialErr}
                                                                </p>
                                                            )}
                                                        </div>
                                                        <div className="sm:col-span-5">
                                                            <label htmlFor={barcodeId} className="sr-only">
                                                                Unit #{idx + 1} Barcode
                                                            </label>
                                                            <input
                                                                id={barcodeId}
                                                                name={`barcodes[${itemKey}][${idx}]`}
                                                                type="text"
                                                                placeholder={`Barcode #${idx + 1} (optional)`}
                                                                value={receiveForm.data.barcodes?.[itemKey]?.[idx] ?? ''}
                                                                onChange={(e) =>
                                                                    updateUnitIdentifier('barcodes', itemKey, idx, e.target.value)
                                                                }
                                                                className="w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 py-1.5 px-2 font-mono"
                                                            />
                                                            {barcodeErr && (
                                                                <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                                                    {barcodeErr}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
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
