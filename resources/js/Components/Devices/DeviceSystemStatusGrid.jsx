import { formatDisplayDate } from '@/lib/formatters';
import {
    RiAlertLine,
    RiCheckboxCircleLine,
    RiCloseCircleLine,
    RiErrorWarningLine,
    RiPulseLine,
    RiShieldCheckLine,
    RiShieldCrossLine,
    RiTimeLine,
    RiVirusLine,
} from 'react-icons/ri';

export default function DeviceSystemStatusGrid({ device }) {
    const status = device.system_status;
    if (!status) {
        return null;
    }

    const isOnline = status.connectivity === 'online';
    const avEnabled = Boolean(status.antivirus_enabled);
    const fwEnabled = Boolean(status.firewall_enabled);
    const health = status.health_status || 'healthy';
    const healthAlerts = Array.isArray(status.health_alerts) ? status.health_alerts : [];

    const healthConfig = {
        healthy: {
            title: 'Health is Optimal',
            border: 'border-emerald-500/30',
            accentBar: 'bg-emerald-500',
            titleColor: 'text-emerald-700 dark:text-emerald-400',
            iconColor: 'text-emerald-600 dark:text-emerald-400',
            iconBg: 'bg-emerald-500/10',
            Icon: RiCheckboxCircleLine,
        },
        warning: {
            title: 'Health is Warning',
            border: 'border-amber-500/35',
            accentBar: 'bg-amber-500',
            titleColor: 'text-amber-700 dark:text-amber-400',
            iconColor: 'text-amber-600 dark:text-amber-400',
            iconBg: 'bg-amber-500/10',
            Icon: RiAlertLine,
        },
        critical: {
            title: 'Health is Critical',
            border: 'border-rose-500/35',
            accentBar: 'bg-rose-500',
            titleColor: 'text-rose-700 dark:text-rose-400',
            iconColor: 'text-rose-600 dark:text-rose-400',
            iconBg: 'bg-rose-500/10',
            Icon: RiErrorWarningLine,
        },
    }[health] || {
        title: 'Health Unknown',
        border: 'border-zinc-200 dark:border-zinc-800',
        accentBar: 'bg-zinc-400',
        titleColor: 'text-zinc-700 dark:text-zinc-300',
        iconColor: 'text-zinc-500',
        iconBg: 'bg-zinc-100 dark:bg-zinc-800',
        Icon: RiPulseLine,
    };

    const HealthIcon = healthConfig.Icon;
    const reportDetail = status.last_report_label || (
        device.last_seen_at ? `Seen ${formatDisplayDate(device.last_seen_at)}` : null
    );

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {/* Connectivity */}
                <div className="relative overflow-hidden bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-4 flex items-start justify-between gap-3">
                    <span
                        className={`absolute left-0 top-0 bottom-0 w-1 ${
                            isOnline ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                    />
                    <div className="min-w-0 pl-1">
                        <p className={`text-xs font-semibold ${
                            isOnline ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                        }`}>
                            Connectivity is {isOnline ? 'Online' : 'Offline'}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                            {status.agent_version || 'Endpoint Agent'}
                        </p>
                        {reportDetail && (
                            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5 truncate">
                                {reportDetail}
                            </p>
                        )}
                    </div>
                    <div className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center ${
                        isOnline ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    }`}>
                        {isOnline ? <RiTimeLine className="w-4 h-4" /> : <RiCloseCircleLine className="w-4 h-4" />}
                    </div>
                </div>

                {/* Antivirus */}
                <div className="relative overflow-hidden bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-4 flex items-start justify-between gap-3">
                    <span
                        className={`absolute left-0 top-0 bottom-0 w-1 ${
                            avEnabled ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                    />
                    <div className="min-w-0 pl-1">
                        <p className={`text-xs font-semibold ${
                            avEnabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                        }`}>
                            Antivirus is {avEnabled ? 'Enabled' : 'Disabled'}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                            {status.antivirus_name || (avEnabled ? 'Protection active' : 'No active agent')}
                        </p>
                        {status.encryption_name && (
                            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5 truncate">
                                {status.encryption_enabled ? 'Encrypted' : 'Unencrypted'}
                            </p>
                        )}
                    </div>
                    <div className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center ${
                        avEnabled ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    }`}>
                        <RiVirusLine className="w-4 h-4" />
                    </div>
                </div>

                {/* Firewall */}
                <div className="relative overflow-hidden bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-4 flex items-start justify-between gap-3">
                    <span
                        className={`absolute left-0 top-0 bottom-0 w-1 ${
                            fwEnabled ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                    />
                    <div className="min-w-0 pl-1">
                        <p className={`text-xs font-semibold ${
                            fwEnabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                        }`}>
                            Firewall is {fwEnabled ? 'Enabled' : 'Disabled'}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                            {status.firewall_name || (fwEnabled ? 'Firewall detected' : 'Firewall inactive')}
                        </p>
                        <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5 truncate">
                            {fwEnabled ? 'Inbound policy enforced' : 'Policy not active'}
                        </p>
                    </div>
                    <div className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center ${
                        fwEnabled ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    }`}>
                        {fwEnabled ? <RiShieldCheckLine className="w-4 h-4" /> : <RiShieldCrossLine className="w-4 h-4" />}
                    </div>
                </div>

                {/* System Health */}
                <div className={`relative overflow-hidden bg-white dark:bg-zinc-900 rounded-md border ${healthConfig.border} p-4 flex items-start justify-between gap-3`}>
                    <span className={`absolute left-0 top-0 bottom-0 w-1 ${healthConfig.accentBar}`} />
                    <div className="min-w-0 pl-1">
                        <p className={`text-xs font-semibold ${healthConfig.titleColor}`}>
                            {healthConfig.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                            {status.health_summary || 'Compliance status tracked'}
                        </p>
                        {status.policy_rule && (
                            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5 truncate">
                                Policy: <span className="font-medium text-zinc-600 dark:text-zinc-300">{status.policy_rule}</span>
                            </p>
                        )}
                    </div>
                    <div className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center ${healthConfig.iconBg} ${healthConfig.iconColor}`}>
                        <HealthIcon className="w-4 h-4" />
                    </div>
                </div>
            </div>

            {healthAlerts.length > 0 && (
                <div className={`rounded-md border px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs ${
                    health === 'critical'
                        ? 'bg-rose-500/5 border-rose-500/25 text-rose-800 dark:text-rose-300'
                        : 'bg-amber-500/5 border-amber-500/25 text-amber-800 dark:text-amber-300'
                }`}>
                    <span className="inline-flex items-center gap-1.5 font-semibold shrink-0">
                        <RiAlertLine className="w-3.5 h-3.5 shrink-0" />
                        <span>Active Conditions:</span>
                    </span>
                    {healthAlerts.map((alertText, idx) => (
                        <span key={idx} className="inline-flex items-center gap-1.5">
                            {idx > 0 && <span className="opacity-40">&middot;</span>}
                            <span>{alertText}</span>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
