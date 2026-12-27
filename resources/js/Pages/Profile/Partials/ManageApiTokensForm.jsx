import InputError from '@/Components/InputError';
import { router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiCheckLine,
    RiDeleteBinLine,
    RiExternalLinkLine,
    RiFileCopyLine,
    RiKey2Line,
} from 'react-icons/ri';

const ABILITY_OPTIONS = [
    { value: 'assets:read', label: 'assets:read' },
    { value: 'assets:write', label: 'assets:write' },
    { value: 'discovery:write', label: 'discovery:write' },
    { value: 'stockrooms:read', label: 'stockrooms:read' },
    { value: 'audit:read', label: 'audit:read' },
    { value: '*', label: '* (Full Access)' },
];

function formatDate(value) {
    if (!value) {
        return 'Never';
    }
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
        return '—';
    }
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function ManageApiTokensForm({ apiTokens = [], newToken = null }) {
    const [copied, setCopied] = useState(false);

    const form = useForm({
        name: '',
        abilities: ['*'],
    });

    const toggleAbility = (ability) => {
        const current = form.data.abilities || [];
        if (current.includes(ability)) {
            form.setData(
                'abilities',
                current.filter((item) => item !== ability)
            );
        } else {
            form.setData('abilities', [...current, ability]);
        }
    };

    const submit = (e) => {
        e.preventDefault();
        form.post(route('profile.api-tokens.store'), {
            preserveScroll: true,
            onSuccess: () => form.setData('name', ''),
        });
    };

    const copyToken = async () => {
        if (!newToken || !navigator?.clipboard) {
            return;
        }
        await navigator.clipboard.writeText(newToken);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-100 dark:border-zinc-800">
                <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                        <RiKey2Line className="w-4 h-4 text-[#0b71ac] dark:text-sky-400" />
                        <span>Sanctum Personal Access Tokens</span>
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        Issue bearer tokens for discovery agents, mobile barcode scanners, and REST API v1 clients.
                    </p>
                </div>
                <a
                    href="/api/v1/openapi.json"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition shrink-0"
                >
                    <span>OpenAPI 3.1 Spec</span>
                    <RiExternalLinkLine className="w-3.5 h-3.5" />
                </a>
            </div>

            {newToken && (
                <div className="p-3.5 rounded-sm border border-emerald-500/40 bg-emerald-500/10 space-y-2">
                    <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                        New API Token Generated — Copy it now (it will not be displayed again):
                    </div>
                    <div className="flex items-center gap-2">
                        <code className="flex-1 px-2.5 py-1.5 rounded-sm bg-white dark:bg-zinc-950 border border-emerald-500/30 font-mono text-xs text-zinc-900 dark:text-zinc-100 break-all">
                            {newToken}
                        </code>
                        <button
                            type="button"
                            onClick={copyToken}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition cursor-pointer shrink-0"
                        >
                            {copied ? <RiCheckLine className="w-3.5 h-3.5 shrink-0" /> : <RiFileCopyLine className="w-3.5 h-3.5 shrink-0" />}
                            <span className="btn-label-stack">
                                <span data-hidden={copied ? 'true' : undefined}>Copy</span>
                                <span data-hidden={copied ? undefined : 'true'} aria-hidden={!copied}>
                                    Copied
                                </span>
                            </span>
                        </button>
                    </div>
                </div>
            )}

            <form onSubmit={submit} className="space-y-4">
                <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Token Name
                    </label>
                    <input
                        type="text"
                        value={form.data.name}
                        onChange={(e) => form.setData('name', e.target.value)}
                        placeholder="e.g., Intune Sync Connector or Zebra Scanner #2"
                        className="w-full px-3 py-2 text-xs rounded-sm border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                        required
                    />
                    <InputError message={form.errors.name} reserveSpace className="mt-1" />
                </div>

                <div>
                    <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Token Scopes (Abilities)
                    </span>
                    <div className="flex flex-wrap gap-2">
                        {ABILITY_OPTIONS.map((opt) => {
                            const selected = (form.data.abilities || []).includes(opt.value);
                            return (
                                <label
                                    key={opt.value}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border text-[11px] font-mono cursor-pointer transition ${
                                        selected
                                            ? 'bg-[#0e87cc]/10 border-[#0e87cc]/40 text-[#0b71ac] dark:text-sky-300'
                                            : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selected}
                                        onChange={() => toggleAbility(opt.value)}
                                        className="rounded-sm border-zinc-300 dark:border-zinc-700 text-[#0b71ac]"
                                    />
                                    <span>{opt.label}</span>
                                </label>
                            );
                        })}
                    </div>
                </div>

                <div>
                    <button
                        type="submit"
                        disabled={form.processing}
                        className="px-4 py-2 rounded-sm bg-[#0b71ac] hover:bg-[#095d8e] text-white text-xs font-medium transition cursor-pointer disabled:opacity-50"
                    >
                        <span className="btn-label-stack">
                            <span data-hidden={form.processing ? 'true' : undefined}>Generate API Token</span>
                            <span data-hidden={form.processing ? undefined : 'true'} aria-hidden={!form.processing}>
                                Generating...
                            </span>
                        </span>
                    </button>
                </div>
            </form>

            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2.5">
                    Active Tokens ({apiTokens.length})
                </h4>
                {apiTokens.length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        No personal access tokens issued for this account.
                    </p>
                ) : (
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-sm">
                        {apiTokens.map((token) => (
                            <div
                                key={token.id}
                                className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                                <div className="min-w-0">
                                    <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                        {token.name}
                                    </div>
                                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-2">
                                        <span>Scopes: {(token.abilities || ['*']).join(', ')}</span>
                                        <span>&middot;</span>
                                        <span>Last used: {formatDate(token.last_used_at)}</span>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (window.confirm(`Revoke token "${token.name}"?`)) {
                                            router.delete(route('profile.api-tokens.destroy', token.id), {
                                                preserveScroll: true,
                                            });
                                        }
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-medium transition cursor-pointer self-start sm:self-auto"
                                >
                                    <RiDeleteBinLine className="w-3.5 h-3.5" />
                                    <span>Revoke</span>
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
