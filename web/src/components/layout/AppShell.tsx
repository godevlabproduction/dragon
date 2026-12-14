/**
 * AppShell · the authenticated layout: fixed sidebar + top bar + content.
 *
 * Nav items live in NAV_ITEMS (path + label + icon). The top bar derives
 * the page title from the active nav item and shows the coach identity +
 * sign-out. Content renders through <Outlet/>.
 */

import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Dumbbell,
  ClipboardList,
  Utensils,
  MessageSquare,
  Rss,
  Bell,
  Settings,
  LogOut,
  PanelLeft,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import './AppShell.css';

const COLLAPSE_KEY = 'dragon.navCollapsed';

interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/dashboard', label: 'Преглед', icon: LayoutDashboard },
  { path: '/clients', label: 'Клиенти', icon: Users },
  { path: '/exercises', label: 'Вежби', icon: Dumbbell },
  { path: '/programs', label: 'Програми', icon: ClipboardList },
  { path: '/meal-plans', label: 'Исхрана', icon: Utensils },
  { path: '/inbox', label: 'Пораки', icon: MessageSquare },
  { path: '/feed', label: 'Феед', icon: Rss },
  { path: '/notifications', label: 'Известувања', icon: Bell },
  { path: '/settings', label: 'Поставки', icon: Settings },
];

const initialsOf = (value: string) =>
  value
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '?';

const AppShell = () => {
  const { profile, session, signOut } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      return next;
    });
  };

  const current = NAV_ITEMS.find((item) =>
    item.path === '/dashboard'
      ? location.pathname === '/' || location.pathname.startsWith('/dashboard')
      : location.pathname.startsWith(item.path)
  );
  const pageTitle = current?.label ?? 'Тренерски панел';

  const coachName = profile?.username || session?.user?.email || 'Тренер';

  return (
    <div className={`shell${collapsed ? ' shell--collapsed' : ''}`}>
      <aside className="shell__sidebar">
        <div className="shell__brand">
          <img className="shell__brand-mark" src="/emblem.png" alt="" />
          <span className="shell__brand-word">Dragon</span>
        </div>

        <nav className="shell__nav">
          {NAV_ITEMS.map(({ path, label, icon: Icon, end }) => (
            <NavLink
              key={path}
              to={path}
              end={end}
              className={({ isActive }) =>
                `shell__nav-link${isActive ? ' shell__nav-link--active' : ''}`
              }
            >
              <Icon size={18} strokeWidth={2} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="shell__sidebar-foot">
          <span className="u-subtle" style={{ fontSize: 'var(--fs-xs)' }}>
            Тренерски панел · v1
          </span>
        </div>
      </aside>

      <div className="shell__main">
        <header className="shell__topbar">
          <button
            className="shell__collapse"
            onClick={toggleCollapsed}
            title={collapsed ? 'Прошири мени' : 'Собери мени'}
            aria-label={collapsed ? 'Прошири мени' : 'Собери мени'}
          >
            <PanelLeft size={20} />
          </button>
          <h1 className="shell__page-title">{pageTitle}</h1>
          <div className="shell__topbar-right">
            <div className="shell__coach">
              <span className="shell__avatar">{initialsOf(coachName)}</span>
              <span className="shell__coach-name">{coachName}</span>
            </div>
            <button className="shell__signout" onClick={() => void signOut()} title="Одјави се">
              <LogOut size={18} />
              <span>Одјави се</span>
            </button>
          </div>
        </header>

        <main className="shell__content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AppShell;
