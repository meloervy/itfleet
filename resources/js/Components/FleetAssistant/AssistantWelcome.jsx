import { RiArrowRightLine, RiDatabase2Line, RiSparklingLine } from 'react-icons/ri';

export default function AssistantWelcome({
    metrics = null,
    indexStats = null,
    starterFollowups = [],
    pageContext = null,
    isTechnician = false,
    onSelectPrompt,
}) {
    const contextPrompt =
        pageContext?.entity_type === 'device' && pageContext?.entity_label
            ? `Summarize specs, custody, warranty, and maintenance history for ${pageContext.entity_label}`
            : null;

    const prompts = [
        ...(contextPrompt ? [contextPrompt] : []),
        ...(starterFollowups.length > 0
            ? starterFollowups
            : isTechnician
            ? [
                  'Which devices are currently undergoing repairs and maintenance?',
                  'Which hardware warranties expire in the next 60 days?',
                  'Which stockrooms are currently below minimum stock threshold?',
                  'Which software licenses are near capacity or expiring soon?',
              ]
            : [
                  'Which employees are using low end specs?',
                  'How many idle devices do we currently have in inventory?',
                  'Which stockrooms are currently below minimum stock threshold?',
                  'Show open purchase orders and contracts expiring within 60 days',
              ]),
    ].slice(0, 6);

    const kpis = metrics
        ? [
              { label: 'Total Assets', value: metrics.total_devices ?? 0 },
              { label: 'Available', value: metrics.available_count ?? 0 },
              { label: 'Stockrooms', value: metrics.stockrooms_count ?? 0 },
              { label: 'Licenses', value: metrics.active_licenses_count ?? 0 },
          ]
        : null;

    return (
        <div className="py-4 space-y-5">
            <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#026eff] dark:text-sky-400">
                        <RiSparklingLine className="w-3.5 h-3.5" />
                        <span>Read-only ITAM Intelligence · A2UI</span>
                    </div>
                    {indexStats?.exists && (
                        <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums"
                            title={`Indexed JSON file: ${indexStats.path}`}
                        >
                            <RiDatabase2Line className="w-3 h-3 text-[#026eff] dark:text-sky-400 shrink-0" />
                            <span>
                                Indexed JSON · {indexStats.devices_indexed} assets · {indexStats.size_kb} KB
                            </span>
                        </span>
                    )}
                </div>
                <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                    Ask anything about your live fleet
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Query hardware inventory, employee custody, stockrooms, purchase orders, contracts, software seats,
                    warranties, and role mismatches in English or Tagalog.
                    {isTechnician ? ' Financial amounts are redacted for your Technician role.' : ''}
                </p>
            </div>

            {kpis && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-zinc-200 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-md overflow-hidden">
                    {kpis.map((item) => (
                        <div key={item.label} className="bg-white dark:bg-zinc-900 px-3 py-2.5">
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{item.label}</div>
                            <div className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                {item.value}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <div className="space-y-2">
                <div className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500">Suggested Queries</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {prompts.map((promptText, idx) => (
                        <button
                            key={idx}
                            type="button"
                            onClick={() => onSelectPrompt(promptText)}
                            className="group text-left p-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-[#026eff] dark:hover:border-sky-400 transition-colors flex items-start justify-between gap-2 cursor-pointer"
                        >
                            <span className="text-xs text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-zinc-100 leading-snug">
                                {promptText}
                            </span>
                            <RiArrowRightLine className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#026eff] dark:group-hover:text-sky-400 shrink-0 mt-0.5 transition-colors" />
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
