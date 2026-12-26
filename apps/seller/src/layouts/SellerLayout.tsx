import { NavLink, Outlet } from 'react-router-dom';
import {
  Boxes,
  IndianRupee,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingBag,
  Store,
} from 'lucide-react';
import { BackendStatusBadge } from '@marketplace/ui';
import { cn } from '@marketplace/utilities';
import { useBackendHealth } from '../hooks/useBackendHealth';
import { appConfig } from '../lib/api';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/orders', label: 'Orders', icon: ShoppingBag },
  { to: '/earnings', label: 'Earnings', icon: IndianRupee },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function SellerLayout() {
  const { status } = useBackendHealth();

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-2 border-b border-slate-200 px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <Store className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold text-slate-900">Seller Centre</span>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <span className="text-sm font-semibold text-slate-900">{appConfig.appName}</span>
          <div className="flex items-center gap-3">
            <BackendStatusBadge status={status} />
            <NavLink
              to="/login"
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Login
            </NavLink>
          </div>
        </header>

        <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 md:hidden">
          {navItems.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium',
                  isActive ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
