import { NavLink } from 'react-router';
import { NAV_ROUTES } from '../app/routes';
import { t } from '../i18n';
import { HealthStatus } from './HealthStatus';
import { UserMenu } from './UserMenu';

const LINK_BASE = 'flex items-center gap-3 rounded-control px-3 py-2 font-medium';
const LINK_ACTIVE = 'bg-accent text-on-accent';
const LINK_IDLE = 'text-ink hover:bg-accent-soft';

export function Sidebar() {
  return (
    <div className="sticky top-0 flex h-screen w-(--sidebar-width) shrink-0 overflow-y-auto flex-col justify-between border-r border-border bg-surface p-4">
      <nav aria-label={t('nav.label')}>
        <ul className="flex flex-col gap-1">
          {NAV_ROUTES.map((route) => (
            <li key={route.path}>
              <NavLink
                to={route.path}
                className={({ isActive }) => `${LINK_BASE} ${isActive ? LINK_ACTIVE : LINK_IDLE}`}
              >
                <span aria-hidden="true">{route.emoji}</span>
                <span>{t(route.labelKey)}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex flex-col gap-4">
        <UserMenu />
        <HealthStatus />
      </div>
    </div>
  );
}
