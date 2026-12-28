import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import {
    RiAlertLine,
    RiArrowLeftRightLine,
    RiCheckLine,
    RiCloseLine,
    RiSwapLine,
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

export default function PeerSwapModal({
    show,
    swap,
    isExecutingSwap,
    onClose,
    onExecute,
}) {
    if (!swap) return null;

    const empA = swap.employee_a;
    const devA = swap.device_a;
    const empB = swap.employee_b;
    const devB = swap.device_b;

    return (
        <Modal show={show} onClose={onClose} maxWidth="2xl">
            <div className="p-6">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
                    <div>
                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border border-[#4fad27]/30 text-[11px] font-medium bg-[#4fad27]/10 text-[#347519] dark:text-[#78cf52] mb-1.5">
                            <RiSwapLine className="w-3 h-3" />
                            <span>Direct 2-Way Peer Swap &bull; Zero Stockroom Required</span>
                        </div>
                        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                            Confirm Direct Peer Hardware Exchange
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Atomic custody exchange between{' '}
                            <span className="font-medium text-zinc-800 dark:text-zinc-200">{empA?.name}</span> and{' '}
                            <span className="font-medium text-zinc-800 dark:text-zinc-200">{empB?.name}</span>.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isExecutingSwap}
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
                            {formatCurrency(swap.capex_saved_php)}
                        </div>
                    </div>
                    <div className="rounded-sm bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 p-3">
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400">Feasibility</div>
                        <div className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {formatPct(swap.feasibility_score)}%
                        </div>
                    </div>
                    <div className="rounded-sm bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 p-3">
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400">Net Fleet Gain</div>
                        <div className="mt-1 text-sm font-semibold text-[#0b71ac] dark:text-sky-400 tabular-nums">
                            +{formatPct(swap.net_score_gain)}%
                        </div>
                    </div>
                    <div className="rounded-sm bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 p-3">
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400">Logistics</div>
                        <div className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {swap.same_location ? 'Same Site' : 'Cross-Site'}
                        </div>
                    </div>
                </div>

                {/* 2-Way Exchange Visual */}
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3">
                    <div className="rounded-sm bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 p-3.5">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-rose-600 dark:text-rose-400">
                            Receives Upgrade
                        </div>
                        <div className="mt-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {empA?.name}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {empA?.role_profile?.name}
                        </div>
                        <div className="mt-2.5 pt-2 border-t border-zinc-200/80 dark:border-zinc-800 space-y-1 text-[11px] tabular-nums">
                            <div className="text-zinc-500 dark:text-zinc-400">
                                Gives: <span className="font-mono text-zinc-700 dark:text-zinc-300">{devA?.asset_tag}</span> ({devA?.ram_gb}GB)
                            </div>
                            <div className="text-zinc-700 dark:text-zinc-200 font-medium">
                                Gets: <span className="font-mono text-[#0b71ac] dark:text-sky-400">{devB?.asset_tag}</span> ({devB?.brand} {devB?.model})
                            </div>
                            <div className="text-emerald-600 dark:text-emerald-400 font-medium">
                                Alignment: {formatPct(swap.employee_a_before_score)}% &rarr; {formatPct(swap.employee_a_after_score)}%
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center justify-center">
                        <span className="w-8 h-8 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center">
                            <RiArrowLeftRightLine className="w-4 h-4" />
                        </span>
                    </div>

                    <div className="rounded-sm bg-zinc-50/70 dark:bg-zinc-950/50 border border-zinc-200 dark:border-zinc-800 p-3.5">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-amber-600 dark:text-amber-400">
                            Right-Sized Donor
                        </div>
                        <div className="mt-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {empB?.name}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {empB?.role_profile?.name}
                        </div>
                        <div className="mt-2.5 pt-2 border-t border-zinc-200/80 dark:border-zinc-800 space-y-1 text-[11px] tabular-nums">
                            <div className="text-zinc-500 dark:text-zinc-400">
                                Gives: <span className="font-mono text-zinc-700 dark:text-zinc-300">{devB?.asset_tag}</span> ({devB?.ram_gb}GB)
                            </div>
                            <div className="text-zinc-700 dark:text-zinc-200 font-medium">
                                Gets: <span className="font-mono text-[#0b71ac] dark:text-sky-400">{devA?.asset_tag}</span> ({devA?.brand} {devA?.model})
                            </div>
                            <div className="text-zinc-700 dark:text-zinc-300 font-medium">
                                Alignment: {formatPct(swap.employee_b_before_score)}% &rarr; {formatPct(swap.employee_b_after_score)}%
                            </div>
                        </div>
                    </div>
                </div>

                {/* Trade-off Notes */}
                {swap.tradeoff_notes?.length > 0 && (
                    <div className="mt-4 rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2.5">
                        <RiAlertLine className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div className="text-xs text-amber-800 dark:text-amber-200 space-y-1">
                            <div className="font-semibold">Operational Considerations</div>
                            {swap.tradeoff_notes.map((note, idx) => (
                                <div key={idx}>{note}</div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Execution Plan & Rationale */}
                <div className="mt-4 rounded-sm border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Transaction Execution Plan
                    </div>
                    <div className="space-y-1.5">
                        {(swap.plan_steps || []).map((step, i) => (
                            <div key={i} className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                                <span className="mt-0.5 w-4 h-4 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0 text-[10px] font-semibold">
                                    {i + 1}
                                </span>
                                <span>{step}</span>
                            </div>
                        ))}
                    </div>
                    {swap.rationale && (
                        <p className="pt-2 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            {swap.rationale}
                        </p>
                    )}
                </div>

                <div className="mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2">
                    <SecondaryButton type="button" onClick={onClose} disabled={isExecutingSwap}>
                        Cancel
                    </SecondaryButton>
                    <PrimaryButton type="button" onClick={onExecute} disabled={isExecutingSwap}>
                        <RiCheckLine className="w-3.5 h-3.5 mr-1.5" />
                        <span>{isExecutingSwap ? 'Executing Swap...' : 'Execute Peer Swap'}</span>
                    </PrimaryButton>
                </div>
            </div>
        </Modal>
    );
}
