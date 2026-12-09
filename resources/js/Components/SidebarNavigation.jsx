import Dropdown from '@/Components/Dropdown';
import ITFleetLogo from '@/Components/ITFleetLogo';
import { Link } from '@inertiajs/react';
import { useState } from 'react';
import {
    RiAddLine,
    RiAlertFill,
    RiAlertLine,
    RiCloseLine,
    RiComputerFill,
    RiComputerLine,
    RiContractLeftLine,
    RiDashboard3Fill,
    RiDashboard3Line,
    RiExchangeBoxFill,
    RiExchangeBoxLine,
    RiExpandRightLine,
    RiExpandUpDownLine,
    RiFileList3Fill,
    RiFileList3Line,
    RiFileTextFill,
    RiFileTextLine,
    RiHistoryFill,
    RiHistoryLine,
    RiKey2Fill,
    RiKey2Line,
    RiLogoutBoxRLine,
    RiMacbookFill,
    RiMacbookLine,
    RiMoonLine,
    RiSearchLine,
    RiShieldKeyholeFill,
    RiShieldKeyholeLine,
    RiShieldUserFill,
    RiShieldUserLine,
    RiSparkling2Fill,
    RiSparkling2Line,
    RiSparklingLine,
    RiStore2Fill,
    RiStore2Line,
    RiSunLine,
    RiTeamFill,
    RiTeamLine,
    RiToolsFill,
    RiToolsLine,
    RiUserLine,
    RiWebhookLine,
} from 'react-icons/ri';

/**
 * Build structured enterprise ITAM navigation groups based on user role and live counters.
 */
