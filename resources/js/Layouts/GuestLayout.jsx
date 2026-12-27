import ITFleetLogo from '@/Components/ITFleetLogo';
import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { RiMoonLine, RiSunLine } from 'react-icons/ri';

export default function GuestLayout({
    children,
    maxWidth = 'max-w-md',
    padded = true,
    showHeader = true,
    showThemeToggle = true,
    backgroundImage = null,
}) {
    const [isDark, setIsDark] = useState(
        () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
    );

    useEffect(() => {
        const storedTheme = localStorage.getItem('theme');
        const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        if (
            storedTheme === 'dark' ||
            (!storedTheme && systemPrefersDark) ||
            document.documentElement.classList.contains('dark')
        ) {
            document.documentElement.classList.add('dark');
            setIsDark(true);
        }
    }, []);

    const toggleTheme = () => {
        if (document.documentElement.classList.contains('dark')) {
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
        <div className="relative min-h-svh flex flex-col justify-center bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans px-4 py-4 sm:px-6 gap-3 overflow-x-clip">
            {backgroundImage && (
                <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none" aria-hidden="true">
                    <img
                        src={backgroundImage}
                        alt=""
                        className="w-full h-full object-cover object-center scale-105 blur-[4px]"
                    />
                    <div className="absolute inset-0 bg-white/75 dark:bg-zinc-950/80" />
                </div>
            )}

            {showHeader && (
                <header className="relative z-10 flex items-center justify-between w-full max-w-5xl mx-auto shrink-0">
                    <Link href="/" className="inline-flex items-center">
                        <ITFleetLogo variant="full" size={24} showBadge={false} textClassName="dark:text-white" />
                    </Link>
                    {showThemeToggle && (
                        <button
                            type="button"
                            onClick={toggleTheme}
                            aria-label="Toggle theme"
                            className="p-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                        >
                            {isDark ? <RiSunLine className="w-4 h-4" /> : <RiMoonLine className="w-4 h-4" />}
                        </button>
                    )}
                </header>
            )}

            <main className="relative z-10 flex flex-col items-center justify-center w-full">
                <div
                    className={`w-full ${maxWidth} bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-md shadow-sm overflow-hidden ${
                        padded ? 'p-6 sm:p-8' : ''
                    }`}
                >
                    {children}
                </div>
            </main>

            <footer
                className={`relative z-10 text-center text-xs shrink-0 ${
                    backgroundImage
                        ? 'text-zinc-600 dark:text-zinc-400'
                        : 'text-zinc-400 dark:text-zinc-500'
                }`}
            >
                &copy; {new Date().getFullYear()} ITFleet &middot; Enterprise IT Asset Management
            </footer>
        </div>
    );
}
