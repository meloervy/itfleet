import ITFleetLogo from '@/Components/ITFleetLogo';
import { Link } from '@inertiajs/react';
import {
    RiAlertFill,
    RiAlertLine,
    RiCloseLine,
    RiComputerFill,
    RiComputerLine,
    RiContractLeftLine,
    RiDashboard3Fill,
    RiDashboard3Line,
    RiDatabase2Fill,
    RiDatabase2Line,
    RiExchangeBoxFill,
    RiExchangeBoxLine,
    RiFileList3Fill,
    RiFileList3Line,
    RiFileTextFill,
    RiFileTextLine,
    RiHistoryFill,
    RiHistoryLine,
    RiKey2Fill,
    RiKey2Line,
    RiMacbookFill,
    RiMacbookLine,
    RiShieldKeyholeFill,
    RiShieldKeyholeLine,
    RiShieldUserFill,
    RiShieldUserLine,
    RiSparkling2Fill,
    RiSparkling2Line,
    RiStackFill,
    RiStackLine,
    RiStore2Fill,
    RiStore2Line,
    RiTeamFill,
    RiTeamLine,
    RiToolsFill,
    RiToolsLine,
    RiWebhookLine,
} from 'react-icons/ri';

function buildNavSections({ isAdminOrManager, isAdmin, isTechnician, isEmployee, navCounts }) {
    if (isEmployee) {
        return [
            {
                id: 'self-service',
                label: 'Self-Service',
                items: [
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
        ];
    }

    const openMaintenance = navCounts?.open_maintenance ?? 0;
    const overdueCustody = navCounts?.overdue_custody ?? 0;
    const lowStockRooms = navCounts?.low_stock_rooms ?? 0;
    const lowStockConsumables = navCounts?.low_stock_consumables ?? 0;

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
            label: 'Assets',
            items: [
                {
                    key: 'devices',
                    label: 'Inventory',
                    href: route('devices.index'),
                    active: route().current('devices.*'),
                    icon: RiComputerLine,
                    activeIcon: RiComputerFill,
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
                    badgeTitle: lowStockRooms > 0 ? `${lowStockRooms} stockrooms below threshold` : null,
                },
                {
                    key: 'consumables',
                    label: 'Consumables',
                    href: route('consumables.index'),
                    active: route().current('consumables.*'),
                    icon: RiStackLine,
                    activeIcon: RiStackFill,
                    badge: lowStockConsumables > 0 ? lowStockConsumables : null,
                    badgeTone: 'warning',
                    badgeTitle: lowStockConsumables > 0 ? `${lowStockConsumables} consumables at or below threshold` : null,
                },
                {
                    key: 'licenses',
                    label: 'Licenses',
                    href: route('licenses.index'),
                    active: route().current('licenses.*'),
                    icon: RiKey2Line,
                    activeIcon: RiKey2Fill,
                },
                {
                    key: 'maintenance',
                    label: 'Maintenance',
                    href: route('maintenance.index'),
                    active: route().current('maintenance.*'),
                    icon: RiToolsLine,
                    activeIcon: RiToolsFill,
                    badge: openMaintenance > 0 ? openMaintenance : null,
                    badgeTone: 'neutral',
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
            label: 'Organization',
            items: [
                {
                    key: 'employees',
                    label: 'Employees',
                    href: route('employees.index'),
                    active: route().current('employees.*'),
                    icon: RiTeamLine,
                    activeIcon: RiTeamFill,
                },
                {
                    key: 'role-profiles',
                    label: 'Role Profiles',
                    href: route('role-profiles.index'),
                    active: route().current('role-profiles.*'),
                    icon: RiShieldUserLine,
                    activeIcon: RiShieldUserFill,
                },
                ...(isAdminOrManager
                    ? [
                          {
                              key: 'match',
                              label: 'Hardware Match',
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
                          {
                              key: 'database',
                              label: 'Database Studio',
                              href: route('database.index'),
                              active: route().current('database.*'),
                              icon: RiDatabase2Line,
                              activeIcon: RiDatabase2Fill,
                          },
                      ]
                    : []),
            ],
        },
    ];
}

function getBadgeClasses(tone) {
    if (tone === 'danger') {
        return 'text-rose-600 dark:text-rose-400 bg-rose-500/10';
    }
    if (tone === 'warning') {
        return 'text-amber-700 dark:text-amber-400 bg-amber-500/10';
    }
    return 'text-zinc-500 dark:text-zinc-400 bg-zinc-200/70 dark:bg-zinc-800';
}

function SidebarContent({
    collapsed = false,
    mobile = false,
    onToggleCollapse,
    onCloseMobile,
    user,
    isAdminOrManager,
    isAdmin,
    navCounts,
}) {
    const isTechnician = user?.role === 'technician';
    const isEmployee = user?.role === 'employee';
    const sections = buildNavSections({ isAdminOrManager, isAdmin, isTechnician, isEmployee, navCounts });

    return (
        <div className="flex flex-col h-full bg-white dark:bg-zinc-950 select-none">
            {/* Brand & Collapse Control */}
            <div
                className={`h-13 border-b border-zinc-200 dark:border-zinc-800 flex items-center shrink-0 ${
                    collapsed && !mobile ? 'justify-center px-2' : 'justify-between px-4'
                }`}
            >
                {collapsed && !mobile ? (
                    <button
                        type="button"
                        onClick={onToggleCollapse}
                        title="Expand sidebar (Ctrl+B)"
                        aria-label="Expand sidebar"
                        className="p-1.5 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition cursor-pointer flex items-center justify-center"
                    >
                        <ITFleetLogo variant="mark" size={24} />
                    </button>
                ) : (
                    <Link
                        href={isEmployee ? route('self-service.index') : route('dashboard')}
                        prefetch
                        onClick={mobile ? onCloseMobile : undefined}
                        className="flex items-center min-w-0"
                        title="ITFleet"
                    >
                        <ITFleetLogo variant="full" size={22} showBadge={false} textClassName="dark:text-white" />
                    </Link>
                )}

                {mobile ? (
                    <button
                        type="button"
                        onClick={onCloseMobile}
                        className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                        aria-label="Close navigation menu"
                    >
                        <RiCloseLine className="w-4 h-4" />
                    </button>
                ) : (
                    !collapsed && (
                        <button
                            type="button"
                            onClick={onToggleCollapse}
                            title="Collapse sidebar (Ctrl+B)"
                            aria-label="Collapse sidebar"
                            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition cursor-pointer"
                        >
                            <RiContractLeftLine className="w-4 h-4" />
                        </button>
                    )
                )}
            </div>

            {/* Navigation Groups */}
            <nav
                aria-label="Primary Navigation"
                className={`flex-1 overflow-y-auto custom-scrollbar py-4 ${
                    collapsed && !mobile ? 'px-2 space-y-3' : 'px-3 space-y-5'
                }`}
            >
                {sections.map((section) => (
                    <div key={section.id}>
                        {(!collapsed || mobile) && (
                            <div className="px-2.5 mb-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                                {section.label}
                            </div>
                        )}

                        <ul className="space-y-0.5">
                            {section.items.map((item) => {
                                const IconComponent = item.active ? item.activeIcon : item.icon;
                                return (
                                    <li key={item.key}>
                                        <Link
                                            href={item.href}
                                            prefetch
                                            onClick={mobile ? onCloseMobile : undefined}
                                            title={collapsed && !mobile ? item.label : item.badgeTitle || undefined}
                                            aria-current={item.active ? 'page' : undefined}
                                            className={`group flex items-center rounded-md transition-colors duration-150 ${
                                                collapsed && !mobile
                                                    ? 'justify-center h-9 w-9 mx-auto'
                                                    : 'justify-between gap-2.5 px-2.5 py-1.5'
                                            } ${
                                                item.active
                                                    ? 'bg-[#0e87cc]/[0.08] dark:bg-[#0e87cc]/20 text-zinc-950 dark:text-white font-medium'
                                                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100/60 dark:hover:bg-zinc-900'
                                            }`}
                                        >
                                            <span className="flex items-center gap-2.5 min-w-0">
                                                <IconComponent
                                                    className={`w-[17px] h-[17px] shrink-0 ${
                                                        item.active
                                                            ? 'text-[#0b71ac] dark:text-sky-400'
                                                            : 'text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-300'
                                                    }`}
                                                />
                                                {(!collapsed || mobile) && (
                                                    <span className="text-[13px] truncate">{item.label}</span>
                                                )}
                                            </span>

                                            {(!collapsed || mobile) && item.badge !== null && item.badge !== undefined && (
                                                <span
                                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums leading-none shrink-0 ${getBadgeClasses(
                                                        item.badgeTone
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
    navCounts,
}) {
    return (
        <>
            <aside
                className={`hidden lg:flex lg:flex-col lg:shrink-0 sticky top-0 h-screen z-30 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 transition-[width] duration-200 ease-out ${
                    collapsed ? 'w-[60px]' : 'w-56'
                }`}
            >
                <SidebarContent
                    collapsed={collapsed}
                    mobile={false}
                    onToggleCollapse={onToggleCollapse}
                    user={user}
                    isAdminOrManager={isAdminOrManager}
                    isAdmin={isAdmin}
                    navCounts={navCounts}
                />
            </aside>

            {mobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div
                        className="fixed inset-0 bg-zinc-950/50 backdrop-blur-xs"
                        onClick={onCloseMobile}
                        aria-hidden="true"
                    />
                    <aside className="relative z-10 w-68 max-w-[85vw] h-full border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-xl">
                        <SidebarContent
                            collapsed={false}
                            mobile={true}
                            onCloseMobile={onCloseMobile}
                            user={user}
                            isAdminOrManager={isAdminOrManager}
                            isAdmin={isAdmin}
                            navCounts={navCounts}
                        />
                    </aside>
                </div>
            )}
        </>
    );
}
