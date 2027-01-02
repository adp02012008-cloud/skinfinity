import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Boxes,
  Building2,
  HelpCircle,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RotateCcw,
  Settings,
  ShoppingBag,
  Store,
  X,
} from 'lucide-react';
import { BackendStatusBadge } from '@marketplace/ui';
import { cn } from '@marketplace/utilities';
import { useBackendHealth } from '../hooks/useBackendHealth';
import { appConfig } from '../lib/api';
import { clearStoredAuth } from '../lib/secureAuth';
import { isSellerFullyApproved, useSellerAuthStore } from '../stores/authStore';

const navSections = [
  {
    title: 'Overview',
    items: [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Catalogue',
    items: [
      { to: '/products', label: 'All Products', icon: Package },
      { to: '/products/new', label: 'Add Product', icon: Package },
      { to: '/listings', label: 'Listings', icon: Store },
      { to: '/inventory', label: 'Inventory', icon: Boxes },
    ],
  },
  {
    title: 'Operations',
    items: [
      { to: '/orders', label: 'Orders', icon: ShoppingBag },
      { to: '/returns', label: 'Returns', icon: RotateCcw },
      { to: '/finance/earnings', label: 'Finance', icon: IndianRupee },
    ],
  },
  {
    title: 'Business',
    items: [
      { to: '/business/profile', label: 'Business Profile', icon: Building2 },
      { to: '/business/documents', label: 'Documents', icon: Building2 },
      { to: '/business/staff', label: 'Staff', icon: Building2 },
      { to: '/settings/delivery', label: 'Delivery Settings', icon: Settings },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/support', label: 'Support', icon: HelpCircle },
    ],
  },
];

export function SellerLayout() {
  const { status } = useBackendHealth();
  const navigate = useNavigate();
  const user = useSellerAuthStore((s) => s.user);
  const activeSeller = useSellerAuthStore((s) => s.activeSeller);
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const clearSession = useSellerAuthStore((s) => s.clearSession);
  const canManageStore = isSellerFullyApproved(activeSeller);
  const visibleSections = canManageStore ? navSections : [];
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await fetch(`${appConfig.apiBaseUrl}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
    } finally {
      await clearStoredAuth();
      clearSession();
      setMobileMenuOpen(false);
      navigate('/login');
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:sticky md:top-0 md:flex md:h-screen">
        <div className="flex h-16 items-center gap-2 border-b border-slate-200 px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <Store className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">Skinfinity Seller</p>
            <p className="truncate text-[11px] text-slate-500">
              {activeSeller?.storeName ?? 'Seller Centre'}
            </p>
          </div>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto p-3">
          {visibleSections.map((section) => (
            <div key={section.title}>
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                {section.title}
              </p>
              <div className="space-y-0.5">
                {section.items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/products'}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <span className="truncate text-sm font-semibold text-slate-900">
              <span className="sm:hidden">Skinfinity Seller</span>
              <span className="hidden sm:inline">Skinfinity Seller Centre</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <BackendStatusBadge status={status} />
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Logout"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            ) : (
              <NavLink
                to="/login"
                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Login
              </NavLink>
            )}
          </div>
        </header>

        {mobileMenuOpen ? (
          <nav
            aria-label="Seller mobile navigation"
            className="border-b border-slate-200 bg-white p-3 shadow-sm md:hidden"
          >
            <div className="space-y-4">
              {visibleSections.map((section) => (
                <div key={section.title}>
                  <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                    {section.title}
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {section.items.map(({ to, label, icon: Icon }) => (
                      <NavLink
                        key={to}
                        to={to}
                        end={to === '/products'}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium',
                            isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'text-slate-700 hover:bg-slate-100',
                          )
                        }
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{label}</span>
                      </NavLink>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </nav>
        ) : null}

        <main className="safe-bottom mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
