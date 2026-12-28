import A2uiSurface from '@/Components/FleetAssistant/a2ui/A2uiSurface';
import AssistantMarkdown from '@/Components/FleetAssistant/AssistantMarkdown';
import AssistantRecordCards from '@/Components/FleetAssistant/AssistantRecordCards';
import AssistantThreadsDrawer from '@/Components/FleetAssistant/AssistantThreadsDrawer';
import AssistantWelcome from '@/Components/FleetAssistant/AssistantWelcome';
import { Link, usePage } from '@inertiajs/react';
import axios from 'axios';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    RiAddLine,
    RiArrowDownLine,
    RiArrowDownSLine,
    RiArrowUpSLine,
    RiBracesLine,
    RiChatSmile3Fill,
    RiCheckLine,
    RiCloseLine,
    RiDatabase2Line,
    RiDeleteBinLine,
    RiDownload2Line,
    RiEyeLine,
    RiFileCopyLine,
    RiFullscreenExitLine,
    RiFullscreenLine,
    RiHistoryLine,
    RiLockLine,
    RiPencilLine,
    RiRefreshLine,
    RiRobot2Fill,
    RiSendPlane2Fill,
    RiSubtractLine,
    RiSwapLine,
} from 'react-icons/ri';

const SLASH_COMMANDS = [
    { cmd: '/swaps', label: 'Peer Swaps & Rebalance', desc: 'Find 2-way peer swaps & Hungarian rotations' },
    { cmd: '/mismatches', label: 'Mismatch Audit', desc: 'List under- and over-provisioned assignments' },
    { cmd: '/stock', label: 'Idle Stockroom', desc: 'Count available devices ready to deploy' },
    { cmd: '/maintenance', label: 'Active Repairs', desc: 'Inspect hardware currently in maintenance' },
    { cmd: '/warranties', label: 'Expiring Warranties', desc: 'Devices expiring within the next 60 days' },
    { cmd: '/help', label: 'Help & Commands', desc: 'Show all instant Fleet Assistant shortcuts' },
];

const QUICK_ACTIONS = [
    { label: 'Peer Swaps', prompt: '/swaps' },
    { label: 'Mismatches', prompt: '/mismatches' },
    { label: 'Idle Stock', prompt: '/stock' },
    { label: 'Repairs', prompt: '/maintenance' },
    { label: 'Warranties', prompt: '/warranties' },
];

