import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import WealthNestLogo from './WealthNestLogo.jsx';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/fds', label: 'FD list', end: true },
  { to: '/fds/new', label: 'Add FD', end: true },
  { to: '/members', label: 'Family members', end: false },
  { to: '/companies', label: 'Companies', end: false },
];

export default function WealthNestSidebar() {
  const { user, logout } = useAuth();

  return (
    <aside className="bg-card border-b border-border min-[900px]:border-b-0 min-[900px]:border-r min-[900px]:w-[240px] min-[900px]:min-h-screen min-[900px]:shrink-0 flex flex-col justify-between p-4 min-[900px]:p-5">
      <div>
        <div className="px-2 pb-4 min-[900px]:pb-6">
          <WealthNestLogo dark />
        </div>

        <nav className="flex flex-wrap gap-1 min-[900px]:flex-col min-[900px]:gap-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                [
                  'min-h-[44px] px-3 rounded-[var(--radius-control)] flex items-center text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-[#E6F1ED] text-primary'
                    : 'text-muted hover:bg-page hover:text-ink',
                ].join(' ')
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="pt-4 mt-4 border-t border-border min-[900px]:mt-8 px-2 flex items-center justify-between min-[900px]:block">
        <p className="text-xs text-muted truncate">{user?.name}</p>
        <button
          type="button"
          onClick={logout}
          className="text-sm font-medium text-ink hover:text-primary min-h-[36px] min-[900px]:mt-1 cursor-pointer"
        >
          Log out
        </button>
      </div>
    </aside>
  );
}