function buildNavSections({ isAdminOrManager, isAdmin, isTechnician, navCounts }) {
    const activeDevices = navCounts?.active_devices ?? null;
    const openMaintenance = navCounts?.open_maintenance ?? 0;
    const licenseAlerts = navCounts?.license_alerts ?? 0;
    const employeesCount = navCounts?.employees ?? null;
    const overdueCustody = navCounts?.overdue_custody ?? 0;
    const openPurchaseOrders = navCounts?.open_purchase_orders ?? 0;
    const lowStockRooms = navCounts?.low_stock_rooms ?? 0;

    return [
        {
            id: 'overview',
            label: 'Overview',
            items: [
                {
                    key: 'dashboard',
                    label: 'Dashboard',
                    href: route('dashboard'),
                    active: route().current('dashboard'),
                    icon: RiDashboard3Line,
                    activeIcon: RiDashboard3Fill,
                },
                {
                    key: 'self-service',
                    label: 'My Assets',
                    href: route('self-service.index'),
                    active: route().current('self-service.*'),
                    icon: RiMacbookLine,
                    activeIcon: RiMacbookFill,
                },
            ],
        },
        {
            id: 'assets',
            label: 'Asset Operations',
            action: isAdminOrManager
                ? {
                      href: route('devices.create'),
                      title: 'Register New Hardware Asset',
                      ariaLabel: 'Register New Hardware Asset',
                  }
                : null,
            items: [
                {
                    key: 'devices',
                    label: 'Inventory',
                    href: route('devices.index'),
                    active: route().current('devices.*'),
                    icon: RiComputerLine,
                    activeIcon: RiComputerFill,
                    badge: activeDevices !== null ? activeDevices : null,
                    badgeTone: 'neutral',
                    badgeTitle: activeDevices !== null ? `${activeDevices} active hardware assets` : null,
                },
                {
                    key: 'custody',
                    label: 'Check-In / Out',
                    href: route('custody.index'),
                    active: route().current('custody.*'),
                    icon: RiExchangeBoxLine,
                    activeIcon: RiExchangeBoxFill,
                    badge: overdueCustody > 0 ? overdueCustody : null,
                    badgeTone: 'danger',
                    badgeTitle: overdueCustody > 0 ? `${overdueCustody} overdue loaner returns` : null,
                },
                {
                    key: 'stockrooms',
                    label: 'Stockrooms',
                    href: route('stockrooms.index'),
                    active: route().current('stockrooms.*'),
                    icon: RiStore2Line,
                    activeIcon: RiStore2Fill,
                    badge: lowStockRooms > 0 ? lowStockRooms : null,
                    badgeTone: 'warning',
                    badgeTitle: lowStockRooms > 0 ? `${lowStockRooms} stockrooms below minimum threshold` : null,
                },
                {
                    key: 'licenses',
                    label: 'Licenses',
                    href: route('licenses.index'),
                    active: route().current('licenses.*'),
                    icon: RiKey2Line,
                    activeIcon: RiKey2Fill,
                    badge: licenseAlerts > 0 ? licenseAlerts : null,
                    badgeTone: 'warning',
                    badgeTitle: licenseAlerts > 0 ? `${licenseAlerts} license renewal alerts` : null,
                },
                {
                    key: 'maintenance',
                    label: 'Maintenance',
                    href: route('maintenance.index'),
                    active: route().current('maintenance.*'),
                    icon: RiToolsLine,
                    activeIcon: RiToolsFill,
                    badge: openMaintenance > 0 ? openMaintenance : null,
                    badgeTone: 'info',
                    badgeTitle: openMaintenance > 0 ? `${openMaintenance} active maintenance tickets` : null,
                },
            ],
        },
        {
            id: 'procurement',
            label: 'Procurement',
            items: [
                {
                    key: 'procurement',
                    label: 'POs & Vendors',
                    href: route('procurement.index'),
                    active: route().current('procurement.*'),
                    icon: RiFileList3Line,
                    activeIcon: RiFileList3Fill,
                    badge: openPurchaseOrders > 0 ? openPurchaseOrders : null,
                    badgeTone: 'info',
                    badgeTitle: openPurchaseOrders > 0 ? `${openPurchaseOrders} open purchase orders` : null,
                },
                {
                    key: 'contracts',
                    label: 'Contracts',
                    href: route('contracts.index'),
                    active: route().current('contracts.*'),
                    icon: RiFileTextLine,
                    activeIcon: RiFileTextFill,
                },
            ],
        },
        {
            id: 'organization',
            label: 'People & Baselines',
            items: [
                {
                    key: 'employees',
                    label: 'Employees',
                    href: route('employees.index'),
                    active: route().current('employees.*'),
                    icon: RiTeamLine,
                    activeIcon: RiTeamFill,
                    badge: employeesCount !== null ? employeesCount : null,
                    badgeTone: 'neutral',
                    badgeTitle: employeesCount !== null ? `${employeesCount} employees in directory` : null,
                },
                {
                    key: 'role-profiles',
                    label: 'Role Profiles',
                    href: route('role-profiles.index'),
                    active: route().current('role-profiles.*'),
                    icon: RiShieldUserLine,
                    activeIcon: RiShieldUserFill,
                },
            ],
        },
        {
            id: 'governance',
            label: 'Intelligence & Governance',
            items: [
                ...(isAdminOrManager
                    ? [
                          {
                              key: 'match',
                              label: 'AI Match',
                              href: route('match.index'),
                              active: route().current('match.*'),
                              icon: RiSparkling2Line,
                              activeIcon: RiSparkling2Fill,
                          },
                      ]
                    : []),
                {
                    key: 'mismatches',
                    label: 'Mismatches',
                    href: route('mismatches.index'),
                    active: route().current('mismatches.*'),
                    icon: RiAlertLine,
                    activeIcon: RiAlertFill,
                },
                ...(!isTechnician
                    ? [
                          {
                              key: 'audit-logs',
                              label: 'Audit Log',
                              href: route('audit-logs.index'),
                              active: route().current('audit-logs.*'),
                              icon: RiHistoryLine,
                              activeIcon: RiHistoryFill,
                          },
                      ]
                    : []),
                ...(isAdmin
                    ? [
                          {
                              key: 'users',
                              label: 'Users & RBAC',
                              href: route('users.index'),
                              active: route().current('users.*'),
                              icon: RiShieldKeyholeLine,
                              activeIcon: RiShieldKeyholeFill,
                          },
                          {
                              key: 'webhooks',
                              label: 'Webhooks',
                              href: route('webhooks.index'),
                              active: route().current('webhooks.*'),
                              icon: RiWebhookLine,
                              activeIcon: RiWebhookLine,
                          },
                      ]
                    : []),
            ],
        },
    ];
}

function getBadgeClasses(tone, active) {
    if (tone === 'danger') {
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
    }
    if (tone === 'warning') {
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    }
    if (tone === 'info') {
        return 'bg-[#026eff]/10 text-[#026eff] dark:text-sky-300 border-[#026eff]/25';
    }
    if (active) {
        return 'bg-[#026eff]/15 text-[#026eff] dark:text-sky-300 border-[#026eff]/25';
    }
    return 'bg-zinc-100 dark:bg-zinc-800/90 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700/80';
}

