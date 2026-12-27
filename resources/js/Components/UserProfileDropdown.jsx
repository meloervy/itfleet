import Dropdown from '@/Components/Dropdown';
import {
    RiArrowDownSLine,
    RiLogoutBoxRLine,
    RiUserLine,
} from 'react-icons/ri';

export default function UserProfileDropdown({ user }) {
    if (!user) {
        return null;
    }

    const roleLabel = user?.role_title || user?.role || 'Staff';
    const displayName = user?.name === 'IT Administrator' ? 'IT Admin' : user.name;
    const initial = (displayName || 'U').charAt(0).toUpperCase();

    return (
        <Dropdown>
            <Dropdown.Trigger>
                <button
                    type="button"
                    title={`${user.name} — ${roleLabel}`}
                    aria-label={displayName}
                    className="h-8 flex items-center gap-2 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors cursor-pointer"
                >
                    <div className="w-5 h-5 rounded-sm overflow-hidden bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center text-[11px] font-semibold shrink-0">
                        {user.avatar_url ? (
                            <img
                                src={user.avatar_url}
                                alt={displayName}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <span>{initial}</span>
                        )}
                    </div>

                    <span className="hidden sm:inline text-xs font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {displayName}
                    </span>

                    <RiArrowDownSLine className="hidden sm:block w-3.5 h-3.5 text-zinc-400 shrink-0" />
                </button>
            </Dropdown.Trigger>

            <Dropdown.Content align="right" placement="bottom" width="60">
                <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800 text-xs">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {user.name}
                    </div>
                    <div className="text-[11px] font-medium text-[#0b71ac] dark:text-sky-400 truncate mt-0.5">
                        {roleLabel}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {user.email}
                    </div>
                </div>
                <div className="p-1 space-y-0.5">
                    <Dropdown.Link
                        href={route('profile.edit')}
                        icon={RiUserLine}
                    >
                        Profile &amp; API Tokens
                    </Dropdown.Link>
                    <Dropdown.Link
                        href={route('logout')}
                        method="post"
                        as="button"
                        icon={RiLogoutBoxRLine}
                        variant="danger"
                    >
                        Sign Out
                    </Dropdown.Link>
                </div>
            </Dropdown.Content>
        </Dropdown>
    );
}
