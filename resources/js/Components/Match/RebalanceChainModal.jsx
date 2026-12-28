import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import {
    RiArrowRightLine,
    RiCheckLine,
    RiCloseLine,
    RiGitBranchLine,
} from 'react-icons/ri';

const formatPct = (val) => {
    const num = Number(val ?? 0);
    return Math.round(num <= 1 ? num * 100 : num);
};

const formatCurrency = (val) =>
    `₱${Number(val || 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

export default function RebalanceChainModal({
    show,
    chain,
    isExecuting,
    onClose,
    onExecute,
}) {
    if (!chain) return null;

    return (
        <Modal show={show} onClose={onClose} maxWidth="2xl">
            <div className="p-6">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
                    <div>
                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border border-[#0e87cc]/30 text-[11px] font-medium bg-[#0e87cc]/10 text-[#0b71ac] dark:text-sky-400 mb-1.5">
                            <RiGitBranchLine className="w-3 h-3" />
                            <span>
                                {chain.type_label} &bull;{' '}
                                {chain.stockroom_units_used === 0
                                    ? 'Zero Stockroom Units Needed'
                                    : `${chain.stockroom_units_used} Stockroom Unit(s)`}
                            </span>
                        </div>
                        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                            Confirm Atomic Fleet Rebalance Chain
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {chain.participants_flow}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isExecuting}
                        className="p-1.5 rounded-sm border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer disabled:opacity-40"
                        aria-label="Close modal"
                    >
                        <RiCloseLine className="w-4 h-4" />
                    </button>
                </div>

                {/* Key Metrics */}
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-sm bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 p-3">
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400">CapEx Avoided</div>
                        <div className="mt-1 text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {formatCurrency(chain.capex_saved_php)}
                        </div>
                    </div>
                    <div className="rounded-sm bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 p-3">
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400">Net Fit Gain</div>
                        <div className="mt-1 text-sm font-semibold text-[#0b71ac] dark:text-sky-400 tabular-nums">
                            +{formatPct(chain.net_score_gain)}%
                        </div>
                    </div>
                    <div className="rounded-sm bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 p-3">
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400">Deficit Reduced</div>
                        <div className="mt-1 text-sm font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                            -{formatPct(chain.deficit_reduction)}%
                        </div>
                    </div>
                    <div className="rounded-sm bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 p-3">
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400">Waste Reduced</div>
                        <div className="mt-1 text-sm font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                            -{formatPct(chain.waste_reduction)}%
                        </div>
                    </div>
                </div>

                {/* Move-by-Move Breakdown */}
                <div className="mt-4 space-y-2">
                    {(chain.moves || []).map((move, idx) => (
                        <div
                            key={`${move.employee_id}-${move.to_device_id}-${idx}`}
                            className="rounded-sm border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                            <div className="min-w-0">
                                <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                                    {move.employee?.name}{' '}
                                    <span className="font-normal text-zinc-500 dark:text-zinc-400">
                                        ({move.employee?.role_profile_name})
                                    </span>
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-300 tabular-nums">
                                    <span className="font-mono text-zinc-500 dark:text-zinc-400">
                                        {move.from_device?.asset_tag}
                                    </span>
                                    <RiArrowRightLine className="w-3 h-3 text-zinc-400" />
                                    <span className="font-mono font-semibold text-[#0b71ac] dark:text-sky-400">
                                        {move.to_device?.asset_tag}
                                    </span>
                                    <span>
                                        ({move.to_device?.brand} {move.to_device?.model}, {move.to_device?.ram_gb}GB)
                                    </span>
                                    <span className="text-[10px] text-zinc-400">
                                        {move.source_type === 'stockroom'
                                            ? '• from Stockroom'
                                            : `• from ${move.from_employee_name}`}
                                    </span>
                                </div>
                            </div>
                            <div className="shrink-0 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {formatPct(move.before_score)}% &rarr; {formatPct(move.after_score)}%
                            </div>
                        </div>
                    ))}

                    {chain.released_to_stockroom && (
                        <div className="rounded-sm border border-dashed border-zinc-300 dark:border-zinc-700 px-3 py-2 text-[11px] text-zinc-600 dark:text-zinc-300">
                            Returned to Stockroom:{' '}
                            <span className="font-mono font-medium">
                                {chain.released_to_stockroom.asset_tag}
                            </span>{' '}
                            ({chain.released_to_stockroom.brand} {chain.released_to_stockroom.model})
                        </div>
                    )}
                </div>

                {/* Execution Steps */}
                <div className="mt-4 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Atomic Transaction Steps
                    </div>
                    <div className="space-y-1.5">
                        {(chain.plan_steps || []).map((step, i) => (
                            <div key={i} className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                                <span className="mt-0.5 w-4 h-4 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0 text-[10px] font-semibold">
                                    {i + 1}
                                </span>
                                <span>{step}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2">
                    <SecondaryButton type="button" onClick={onClose} disabled={isExecuting}>
                        Cancel
                    </SecondaryButton>
                    <PrimaryButton type="button" onClick={onExecute} disabled={isExecuting}>
                        <RiCheckLine className="w-3.5 h-3.5 mr-1.5" />
                        <span>{isExecuting ? 'Executing Rebalance...' : 'Execute Rebalance Chain'}</span>
                    </PrimaryButton>
                </div>
            </div>
        </Modal>
    );
}