export default function GeminiFleetAssistant({
    isOpen = false,
    showFloatingTrigger = true,
    onClose,
    onOpen,
    pageContext = null,
}) {
    const { auth, demo } = usePage().props;
    const user = auth?.user;
    const isAdminOrManager = ['admin'].includes(user?.role);
    const isTechnician = user?.role === 'technician';

    const [isFloatingOpen, setIsFloatingOpen] = useState(isOpen);
    const [isExpanded, setIsExpanded] = useState(false);
    const [showThreadsDrawer, setShowThreadsDrawer] = useState(false);
    const [conversations, setConversations] = useState([]);
    const [conversationId, setConversationId] = useState(null);
    const [starterFollowups, setStarterFollowups] = useState([]);
    const [fleetMetrics, setFleetMetrics] = useState(null);
    const [indexStats, setIndexStats] = useState(null);
    const [messages, setMessages] = useState([]);
    const [inputPrompt, setInputPrompt] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingThread, setIsLoadingThread] = useState(false);
    const [expandedTraces, setExpandedTraces] = useState({});
    const [expandedA2uiJson, setExpandedA2uiJson] = useState({});
    const [copiedMessageId, setCopiedMessageId] = useState(null);
    const [showScrollBottom, setShowScrollBottom] = useState(false);
    const [hasFetchedContext, setHasFetchedContext] = useState(false);
    const [aiStatus, setAiStatus] = useState({
        state: 'offline',
        model: 'gemini-4-hydrogen',
        model_label: 'Gemini 4 Hydrogen',
        thinking_level: 'low',
        label: 'Local DB Engine Active',
        sublabel: 'Instant Mode',
        tooltip: 'Initializing Fleet Assistant status...',
        is_fallback: true,
        needs_api_key: true,
    });

    const scrollContainerRef = useRef(null);
    const messagesEndRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        setIsFloatingOpen(isOpen);
    }, [isOpen]);

    const fetchContext = async () => {
        try {
            const res = await axios.get(route('fleet-assistant.context'));
            const followups = res.data?.starter_followups || [];
            setStarterFollowups(followups);
            if (res.data?.metrics) setFleetMetrics(res.data.metrics);
            if (res.data?.index_stats) setIndexStats(res.data.index_stats);
            if (res.data?.ai_status) setAiStatus(res.data.ai_status);
            if (Array.isArray(res.data?.conversations)) setConversations(res.data.conversations);
            setHasFetchedContext(true);
            return followups;
        } catch {
            return [];
        }
    };

    // Reset state on user/role/preset switch, and lazy-fetch context when opened.
    useEffect(() => {
        setConversationId(null);
        setShowThreadsDrawer(false);
        setExpandedTraces({});
        setMessages([]);
        setHasFetchedContext(false);
    }, [user?.id, user?.role, demo?.active_preset]);

    useEffect(() => {
        if (!isFloatingOpen) return;

        if (!hasFetchedContext) {
            fetchContext();
        }

        const focusTimer = setTimeout(() => {
            inputRef.current?.focus();
        }, 120);

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                handleClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            clearTimeout(focusTimer);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isFloatingOpen, hasFetchedContext]);

    useEffect(() => {
        if (!inputRef.current) return;
        inputRef.current.style.height = 'auto';
        inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 96)}px`;
    }, [inputPrompt]);

    const filteredSlashCommands = useMemo(() => {
        const trimmed = inputPrompt.trimStart();
        if (!trimmed.startsWith('/')) return [];
        const token = trimmed.toLowerCase();
        return SLASH_COMMANDS.filter(
            (c) => c.cmd.startsWith(token) || c.label.toLowerCase().includes(token.slice(1))
        );
    }, [inputPrompt]);

    const handleClose = () => {
        setIsFloatingOpen(false);
        onClose?.();
    };

    const handleOpen = () => {
        setIsFloatingOpen(true);
        onOpen?.();
    };

    const handleScroll = () => {
        if (!scrollContainerRef.current) return;
        const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
        setShowScrollBottom(scrollHeight - scrollTop - clientHeight > 120);
    };

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const toggleTrace = (msgId) => {
        setExpandedTraces((prev) => ({
            ...prev,
            [msgId]: !prev[msgId],
        }));
    };

    const toggleA2uiJson = (msgId) => {
        setExpandedA2uiJson((prev) => ({
            ...prev,
            [msgId]: !prev[msgId],
        }));
    };

    const handleCopyAnswer = async (msgId, content) => {
        if (!content || typeof navigator === 'undefined' || !navigator.clipboard) return;
        try {
            await navigator.clipboard.writeText(content);
            setCopiedMessageId(msgId);
            setTimeout(() => {
                setCopiedMessageId((prev) => (prev === msgId ? null : prev));
            }, 2000);
        } catch {
            // ignore clipboard errors
        }
    };

    const handleExportTranscript = () => {
        if (messages.length === 0) return;
        const lines = [
            `# ITFleet Assistant Transcript`,
            `Exported: ${new Date().toLocaleString()}`,
            '',
            ...messages.flatMap((m) => [
                m.sender === 'user' ? `## You (${m.timestamp || ''})` : `## ITFleet Assistant`,
                m.sender === 'user' ? m.text : m.answer,
                '',
            ]),
        ];
        const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `itfleet-chat-${Date.now()}.md`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleUnsendMessage = (msgId) => {
        setMessages((prev) => {
            const index = prev.findIndex((m) => m.id === msgId);
            if (index === -1) return prev;
            const nextMsg = prev[index + 1];
            if (nextMsg && nextMsg.sender === 'assistant') {
                return [...prev.slice(0, index), ...prev.slice(index + 2)];
            }
            return [...prev.slice(0, index), ...prev.slice(index + 1)];
        });
    };

    const handleEditMessage = (msgId) => {
        const msg = messages.find((m) => m.id === msgId);
        if (!msg) return;
        setInputPrompt(msg.text || '');
        handleUnsendMessage(msgId);
        setTimeout(() => inputRef.current?.focus(), 50);
    };

    const handleRetryFromUserMessage = (msg) => {
        if (!msg?.text || isLoading) return;
        handleUnsendMessage(msg.id);
        handleSend(msg.text);
    };

    const handleNewConversation = () => {
        setConversationId(null);
        setShowThreadsDrawer(false);
        setMessages([]);
        setInputPrompt('');
        setIsLoading(false);
        setExpandedTraces({});
        setTimeout(() => inputRef.current?.focus(), 80);
    };

    const handleLoadConversation = async (targetConvId) => {
        if (isLoadingThread) return;
        setIsLoadingThread(true);
        try {
            const res = await axios.get(
                route('fleet-assistant.conversations.show', { conversationId: targetConvId })
            );
            setConversationId(targetConvId);
            setMessages(res.data?.messages || []);
            setShowThreadsDrawer(false);
            setExpandedTraces({});
        } catch {
            // keep drawer usable
        } finally {
            setIsLoadingThread(false);
        }
    };

    const handleDeleteConversation = async (e, targetConvId) => {
        e.stopPropagation();
        try {
            await axios.delete(
                route('fleet-assistant.conversations.destroy', { conversationId: targetConvId })
            );
            setConversations((prev) => prev.filter((c) => c.id !== targetConvId));
            if (conversationId === targetConvId) {
                handleNewConversation();
            }
        } catch {
            // ignore transient delete errors
        }
    };

    const handleSend = async (queryText) => {
        const textToSend = (queryText || inputPrompt).trim();
        if (!textToSend || isLoading) return;

        const userMsgId = 'user_' + Date.now();
        const userMsg = {
            id: userMsgId,
            sender: 'user',
            text: textToSend,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        const history = messages.slice(-8).map((m) => ({
            role: m.sender === 'user' ? 'user' : 'assistant',
            content: (m.text || m.answer || '').slice(0, 10000),
        }));

        setMessages((prev) => [...prev, userMsg]);
        setInputPrompt('');
        setShowThreadsDrawer(false);
        setIsLoading(true);

        setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 40);

        try {
            const response = await axios.post(route('fleet-assistant.query'), {
                prompt: textToSend,
                conversation_id: conversationId,
                page_context: pageContext,
                history,
            });

            const data = response.data;
            if (data.ai_status) setAiStatus(data.ai_status);
            if (data.conversation_id) {
                setConversationId(data.conversation_id);
                axios
                    .get(route('fleet-assistant.conversations.index'))
                    .then((r) => {
                        if (Array.isArray(r.data?.conversations)) {
                            setConversations(r.data.conversations);
                        }
                    })
                    .catch(() => {});
            }

            const assistantMsg = {
                id: 'assistant_' + Date.now(),
                sender: 'assistant',
                category: data.category || 'general_itam',
                source: data.source || aiStatus.model || 'gemini-4-hydrogen',
                model_label: data.model_label || aiStatus.model_label || 'Gemini 4 Hydrogen',
                thinking_level: data.thinking_level || aiStatus.thinking_level || 'low',
                failover_used: Boolean(data.failover_used),
                usage: data.usage || null,
                a2ui: data.a2ui || null,
                tool_trace: data.tool_trace || [],
                answer: data.answer || 'No response received from Fleet Assistant.',
                data_cards: data.data_cards || [],
                suggested_followups: data.suggested_followups || [],
                retryPrompt: textToSend,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };

            setMessages((prev) => [...prev, assistantMsg]);
            setTimeout(() => {
                messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
            }, 60);
        } catch (error) {
            const status = error.response?.status;
            const isAuth = status === 401 || status === 419;
            const errorMsg = {
                id: 'err_' + Date.now(),
                sender: 'assistant',
                category: 'error',
                source: 'system',
                tool_trace: [],
                isAuth,
                isError: true,
                retryPrompt: textToSend,
                loginUrl: error.response?.data?.login_url || '/login',
                answer: isAuth
                    ? 'Your session has expired. Please log in again to resume.'
                    : 'Unable to process query: ' + (error.response?.data?.message || error.message),
                data_cards: [],
                suggested_followups: [],
            };
            setMessages((prev) => [...prev, errorMsg]);
        } finally {
            setIsLoading(false);
            setTimeout(() => inputRef.current?.focus(), 80);
        }
    };

    const statusLabel =
        aiStatus?.state === 'online'
            ? aiStatus.model_label || 'Gemini 4 Hydrogen'
            : 'Live Local DB · Instant';

    const pageContextSummary = pageContext?.entity_label
        ? `Viewing: ${pageContext.entity_label}`
        : pageContext?.component
        ? `Page: ${pageContext.component.replace('/Index', '')}`
        : null;

    let lastAssistantIdx = -1;
    messages.forEach((m, idx) => {
        if (m.sender === 'assistant') lastAssistantIdx = idx;
    });

    return (
        <>
            {/* Messenger-Style Bottom-Right Floating Launcher Bubble */}
            {showFloatingTrigger && !isFloatingOpen && (
                <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5">
                    <button
                        type="button"
                        onClick={handleOpen}
                        aria-label="Open ITFleet Assistant"
                        title="Chat with ITFleet Assistant (⌘K)"
                        className="group relative w-14 h-14 rounded-full bg-gradient-to-br from-[#0b71ac] to-[#0e87cc] hover:from-[#095d8e] hover:to-[#0b71ac] text-white shadow-[0_10px_30px_rgba(11,113,172,0.42)] hover:shadow-[0_14px_36px_rgba(11,113,172,0.55)] hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center cursor-pointer"
                    >
                        <RiChatSmile3Fill className="w-6 h-6 transition-transform duration-200 group-hover:scale-110" />
                        <span
                            className={`absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-zinc-950 ${
                                aiStatus?.state === 'online' ? 'bg-emerald-400' : 'bg-sky-300'
                            }`}
                        />
                        {messages.length > 0 && (
                            <span className="absolute -top-1 -left-1 min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-white dark:border-zinc-950 tabular-nums">
                                {messages.length}
                            </span>
                        )}
                    </button>
                </div>
            )}

            {/* Messenger-Style Docked Bottom-Right Floating Chat Window (Non-Blocking) */}
            {isFloatingOpen && (
                <section
                    role="dialog"
                    aria-label="ITFleet Assistant Chat"
                    className={`fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 flex flex-col overflow-hidden rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-[0_20px_60px_rgba(0,0,0,0.22)] dark:shadow-[0_20px_60px_rgba(0,0,0,0.65)] transition-all duration-200 font-sans ${
                        isExpanded
                            ? 'w-[calc(100vw-2rem)] sm:w-[660px] h-[min(780px,calc(100vh-3.5rem))]'
                            : 'w-[calc(100vw-1.5rem)] sm:w-[410px] h-[min(630px,calc(100vh-4.5rem))]'
                    }`}
                >
                    {/* Messenger Branded Gradient Header */}
                    <div className="px-4 py-3 bg-gradient-to-r from-[#0b71ac] via-[#0c7bbd] to-[#0e87cc] text-white shrink-0">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="relative w-9 h-9 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                                    <RiRobot2Fill className="w-5 h-5 text-white" />
                                    <span
                                        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#0b71ac] ${
                                            aiStatus?.state === 'online' ? 'bg-emerald-400' : 'bg-sky-200'
                                        }`}
                                    />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="font-semibold text-sm leading-tight tracking-tight truncate">
                                        ITFleet Assistant
                                    </h3>
                                    <p
                                        className="text-[11px] text-sky-100/90 truncate mt-0.5"
                                        title={aiStatus?.tooltip}
                                    >
                                        {statusLabel}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setShowThreadsDrawer((prev) => !prev)}
                                    title="Saved conversations"
                                    aria-label="Saved conversations"
                                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] transition-colors cursor-pointer ${
                                        showThreadsDrawer
                                            ? 'bg-white/25 text-white'
                                            : 'text-white/85 hover:text-white hover:bg-white/15'
                                    }`}
                                >
                                    <RiHistoryLine className="w-4 h-4" />
                                    {conversations.length > 0 && (
                                        <span className="font-mono text-[10px] tabular-nums">
                                            {conversations.length}
                                        </span>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleNewConversation}
                                    title="New chat"
                                    aria-label="New chat"
                                    className="p-1.5 rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                                >
                                    <RiAddLine className="w-4 h-4" />
                                </button>
                                {messages.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleExportTranscript}
                                        title="Export chat (.md)"
                                        aria-label="Export chat transcript"
                                        className="p-1.5 rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                                    >
                                        <RiDownload2Line className="w-4 h-4" />
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setIsExpanded((prev) => !prev)}
                                    title={isExpanded ? 'Compact Messenger view' : 'Expand chat window'}
                                    aria-label={isExpanded ? 'Compact view' : 'Expand window'}
                                    className="hidden sm:inline-flex p-1.5 rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                                >
                                    {isExpanded ? (
                                        <RiFullscreenExitLine className="w-4 h-4" />
                                    ) : (
                                        <RiFullscreenLine className="w-4 h-4" />
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleClose}
                                    title="Minimize chat (Esc)"
                                    aria-label="Minimize chat"
                                    className="p-1.5 rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                                >
                                    <RiSubtractLine className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        {/* Context & Quick Actions Strip */}
                        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                            {QUICK_ACTIONS.map((action) => (
                                <button
                                    key={action.prompt}
                                    type="button"
                                    onClick={() => handleSend(action.prompt)}
                                    disabled={isLoading}
                                    className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-[10px] font-medium text-white whitespace-nowrap transition cursor-pointer disabled:opacity-50"
                                >
                                    {action.label}
                                </button>
                            ))}
                            {isAdminOrManager && (
                                <Link
                                    href={route('database.index')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-950/25 hover:bg-zinc-950/40 border border-white/20 text-[10px] font-medium text-white whitespace-nowrap transition"
                                >
                                    <RiDatabase2Line className="w-3 h-3" />
                                    <span>DB Studio</span>
                                </Link>
                            )}
                        </div>
                    </div>

                    {/* Subtle Context Bar */}
                    {(pageContextSummary || isTechnician) && (
                        <div className="px-3.5 py-1.5 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 flex flex-wrap items-center gap-1.5 text-[10px] shrink-0">
                            {pageContextSummary && (
                                <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                                    <RiEyeLine className="w-3 h-3 text-[#0b71ac] dark:text-sky-400 shrink-0" />
                                    <span className="truncate max-w-[230px]">{pageContextSummary}</span>
                                </span>
                            )}
                            {isTechnician && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300">
                                    <RiLockLine className="w-2.5 h-2.5 shrink-0" />
                                    <span>Financials Redacted</span>
                                </span>
                            )}
                        </div>
                    )}

                    {showThreadsDrawer && (
                        <AssistantThreadsDrawer
                            conversations={conversations}
                            activeConversationId={conversationId}
                            isMaximized={false}
                            onSelectConversation={handleLoadConversation}
                            onDeleteConversation={handleDeleteConversation}
                            onNewConversation={handleNewConversation}
                        />
                    )}

                    {/* Messenger Chat Body */}
                    <div
                        ref={scrollContainerRef}
                        onScroll={handleScroll}
                        className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3.5 relative bg-[#f4f6f9] dark:bg-zinc-950"
                    >
                        {messages.length === 0 ? (
                            <AssistantWelcome
                                metrics={fleetMetrics}
                                indexStats={indexStats}
                                starterFollowups={starterFollowups}
                                pageContext={pageContext}
                                isTechnician={isTechnician}
                                onSelectPrompt={(p) => handleSend(p)}
                            />
                        ) : (
                            messages.map((msg, msgIdx) => {
                                const usedRemoteModel =
                                    msg.source &&
                                    msg.source !== 'local_db_engine' &&
                                    msg.source !== 'system' &&
                                    !String(msg.source).includes('local');

                                const traceCount = Array.isArray(msg.tool_trace) ? msg.tool_trace.length : 0;
                                const isTraceExpanded = Boolean(expandedTraces[msg.id]);
                                const isLatestAssistant = msg.sender === 'assistant' && msgIdx === lastAssistantIdx;

                                return (
                                    <div key={msg.id} id={msg.id} className="space-y-1.5">
                                        {msg.sender === 'user' ? (
                                            <div className="group flex flex-col items-end gap-1">
                                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity text-[10px] text-zinc-400">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleEditMessage(msg.id)}
                                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full hover:text-[#0b71ac] hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                                                    >
                                                        <RiPencilLine className="w-3 h-3" />
                                                        <span>Edit</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRetryFromUserMessage(msg)}
                                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full hover:text-[#0b71ac] hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                                                    >
                                                        <RiRefreshLine className="w-3 h-3" />
                                                        <span>Retry</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleUnsendMessage(msg.id)}
                                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full hover:text-rose-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                                                    >
                                                        <RiDeleteBinLine className="w-3 h-3" />
                                                    </button>
                                                </div>
                                                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#0b71ac] to-[#0e87cc] text-white px-3.5 py-2 text-[13px] shadow-xs">
                                                    <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                                                </div>
                                                {msg.timestamp && (
                                                    <span className="text-[9px] text-zinc-400 px-1 tabular-nums">
                                                        {msg.timestamp}
                                                    </span>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="flex items-start gap-2">
                                                <div className="w-6 h-6 rounded-full bg-[#0b71ac]/12 dark:bg-sky-500/15 border border-[#0e87cc]/25 text-[#0b71ac] dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                                                    <RiRobot2Fill className="w-3.5 h-3.5" />
                                                </div>
                                                <div className="flex-1 min-w-0 space-y-1.5">
                                                    <div className="rounded-2xl rounded-bl-sm bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 p-3 shadow-xs space-y-2.5">
                                                        {traceCount > 0 && (
                                                            <div className="pb-1.5 border-b border-zinc-100 dark:border-zinc-800">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleTrace(msg.id)}
                                                                    className="inline-flex items-center gap-1.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                                                                >
                                                                    <RiDatabase2Line className="w-3 h-3 text-[#0b71ac] dark:text-sky-400 shrink-0" />
                                                                    <span>
                                                                        Grounded in {traceCount} live{' '}
                                                                        {traceCount === 1 ? 'query' : 'queries'}
                                                                    </span>
                                                                    {isTraceExpanded ? (
                                                                        <RiArrowUpSLine className="w-3 h-3" />
                                                                    ) : (
                                                                        <RiArrowDownSLine className="w-3 h-3" />
                                                                    )}
                                                                </button>

                                                                {isTraceExpanded && (
                                                                    <div className="flex flex-wrap gap-1 mt-1.5">
                                                                        {msg.tool_trace.map((trace, tIdx) => (
                                                                            <span
                                                                                key={tIdx}
                                                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 text-[10px] font-mono text-zinc-600 dark:text-zinc-300"
                                                                            >
                                                                                <span>{trace.label || trace.tool}</span>
                                                                                {trace.summary && (
                                                                                    <span className="text-zinc-400">
                                                                                        · {trace.summary}
                                                                                    </span>
                                                                                )}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}

                                                        {msg.a2ui?.createSurface ? (
                                                            <A2uiSurface
                                                                envelope={msg.a2ui}
                                                                fallbackText={msg.answer}
                                                                isAdminOrManager={isAdminOrManager}
                                                                onNavigate={handleClose}
                                                                onPrompt={handleSend}
                                                            />
                                                        ) : (
                                                            <>
                                                                <AssistantMarkdown
                                                                    content={msg.answer}
                                                                    onNavigate={handleClose}
                                                                />
                                                                <AssistantRecordCards
                                                                    cards={msg.data_cards}
                                                                    isAdminOrManager={isAdminOrManager}
                                                                    onNavigate={handleClose}
                                                                />
                                                            </>
                                                        )}

                                                        {(msg.isAuth || msg.isError) && (
                                                            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-2">
                                                                {msg.isAuth ? (
                                                                    <a
                                                                        href={msg.loginUrl || '/login'}
                                                                        className="px-3 py-1.5 rounded-lg bg-[#0b71ac] hover:bg-[#095d8e] text-white text-xs font-medium"
                                                                    >
                                                                        Log In to Resume
                                                                    </a>
                                                                ) : (
                                                                    msg.retryPrompt && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleSend(msg.retryPrompt)}
                                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                                                                        >
                                                                            <RiRefreshLine className="w-3.5 h-3.5" />
                                                                            <span>Retry</span>
                                                                        </button>
                                                                    )
                                                                )}
                                                            </div>
                                                        )}

                                                        {msg.a2ui && expandedA2uiJson[msg.id] && (
                                                            <pre className="max-h-48 overflow-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2 text-[10px] font-mono text-zinc-700 dark:text-zinc-300">
                                                                {JSON.stringify(msg.a2ui, null, 2)}
                                                            </pre>
                                                        )}

                                                        <div className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-[10px] text-zinc-400">
                                                            <span className="inline-flex items-center gap-1 truncate">
                                                                <span
                                                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                                                        usedRemoteModel
                                                                            ? 'bg-emerald-500'
                                                                            : 'bg-sky-500'
                                                                    }`}
                                                                />
                                                                <span className="truncate">
                                                                    {usedRemoteModel
                                                                        ? msg.model_label || 'Gemini'
                                                                        : 'Local DB Engine'}
                                                                </span>
                                                            </span>
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                {msg.a2ui && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleA2uiJson(msg.id)}
                                                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                                                                        title="Inspect A2UI payload"
                                                                    >
                                                                        <RiBracesLine className="w-3 h-3" />
                                                                    </button>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleCopyAnswer(msg.id, msg.answer)}
                                                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                                                                    title="Copy answer"
                                                                >
                                                                    {copiedMessageId === msg.id ? (
                                                                        <RiCheckLine className="w-3 h-3 text-emerald-500" />
                                                                    ) : (
                                                                        <RiFileCopyLine className="w-3 h-3" />
                                                                    )}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {isLatestAssistant &&
                                                        Array.isArray(msg.suggested_followups) &&
                                                        msg.suggested_followups.length > 0 && (
                                                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                                                                {msg.suggested_followups.slice(0, 3).map((chip, cIdx) => (
                                                                    <button
                                                                        key={cIdx}
                                                                        type="button"
                                                                        onClick={() => handleSend(chip)}
                                                                        className="text-left px-2.5 py-1 rounded-full text-[11px] font-medium bg-white dark:bg-zinc-900 text-[#0b71ac] dark:text-sky-400 border border-[#0e87cc]/30 hover:bg-[#0e87cc]/10 transition cursor-pointer"
                                                                    >
                                                                        {chip}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}

                        {/* Messenger 3-Dot Typing Indicator */}
                        {isLoading && (
                            <div className="flex items-start gap-2">
                                <div className="w-6 h-6 rounded-full bg-[#0b71ac]/12 border border-[#0e87cc]/25 text-[#0b71ac] dark:text-sky-400 flex items-center justify-center shrink-0">
                                    <RiRobot2Fill className="w-3.5 h-3.5" />
                                </div>
                                <div className="rounded-2xl rounded-bl-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 inline-flex items-center gap-1.5 shadow-xs">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#0b71ac] animate-bounce [animation-delay:-0.25s]" />
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#0b71ac] animate-bounce [animation-delay:-0.12s]" />
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#0b71ac] animate-bounce" />
                                </div>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {/* Floating Scroll-to-Bottom Pill */}
                    {showScrollBottom && (
                        <div className="relative">
                            <button
                                type="button"
                                onClick={scrollToBottom}
                                className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-zinc-900/90 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[10px] font-medium shadow-md cursor-pointer"
                            >
                                <RiArrowDownLine className="w-3 h-3" />
                                <span>New messages</span>
                            </button>
                        </div>
                    )}

                    {/* Slash Command Autocomplete Popover */}
                    {filteredSlashCommands.length > 0 && (
                        <div className="mx-3 mb-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg overflow-hidden">
                            <div className="px-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-100 dark:border-zinc-800 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                                Instant Slash Commands
                            </div>
                            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                                {filteredSlashCommands.map((item) => (
                                    <button
                                        key={item.cmd}
                                        type="button"
                                        onClick={() => handleSend(item.cmd)}
                                        className="w-full text-left px-3 py-2 hover:bg-sky-50/70 dark:hover:bg-sky-950/30 flex items-center justify-between gap-2 cursor-pointer"
                                    >
                                        <span className="font-mono text-xs font-semibold text-[#0b71ac] dark:text-sky-400">
                                            {item.cmd}
                                        </span>
                                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                            {item.desc}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Messenger Composer Footer */}
                    <div className="p-2.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                handleSend();
                            }}
                            className="flex items-end gap-2 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-950 px-3 py-2 focus-within:bg-white dark:focus-within:bg-zinc-900 focus-within:border-[#0e87cc] transition-colors"
                        >
                            <textarea
                                ref={inputRef}
                                rows={1}
                                value={inputPrompt}
                                onChange={(e) => setInputPrompt(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        handleSend();
                                    }
                                }}
                                placeholder="Ask anything or type / for commands..."
                                disabled={isLoading}
                                className="flex-1 resize-none border-0 bg-transparent p-0 text-[13px] leading-5 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-0 max-h-24"
                            />
                            <button
                                type="submit"
                                disabled={!inputPrompt.trim() || isLoading}
                                aria-label="Send message"
                                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                                    inputPrompt.trim() && !isLoading
                                        ? 'bg-[#0b71ac] hover:bg-[#095d8e] text-white shadow-xs'
                                        : 'text-zinc-400 dark:text-zinc-600 cursor-not-allowed'
                                }`}
                            >
                                <RiSendPlane2Fill className="w-4 h-4" />
                            </button>
                        </form>
                    </div>
                </section>
            )}
        </>
    );
}
