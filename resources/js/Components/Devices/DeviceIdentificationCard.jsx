import { formatDisplayDate } from '@/lib/formatters';
import { RiCheckLine, RiFileCopyLine } from 'react-icons/ri';

function InfoRow({ label, value, mono = false, copyKey = null, copiedField, onCopy }) {
    const display = value === undefined || value === null || value === '' ? '—' : String(value);

    return (
        <div className="py-2 flex items-start justify-between gap-3 text-xs">
            <dt className="text-zinc-500 dark:text-zinc-400 shrink-0">{label}</dt>
            <dd className="text-right min-w-0 flex items-center justify-end gap-1.5">
                <span className={`${mono ? 'font-mono text-[11px]' : ''} font-medium text-zinc-900 dark:text-zinc-100 break-all`}>
                    {display}
                </span>
                {copyKey && display !== '—' && onCopy && (
                    <button
                        type="button"
                        onClick={() => onCopy(display, copyKey)}
                        aria-label={`Copy ${label}`}
                        className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer shrink-0"
                    >
                        {copiedField === copyKey ? (
                            <RiCheckLine className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                            <RiFileCopyLine className="w-3.5 h-3.5" />
                        )}
                    </button>
                )}
            </dd>
        </div>
    );
}

function formatBoolean(value) {
    if (value === true) {
        return 'Yes';
    }
    if (value === false) {
        return 'No';
    }
    return '—';
}

export default function DeviceIdentificationCard({ device, copiedField, onCopy }) {
    const id = device.identification_info || {};
    const status = device.system_status || {};

    if (!device.identification_info && !device.system_status) {
        return null;
    }

    const lastBootDisplay = status.last_boot_at ? formatDisplayDate(status.last_boot_at) : '—';
    const lastSeenDisplay = device.last_seen_at
        ? formatDisplayDate(device.last_seen_at)
        : (status.last_updated_at ? formatDisplayDate(status.last_updated_at) : '—');

    return (
        <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-5">
            <div className="pb-3.5 border-b border-zinc-100 dark:border-zinc-800 mb-3">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Identification, Network &amp; System Timing
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Host identity, network addressing, firmware, virtualization flags, and clock telemetry
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                {/* Left Column: Identification & System */}
                <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-1.5">
                        Identification &amp; System
                    </h3>
                    <dl className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        <InfoRow
                            label="Device Name"
                            value={id.device_name}
                            mono
                            copyKey="device_name"
                            copiedField={copiedField}
                            onCopy={onCopy}
                        />
                        <InfoRow label="Computer Type" value={id.computer_type || device.device_type} />
                        <InfoRow label="Manufacturer" value={id.manufacturer || device.brand} />
                        <InfoRow label="Model" value={device.model} />
                        <InfoRow
                            label="Serial Number"
                            value={device.serial_number}
                            mono
                            copyKey="id_serial"
                            copiedField={copiedField}
                            onCopy={onCopy}
                        />
                        <InfoRow label="BIOS / Firmware" value={id.bios_version} mono />
                        <InfoRow label="Hypervisor" value={formatBoolean(id.hypervisor)} />
                        <InfoRow label="Virtual Machine" value={formatBoolean(id.virtual_machine)} />
                        <InfoRow
                            label="Disk Encryption"
                            value={
                                status.encryption_name
                                    ? `${status.encryption_enabled ? 'Enabled' : 'Disabled'} (${status.encryption_name})`
                                    : formatBoolean(status.encryption_enabled)
                            }
                        />
                    </dl>
                </div>

                {/* Right Column: Network & System Timing */}
                <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-1.5">
                        Network &amp; System Timing
                    </h3>
                    <dl className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        <InfoRow label="DNS Name / FQDN" value={id.dns_name} mono />
                        <InfoRow
                            label="Discovered IP Address"
                            value={id.ip_address}
                            mono
                            copyKey="ip_address"
                            copiedField={copiedField}
                            onCopy={onCopy}
                        />
                        <InfoRow label="Network / Subnet" value={id.network_address} mono />
                        <InfoRow
                            label="MAC Address"
                            value={id.mac_address}
                            mono
                            copyKey="mac_address"
                            copiedField={copiedField}
                            onCopy={onCopy}
                        />
                        <InfoRow label="Domain / Workgroup" value={id.domain_workgroup} mono />
                        <InfoRow
                            label="Discovery Source"
                            value={device.discovery_source ? device.discovery_source.toUpperCase() : '—'}
                        />
                        <InfoRow label="Last Boot Date" value={lastBootDisplay} />
                        <InfoRow label="Last Seen / Check-In" value={lastSeenDisplay} />
                        <InfoRow label="Uptime" value={status.uptime_label} />
                        <InfoRow
                            label="Time Zone"
                            value={
                                status.timezone_caption
                                    ? `${status.timezone_caption}${status.timezone_utc_offset ? ` (${status.timezone_utc_offset})` : ''}`
                                    : status.timezone_utc_offset
                            }
                        />
                    </dl>
                </div>
            </div>
        </div>
    );
}
