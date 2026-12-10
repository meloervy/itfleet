import ITFleetLogo from '@/Components/ITFleetLogo';
import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { RiMoonLine, RiSunLine } from 'react-icons/ri';

export default function GuestLayout({ children, maxWidth = 'max-w-md', padded = true }) {
    const [isDark, setIsDark] = useState(false);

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
        <div className="min-h-screen flex flex-col justify-between bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans p-4 sm:p-6">
            <header className="flex items-center justify-between w-full max-w-5xl mx-auto shrink-0">
                <Link href="/" className="inline-flex items-center">
                    <ITFleetLogo variant="full" size={24} showBadge={false} textClassName="dark:text-white" />
                </Link>
                <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label="Toggle theme"
                    className="p-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                >
                    {isDark ? <RiSunLine className="w-4 h-4" /> : <RiMoonLine className="w-4 h-4" />}
                </button>
            </header>

            <main className="flex flex-col items-center justify-center my-auto py-8">
                <div
                    className={`w-full ${maxWidth} bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md overflow-hidden ${
                        padded ? 'p-6 sm:p-8' : ''
                    }`}
                >
                    {children}
                </div>
            </main>

            <footer className="text-center text-xs text-zinc-400 dark:text-zinc-500 pt-2 shrink-0">
                &copy; {new Date().getFullYear()} ITFleet &middot; Enterprise IT Asset Management
            </footer>
        </div>
    );
}
