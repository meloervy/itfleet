import { router } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { applyWorstCaseProps, BREAK_UI_MODES } from './worstCaseFixtures';

function readModeFromUrl() {
    if (typeof window === 'undefined') {
        return 'demo';
    }
    const param = new URLSearchParams(window.location.search).get('data');
    return BREAK_UI_MODES.some((m) => m.key === param) ? param : 'demo';
}

function writeModeToUrl(mode) {
    if (typeof window === 'undefined') {
        return;
    }
    const url = new URL(window.location.href);
    if (mode === 'demo') {
        url.searchParams.delete('data');
    } else {
        url.searchParams.set('data', mode);
    }
    window.history.replaceState(window.history.state, '', url.toString());
}

/**
 * Dev-only wrapper around Inertia's <App /> that swaps fixtures at the page-props boundary
 * via ?data=demo|worst|empty|one|huge and renders a neutral bottom-center segmented toggle.
 */
export default function BreakUiDevRoot({ App, appProps }) {
    const [mode, setMode] = useState(() => readModeFromUrl());
    const [rtl, setRtl] = useState(false);
    const livePageRef = useRef(appProps.initialPage);
    const [pageVersion, setPageVersion] = useState(0);

    useEffect(() => {
        const removeListener = router.on('navigate', (event) => {
            if (event?.detail?.page) {
                livePageRef.current = event.detail.page;
                setPageVersion((v) => v + 1);
            }
        });
        return () => {
            if (typeof removeListener === 'function') {
                removeListener();
            }
        };
    }, []);

    useEffect(() => {
        document.documentElement.dir = rtl ? 'rtl' : 'ltr';
        return () => {
            document.documentElement.dir = 'ltr';
        };
    }, [rtl]);

    const handleSelectMode = (nextMode) => {
        writeModeToUrl(nextMode);
        setMode(nextMode);
    };

    const effectiveProps = useMemo(() => {
        const basePage = livePageRef.current || appProps.initialPage;
        if (mode === 'demo') {
            return {
                ...appProps,
                initialPage: basePage,
            };
        }

        return {
            ...appProps,
            initialPage: {
                ...basePage,
                props: applyWorstCaseProps(basePage.component, basePage.props, mode),
            },
        };
    }, [appProps, mode, pageVersion]);

    return (
        <>
            <App key={`break-ui-${mode}`} {...effectiveProps} />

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
                    onClick={() => setRtl((prev) => !prev)}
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
