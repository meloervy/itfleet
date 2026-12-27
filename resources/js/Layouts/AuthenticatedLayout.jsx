import CommandPalette from '@/Components/CommandPalette';
import CompanyLogo from '@/Components/CompanyLogo';
import ITFleetLogo from '@/Components/ITFleetLogo';
import NotificationsDropdown from '@/Components/NotificationsDropdown';
import SidebarNavigation from '@/Components/SidebarNavigation';
import UserProfileDropdown from '@/Components/UserProfileDropdown';
import { warmOfflinePages } from '@/lib/pwa';
import { Link, usePage } from '@inertiajs/react';
import axios from 'axios';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
    RiLoginBoxLine,
    RiMenuLine,
    RiMoonLine,
    RiRefreshLine,
    RiRobot2Line,
    RiSearchLine,
    RiShieldUserLine,
    RiSunLine,
} from 'react-icons/ri';

const GeminiFleetAssistant = lazy(() => import('@/Components/GeminiFleetAssistant'));

export default function AuthenticatedLayout({ header, children, maxWidth = 'max-w-[1440px]' }) {
    const page = usePage();
    const { auth, flash, demo, nav_counts: navCounts, notifications } = page.props;
    const user = auth.user;
    const isAdminOrManager = ['admin'].includes(user?.role);
    const isAdmin = user?.role === 'admin';
    const isEmployee = user?.role === 'employee';

    const activePresetMeta = (demo?.presets || []).find((p) => p.key === demo?.active_preset) || null;
    const workspaceName = activePresetMeta?.company_name || 'ITFleet Workspace';

    const pageContext = useMemo(() => {
        const ctx = {
            path: page.url || null,
            component: page.component || null,
            active_preset: demo?.active_preset || null,
        };

        if (page.component === 'Devices/Show' && page.props?.device?.id) {
            const dev = page.props.device;
            ctx.entity_type = 'device';
            ctx.entity_id = dev.id;
            ctx.entity_label = `${dev.asset_tag} (${dev.brand} ${dev.model})`;
        }

        if (page.props?.filters && typeof page.props.filters === 'object') {
            const nonEmptyFilters = Object.fromEntries(
                Object.entries(page.props.filters).filter(([, v]) => v !== null && v !== undefined && v !== '')
            );
            if (Object.keys(nonEmptyFilters).length > 0) {
                ctx.filters = nonEmptyFilters;
            }
        }

        return ctx;
    }, [page.url, page.component, page.props?.device, page.props?.filters, demo?.active_preset]);

    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        if (typeof window === 'undefined') {
            return false;
        }
        return localStorage.getItem('itfleet:sidebar-collapsed') === 'true';
    });
    const [isDark, setIsDark] = useState(
        () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
    );
    const [isAssistantOpen, setIsAssistantOpen] = useState(false);
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [hasOpenedAssistant, setHasOpenedAssistant] = useState(false);
    const [sessionExpiredNotice, setSessionExpiredNotice] = useState(null);
    const [isOffline, setIsOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);

    useEffect(() => {
        const goOffline = () => setIsOffline(true);
        const goOnline = () => {
            setIsOffline(false);
            warmOfflinePages();
        };
        window.addEventListener('offline', goOffline);
        window.addEventListener('online', goOnline);
        warmOfflinePages();

        return () => {
            window.removeEventListener('offline', goOffline);
            window.removeEventListener('online', goOnline);
        };
    }, []);

    const openAssistant = () => {
        setHasOpenedAssistant(true);
        setIsAssistantOpen(true);
    };

    const toggleSidebarCollapsed = () => {
        setSidebarCollapsed((prev) => {
            const next = !prev;
            localStorage.setItem('itfleet:sidebar-collapsed', String(next));
            return next;
        });
    };

    useEffect(() => {
        setMobileDrawerOpen(false);
    }, [page.url]);

    useEffect(() => {
        const handleGlobalKeyDown = (e) => {
            if (isEmployee) {
                if (e.key === 'Escape' && mobileDrawerOpen) {
                    setMobileDrawerOpen(false);
                }
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setIsSearchOpen(false);
                setHasOpenedAssistant(true);
                setIsAssistantOpen((prev) => !prev);
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key === '/') {
                e.preventDefault();
                setIsAssistantOpen(false);
                setIsSearchOpen((prev) => !prev);
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                const target = e.target;
                const isEditable =
                    target instanceof HTMLElement &&
                    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

                if (!isEditable) {
                    e.preventDefault();
                    toggleSidebarCollapsed();
                }
                return;
            }

            if (e.key === 'Escape' && mobileDrawerOpen) {
                setMobileDrawerOpen(false);
            }
        };
        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, [mobileDrawerOpen, isEmployee]);

    useEffect(() => {
        const hasDarkClass = document.documentElement.classList.contains('dark');
        const storedTheme = localStorage.getItem('theme');
        const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

        if (storedTheme === 'dark' || (!storedTheme && systemPrefersDark) || hasDarkClass) {
            document.documentElement.classList.add('dark');
            setIsDark(true);
        } else {
            document.documentElement.classList.remove('dark');
            setIsDark(false);
        }
    }, []);

    useEffect(() => {
        let lastPing = Date.now();
        const pingSession = async () => {
            if (document.visibilityState === 'visible') {
                try {
                    const res = await axios.get(route('session.keepalive'));
                    lastPing = Date.now();
                    if (res.data?.authenticated === false) {
                        setSessionExpiredNotice({
                            message: 'Your session has expired due to inactivity. Please log in again to continue.',
                            loginUrl: '/login',
                        });
                    } else if (sessionExpiredNotice) {
                        setSessionExpiredNotice(null);
                    }
                } catch {
                    // Ignore transient network errors during keep-alive
                }
            }
        };

        const interval = setInterval(pingSession, 10 * 60 * 1000);
        const onFocus = () => {
            if (Date.now() - lastPing > 5 * 60 * 1000) {
                pingSession();
            }
        };
        window.addEventListener('focus', onFocus);

        const onSessionExpired = (e) => {
            setSessionExpiredNotice({
                message: e.detail?.message || 'Your session has expired due to inactivity. Please log in again to continue.',
                loginUrl: e.detail?.loginUrl || '/login',
            });
        };
        window.addEventListener('itfleet:session-expired', onSessionExpired);

        return () => {
            clearInterval(interval);
            window.removeEventListener('focus', onFocus);
            window.removeEventListener('itfleet:session-expired', onSessionExpired);
        };
    }, []);

    const toggleTheme = () => {
        if (isDark) {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
            setIsDark(false);
        } else {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
            setIsDark(true);
        }
    };

    return (
        <div className="min-h-screen flex bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans">
            <SidebarNavigation
                collapsed={sidebarCollapsed}
                onToggleCollapse={toggleSidebarCollapsed}
                mobileOpen={mobileDrawerOpen}
                onCloseMobile={() => setMobileDrawerOpen(false)}
                user={user}
                isAdminOrManager={isAdminOrManager}
                isAdmin={isAdmin}
                workspaceName={workspaceName}
                navCounts={navCounts}
            />

            <div className="flex-1 min-w-0 flex flex-col min-h-screen">
                {/* Clean 52px Enterprise Top Utility Bar */}
                <div className="sticky top-0 z-20 h-13 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xs">
                    <div className={`h-full mx-auto ${maxWidth} px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3`}>
                        <div className="flex items-center gap-2.5 min-w-0">
                            <button
                                type="button"
                                onClick={() => setMobileDrawerOpen(true)}
                                className="lg:hidden p-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                                aria-label="Open navigation menu"
                            >
                                <RiMenuLine className="w-4 h-4" />
                            </button>
                            <Link href={isEmployee ? route('self-service.index') : route('dashboard')} className="lg:hidden flex items-center shrink-0">
                                <ITFleetLogo variant="full" size={20} showBadge={false} textClassName="dark:text-white" />
                            </Link>
                            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
                                {activePresetMeta && (
                                    <>
                                        <CompanyLogo preset={activePresetMeta.key} size="sm" />
                                        <span className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 shrink-0" aria-hidden="true" />
                                    </>
                                )}
                                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300 truncate">
                                    {workspaceName}
                                </span>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            {!isEmployee && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setIsSearchOpen(true)}
                                        aria-label="Open quick search"
                                        className="h-8 inline-flex items-center gap-2 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors cursor-pointer"
                                    >
                                        <RiSearchLine className="w-3.5 h-3.5 shrink-0" />
                                        <span className="hidden sm:inline">Search</span>
                                        <kbd className="hidden md:inline text-[10px] font-mono px-1 py-0.2 rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-400">
                                            ⌘/
                                        </kbd>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={openAssistant}
                                        aria-label="Open Fleet Assistant"
                                        className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-[#0e87cc]/60 dark:hover:border-[#4eb2ec]/50 transition-colors cursor-pointer"
                                    >
                                        <RiRobot2Line className="w-3.5 h-3.5 text-[#0e87cc] dark:text-[#4eb2ec] shrink-0" />
                                        <span className="hidden sm:inline">Fleet Assistant</span>
                                        <kbd className="hidden md:inline text-[10px] font-mono px-1 py-0.2 rounded bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-400">
                                            ⌘K
                                        </kbd>
                                    </button>
                                </>
                            )}

                            <NotificationsDropdown notifications={notifications} />

                            <button
                                type="button"
                                onClick={toggleTheme}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                aria-label="Toggle theme"
                                title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                            >
                                {isDark ? <RiSunLine className="w-4 h-4 text-amber-400" /> : <RiMoonLine className="w-4 h-4" />}
                            </button>

                            <div className="h-5 w-px bg-zinc-200 dark:bg-zinc-800 mx-0.5 hidden sm:block" aria-hidden="true" />

                            <UserProfileDropdown user={user} />
                        </div>
                    </div>
                </div>

                {isOffline && (
                    <div
                        role="status"
                        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] rounded-md border border-amber-500/40 bg-amber-50/95 dark:bg-amber-950/95 backdrop-blur-xs shadow-lg px-4 py-2 text-center text-xs font-medium text-amber-900 dark:text-amber-200"
                    >
                        You&apos;re offline. Showing saved pages; changes can&apos;t be saved until you reconnect.
                    </div>
                )}

                {/* Flash Alerts */}
                {flash?.success && (
                    <div className={`w-full mx-auto ${maxWidth} px-4 sm:px-6 lg:px-8 pt-4`}>
                        <div className="rounded-md bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-emerald-800 dark:text-emerald-300 text-xs font-medium">
                            {flash.success}
                        </div>
                    </div>
                )}
                {flash?.error && (
                    <div className={`w-full mx-auto ${maxWidth} px-4 sm:px-6 lg:px-8 pt-4`}>
                        <div className="rounded-md bg-rose-50/90 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-rose-800 dark:text-rose-300 text-xs font-medium">
                            {flash.error}
                        </div>
                    </div>
                )}

                {/* Main Workspace Content */}
                <main className="flex-1 pb-12">
                    <div className={`mx-auto ${maxWidth} px-4 sm:px-6 lg:px-8`}>
                        {header && (
                            <header className="pt-6 pb-5">
                                {typeof header === 'string' ? (
                                    <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                                        {header}
                                    </h1>
                                ) : (
                                    header
                                )}
                            </header>
                        )}
                        <div className={header ? '' : 'pt-6'}>{children}</div>
                    </div>
                </main>
            </div>

            {!isEmployee && (
                <CommandPalette
                    isOpen={isSearchOpen}
                    onClose={() => setIsSearchOpen(false)}
                    onOpenAssistant={openAssistant}
                    isAdminOrManager={isAdminOrManager}
                    isAdmin={isAdmin}
                />
            )}

            {!isEmployee && hasOpenedAssistant && (
                <Suspense fallback={null}>
                    <GeminiFleetAssistant
                        isOpen={isAssistantOpen}
                        showFloatingTrigger={false}
                        onClose={() => setIsAssistantOpen(false)}
                        onOpen={openAssistant}
                        pageContext={pageContext}
                    />
                </Suspense>
            )}

            {sessionExpiredNotice && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
                    <div className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-md border border-zinc-300 dark:border-zinc-700 p-6">
                        <div className="flex items-start gap-3.5">
                            <div className="w-10 h-10 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                                <RiShieldUserLine className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                    Session Timed Out
                                </h3>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                                    {sessionExpiredNotice.message}
                                </p>
                            </div>
                        </div>

                        <div className="mt-5 flex flex-col sm:flex-row gap-2">
                            <a
                                href={sessionExpiredNotice.loginUrl}
                                className="flex-1 py-2 px-3.5 rounded-md bg-[#0b71ac] hover:bg-[#095d8e] text-white font-medium text-center text-xs transition flex items-center justify-center gap-1.5"
                            >
                                <RiLoginBoxLine className="w-4 h-4" />
                                <span>Log In to Reconnect</span>
                            </a>
                            <button
                                type="button"
                                onClick={async () => {
                                    try {
                                        const res = await axios.get(route('session.keepalive'));
                                        if (res.data?.authenticated) {
                                            setSessionExpiredNotice(null);
                                        } else {
                                            window.location.href = sessionExpiredNotice.loginUrl;
                                        }
                                    } catch {
                                        window.location.href = sessionExpiredNotice.loginUrl;
                                    }
                                }}
                                className="py-2 px-3.5 rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium text-center text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                                <RiRefreshLine className="w-3.5 h-3.5" />
                                <span>Verify</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
