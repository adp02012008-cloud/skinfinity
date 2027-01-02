import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Grid, Heart, Home, Search, ShoppingCart, Store, User } from 'lucide-react';
import { BackendStatusBadge } from '@marketplace/ui';
import { cn } from '@marketplace/utilities';
import { useBackendHealth } from '../hooks/useBackendHealth';
import { appConfig } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

const sellerWebUrl = import.meta.env.VITE_SELLER_WEB_URL || 'http://localhost:5174';

export function BuyerLayout() {
  const { status } = useBackendHealth();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [searchTerm, setSearchTerm] = useState('');

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = searchTerm.trim();
    if (trimmed) {
      navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/products');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 pb-16 md:pb-0">
      <header className="safe-top sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2 text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Store className="h-5 w-5" />
            </span>
            <span className="text-base font-bold tracking-tight">{appConfig.appName}</span>
          </Link>

          <form
            className="order-3 flex w-full max-w-xl items-center gap-2 sm:order-2 sm:w-auto sm:flex-1"
            onSubmit={handleSearch}
          >
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search products, brands, and categories"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search products, brands, and categories..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </form>

          <nav className="order-2 hidden items-center gap-2 sm:order-3 md:flex">
            <Link to="/categories" className="rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
              Categories
            </Link>
            <Link to="/offers" className="rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
              Offers
            </Link>
            <Link to="/wishlist" className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
              <Heart className="h-4 w-4" />
              <span>Wishlist</span>
            </Link>
            <Link
              to={user ? '/account' : '/login'}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <User className="h-4 w-4" />
              <span>{user ? user.fullName.split(' ')[0] : 'Login'}</span>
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

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-sm text-slate-600 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
          <div>
            <p className="font-bold text-slate-900">{appConfig.appName}</p>
            <p className="mt-1 text-xs text-slate-500">Multi-vendor e-commerce marketplace across India.</p>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="font-semibold text-slate-900">Marketplace</p>
            <p><Link to="/products" className="hover:underline">All Products</Link></p>
            <p><Link to="/categories" className="hover:underline">Categories</Link></p>
            <p><Link to="/brands" className="hover:underline">Brands</Link></p>
            <p><a href={sellerWebUrl} target="_blank" rel="noreferrer" className="font-medium text-indigo-600 hover:underline">Sell on Skinfinity</a></p>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="font-semibold text-slate-900">Help & Policies</p>
            <p><Link to="/about" className="hover:underline">About</Link></p>
            <p><Link to="/contact" className="hover:underline">Contact</Link></p>
            <p><Link to="/faq" className="hover:underline">FAQ</Link></p>
            <p><Link to="/privacy-policy" className="hover:underline">Privacy Policy</Link></p>
            <p><Link to="/terms-and-conditions" className="hover:underline">Terms & Conditions</Link></p>
          </div>
          <div className="flex flex-col items-start justify-between gap-3">
            <div className="space-y-1 text-xs">
              <p><Link to="/shipping-policy" className="hover:underline">Shipping Policy</Link></p>
              <p><Link to="/return-refund-policy" className="hover:underline">Return & Refund Policy</Link></p>
            </div>
            <BackendStatusBadge status={status} />
          </div>
        </div>
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="safe-bottom fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white py-2 md:hidden"
      >
        {[
          { to: '/', label: 'Home', icon: Home },
          { to: '/categories', label: 'Categories', icon: Grid },
          { to: '/wishlist', label: 'Wishlist', icon: Heart },
          { to: '/cart', label: 'Cart', icon: ShoppingCart },
          { to: user ? '/account' : '/login', label: 'Account', icon: User },
        ].map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-0.5 px-2 text-[11px] font-medium',
                isActive ? 'text-indigo-600' : 'text-slate-600',
              )
            }
          >
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
