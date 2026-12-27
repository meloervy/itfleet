import '../css/app.css';
import './bootstrap';

import { createInertiaApp } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';
import { registerServiceWorker } from './lib/pwa';

registerServiceWorker();

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

createInertiaApp({
    title: (title) => `${title} - ${appName}`,
    resolve: (name) =>
        resolvePageComponent(
            `./Pages/${name}.jsx`,
            import.meta.glob('./Pages/**/*.jsx'),
        ),
    setup({ el, App, props }) {
        const root = createRoot(el);

        if (import.meta.env.DEV) {
            import('./dev/BreakUiDevRoot').then(({ default: BreakUiDevRoot }) => {
                root.render(<BreakUiDevRoot App={App} appProps={props} />);
            });
            return;
        }

        root.render(<App {...props} />);
    },
    progress: {
        color: '#0e87cc',
    },
});
