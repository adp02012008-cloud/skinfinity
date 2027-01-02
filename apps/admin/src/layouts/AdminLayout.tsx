import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Boxes,
  CreditCard,
  FileSearch,
  FolderTree,
  HardDrive,
  Landmark,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Package,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Users,
} from 'lucide-react';
import { BackendStatusBadge } from '@marketplace/ui';
import { cn } from '@marketplace/utilities';
import { useBackendHealth } from '../hooks/useBackendHealth';
import { appConfig } from '../lib/api';
import { useAdminAuthStore } from '../stores/authStore';

const sections = [
  { title: 'Overview', items: [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    title: 'Users & Stores',
    items: [
      { to: '/customers', label: 'Customers', icon: Users },
      { to: '/sellers', label: 'Sellers', icon: Store },
      { to: '/sellers/pending', label: 'Pending Verification', icon: ShieldCheck },
    ],
  },
  {
    title: 'Catalogue',
    items: [
      { to: '/products', label: 'All Products', icon: Package },
      { to: '/products/pending', label: 'Pending Approval', icon: Package },
      { to: '/categories', label: 'Categories', icon: FolderTree },
      { to: '/brands', label: 'Brands', icon: FolderTree },
      { to: '/listings', label: 'Listings', icon: Store },
      { to: '/inventory', label: 'Inventory', icon: Boxes },
    ],
  },
  {
    title: 'Operations',
    items: [
      { to: '/orders', label: 'Orders', icon: ShoppingBag },
      { to: '/delivery', label: 'Delivery', icon: Truck },
      { to: '/returns', label: 'Returns & Refunds', icon: RotateCcw },
      { to: '/support', label: 'Support', icon: Bell },
    ],
  },
  {
    title: 'Finance & Growth',
    items: [
      { to: '/finance/commissions', label: 'Commission Rules', icon: Landmark },
      { to: '/finance/payments', label: 'Payments', icon: CreditCard },
      { to: '/finance/settlements', label: 'Settlements', icon: Landmark },
      { to: '/finance/reconciliation', label: 'Reconciliation', icon: Landmark },
      { to: '/marketing/banners', label: 'Marketing', icon: Megaphone },
      { to: '/reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    title: 'System',
    items: [
      { to: '/storage', label: 'Storage', icon: HardDrive },
      { to: '/administrators', label: 'Administrators', icon: ShieldCheck },
      { to: '/audit-logs', label: 'Audit Logs', icon: FileSearch },
      { to: '/system/dead-letter', label: 'Dead-Letter Jobs', icon: Boxes },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function AdminLayout() {
  const { status } = useBackendHealth();
  const navigate = useNavigate();
  const user = useAdminAuthStore((s) => s.user);
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const clearSession = useAdminAuthStore((s) => s.clearSession);

  const handleLogout = async () => {
    try {
      await fetch(`${appConfig.apiBaseUrl}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
    } finally {
      clearSession();
      navigate('/login');
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-100">
      <aside className="hidden w-64 shrink-0 flex-col bg-slate-900 text-slate-200 md:flex">
        <div className="flex h-16 items-center gap-2 border-b border-slate-800 px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500 text-white">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold text-white">Skinfinity Admin</span>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto p-3">
          {sections.map((section) => (
            <div key={section.title}>
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                {section.title}
              </p>
              <div className="space-y-0.5">
                {section.items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-300 hover:bg-slate-800/60 hover:text-white',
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
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 sm:px-6">
          <span className="truncate text-sm font-semibold text-slate-900">
            Skinfinity Admin Portal
          </span>
          <div className="flex items-center gap-2.5">
            <BackendStatusBadge status={status} />
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Logout</span>
              </button>
            ) : (
              <NavLink
                to="/login"
                className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Admin Login
              </NavLink>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
