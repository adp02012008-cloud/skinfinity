import { Link, Outlet } from 'react-router-dom';
import { Search, ShoppingCart, Store, User } from 'lucide-react';
import { BackendStatusBadge } from '@marketplace/ui';
import { useBackendHealth } from '../hooks/useBackendHealth';
import { appConfig } from '../lib/api';

export function BuyerLayout() {
  const { status } = useBackendHealth();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2 text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Store className="h-5 w-5" />
            </span>
            <span className="text-base font-bold tracking-tight">{appConfig.appName}</span>
          </Link>

          <form
            className="order-3 flex w-full max-w-xl items-center gap-2 sm:order-2 sm:w-auto sm:flex-1"
            onSubmit={(event) => event.preventDefault()}
          >
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                placeholder="Search products (foundation placeholder)"
                className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </form>

          <nav className="order-2 flex items-center gap-2 sm:order-3 sm:gap-3">
            <Link
              to="/products"
              className="rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Products
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <User className="h-4 w-4" />
              <span>Login</span>
            </Link>
            <Link
              to="/cart"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              <ShoppingCart className="h-4 w-4" />
              <span>Cart</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 py-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:px-6">
          <p>{appConfig.appName} — Phase 2 Foundation (Multi-Vendor Marketplace)</p>
          <BackendStatusBadge status={status} />
        </div>
      </footer>
    </div>
  );
}
