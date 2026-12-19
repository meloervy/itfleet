import { RiAddLine, RiDeleteBinLine } from 'react-icons/ri';

export default function AssistantThreadsDrawer({
    conversations = [],
    activeConversationId = null,
    isMaximized = false,
    onSelectConversation,
    onDeleteConversation,
    onNewConversation,
}) {
    return (
        <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/90 max-h-56 overflow-y-auto shrink-0">
            <div className={`p-3 space-y-1.5 ${isMaximized ? 'max-w-4xl mx-auto w-full' : ''}`}>
                <div className="flex items-center justify-between px-1 pb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    <span>Saved Conversations ({conversations.length})</span>
                    <button
                        type="button"
                        onClick={onNewConversation}
                        className="inline-flex items-center gap-1 text-[#026eff] dark:text-sky-400 hover:underline cursor-pointer"
                    >
                        <RiAddLine className="w-3.5 h-3.5" />
                        <span>New Thread</span>
                    </button>
                </div>

                {conversations.length === 0 ? (
                    <p className="px-2 py-4 text-xs text-zinc-400 text-center">
                        No saved conversations yet for this account.
                    </p>
                ) : (
                    conversations.map((conv) => (
                        <div
                            key={conv.id}
                            onClick={() => onSelectConversation(conv.id)}
                            className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border cursor-pointer transition-colors ${
                                activeConversationId === conv.id
                                    ? 'border-[#026eff] bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                                    : 'border-zinc-200/80 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                            }`}
                        >
                            <div className="min-w-0 flex-1">
                                <div className="text-xs font-medium truncate">{conv.title}</div>
                                <div className="text-[10px] text-zinc-400 tabular-nums">
                                    {conv.messages_count} messages · {conv.updated_label || 'recent'}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={(e) => onDeleteConversation(e, conv.id)}
                                title="Delete conversation"
                                aria-label={`Delete conversation ${conv.title}`}
                                className="p-1 rounded text-zinc-400 hover:text-rose-500 opacity-70 group-hover:opacity-100 cursor-pointer"
                            >
                                <RiDeleteBinLine className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
