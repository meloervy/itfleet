import A2uiSurface from '@/Components/FleetAssistant/a2ui/A2uiSurface';
import AssistantMarkdown from '@/Components/FleetAssistant/AssistantMarkdown';
import AssistantRecordCards from '@/Components/FleetAssistant/AssistantRecordCards';
import AssistantThreadsDrawer from '@/Components/FleetAssistant/AssistantThreadsDrawer';
import AssistantWelcome from '@/Components/FleetAssistant/AssistantWelcome';
import { usePage } from '@inertiajs/react';
import axios from 'axios';
import { useEffect, useRef, useState } from 'react';
import {
    RiAddLine,
    RiArrowDownLine,
    RiArrowDownSLine,
    RiArrowUpSLine,
    RiBracesLine,
    RiCheckLine,
    RiCloseLine,
    RiDatabase2Line,
    RiDeleteBinLine,
    RiEyeLine,
    RiFileCopyLine,
    RiFullscreenExitLine,
    RiFullscreenLine,
    RiHistoryLine,
    RiLockLine,
    RiPencilLine,
    RiRefreshLine,
    RiSendPlaneFill,
    RiSparklingLine,
} from 'react-icons/ri';

export default function GeminiFleetAssistant({
    isOpen = false,
    showFloatingTrigger = true,
    onClose,
    onOpen,
    pageContext = null,
}) {
    const { auth, demo } = usePage().props;
    const user = auth?.user;
    const isAdminOrManager = ['admin', 'manager'].includes(user?.role);
    const isTechnician = user?.role === 'technician';

    const [isFloatingOpen, setIsFloatingOpen] = useState(isOpen);
    const [isMaximized, setIsMaximized] = useState(false);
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
    const [aiStatus, setAiStatus] = useState({
        state: 'offline',
        model: 'gemini-4-hydrogen',
        model_label: 'Gemini 4 Hydrogen',
        thinking_level: 'low',
        label: 'Local DB Engine Active',
        sublabel: 'Offline Mode',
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
            if (res.data?.metrics) {
                setFleetMetrics(res.data.metrics);
            }
            if (res.data?.index_stats) {
                setIndexStats(res.data.index_stats);
            }
            if (res.data?.ai_status) {
                setAiStatus(res.data.ai_status);
            }
            if (Array.isArray(res.data?.conversations)) {
                setConversations(res.data.conversations);
            }
            return followups;
        } catch {
            return [];
        }
    };

    useEffect(() => {
        setConversationId(null);
        setShowThreadsDrawer(false);
        setExpandedTraces({});
        setMessages([]);
        fetchContext();
    }, [user?.id, user?.role, demo?.active_preset]);

    useEffect(() => {
        if (!isFloatingOpen) return;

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
    }, [isFloatingOpen]);

    useEffect(() => {
        if (!inputRef.current) return;
        inputRef.current.style.height = 'auto';
        inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 112)}px`;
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
            // Ignore clipboard errors in restricted contexts
        }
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
            const loadedMessages = res.data?.messages || [];
            setConversationId(targetConvId);
            setMessages(loadedMessages);
            setShowThreadsDrawer(false);
            setExpandedTraces({});
        } catch {
            // Keep drawer usable if fetch fails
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
            // Ignore transient delete errors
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

        const history = messages
            .slice(-8)
            .map((m) => ({
                role: m.sender === 'user' ? 'user' : 'assistant',
                content: (m.text || m.answer || '').slice(0, 10000),
            }));

        setMessages((prev) => [...prev, userMsg]);
        setInputPrompt('');
        setShowThreadsDrawer(false);
        setIsLoading(true);

        setTimeout(() => {
            document.getElementById(userMsgId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 40);

        try {
            const response = await axios.post(route('fleet-assistant.query'), {
                prompt: textToSend,
                conversation_id: conversationId,
                page_context: pageContext,
                history,
            });

            const data = response.data;
            if (data.ai_status) {
                setAiStatus(data.ai_status);
            }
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
            };

            setMessages((prev) => [...prev, assistantMsg]);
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

    const thinkingLabel = aiStatus?.thinking_level
        ? aiStatus.thinking_level.charAt(0).toUpperCase() + aiStatus.thinking_level.slice(1)
        : 'Low';

    const statusBadgeText =
        aiStatus?.state === 'online'
            ? `${aiStatus.model_label || 'Gemini 4 Hydrogen'} · ${thinkingLabel}`
            : 'Local DB Mode';

    const pageContextSummary = pageContext?.entity_label
        ? `Asset: ${pageContext.entity_label}`
        : pageContext?.component
        ? `Page: ${pageContext.component.replace('/Index', '')}`
        : null;

    let lastAssistantIdx = -1;
    messages.forEach((m, idx) => {
        if (m.sender === 'assistant') {
            lastAssistantIdx = idx;
        }
    });

    return (
        <>
            {showFloatingTrigger && !isFloatingOpen && (
                <div className="fixed bottom-5 right-5 z-40">
                    <button
                        type="button"
                        onClick={handleOpen}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-zinc-800 dark:border-zinc-200 bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-900 transition-colors cursor-pointer"
                        title="Open Fleet Assistant (⌘K)"
                    >
                        <RiSparklingLine className="w-3.5 h-3.5 text-sky-400 dark:text-[#026eff] shrink-0" />
                        <span className="text-xs font-medium tracking-tight">Fleet Assistant</span>
                    </button>
                </div>
            )}

            {isFloatingOpen && !isMaximized && (
                <div
                    className="fixed inset-0 z-40 bg-zinc-950/30 backdrop-blur-[1px]"
                    onClick={handleClose}
                    aria-hidden="true"
                />
            )}

            {isFloatingOpen && (
                <aside
                    role="dialog"
                    aria-modal="true"
                    aria-label="Fleet Assistant"
                    className={
                        isMaximized
                            ? 'fixed inset-0 z-50 w-screen h-screen bg-white dark:bg-zinc-900 flex flex-col overflow-hidden font-sans'
                            : 'fixed inset-y-0 right-0 z-50 w-full sm:w-[480px] lg:w-[540px] bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden font-sans'
                    }
                >
                    {/* Header */}
                    <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
                        <div className={`flex items-center justify-between gap-2 ${isMaximized ? 'max-w-4xl mx-auto w-full' : ''}`}>
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-7 h-7 rounded-md border border-[#026eff]/20 bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 flex items-center justify-center shrink-0">
                                    <RiSparklingLine className="w-3.5 h-3.5" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm tracking-tight truncate">
                                            Fleet Assistant
                                        </h3>
                                        <span
                                            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                                            title={aiStatus?.tooltip}
                                        >
                                            <span
                                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                                    aiStatus?.state === 'online'
                                                        ? 'bg-emerald-500'
                                                        : aiStatus?.state === 'quota_exceeded' ||
                                                          aiStatus?.state === 'service_unavailable'
                                                        ? 'bg-amber-500'
                                                        : 'bg-zinc-400'
                                                }`}
                                            />
                                            <span className="truncate max-w-[180px]">{statusBadgeText}</span>
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setShowThreadsDrawer((prev) => !prev)}
                                    title="Saved conversations"
                                    aria-label="Toggle saved conversations"
                                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] transition-colors cursor-pointer ${
                                        showThreadsDrawer
                                            ? 'bg-zinc-100 dark:bg-zinc-800 text-[#026eff] dark:text-sky-400'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                    }`}
                                >
                                    <RiHistoryLine className="w-3.5 h-3.5" />
                                    {conversations.length > 0 && (
                                        <span className="font-mono text-[10px] tabular-nums">
                                            {conversations.length}
                                        </span>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleNewConversation}
                                    title="New conversation"
                                    aria-label="New conversation"
                                    className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                >
                                    <RiAddLine className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsMaximized((prev) => !prev)}
                                    title={isMaximized ? 'Restore drawer width' : 'Expand full width'}
                                    aria-label={isMaximized ? 'Restore drawer width' : 'Expand full width'}
                                    className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                >
                                    {isMaximized ? (
                                        <RiFullscreenExitLine className="w-4 h-4" />
                                    ) : (
                                        <RiFullscreenLine className="w-4 h-4" />
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleClose}
                                    title="Close Fleet Assistant (Esc)"
                                    aria-label="Close Fleet Assistant"
                                    className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                >
                                    <RiCloseLine className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        {(pageContextSummary || isTechnician) && (
                            <div className={`mt-2 flex flex-wrap items-center gap-1.5 text-[10px] ${isMaximized ? 'max-w-4xl mx-auto w-full' : ''}`}>
                                {pageContextSummary && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-500 dark:text-zinc-400">
                                        <RiEyeLine className="w-3 h-3 text-[#026eff] dark:text-sky-400 shrink-0" />
                                        <span className="truncate max-w-[260px]">{pageContextSummary}</span>
                                    </span>
                                )}
                                {isTechnician && (
                                    <span
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                        title="Financial metrics are redacted for Hardware Technicians"
                                    >
                                        <RiLockLine className="w-3 h-3 shrink-0" />
                                        <span>Financials Hidden (Technician)</span>
                                    </span>
                                )}
                            </div>
                        )}
                    </div>

                    {showThreadsDrawer && (
                        <AssistantThreadsDrawer
                            conversations={conversations}
                            activeConversationId={conversationId}
                            isMaximized={isMaximized}
                            onSelectConversation={handleLoadConversation}
                            onDeleteConversation={handleDeleteConversation}
                            onNewConversation={handleNewConversation}
                        />
                    )}

                    {/* Message Stream / Empty State */}
                    <div
                        ref={scrollContainerRef}
                        onScroll={handleScroll}
                        className="flex-1 overflow-y-auto px-4 py-4 space-y-4 relative bg-zinc-50/50 dark:bg-zinc-950/40"
                    >
                        <div className={`space-y-4 ${isMaximized ? 'max-w-4xl mx-auto w-full' : ''}`}>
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
                                        <div key={msg.id} id={msg.id} className="space-y-2">
                                            {msg.sender === 'user' ? (
                                                <div className="group flex flex-col items-end gap-1">
                                                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity text-[10px] text-zinc-400 dark:text-zinc-500">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleEditMessage(msg.id)}
                                                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:text-[#026eff] dark:hover:text-sky-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                                            title="Edit question"
                                                        >
                                                            <RiPencilLine className="w-3 h-3" />
                                                            <span>Edit</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRetryFromUserMessage(msg)}
                                                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:text-[#026eff] dark:hover:text-sky-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                                            title="Re-run question"
                                                        >
                                                            <RiRefreshLine className="w-3 h-3" />
                                                            <span>Retry</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleUnsendMessage(msg.id)}
                                                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:text-rose-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                                            title="Remove question"
                                                        >
                                                            <RiDeleteBinLine className="w-3 h-3" />
                                                            <span>Remove</span>
                                                        </button>
                                                    </div>
                                                    <div className="max-w-[85%] rounded-md bg-[#026eff] text-white px-3.5 py-2 text-[13px]">
                                                        <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                                                        {msg.timestamp && (
                                                            <div className="text-[10px] text-blue-100/80 mt-1 text-right tabular-nums">
                                                                {msg.timestamp}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="space-y-2">
                                                    <div className="rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2.5">
                                                        {traceCount > 0 && (
                                                            <div className="pb-2 border-b border-zinc-100 dark:border-zinc-800">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleTrace(msg.id)}
                                                                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                                                                >
                                                                    <RiDatabase2Line className="w-3.5 h-3.5 text-[#026eff] dark:text-sky-400 shrink-0" />
                                                                    <span>
                                                                        Grounded in {traceCount} DB{' '}
                                                                        {traceCount === 1 ? 'query' : 'queries'}
                                                                    </span>
                                                                    {isTraceExpanded ? (
                                                                        <RiArrowUpSLine className="w-3.5 h-3.5" />
                                                                    ) : (
                                                                        <RiArrowDownSLine className="w-3.5 h-3.5" />
                                                                    )}
                                                                </button>

                                                                {isTraceExpanded && (
                                                                    <div className="flex flex-wrap gap-1.5 mt-2">
                                                                        {msg.tool_trace.map((trace, tIdx) => (
                                                                            <span
                                                                                key={tIdx}
                                                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 text-[10px] font-mono text-zinc-600 dark:text-zinc-300"
                                                                            >
                                                                                <span>{trace.label || trace.tool}</span>
                                                                                {trace.summary && (
                                                                                    <span className="text-zinc-400 dark:text-zinc-500">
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
                                                                <AssistantMarkdown content={msg.answer} onNavigate={handleClose} />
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
                                                                        className="px-3 py-1.5 rounded-md bg-[#026eff] hover:bg-[#0258d1] text-white text-xs font-medium transition-colors"
                                                                    >
                                                                        Log In to Resume
                                                                    </a>
                                                                ) : (
                                                                    msg.retryPrompt && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleSend(msg.retryPrompt)}
                                                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                                                                        >
                                                                            <RiRefreshLine className="w-3.5 h-3.5" />
                                                                            <span>Retry Query</span>
                                                                        </button>
                                                                    )
                                                                )}
                                                            </div>
                                                        )}

                                                        {msg.a2ui && expandedA2uiJson[msg.id] && (
                                                            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
                                                                <div className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 mb-1">
                                                                    A2UI v{msg.a2ui.version || '1.0'} ·{' '}
                                                                    {msg.a2ui.createSurface?.catalogId || 'itfleet.itam.v1'}
                                                                </div>
                                                                <pre className="max-h-56 overflow-auto rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2.5 text-[10px] font-mono text-zinc-700 dark:text-zinc-300">
                                                                    {JSON.stringify(msg.a2ui, null, 2)}
                                                                </pre>
                                                            </div>
                                                        )}

                                                        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-[10px] text-zinc-400 dark:text-zinc-500">
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                <span
                                                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                                                        usedRemoteModel ? 'bg-emerald-500' : 'bg-amber-500'
                                                                    }`}
                                                                />
                                                                <span
                                                                    className="truncate"
                                                                    title={
                                                                        msg.usage?.total_tokens
                                                                            ? `${msg.usage.total_tokens} tokens (${msg.usage.thought_tokens || 0} thought)`
                                                                            : undefined
                                                                    }
                                                                >
                                                                    {usedRemoteModel
                                                                        ? msg.failover_used
                                                                            ? `${msg.model_label || 'Gemini 3.5 Flash Lite'} · Failover`
                                                                            : `${msg.model_label || 'Gemini 4 Hydrogen'} · ${
                                                                                  (msg.thinking_level || 'low')
                                                                                      .charAt(0)
                                                                                      .toUpperCase() +
                                                                                  (msg.thinking_level || 'low').slice(1)
                                                                              }`
                                                                        : 'Local DB Engine'}
                                                                </span>
                                                            </div>

                                                            <div className="flex items-center gap-1 shrink-0">
                                                                {msg.a2ui && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleA2uiJson(msg.id)}
                                                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                                                                            expandedA2uiJson[msg.id]
                                                                                ? 'bg-zinc-100 dark:bg-zinc-800 text-[#026eff] dark:text-sky-400'
                                                                                : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                                                        }`}
                                                                        title="Inspect A2UI JSON payload"
                                                                    >
                                                                        <RiBracesLine className="w-3 h-3" />
                                                                        <span>A2UI</span>
                                                                    </button>
                                                                )}

                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleCopyAnswer(msg.id, msg.answer)}
                                                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                                                                    title="Copy response"
                                                                >
                                                                    {copiedMessageId === msg.id ? (
                                                                        <>
                                                                            <RiCheckLine className="w-3 h-3 text-emerald-500" />
                                                                            <span className="text-emerald-600 dark:text-emerald-400">
                                                                                Copied
                                                                            </span>
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <RiFileCopyLine className="w-3 h-3" />
                                                                            <span>Copy</span>
                                                                        </>
                                                                    )}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {isLatestAssistant &&
                                                        Array.isArray(msg.suggested_followups) &&
                                                        msg.suggested_followups.length > 0 && (
                                                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                                                                {msg.suggested_followups.map((chip, chipIdx) => (
                                                                    <button
                                                                        key={chipIdx}
                                                                        type="button"
                                                                        onClick={() => handleSend(chip)}
                                                                        className="text-left px-2.5 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:border-[#026eff] dark:hover:border-sky-400 hover:text-[#026eff] dark:hover:text-sky-400 transition-colors cursor-pointer"
                                                                    >
                                                                        {chip}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}

                            {isLoading && (
                                <div className="rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3.5 py-3">
                                    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#026eff] animate-ping shrink-0" />
                                        <span>Querying Fleet Assistant…</span>
                                    </div>
                                </div>
                            )}

                            <div ref={messagesEndRef} />
                        </div>
                    </div>

                    {showScrollBottom && (
                        <div className="relative">
                            <button
                                type="button"
                                onClick={scrollToBottom}
                                className="absolute bottom-3 right-5 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-800 dark:border-zinc-200 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-medium shadow-md cursor-pointer"
                                title="Scroll to bottom"
                            >
                                <span>Scroll to bottom</span>
                                <RiArrowDownLine className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}

                    {/* Composer */}
                    <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
                        <div className={`${isMaximized ? 'max-w-4xl mx-auto w-full' : ''}`}>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    handleSend();
                                }}
                                className="flex items-end gap-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 px-3 py-2 focus-within:bg-white dark:focus-within:bg-zinc-900 focus-within:border-[#026eff] transition-colors"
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
                                    placeholder="Ask about assets, custody, stockrooms, contracts, POs, or licenses..."
                                    disabled={isLoading}
                                    className="flex-1 resize-none border-0 bg-transparent p-0 text-[13px] leading-5 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-0 max-h-28"
                                />
                                <button
                                    type="submit"
                                    disabled={!inputPrompt.trim() || isLoading}
                                    aria-label="Send query"
                                    className={`p-1.5 rounded-md transition-colors shrink-0 cursor-pointer ${
                                        inputPrompt.trim() && !isLoading
                                            ? 'bg-[#026eff] text-white hover:bg-[#0258d1]'
                                            : 'text-zinc-300 dark:text-zinc-600 cursor-not-allowed'
                                    }`}
                                >
                                    <RiSendPlaneFill className="w-3.5 h-3.5" />
                                </button>
                            </form>
                            <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-400 dark:text-zinc-500 px-0.5">
                                <span>Enter to send · Shift+Enter for new line</span>
                                <span>Read-only · Esc to close</span>
                            </div>
                        </div>
                    </div>
                </aside>
            )}
        </>
    );
}