function getRoleLabel(user) {
    if (user?.role_title) {
        return user.role_title;
    }
    if (user?.role === 'admin') {
        return 'IT Administrator';
    }
    if (user?.role === 'manager') {
        return 'IT Manager';
    }
    if (user?.role === 'technician') {
        return 'Technician';
    }
    return 'IT Auditor';
}

function SidebarContent({
    collapsed = false,
    mobile = false,
    onToggleCollapse,
    onCloseMobile,
    user,
    isAdminOrManager,
    isAdmin,
    workspaceName,
    navCounts,
    isDark,
    onToggleTheme,
    onOpenAssistant,
    onOpenSearch,
}) {
    const [tooltip, setTooltip] = useState(null);
    const isTechnician = user?.role === 'technician';
    const sections = buildNavSections({ isAdminOrManager, isAdmin, isTechnician, navCounts });
    const roleLabel = getRoleLabel(user);

    const showTooltip = (e, label, sublabel = null) => {
        if (!collapsed || mobile) {
            return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        setTooltip({
            label,
            sublabel,
            top: rect.top + rect.height / 2,
            left: rect.right + 10,
        });
    };

    const hideTooltip = () => {
        if (tooltip) {
            setTooltip(null);
        }
    };

    return (
        <div className="flex flex-col h-full bg-white dark:bg-zinc-950 select-none">
            {/* Brand & Collapse Header */}
            <div
                className={`h-14 border-b border-zinc-200 dark:border-zinc-800 flex items-center shrink-0 ${
                    collapsed && !mobile ? 'justify-center px-2' : 'justify-between px-3.5'
                }`}
            >
                <Link
                    href={route('dashboard')}
                    prefetch
                    onClick={mobile ? onCloseMobile : undefined}
                    className="flex items-center min-w-0 focus:outline-none"
                    onMouseEnter={(e) => showTooltip(e, 'ITFleet ITAM', workspaceName)}
                    onMouseLeave={hideTooltip}
                >
                    {collapsed && !mobile ? (
                        <ITFleetLogo variant="mark" size={24} />
                    ) : (
                        <ITFleetLogo variant="full" size={22} showBadge={true} textClassName="dark:text-white" />
                    )}
                </Link>

                {mobile ? (
                    <button
                        type="button"
                        onClick={onCloseMobile}
                        className="p-1.5 rounded-sm border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                        aria-label="Close navigation drawer"
                    >
                        <RiCloseLine className="w-4 h-4" />
                    </button>
                ) : (
                    !collapsed && (
                        <button
                            type="button"
                            onClick={onToggleCollapse}
                            title="Collapse sidebar to icon rail (Ctrl+B)"
                            aria-label="Collapse sidebar"
                            className="p-1.5 rounded-sm text-zinc-400 dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition cursor-pointer"
                        >
                            <RiContractLeftLine className="w-4 h-4" />
                        </button>
                    )
                )}
            </div>

            {/* Enterprise Organization Context, Quick Search & AI Copilot Triggers */}
            <div
                className={`border-b border-zinc-200/80 dark:border-zinc-800/80 shrink-0 ${
                    collapsed && !mobile ? 'p-2 flex flex-col items-center gap-1.5' : 'px-3 py-2.5 space-y-1.5'
                }`}
            >
                {(!collapsed || mobile) && (
                    <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 mb-1">
                        <div className="min-w-0 flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-sm bg-emerald-500 shrink-0" />
                            <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200 truncate leading-tight">
                                    {workspaceName}
                                </div>
                                <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate leading-tight mt-0.5">
                                    Enterprise CMDB &amp; ITAM
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Global Quick Search Trigger */}
                <button
                    type="button"
                    onClick={() => {
                        if (mobile && onCloseMobile) {
                            onCloseMobile();
                        }
                        onOpenSearch();
                    }}
                    onMouseEnter={(e) => showTooltip(e, 'Quick Search', 'Shortcut: Ctrl+/')}
                    onMouseLeave={hideTooltip}
                    title="Global Quick Search (Ctrl+/)"
                    aria-label="Open Global Search"
                    className={`flex items-center rounded-sm border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-white dark:hover:bg-zinc-800/80 transition cursor-pointer ${
                        collapsed && !mobile
                            ? 'w-10 h-9 justify-center'
                            : 'w-full justify-between px-2.5 py-1.5 gap-2'
                    }`}
                >
                    <span className="flex items-center gap-2 min-w-0">
                        <RiSearchLine className="w-3.5 h-3.5 shrink-0" />
                        {(!collapsed || mobile) && <span className="truncate">Quick search...</span>}
                    </span>
                    {(!collapsed || mobile) && (
                        <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded-sm bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-400 shrink-0">
                            ⌘/
                        </kbd>
                    )}
                </button>

                {/* AI Fleet Assistant Trigger */}
                <button
                    type="button"
                    onClick={() => {
                        if (mobile && onCloseMobile) {
                            onCloseMobile();
                        }
                        onOpenAssistant();
                    }}
                    onMouseEnter={(e) => showTooltip(e, 'Ask AI Copilot', 'Shortcut: Ctrl+K')}
                    onMouseLeave={hideTooltip}
                    title="Open Fleet Assistant (Ctrl+K)"
                    aria-label="Open Fleet Assistant"
                    className={`flex items-center rounded-sm border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:border-[#026eff]/50 dark:hover:border-sky-500/40 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 transition cursor-pointer ${
                        collapsed && !mobile
                            ? 'w-10 h-9 justify-center'
                            : 'w-full justify-between px-2.5 py-1.5 gap-2'
                    }`}
                >
                    <span className="flex items-center gap-2 min-w-0">
                        <RiSparklingLine className="w-4 h-4 text-[#026eff] dark:text-sky-400 shrink-0" />
                        {(!collapsed || mobile) && <span className="font-medium truncate">Ask AI Copilot</span>}
                    </span>
                    {(!collapsed || mobile) && (
                        <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-400 shrink-0">
                            ⌘K
                        </kbd>
                    )}
                </button>
            </div>

            {/* Grouped Navigation Items */}
            <nav
                aria-label="Primary ITAM Navigation"
                className={`flex-1 overflow-y-auto custom-scrollbar py-3 ${
                    collapsed && !mobile ? 'px-2 space-y-2.5' : 'px-2.5 space-y-3.5'
                }`}
            >
                {sections.map((section, sectionIndex) => (
                    <div key={section.id}>
                        {!collapsed || mobile ? (
                            <div className="px-2 mb-1 flex items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                                    {section.label}
                                </span>
                                {section.action && (
                                    <Link
                                        href={section.action.href}
                                        onClick={mobile ? onCloseMobile : undefined}
                                        title={section.action.title}
                                        aria-label={section.action.ariaLabel}
                                        className="p-0.5 rounded-sm text-zinc-400 hover:text-[#026eff] dark:hover:text-sky-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                                    >
                                        <RiAddLine className="w-3.5 h-3.5" />
                                    </Link>
                                )}
                            </div>
                        ) : (
                            sectionIndex > 0 && (
                                <div className="mx-auto w-6 border-t border-zinc-200 dark:border-zinc-800 mb-2.5" />
                            )
                        )}

                        <ul className="space-y-0.5">
                            {section.items.map((item) => {
                                const IconComponent = item.active ? item.activeIcon : item.icon;
                                const hasAlertDot =
                                    collapsed &&
                                    !mobile &&
                                    item.badge !== null &&
                                    item.badge !== undefined &&
                                    ['danger', 'warning', 'info'].includes(item.badgeTone);

                                return (
                                    <li key={item.key}>
                                        <Link
                                            href={item.href}
                                            prefetch
                                            onClick={mobile ? onCloseMobile : undefined}
                                            onMouseEnter={(e) =>
                                                showTooltip(e, item.label, item.badgeTitle || null)
                                            }
                                            onMouseLeave={hideTooltip}
                                            aria-current={item.active ? 'page' : undefined}
                                            className={`group relative flex items-center rounded-sm border transition-colors duration-150 focus:outline-none ${
                                                collapsed && !mobile
                                                    ? 'justify-center h-9 w-10 mx-auto'
                                                    : 'justify-between gap-2.5 px-2.5 py-1.5'
                                            } ${
                                                item.active
                                                    ? 'bg-[#026eff]/[0.08] dark:bg-[#026eff]/15 border-[#026eff]/20 dark:border-sky-500/30 text-[#026eff] dark:text-sky-400 font-semibold'
                                                    : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100/80 dark:hover:bg-zinc-900 font-medium'
                                            }`}
                                        >
                                            {item.active && (
                                                <span
                                                    aria-hidden="true"
                                                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-sm bg-[#026eff] dark:bg-sky-400"
                                                />
                                            )}

                                            <span className="flex items-center gap-2.5 min-w-0">
                                                <span className="relative flex items-center justify-center shrink-0">
                                                    <IconComponent
                                                        className={`w-[17px] h-[17px] transition-colors ${
                                                            item.active
                                                                ? 'text-[#026eff] dark:text-sky-400'
                                                                : 'text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-300'
                                                        }`}
                                                    />
                                                    {hasAlertDot && (
                                                        <span
                                                            className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-white dark:ring-zinc-950 ${
                                                                item.badgeTone === 'danger'
                                                                    ? 'bg-rose-500'
                                                                    : item.badgeTone === 'warning'
                                                                    ? 'bg-amber-500'
                                                                    : 'bg-[#026eff]'
                                                            }`}
                                                        />
                                                    )}
                                                </span>

                                                {(!collapsed || mobile) && (
                                                    <span className="text-[13px] truncate leading-none">
                                                        {item.label}
                                                    </span>
                                                )}
                                            </span>

                                            {(!collapsed || mobile) &&
                                                item.badge !== null &&
                                                item.badge !== undefined && (
                                                    <span
                                                        title={item.badgeTitle || undefined}
                                                        className={`px-1.5 py-0.5 rounded-sm border text-[10px] font-semibold tabular-nums leading-none shrink-0 ${getBadgeClasses(
                                                            item.badgeTone,
                                                            item.active
                                                        )}`}
                                                    >
                                                        {item.badge}
                                                    </span>
                                                )}
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
            </nav>

            {/* Bottom Utility & Account Footer */}
            <div
                className={`border-t border-zinc-200 dark:border-zinc-800 shrink-0 ${
                    collapsed && !mobile ? 'p-2 space-y-1.5 flex flex-col items-center' : 'p-2.5 space-y-1.5'
                }`}
            >
                {collapsed && !mobile && (
                    <button
                        type="button"
                        onClick={onToggleCollapse}
                        onMouseEnter={(e) => showTooltip(e, 'Expand Sidebar', 'Shortcut: Ctrl+B')}
                        onMouseLeave={hideTooltip}
                        aria-label="Expand sidebar"
                        className="w-10 h-9 rounded-sm border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition cursor-pointer"
                    >
                        <RiExpandRightLine className="w-4 h-4" />
                    </button>
                )}

                <button
                    type="button"
                    onClick={onToggleTheme}
                    onMouseEnter={(e) =>
                        showTooltip(e, isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode')
                    }
                    onMouseLeave={hideTooltip}
                    aria-label="Toggle theme"
                    className={`flex items-center rounded-sm border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100/80 dark:hover:bg-zinc-900 transition cursor-pointer ${
                        collapsed && !mobile
                            ? 'w-10 h-9 justify-center'
                            : 'w-full justify-between px-2.5 py-1.5 gap-2'
                    }`}
                >
                    <span className="flex items-center gap-2.5 min-w-0">
                        {isDark ? (
                            <RiSunLine className="w-4 h-4 text-amber-400 shrink-0" />
                        ) : (
                            <RiMoonLine className="w-4 h-4 text-zinc-500 shrink-0" />
                        )}
                        {(!collapsed || mobile) && (
                            <span className="truncate">{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                        )}
                    </span>
                    {(!collapsed || mobile) && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-sm bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                            {isDark ? 'Dark' : 'Light'}
                        </span>
                    )}
                </button>

                <div className={collapsed && !mobile ? 'w-10' : 'w-full'}>
                    <Dropdown>
                        <Dropdown.Trigger>
                            <button
                                type="button"
                                onMouseEnter={(e) => showTooltip(e, user.name, roleLabel)}
                                onMouseLeave={hideTooltip}
                                className={`group flex items-center rounded-sm border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 transition cursor-pointer ${
                                    collapsed && !mobile
                                        ? 'w-10 h-10 justify-center p-1'
                                        : 'w-full justify-between gap-2.5 px-2.5 py-2 text-left'
                                }`}
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-7 h-7 rounded-sm overflow-hidden bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center text-xs font-semibold shrink-0">
                                        {user.avatar_url ? (
                                            <img
                                                src={user.avatar_url}
                                                alt={user.name}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <span>{user.name.charAt(0)}</span>
                                        )}
                                    </div>

                                    {(!collapsed || mobile) && (
                                        <div className="min-w-0 flex-1 leading-tight">
                                            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                                {user.name}
                                            </div>
                                            <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                                {roleLabel}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {(!collapsed || mobile) && (
                                    <RiExpandUpDownLine className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-300 shrink-0" />
                                )}
                            </button>
                        </Dropdown.Trigger>

                        <Dropdown.Content align="left" placement="top" width="56">
                            <div className="px-3 py-2.5 border-b border-zinc-100 dark:border-zinc-800 text-xs">
                                <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {user.name}
                                </div>
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                    {user.email}
                                </div>
                                <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                                    <span className="inline-block px-1.5 py-0.5 rounded-sm border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                                        {roleLabel}
                                    </span>
                                    {(user.department || user.job_title) && (
                                        <span className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                                            {user.department || user.job_title}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="p-1 space-y-0.5">
                                <Dropdown.Link
                                    href={route('profile.edit')}
                                    icon={RiUserLine}
                                    onClick={mobile ? onCloseMobile : undefined}
                                >
                                    Profile Settings
                                </Dropdown.Link>
                                <Dropdown.Link
                                    href={route('logout')}
                                    method="post"
                                    as="button"
                                    icon={RiLogoutBoxRLine}
                                    variant="danger"
                                >
                                    Log Out
                                </Dropdown.Link>
                            </div>
                        </Dropdown.Content>
                    </Dropdown>
                </div>
            </div>

            {tooltip && collapsed && !mobile && (
                <div
                    role="tooltip"
                    style={{ top: `${tooltip.top}px`, left: `${tooltip.left}px` }}
                    className="fixed -translate-y-1/2 z-50 pointer-events-none px-2.5 py-1.5 rounded-sm bg-zinc-900 dark:bg-zinc-800 text-white border border-zinc-700/80 shadow-md whitespace-nowrap"
                >
                    <div className="text-xs font-medium leading-tight">{tooltip.label}</div>
                    {tooltip.sublabel && (
                        <div className="text-[10px] text-zinc-400 leading-tight mt-0.5">
                            {tooltip.sublabel}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default function SidebarNavigation({
    collapsed,
    onToggleCollapse,
    mobileOpen,
    onCloseMobile,
    user,
    isAdminOrManager,
    isAdmin,
    workspaceName,
    navCounts,
    isDark,
    onToggleTheme,
    onOpenAssistant,
    onOpenSearch,
}) {
    return (
        <>
            <aside
                className={`hidden lg:flex lg:flex-col lg:shrink-0 sticky top-0 h-screen z-30 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 transition-[width] duration-200 ease-out ${
                    collapsed ? 'w-[68px]' : 'w-60'
                }`}
            >
                <SidebarContent
                    collapsed={collapsed}
                    mobile={false}
                    onToggleCollapse={onToggleCollapse}
                    user={user}
                    isAdminOrManager={isAdminOrManager}
                    isAdmin={isAdmin}
                    workspaceName={workspaceName}
                    navCounts={navCounts}
                    isDark={isDark}
                    onToggleTheme={onToggleTheme}
                    onOpenAssistant={onOpenAssistant}
                    onOpenSearch={onOpenSearch}
                />
            </aside>

            {mobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div
                        className="fixed inset-0 bg-zinc-950/50 backdrop-blur-[1px]"
                        onClick={onCloseMobile}
                        aria-hidden="true"
                    />
                    <aside className="relative z-10 w-72 max-w-[85vw] h-full border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-xl">
                        <SidebarContent
                            collapsed={false}
                            mobile={true}
                            onCloseMobile={onCloseMobile}
                            user={user}
                            isAdminOrManager={isAdminOrManager}
                            isAdmin={isAdmin}
                            workspaceName={workspaceName}
                            navCounts={navCounts}
                            isDark={isDark}
                            onToggleTheme={onToggleTheme}
                            onOpenAssistant={onOpenAssistant}
                            onOpenSearch={onOpenSearch}
                        />
                    </aside>
                </div>
            )}
        </>
    );
}
