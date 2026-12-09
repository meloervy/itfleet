import CommandPalette from '@/Components/CommandPalette';
import ITFleetLogo from '@/Components/ITFleetLogo';
import SidebarNavigation from '@/Components/SidebarNavigation';
import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
    RiLoader4Line,
    RiLoginBoxLine,
    RiMenuLine,
    RiMoonLine,
    RiRefreshLine,
    RiSearchLine,
    RiShieldUserLine,
    RiSparklingLine,
    RiSunLine,
} from 'react-icons/ri';

const GeminiFleetAssistant = lazy(() => import('@/Components/GeminiFleetAssistant'));

export default function AuthenticatedLayout({ header, children, maxWidth = 'max-w-[1600px]' }) {
    const page = usePage();
    const { auth, flash, demo, nav_counts: navCounts } = page.props;
    const user = auth.user;
    const isAdminOrManager = ['admin', 'manager'].includes(user?.role);
    const isAdmin = user?.role === 'admin';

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
    const [isDark, setIsDark] = useState(false);
    const [isAssistantOpen, setIsAssistantOpen] = useState(false);
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [hasOpenedAssistant, setHasOpenedAssistant] = useState(false);
    const [sessionExpiredNotice, setSessionExpiredNotice] = useState(null);
    const [demoBusy, setDemoBusy] = useState(null);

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

    const demoPresets = demo?.presets || [];
    const activePresetMeta = demoPresets.find((p) => p.key === demo?.active_preset) || demoPresets[0] || null;
    const workspaceName = activePresetMeta?.company_name || 'ITFleet Enterprise';
    const demoRoles = [
        { key: 'admin', label: 'Admin' },
        { key: 'manager', label: 'Manager' },
        { key: 'technician', label: 'Tech' },
        { key: 'viewer', label: 'Auditor' },
    ];

    const handleSwitchPreset = (presetKey) => {
        if (demoBusy || presetKey === demo?.active_preset) {
            return;
        }
        setDemoBusy('preset');
        router.post(
            route('demo.switch-preset'),
            { preset: presetKey },
            {
                preserveScroll: true,
                onFinish: () => setDemoBusy(null),
            }
        );
    };

    const handleSwitchRole = (roleKey) => {
        if (demoBusy || roleKey === user?.role) {
            return;
        }
        setDemoBusy('role');
        router.post(
            route('demo.switch-role'),
            { role: roleKey },
            {
                preserveScroll: true,
                onFinish: () => setDemoBusy(null),
            }
        );
    };

    const handleResetDemo = () => {
        if (demoBusy) {
            return;
        }
        setDemoBusy('reset');
        router.post(
            route('demo.reset'),
            {},
            {
                preserveScroll: true,
                onFinish: () => setDemoBusy(null),
            }
        );
    };

    useEffect(() => {
        setMobileDrawerOpen(false);
    }, [page.url]);

    useEffect(() => {
        const handleGlobalKeyDown = (e) => {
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
                    (target.isContentEditable ||
                        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

                if (!isEditable) {
                    e.preventDefault();
                    setSidebarCollapsed((prev) => {
                        const next = !prev;
                        localStorage.setItem('itfleet:sidebar-collapsed', String(next));
                        return next;
                    });
                }
                return;
            }

            if (e.key === 'Escape' && mobileDrawerOpen) {
                setMobileDrawerOpen(false);
            }
        };
        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, [mobileDrawerOpen]);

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
        // Keep-alive heartbeat every 10 minutes while tab is active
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
                } catch (e) {}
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

    const setThemeMode = (mode) => {
        if (mode === 'dark') {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
            setIsDark(true);
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
            setIsDark(false);
        }
    };

    const toggleTheme = () => setThemeMode(isDark ? 'light' : 'dark');

    return (
        <div className="min-h-screen flex bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors duration-150 font-sans">
            {/* Enterprise Left Navigation Sidebar & Mobile Drawer */}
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
                isDark={isDark}
                onToggleTheme={toggleTheme}
                onOpenAssistant={openAssistant}
                onOpenSearch={() => setIsSearchOpen(true)}
            />

            {/* Main Workspace Shell */}
            <div className="flex-1 min-w-0 flex flex-col min-h-screen">
                {/* Mobile Top Bar (Drawer Trigger + Brand + Quick Utilities) */}
                <div className="lg:hidden sticky top-0 z-30 h-14 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <button
                            type="button"
                            onClick={() => setMobileDrawerOpen(true)}
                            className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                            aria-label="Open navigation menu"
                        >
                            <RiMenuLine className="w-5 h-5" />
                        </button>
                        <Link href={route('dashboard')} className="flex items-center shrink-0">
                            <ITFleetLogo variant="full" size={20} showBadge={false} textClassName="dark:text-white" />
                        </Link>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => setIsSearchOpen(true)}
                            className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                            aria-label="Open Quick Search"
                        >
                            <RiSearchLine className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={openAssistant}
                            className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-800 text-[#026eff] dark:text-sky-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                            aria-label="Open Fleet Assistant"
                        >
                            <RiSparklingLine className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                            aria-label="Toggle theme"
                        >
                            {isDark ? <RiSunLine className="w-4 h-4" /> : <RiMoonLine className="w-4 h-4" />}
                        </button>
                    </div>
                </div>

                {/* Instant Demo Mode Control Strip */}
                {demo?.enabled && (
                    <div className="sticky top-14 lg:top-0 z-20 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/95 dark:bg-zinc-900/95 backdrop-blur-xs">
                        <div className={`mx-auto ${maxWidth} px-4 sm:px-6 lg:px-8 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]`}>
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[#026eff]/30 bg-[#026eff]/10 text-[#026eff] dark:text-sky-400 font-semibold tracking-wide text-[10px] shrink-0">
                                    DEMO
                                </span>
                                {activePresetMeta && (
                                    <span className="font-medium text-zinc-700 dark:text-zinc-200 truncate">
                                        {activePresetMeta.company_name}
                                        <span className="hidden xl:inline font-normal text-zinc-400 dark:text-zinc-500 ml-1.5">
                                            &middot; {activePresetMeta.subtitle}
                                        </span>
                                    </span>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                                {/* Company Scale Selector */}
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500 font-medium hidden sm:inline">
                                        Company:
                                    </span>
                                    <div className="inline-flex rounded-sm overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950">
                                        {demoPresets.map((preset) => {
                                            const active = preset.key === demo.active_preset;
                                            return (
                                                <button
                                                    key={preset.key}
                                                    type="button"
                                                    disabled={Boolean(demoBusy)}
                                                    onClick={() => handleSwitchPreset(preset.key)}
                                                    title={preset.subtitle}
                                                    className={`px-2 py-0.5 text-[11px] font-medium transition cursor-pointer disabled:opacity-60 border-r last:border-r-0 border-zinc-200 dark:border-zinc-700 ${
                                                        active
                                                            ? 'bg-[#026eff] text-white'
                                                            : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                                    }`}
                                                >
                                                    {preset.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Role Switcher */}
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500 font-medium hidden sm:inline">
                                        Role:
                                    </span>
                                    <div className="inline-flex rounded-sm overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950">
                                        {demoRoles.map((r) => {
                                            const active = r.key === user?.role;
                                            return (
                                                <button
                                                    key={r.key}
                                                    type="button"
                                                    disabled={Boolean(demoBusy)}
                                                    onClick={() => handleSwitchRole(r.key)}
                                                    className={`px-2 py-0.5 text-[11px] font-medium transition cursor-pointer disabled:opacity-60 border-r last:border-r-0 border-zinc-200 dark:border-zinc-700 ${
                                                        active
                                                            ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                                                            : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                                    }`}
                                                >
                                                    {r.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Reset Demo Data */}
                                <button
                                    type="button"
                                    disabled={Boolean(demoBusy)}
                                    onClick={handleResetDemo}
                                    title="Restore current company preset back to clean seeded state"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:border-zinc-300 dark:hover:border-zinc-600 text-[11px] font-medium transition cursor-pointer disabled:opacity-60"
                                >
                                    {demoBusy ? (
                                        <RiLoader4Line className="w-3 h-3 animate-spin" />
                                    ) : (
                                        <RiRefreshLine className="w-3 h-3" />
                                    )}
                                    <span>{demoBusy === 'preset' ? 'Seeding...' : demoBusy === 'reset' ? 'Resetting...' : 'Reset Data'}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Flash Alerts */}
                {flash?.success && (
                    <div className={`w-full mx-auto ${maxWidth} px-4 sm:px-6 lg:px-8 pt-4`}>
                        <div className="rounded-sm bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 flex items-center gap-2.5 text-emerald-800 dark:text-emerald-300 text-xs">
                            <span className="w-1.5 h-1.5 rounded-sm bg-emerald-500 shrink-0" />
                            <span>{flash.success}</span>
                        </div>
                    </div>
                )}
                {flash?.error && (
                    <div className={`w-full mx-auto ${maxWidth} px-4 sm:px-6 lg:px-8 pt-4`}>
                        <div className="rounded-sm bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 flex items-center gap-2.5 text-rose-800 dark:text-rose-300 text-xs">
                            <span className="w-1.5 h-1.5 rounded-sm bg-rose-500 shrink-0" />
                            <span>{flash.error}</span>
                        </div>
                    </div>
                )}

                {/* Page Header & Main Content */}
                <main className="flex-1 pb-12">
                    <div className={`mx-auto ${maxWidth} px-4 sm:px-6 lg:px-8`}>
                        {header && (
                            <header className="pt-6 pb-5">
                                {header}
                            </header>
                        )}
                        <div className={header ? '' : 'pt-6'}>
                            {children}
                        </div>
                    </div>
                </main>
            </div>

            {/* Enterprise Global Quick Search Command Palette */}
            <CommandPalette
                isOpen={isSearchOpen}
                onClose={() => setIsSearchOpen(false)}
                onOpenAssistant={openAssistant}
                isAdminOrManager={isAdminOrManager}
                isAdmin={isAdmin}
            />

            {/* Gemini Fleet Assistant Copilot (Lazy-Loaded on First Open) */}
            {hasOpenedAssistant && (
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

            {/* Session Expiry Recovery Modal */}
            {sessionExpiredNotice && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
                    <div className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-sm border border-zinc-300 dark:border-zinc-700 p-6">
                        <div className="flex items-start gap-3.5">
                            <div className="w-10 h-10 rounded-sm border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                                <RiShieldUserLine className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                        Session Timed Out
                                    </h3>
                                    <span className="text-[11px] px-2 py-0.5 rounded-sm border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 font-medium">
                                        Paused
                                    </span>
                                </div>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                                    {sessionExpiredNotice.message}
                                </p>
                                <div className="mt-3 p-2.5 rounded-sm bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
                                    <span className="w-1.5 h-1.5 rounded-sm bg-emerald-500 shrink-0" />
                                    <span>Pending forms and drafts are preserved in browser cache.</span>
                                </div>
                            </div>
                        </div>

                        <div className="mt-5 flex flex-col sm:flex-row gap-2">
                            <a
                                href={sessionExpiredNotice.loginUrl}
                                className="flex-1 py-2 px-3.5 rounded-sm border border-[#026eff] bg-[#026eff] hover:bg-[#0258d1] text-white font-medium text-center text-xs transition flex items-center justify-center gap-1.5"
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
                                    } catch (e) {
                                        window.location.href = sessionExpiredNotice.loginUrl;
                                    }
                                }}
                                className="py-2 px-3.5 rounded-sm border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium text-center text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                                <RiRefreshLine className="w-3.5 h-3.5" />
                                <span>Verify Reconnection</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
