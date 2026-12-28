import { RiArrowRightLine, RiDatabase2Line, RiSparkling2Line } from 'react-icons/ri';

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
                  '/maintenance',
                  '/warranties',
                  '/stock',
                  'Which software licenses are near capacity or expiring soon?',
              ]
            : [
                  '/swaps',
                  'Which employees are using low end specs?',
                  '/stock',
                  'Show open purchase orders and contracts expiring within 60 days',
              ]),
    ].slice(0, 5);

    const kpis = metrics
        ? [
              { label: 'Assets', value: metrics.total_devices ?? 0, tone: 'text-zinc-900 dark:text-zinc-50' },
              { label: 'Ready', value: metrics.available_count ?? 0, tone: 'text-emerald-600 dark:text-emerald-400' },
              { label: 'Rooms', value: metrics.stockrooms_count ?? 0, tone: 'text-[#0b71ac] dark:text-sky-400' },
              { label: 'Licenses', value: metrics.active_licenses_count ?? 0, tone: 'text-zinc-900 dark:text-zinc-50' },
          ]
        : null;

    return (
        <div className="py-2 space-y-4">
            {/* Friendly Messenger Welcome Card */}
            <div className="rounded-2xl rounded-bl-sm bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 p-3.5 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0b71ac] dark:text-sky-400">
                        <RiSparkling2Line className="w-3.5 h-3.5" />
                        <span>Live ITAM Copilot</span>
                    </span>
                    {indexStats?.exists && (
                        <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums"
                            title={`Indexed JSON: ${indexStats.path}`}
                        >
                            <RiDatabase2Line className="w-2.5 h-2.5 text-[#0b71ac] dark:text-sky-400 shrink-0" />
                            <span>{indexStats.devices_indexed} assets</span>
                        </span>
                    )}
                </div>

                <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                        Hi! How can I help with your fleet today?
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                        Ask in English or Tagalog about peer swaps, mismatches, stockrooms, custody, or type{' '}
                        <span className="font-mono text-[11px] text-[#0b71ac] dark:text-sky-400">/</span> for instant slash commands.
                        {isTechnician ? ' Financials are hidden for Technician role.' : ''}
                    </p>
                </div>

                {kpis && (
                    <div className="grid grid-cols-4 gap-1.5 pt-1">
                        {kpis.map((item) => (
                            <div
                                key={item.label}
                                className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/70 dark:border-zinc-800 px-2 py-1.5 text-center"
                            >
                                <div className={`text-xs font-bold tabular-nums ${item.tone}`}>
                                    {item.value}
                                </div>
                                <div className="text-[10px] text-zinc-400 dark:text-zinc-500">
                                    {item.label}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Clean Quick Prompts */}
            <div className="space-y-1.5">
                <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Try asking
                </div>
                <div className="space-y-1.5">
                    {prompts.map((promptText, idx) => (
                        <button
                            key={idx}
                            type="button"
                            onClick={() => onSelectPrompt(promptText)}
                            className="group w-full text-left px-3 py-2 rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-[#0e87cc] dark:hover:border-sky-400 hover:bg-sky-50/40 dark:hover:bg-sky-950/20 transition-all flex items-center justify-between gap-2 cursor-pointer shadow-2xs"
                        >
                            <span className="text-xs text-zinc-700 dark:text-zinc-200 group-hover:text-[#0b71ac] dark:group-hover:text-sky-300 leading-snug">
                                {promptText === '/swaps'
                                    ? 'Suggest direct peer swaps & rebalance rotations'
                                    : promptText === '/stock'
                                    ? 'How many idle stockroom units are ready?'
                                    : promptText === '/maintenance'
                                    ? 'Show active repairs & maintenance tickets'
                                    : promptText === '/warranties'
                                    ? 'Which warranties expire in the next 60 days?'
                                    : promptText}
                            </span>
                            <RiArrowRightLine className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#0b71ac] dark:group-hover:text-sky-400 group-hover:translate-x-0.5 shrink-0 transition-all" />
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
