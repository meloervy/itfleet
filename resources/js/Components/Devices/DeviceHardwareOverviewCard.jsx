import BrandLogo from '@/Components/Devices/BrandLogo';
import { resolveOsLogo, resolveVendorLogo } from '@/lib/brandLogos';
import {
    RiInformationLine,
    RiPulseLine,
    RiTv2Line,
} from 'react-icons/ri';

export default function DeviceHardwareOverviewCard({
    device,
    isCompute,
    isAppleHardware,
    activeCondition,
}) {
    const sw = device.software_info || {};
    const id = device.identification_info || {};

    const osLogo = resolveOsLogo(sw.os_name || device.specifications?.os);
    const cpuLogo = resolveVendorLogo(device.cpu);
    const manufacturerName = id.manufacturer || device.brand;
    const manufacturerLogo = resolveVendorLogo(manufacturerName || device.brand);
    const motherboardLogo = resolveVendorLogo(id.motherboard_vendor || device.brand);
    const memoryVendorText = id.memory_vendor || (isAppleHardware ? 'Apple' : '');
    const memoryLogo = resolveVendorLogo(memoryVendorText || device.brand);
    const gpuStorageLogo = resolveVendorLogo(
        device.gpu || id.storage_vendor || (isAppleHardware ? 'Apple' : device.brand)
    );

    const osHeadline = sw.os_name
        ? [sw.os_name, sw.os_edition ? sw.os_edition.replace(/\s*\(.*?\)\s*/g, '').trim() : null]
            .filter(Boolean)
            .join(' ')
        : null;

    return (
        <div className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 p-5">
            <div className="flex items-center justify-between pb-3.5 border-b border-zinc-100 dark:border-zinc-800 mb-4">
                <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        Hardware Overview &amp; Health
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Operating system, OEM components, core architecture, and physical rating
                    </p>
                </div>
            </div>

            {isCompute ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-5">
                    {/* Operating System */}
                    <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 p-3.5 flex flex-col justify-between gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                Operating System
                            </span>
                            {sw.os_architecture && (
                                <span className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 truncate">
                                    {sw.os_architecture}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-3 min-w-0">
                            <BrandLogo
                                src={osLogo.src}
                                alt={osHeadline || 'Operating System'}
                                fallbackLabel={osLogo.label}
                                size="md"
                            />
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {osHeadline || 'Not Reported'}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5 font-mono">
                                    {sw.os_version || 'Agent telemetry pending'}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Processor (CPU) */}
                    <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 p-3.5 flex flex-col justify-between gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                Processor (CPU)
                            </span>
                            <span className="text-[10px] font-medium text-[#026eff] dark:text-sky-400 capitalize">
                                {device.cpu_tier || 'standard'} tier
                            </span>
                        </div>
                        <div className="flex items-center gap-3 min-w-0">
                            <BrandLogo
                                src={cpuLogo.src}
                                alt={device.cpu || 'CPU'}
                                fallbackLabel={cpuLogo.label}
                                size="md"
                            />
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {device.cpu || 'Unspecified CPU'}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                    {cpuLogo.label} Silicon
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Manufacturer */}
                    <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 p-3.5 flex flex-col justify-between gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                Manufacturer
                            </span>
                            <span className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500 capitalize">
                                {id.computer_type || device.device_type}
                            </span>
                        </div>
                        <div className="flex items-center gap-3 min-w-0">
                            <BrandLogo
                                src={manufacturerLogo.src}
                                alt={manufacturerName}
                                fallbackLabel={device.brand}
                                size="md"
                            />
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {manufacturerName}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                    {device.model}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Motherboard */}
                    <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 p-3.5 flex flex-col justify-between gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                Motherboard
                            </span>
                            {id.bios_version && (
                                <span className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 truncate max-w-[140px]">
                                    {id.bios_version}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-3 min-w-0">
                            <BrandLogo
                                src={motherboardLogo.src}
                                alt={id.motherboard_vendor || device.brand}
                                fallbackLabel={id.motherboard_vendor || device.brand}
                                size="md"
                            />
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {id.motherboard || `${device.brand} OEM System Board`}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                    {id.bios_version || 'Firmware telemetry pending'}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Memory */}
                    <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 p-3.5 flex flex-col justify-between gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                Memory
                            </span>
                            <span className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500 tabular-nums">
                                {device.ram_gb} GB
                            </span>
                        </div>
                        <div className="flex items-center gap-3 min-w-0">
                            <BrandLogo
                                src={memoryLogo.src}
                                alt={memoryVendorText || 'Memory Vendor'}
                                fallbackLabel={memoryVendorText || 'RAM'}
                                size="md"
                            />
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate tabular-nums">
                                    {id.memory_details || `${device.ram_gb} GB ${isAppleHardware ? 'Unified Memory' : 'RAM'}`}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                    {isAppleHardware ? 'Unified SoC memory' : 'Installed system memory'}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Graphics & Storage */}
                    <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 p-3.5 flex flex-col justify-between gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                Graphics &amp; Storage
                            </span>
                            <span className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500 capitalize">
                                {device.gpu_tier || 'none'}
                            </span>
                        </div>
                        <div className="flex items-center gap-3 min-w-0">
                            <BrandLogo
                                src={gpuStorageLogo.src}
                                alt={device.gpu || id.storage_vendor || 'Graphics'}
                                fallbackLabel={gpuStorageLogo.label}
                                size="md"
                            />
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {device.gpu || 'Integrated Graphics'}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5 tabular-nums">
                                    {id.storage_details || `${device.storage_gb} GB ${device.storage_type}`}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="space-y-4 mb-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 p-3.5 flex items-center gap-3 min-w-0">
                            <BrandLogo
                                src={manufacturerLogo.src}
                                alt={manufacturerName}
                                fallbackLabel={device.brand}
                                size="md"
                            />
                            <div className="min-w-0">
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">Manufacturer</span>
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {manufacturerName}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                    {id.computer_type || device.model}
                                </p>
                            </div>
                        </div>

                        {sw.os_name && (
                            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 p-3.5 flex items-center gap-3 min-w-0">
                                <BrandLogo
                                    src={osLogo.src}
                                    alt={sw.os_name}
                                    fallbackLabel={osLogo.label}
                                    size="md"
                                />
                                <div className="min-w-0">
                                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">Operating System</span>
                                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                        {sw.os_name}
                                    </p>
                                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate font-mono">
                                        {sw.os_version || sw.os_edition || 'Managed'}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                        <div className="flex items-start gap-3">
                            <RiTv2Line className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                                <dt className="text-[11px] text-zinc-400 dark:text-zinc-500">Asset Category</dt>
                                <dd className="font-medium text-zinc-900 dark:text-zinc-100 text-xs mt-0.5 capitalize">{device.device_type}</dd>
                            </div>
                        </div>
                        {device.specifications && Object.keys(device.specifications).length > 0 ? (
                            Object.entries(device.specifications).map(([specKey, specVal]) => (
                                <div key={specKey} className="flex items-start gap-3">
                                    <RiInformationLine className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                        <dt className="text-[11px] text-zinc-400 dark:text-zinc-500 capitalize">
                                            {specKey.replace(/_/g, ' ')}
                                        </dt>
                                        <dd className="font-medium text-zinc-900 dark:text-zinc-100 text-xs mt-0.5 break-words">
                                            {String(specVal)}
                                        </dd>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="flex items-start gap-3">
                                <RiInformationLine className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                    <dt className="text-[11px] text-zinc-400 dark:text-zinc-500">Specification Summary</dt>
                                    <dd className="font-medium text-zinc-900 dark:text-zinc-100 text-xs mt-0.5">
                                        {device.spec_summary || 'Standard Hardware'}
                                    </dd>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                        <RiPulseLine className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Physical Health &amp; Integrity</span>
                    </div>
                    <span className={`text-xs font-medium tabular-nums ${activeCondition.textColor}`}>
                        {activeCondition.label} ({activeCondition.scoreText})
                    </span>
                </div>
                <div className="w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                    <div className={`${activeCondition.barColor} ${activeCondition.barWidth} h-full rounded-full transition-all duration-500`} />
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {activeCondition.desc}
                </p>
            </div>

            {device.notes && (
                <div className="mt-4 pt-3.5 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400 flex items-start gap-2">
                    <RiInformationLine className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                    <div>
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">Audit Notes:</span> {device.notes}
                    </div>
                </div>
            )}
        </div>
    );
}
