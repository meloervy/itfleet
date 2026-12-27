import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { RiCheckDoubleLine, RiNotification3Line } from 'react-icons/ri';

const SEVERITY_DOT = {
    danger: 'bg-rose-500',
    warning: 'bg-amber-500',
    info: 'bg-[#0b71ac] dark:bg-sky-400',
    system: 'bg-zinc-400',
};

function formatTimeAgo(isoString) {
    if (!isoString) {
        return '';
    }
    const ts = new Date(isoString).getTime();
    if (Number.isNaN(ts)) {
        return '';
    }
    const diffSeconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSeconds < 60) {
        return 'Just now';
    }
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) {
        return `${diffMinutes}m ago`;
    }
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) {
        return `${diffHours}h ago`;
    }
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
}

export default function NotificationsDropdown({ notifications }) {
    const [open, setOpen] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [markingAll, setMarkingAll] = useState(false);
    const containerRef = useRef(null);

    const unreadCount = notifications?.unread_count ?? 0;
    const items = notifications?.items ?? [];
    const hasUnreadDanger = items.some((item) => !item.read_at && item.severity === 'danger');

    useEffect(() => {
        if (!open) {
            return undefined;
        }

        const handleMouseDown = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        };

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        };

        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleMouseDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open]);

    const handleMarkAllRead = () => {
        if (markingAll || unreadCount === 0) {
            return;
        }
        setMarkingAll(true);
        router.post(
            route('notifications.read-all'),
            {},
            {
                preserveScroll: true,
                preserveState: true,
                onFinish: () => setMarkingAll(false),
            }
        );
    };

    const handleItemClick = (item) => {
        const targetUrl = item.action_url || null;

        if (!item.read_at) {
            setBusyId(item.id);
            router.post(
                route('notifications.read', item.id),
                {},
                {
                    preserveScroll: true,
                    preserveState: true,
                    onFinish: () => {
                        setBusyId(null);
                        setOpen(false);
                        if (targetUrl) {
                            router.visit(targetUrl);
                        }
                    },
                }
            );
            return;
        }

        setOpen(false);
        if (targetUrl) {
            router.visit(targetUrl);
        }
    };

    return (
        <div className="relative" ref={containerRef}>
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                aria-expanded={open}
                aria-haspopup="true"
                title="Notifications"
                className="relative h-8 w-8 inline-flex items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
                <RiNotification3Line className="w-4 h-4" />
                {unreadCount > 0 && (
                    <span
                        aria-hidden="true"
                        className={`absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-semibold text-white flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-zinc-950 ${
                            hasUnreadDanger ? 'bg-rose-500' : 'bg-[#0b71ac]'
                        }`}
                    >
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {open && (
                <div
                    role="dialog"
                    aria-label="Notifications panel"
                    className="absolute right-0 mt-2 w-80 sm:w-96 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg z-40 overflow-hidden"
                >
                    <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                Notifications
                            </h2>
                            {unreadCount > 0 && (
                                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                                    {unreadCount} unread
                                </span>
                            )}
                        </div>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={handleMarkAllRead}
                                disabled={markingAll}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0b71ac] dark:text-sky-400 hover:underline disabled:opacity-50 cursor-pointer"
                            >
                                <RiCheckDoubleLine className="w-3.5 h-3.5 shrink-0" />
                                <span className="btn-label-stack">
                                    <span data-hidden={markingAll ? 'true' : undefined}>Mark all read</span>
                                    <span data-hidden={markingAll ? undefined : 'true'} aria-hidden={!markingAll}>
                                        Marking...
                                    </span>
                                </span>
                            </button>
                        )}
                    </div>

                    {items.length === 0 ? (
                        <div className="py-10 px-4 text-center">
                            <RiNotification3Line className="w-6 h-6 text-zinc-300 dark:text-zinc-700 mx-auto mb-2" />
                            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                                You&apos;re all caught up
                            </p>
                            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                                Governance, stockroom, and custody alerts appear here.
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-96 overflow-y-auto">
                            {items.map((item) => {
                                const isUnread = !item.read_at;
                                const dotClass = SEVERITY_DOT[item.severity] || SEVERITY_DOT.info;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        disabled={busyId === item.id}
                                        onClick={() => handleItemClick(item)}
                                        className={`w-full text-left px-3.5 py-2.5 transition cursor-pointer flex items-start gap-2.5 ${
                                            isUnread
                                                ? 'bg-zinc-50/90 dark:bg-zinc-800/40 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70'
                                                : 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/30 opacity-80'
                                        }`}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                                                isUnread ? dotClass : 'bg-zinc-300 dark:bg-zinc-700'
                                            }`}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-start justify-between gap-2">
                                                <span
                                                    className={`text-xs leading-snug truncate ${
                                                        isUnread
                                                            ? 'font-semibold text-zinc-900 dark:text-zinc-100'
                                                            : 'font-medium text-zinc-600 dark:text-zinc-300'
                                                    }`}
                                                >
                                                    {item.title}
                                                </span>
                                                <span className="text-[10px] text-zinc-400 dark:text-zinc-500 shrink-0 tabular-nums mt-0.5">
                                                    {formatTimeAgo(item.created_at)}
                                                </span>
                                            </div>
                                            {item.message && (
                                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2 leading-relaxed">
                                                    {item.message}
                                                </p>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
