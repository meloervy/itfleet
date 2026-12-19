import HardwareImage from '@/Components/HardwareImage';
import { Link } from '@inertiajs/react';
import {
    RiAlertLine,
    RiArrowRightLine,
    RiFileList3Line,
    RiFileTextLine,
    RiHistoryLine,
    RiKey2Line,
    RiMoneyDollarCircleLine,
    RiStore2Line,
    RiToolsLine,
    RiUserLine,
} from 'react-icons/ri';

const STATUS_DOTS = {
    available: 'bg-emerald-500',
    healthy: 'bg-emerald-500',
    active: 'bg-emerald-500',
    received: 'bg-emerald-500',
    assigned: 'bg-[#026eff]',
    ordered: 'bg-[#026eff]',
    approved: 'bg-indigo-500',
    in_repair: 'bg-amber-500',
    in_progress: 'bg-amber-500',
    scheduled: 'bg-amber-500',
    expiring_soon: 'bg-amber-500',
    low_stock: 'bg-rose-500',
    'under-provisioned': 'bg-rose-500',
    'over-provisioned': 'bg-amber-500',
    expired: 'bg-rose-500',
    cancelled: 'bg-rose-500',
};

function CardLeadingIcon({ card }) {
    if (card.type === 'device') {
        return (
            <HardwareImage
                src={card.image_url}
                alt={card.name}
                className="w-8 h-8 rounded-md object-cover bg-zinc-100 dark:bg-zinc-800 shrink-0 border border-zinc-200 dark:border-zinc-800"
            />
        );
    }

    const configMap = {
        license: {
            wrap: 'border-[#026eff]/20 bg-[#026eff]/10 text-[#026eff] dark:text-sky-400',
            Icon: RiKey2Line,
        },
        employee: {
            wrap: 'border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
            Icon: RiUserLine,
        },
        mismatch: {
            wrap: 'border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400',
            Icon: RiAlertLine,
        },
        maintenance: {
            wrap: 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400',
            Icon: RiToolsLine,
        },
        stockroom: {
            wrap: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
            Icon: RiStore2Line,
        },
        procurement: {
            wrap: 'border-[#026eff]/20 bg-[#026eff]/10 text-[#026eff] dark:text-sky-400',
            Icon: RiFileList3Line,
        },
        contract: {
            wrap: 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400',
            Icon: RiFileTextLine,
        },
        audit: {
            wrap: 'border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300',
            Icon: RiHistoryLine,
        },
    };

    const { wrap, Icon } = configMap[card.type] || {
        wrap: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        Icon: RiMoneyDollarCircleLine,
    };

    return (
        <div className={`w-8 h-8 rounded-md border flex items-center justify-center shrink-0 ${wrap}`}>
            <Icon className="w-4 h-4" />
        </div>
    );
}

export default function AssistantRecordCards({ cards = [], isAdminOrManager = false, onNavigate }) {
    if (!Array.isArray(cards) || cards.length === 0) {
        return null;
    }

    return (
        <div className="mt-3 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
            <div className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                Referenced Records ({cards.length})
            </div>

            <div className="grid grid-cols-1 gap-1.5">
                {cards.map((card, cIdx) => {
                    const dotClass = STATUS_DOTS[card.status] || 'bg-zinc-400';

                    return (
                        <div
                            key={`${card.type}-${card.id ?? cIdx}`}
                            className="p-2.5 rounded-md bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                            <div className="flex items-start gap-2.5 min-w-0">
                                <CardLeadingIcon card={card} />

                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-medium text-xs text-zinc-900 dark:text-zinc-100 truncate">
                                            {card.name}
                                        </span>
                                        {card.asset_tag && (
                                            <span className="px-1.5 py-0.2 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300">
                                                {card.asset_tag}
                                            </span>
                                        )}
                                    </div>

                                    {card.specs && (
                                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-1">
                                            {card.specs}
                                        </p>
                                    )}

                                    <div className="flex items-center gap-2 mt-0.5 text-[10px] text-zinc-400 dark:text-zinc-500">
                                        {card.location && <span className="truncate">{card.location}</span>}
                                        {card.meta && (
                                            <span className="inline-flex items-center gap-1 font-medium text-zinc-600 dark:text-zinc-300 shrink-0">
                                                <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                                                <span>{card.meta}</span>
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                                {isAdminOrManager &&
                                    card.type === 'device' &&
                                    card.status === 'available' &&
                                    card.id && (
                                        <Link
                                            href={`/match?device_id=${card.id}`}
                                            onClick={() => onNavigate?.()}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#026eff] hover:bg-[#0258d1] text-white text-[11px] font-medium transition-colors"
                                        >
                                            <span>Assign</span>
                                            <RiArrowRightLine className="w-3 h-3" />
                                        </Link>
                                    )}

                                {card.action_url && (
                                    <Link
                                        href={card.action_url}
                                        onClick={() => onNavigate?.()}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                    >
                                        <span>View</span>
                                        <RiArrowRightLine className="w-3 h-3" />
                                    </Link>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
