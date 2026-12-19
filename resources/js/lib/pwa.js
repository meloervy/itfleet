/**
 * PWA helpers: register the root-scope service worker and ask it to warm primary pages for offline use.
 * Skipped under the Vite HMR dev server (`npm run dev`); `composer dev` serves built assets, so it is active there.
 */
export function registerServiceWorker() {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
        return;
    }

    if (import.meta.env.DEV) {
        navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((reg) => reg.unregister()));
        return;
    }

    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
    });
}

export function warmOfflinePages() {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || import.meta.env.DEV || !navigator.onLine) {
        return;
    }

    navigator.serviceWorker.ready
        .then((reg) => {
            const worker = reg.active;
            if (worker) {
                const send = () => worker.postMessage({ type: 'WARM_PAGES' });
                if ('requestIdleCallback' in window) {
                    window.requestIdleCallback(send, { timeout: 4000 });
                } else {
                    setTimeout(send, 1500);
                }
            }
        })
        .catch(() => {});
}
