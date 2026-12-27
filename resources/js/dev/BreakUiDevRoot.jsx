import { router } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { applyWorstCaseProps, BREAK_UI_MODES } from './worstCaseFixtures';

function readModeFromSearch(search) {
    const param = new URLSearchParams(search || '').get('data');
    return BREAK_UI_MODES.some((m) => m.key === param) ? param : 'demo';
}

function readModeFromUrl() {
    if (typeof window === 'undefined') {
        return 'demo';
    }
    return readModeFromSearch(window.location.search);
}

function readRtlFromUrl() {
    if (typeof window === 'undefined') {
        return false;
    }
    return new URLSearchParams(window.location.search).get('dir') === 'rtl';
}

function buildRelativeUrl(rawUrl, mode, rtl) {
    const url = new URL(rawUrl, window.location.origin);
    if (!mode || mode === 'demo') {
        url.searchParams.delete('data');
    } else {
        url.searchParams.set('data', mode);
    }
    if (rtl) {
        url.searchParams.set('dir', 'rtl');
    } else {
        url.searchParams.delete('dir');
    }
    return `${url.pathname}${url.search}${url.hash}`;
}

function getPathname(rawUrl) {
    return new URL(rawUrl, window.location.origin).pathname;
}

/**
 * Dev-only wrapper around Inertia's <App /> that swaps fixtures at the Inertia page-props
 * boundary via router.replace() (without ever remounting <App />), preserves ?data= and ?dir=
 * across SPA navigations and reloads, and renders a neutral bottom-center segmented toggle.
 */
export default function BreakUiDevRoot({ App, appProps }) {
    const [mode, setMode] = useState(() => readModeFromUrl());
    const [rtl, setRtl] = useState(() => readRtlFromUrl());

    const modeRef = useRef(mode);
    const rtlRef = useRef(rtl);
    const syntheticSwapsRef = useRef(0);
    const realPagesByPathRef = useRef(null);

    if (realPagesByPathRef.current === null) {
        const map = new Map();
        const initialPath = getPathname(appProps.initialPage.url || window.location.href);
        map.set(initialPath, appProps.initialPage);
        realPagesByPathRef.current = map;
    }

    const initialAppProps = useMemo(() => {
        const initialMode = readModeFromUrl();
        if (initialMode === 'demo') {
            return appProps;
        }
        return {
            ...appProps,
            initialPage: {
                ...appProps.initialPage,
                props: applyWorstCaseProps(
                    appProps.initialPage.component,
                    appProps.initialPage.props,
                    initialMode,
                ),
            },
        };
    }, [appProps]);

    const applyModeToRouter = (targetMode, targetRtl, basePage) => {
        const nextUrl = buildRelativeUrl(basePage.url || window.location.href, targetMode, targetRtl);
        const nextProps =
            targetMode === 'demo'
                ? basePage.props
                : applyWorstCaseProps(basePage.component, basePage.props, targetMode);

        syntheticSwapsRef.current += 1;
        router.replace({
            url: nextUrl,
            props: nextProps,
            preserveScroll: true,
            preserveState: false,
            onFinish: () => {
                syntheticSwapsRef.current = Math.max(0, syntheticSwapsRef.current - 1);
            },
        });
    };

    useEffect(() => {
        modeRef.current = mode;
    }, [mode]);

    useEffect(() => {
        rtlRef.current = rtl;
        document.documentElement.dir = rtl ? 'rtl' : 'ltr';
        return () => {
            document.documentElement.dir = 'ltr';
        };
    }, [rtl]);

    useEffect(() => {
        const removeListener = router.on('navigate', (event) => {
            const navPage = event?.detail?.page;
            if (!navPage) {
                return;
            }

            const pathname = getPathname(navPage.url || window.location.href);
            const pageSyntheticMode = navPage.props?.__breakUiMode || null;

            if (!pageSyntheticMode) {
                realPagesByPathRef.current.set(pathname, navPage);
            }

            if (syntheticSwapsRef.current > 0) {
                return;
            }

            const activeMode = modeRef.current;
            const activeRtl = rtlRef.current;

            if (activeMode !== 'demo' && pageSyntheticMode !== activeMode) {
                const basePage = realPagesByPathRef.current.get(pathname);
                if (basePage) {
                    applyModeToRouter(activeMode, activeRtl, basePage);
                    return;
                }
            }

            if (activeRtl) {
                const nextUrl = buildRelativeUrl(window.location.href, activeMode, true);
                if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
                    window.history.replaceState(window.history.state, '', nextUrl);
                }
            }
        });

        return () => {
            if (typeof removeListener === 'function') {
                removeListener();
            }
        };
    }, []);

    const handleSelectMode = (nextMode) => {
        modeRef.current = nextMode;
        setMode(nextMode);

        const pathname = window.location.pathname;
        const basePage = realPagesByPathRef.current.get(pathname);

        if (basePage) {
            applyModeToRouter(nextMode, rtlRef.current, basePage);
            return;
        }

        const nextUrl = buildRelativeUrl(window.location.href, nextMode, rtlRef.current);
        window.history.replaceState(window.history.state, '', nextUrl);
        router.reload({ preserveScroll: true });
    };

    const handleToggleRtl = () => {
        const nextRtl = !rtlRef.current;
        rtlRef.current = nextRtl;
        setRtl(nextRtl);

        const nextUrl = buildRelativeUrl(window.location.href, modeRef.current, nextRtl);
        window.history.replaceState(window.history.state, '', nextUrl);
    };

    return (
        <>
            <App {...initialAppProps} />

            <div
                role="region"
                aria-label="Dev UI stress-test data switcher"
                style={{
                    position: 'fixed',
                    bottom: '12px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 2147483000,
                    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                    fontSize: '11px',
                    lineHeight: '1',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2px',
                    padding: '3px',
                    borderRadius: '9999px',
                    background: 'rgba(24, 24, 27, 0.88)',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.28)',
                    maxWidth: 'calc(100vw - 16px)',
                    overflowX: 'auto',
                }}
            >
                {BREAK_UI_MODES.map((item) => {
                    const active = mode === item.key;
                    return (
                        <button
                            key={item.key}
                            type="button"
                            onClick={() => handleSelectMode(item.key)}
                            style={{
                                border: 0,
                                borderRadius: '9999px',
                                padding: '5px 10px',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                                fontWeight: active ? 600 : 500,
                                background: active ? '#ffffff' : 'transparent',
                                color: active ? '#18181b' : '#d4d4d8',
                            }}
                        >
                            {item.label}
                        </button>
                    );
                })}
                <button
                    type="button"
                    onClick={handleToggleRtl}
                    title="Toggle RTL direction for layout testing"
                    style={{
                        border: 0,
                        borderLeft: '1px solid rgba(255, 255, 255, 0.18)',
                        marginLeft: '2px',
                        padding: '5px 8px',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        fontWeight: rtl ? 600 : 500,
                        background: rtl ? '#ffffff' : 'transparent',
                        color: rtl ? '#18181b' : '#a1a1aa',
                        borderRadius: '0 9999px 9999px 0',
                    }}
                >
                    {rtl ? 'RTL' : 'LTR'}
                </button>
            </div>
        </>
    );
}
