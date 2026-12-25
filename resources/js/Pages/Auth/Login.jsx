import Checkbox from '@/Components/Checkbox';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import TextInput from '@/Components/TextInput';
import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiArrowRightLine,
    RiCheckLine,
    RiEyeLine,
    RiEyeOffLine,
    RiLoader4Line,
    RiRefreshLine,
} from 'react-icons/ri';

const DEMO_ROLES = [
    { key: 'admin', label: 'IT Administrator', scope: 'Full system, RBAC & webhooks', email: 'admin@itfleet.local' },
    { key: 'manager', label: 'Asset Manager', scope: 'Inventory, licenses, procurement & contracts', email: 'manager@itfleet.local' },
    { key: 'technician', label: 'Hardware Technician', scope: 'Maintenance logs & physical stockroom audits', email: 'tech@itfleet.local' },
    { key: 'viewer', label: 'IT Auditor', scope: 'Read-only compliance & audit trails', email: 'auditor@itfleet.local' },
    { key: 'employee', label: 'Employee Portal', scope: 'Assigned assets, attestation & lost reporting', email: 'employee@itfleet.local' },
];

export default function Login({ status, canResetPassword, canRegister = false, showDemoLogin = false, demo = {} }) {
    const [showPassword, setShowPassword] = useState(false);
    const [selectedPreset, setSelectedPreset] = useState(
        demo?.active_preset || demo?.presets?.[0]?.key || 'small'
    );
    const [demoBusy, setDemoBusy] = useState(null);

    const { data, setData, post, processing, errors, reset } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const presets = demo?.presets || [];
    const hasSandbox = Boolean(showDemoLogin);
    const isDemoModeEnabled = Boolean(demo?.enabled);

    const submit = (e) => {
        e?.preventDefault();
        post(route('login'), {
            onFinish: () => reset('password'),
        });
    };

    const launchDemo = (roleObj) => {
        if (demoBusy || processing) {
            return;
        }
        setDemoBusy(roleObj.key);

        if (isDemoModeEnabled) {
            router.post(
                route('demo.launch'),
                { role: roleObj.key, preset: selectedPreset },
                { onFinish: () => setDemoBusy(null) }
            );
        } else {
            router.post(
                route('login'),
                { email: roleObj.email, password: 'password', remember: true },
                { onFinish: () => setDemoBusy(null) }
            );
        }
    };

    const resetSandbox = () => {
        if (demoBusy || !isDemoModeEnabled) {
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

    return (
        <GuestLayout maxWidth={hasSandbox ? 'max-w-4xl' : 'max-w-md'} padded={!hasSandbox}>
            <Head title="Sign In — ITFleet" />

            <div className={hasSandbox ? 'grid grid-cols-1 lg:grid-cols-12' : ''}>
                {/* Standard Sign-In Form */}
                <div className={hasSandbox ? 'lg:col-span-6 p-6 sm:p-8' : ''}>
                    <div className="mb-6">
                        <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                            Sign in to ITFleet
                        </h1>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                            Access your organization&apos;s IT asset workspace
                        </p>
                    </div>

                    {status && (
                        <div className="mb-4 text-xs font-medium text-emerald-700 dark:text-emerald-400 rounded-md bg-emerald-500/10 px-3 py-2 border border-emerald-500/20 flex items-center gap-2">
                            <RiCheckLine className="w-4 h-4 shrink-0" />
                            <span>{status}</span>
                        </div>
                    )}

                    <form onSubmit={submit} className="space-y-4">
                        <div>
                            <InputLabel htmlFor="email" value="Work Email" />
                            <TextInput
                                id="email"
                                type="email"
                                name="email"
                                value={data.email}
                                className="mt-1.5 block w-full text-sm"
                                autoComplete="username"
                                placeholder="name@company.com"
                                isFocused={true}
                                onChange={(e) => setData('email', e.target.value)}
                            />
                            <InputError message={errors.email} className="mt-1" />
                        </div>

                        <div>
                            <div className="flex items-center justify-between">
                                <InputLabel htmlFor="password" value="Password" />
                                {canResetPassword && (
                                    <Link
                                        href={route('password.request')}
                                        className="text-xs font-medium text-[#026eff] dark:text-sky-400 hover:underline"
                                    >
                                        Forgot password?
                                    </Link>
                                )}
                            </div>

                            <div className="relative mt-1.5">
                                <TextInput
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    name="password"
                                    value={data.password}
                                    className="block w-full pr-9 text-sm"
                                    autoComplete="current-password"
                                    placeholder="••••••••"
                                    onChange={(e) => setData('password', e.target.value)}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer"
                                >
                                    {showPassword ? <RiEyeOffLine className="w-4 h-4" /> : <RiEyeLine className="w-4 h-4" />}
                                </button>
                            </div>

                            <InputError message={errors.password} className="mt-1" />
                        </div>

                        <label className="flex items-center cursor-pointer">
                            <Checkbox
                                name="remember"
                                checked={data.remember}
                                onChange={(e) => setData('remember', e.target.checked)}
                            />
                            <span className="ms-2 text-xs text-zinc-600 dark:text-zinc-400">
                                Keep me signed in
                            </span>
                        </label>

                        <button
                            type="submit"
                            disabled={processing || Boolean(demoBusy)}
                            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-[#026eff] hover:bg-[#0258d1] text-sm font-medium text-white transition cursor-pointer disabled:opacity-60"
                        >
                            {processing ? (
                                <>
                                    <RiLoader4Line className="animate-spin h-4 w-4" />
                                    <span>Signing in...</span>
                                </>
                            ) : (
                                <>
                                    <span>Sign In</span>
                                    <RiArrowRightLine className="w-4 h-4" />
                                </>
                            )}
                        </button>

                        {canRegister && (
                            <div className="pt-3 text-center border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                                Need an account?{' '}
                                <Link
                                    href={route('register')}
                                    className="font-medium text-[#026eff] dark:text-sky-400 hover:underline"
                                >
                                    Create account
                                </Link>
                            </div>
                        )}
                    </form>
                </div>

                {/* Evaluation Demo Sandbox Launcher (Login Page Only) */}
                {hasSandbox && (
                    <div className="lg:col-span-6 bg-zinc-50/70 dark:bg-zinc-950/60 border-t lg:border-t-0 lg:border-l border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 flex flex-col justify-between gap-5">
                        <div className="space-y-5">
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                        Evaluation Sandbox
                                    </h2>
                                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                                        Free Demo Mode
                                    </span>
                                </div>
                                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                                    Choose an organization dataset and sign in directly as any role to evaluate workflows.
                                </p>
                            </div>

                            {isDemoModeEnabled && presets.length > 0 && (
                                <div className="space-y-2">
                                    <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                                        1. Simulated Organization
                                    </span>
                                    <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-md bg-white dark:bg-zinc-900 overflow-hidden">
                                        {presets.map((preset) => {
                                            const active = selectedPreset === preset.key;
                                            return (
                                                <button
                                                    key={preset.key}
                                                    type="button"
                                                    disabled={Boolean(demoBusy)}
                                                    onClick={() => setSelectedPreset(preset.key)}
                                                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                                                        active
                                                            ? 'bg-[#026eff]/[0.06] dark:bg-[#026eff]/15'
                                                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                                                    }`}
                                                >
                                                    <div className="min-w-0">
                                                        <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                                                            <span>{preset.company_name}</span>
                                                            <span className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                                                                ({preset.label})
                                                            </span>
                                                        </div>
                                                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                                            {preset.subtitle}
                                                        </div>
                                                    </div>
                                                    <span
                                                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                                            active
                                                                ? 'border-[#026eff] bg-[#026eff] text-white'
                                                                : 'border-zinc-300 dark:border-zinc-700'
                                                        }`}
                                                    >
                                                        {active && <RiCheckLine className="w-3 h-3" />}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            <div className="space-y-2">
                                <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                                    {isDemoModeEnabled && presets.length > 0 ? '2. Launch as Role' : 'Quick Demo Accounts'}
                                </span>
                                <div className="space-y-1.5">
                                    {DEMO_ROLES.map((roleObj) => (
                                        <button
                                            key={roleObj.key}
                                            type="button"
                                            disabled={Boolean(demoBusy) || processing}
                                            onClick={() => launchDemo(roleObj)}
                                            className="w-full px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-[#026eff] dark:hover:border-sky-500 text-left flex items-center justify-between gap-3 transition cursor-pointer disabled:opacity-60 group"
                                        >
                                            <div className="min-w-0">
                                                <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-[#026eff] dark:group-hover:text-sky-400">
                                                    {roleObj.label}
                                                </div>
                                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                                    {roleObj.scope}
                                                </div>
                                            </div>
                                            {demoBusy === roleObj.key ? (
                                                <RiLoader4Line className="w-4 h-4 animate-spin text-[#026eff] shrink-0" />
                                            ) : (
                                                <RiArrowRightLine className="w-4 h-4 text-zinc-400 group-hover:text-[#026eff] group-hover:translate-x-0.5 transition shrink-0" />
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {isDemoModeEnabled && (
                            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs">
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                    Default password: <code className="font-mono">password</code>
                                </span>
                                <button
                                    type="button"
                                    disabled={Boolean(demoBusy)}
                                    onClick={resetSandbox}
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer disabled:opacity-60"
                                >
                                    <RiRefreshLine className={`w-3.5 h-3.5 ${demoBusy === 'reset' ? 'animate-spin' : ''}`} />
                                    <span>{demoBusy === 'reset' ? 'Resetting...' : 'Reset Sandbox Data'}</span>
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </GuestLayout>
    );
}
