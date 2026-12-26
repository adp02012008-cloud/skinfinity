import { RouteErrorBoundary, Skeleton } from '@marketplace/ui';
import { Suspense, lazy } from 'react';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { AdminLayout } from '../layouts/AdminLayout';
import { useAdminAuthStore } from '../stores/authStore';

const AdminLoginPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.AdminLoginPage })));
const CommissionRulesPage = lazy(() => import('../pages/CommissionRulesPage').then((m) => ({ default: m.CommissionRulesPage })));
const AdminDeliveryPage = lazy(() => import('../pages/DeliveryPages').then((m) => ({ default: m.AdminDeliveryPage })));
const AdminLedgerPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.AdminLedgerPage })));
const AdminPaymentsPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.AdminPaymentsPage })));
const AdminRefundsPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.AdminRefundsPage })));
const AdminSettlementsPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.AdminSettlementsPage })));
const AdminNotificationsPage = lazy(() => import('../pages/NotificationsPage').then((m) => ({ default: m.AdminNotificationsPage })));
const AdminOrderDetailPage = lazy(() => import('../pages/OrdersPages').then((m) => ({ default: m.AdminOrderDetailPage })));
const AdminOrdersPage = lazy(() => import('../pages/OrdersPages').then((m) => ({ default: m.AdminOrdersPage })));
const AdminReservationsPage = lazy(() => import('../pages/OrdersPages').then((m) => ({ default: m.AdminReservationsPage })));
const AdminDisputesPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.AdminDisputesPage })));
const AdminReturnsPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.AdminReturnsPage })));
const AdminSupportPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.AdminSupportPage })));
const AdminSystemJobsPage = lazy(() => import('../pages/SystemJobsPage').then((m) => ({ default: m.AdminSystemJobsPage })));
const AdminDashboardPage = lazy(() => import('../pages/Pages').then((m) => ({ default: m.AdminDashboardPage })));
const AdminPlaceholderPage = lazy(() => import('../pages/Pages').then((m) => ({ default: m.AdminPlaceholderPage })));

function RouteFallback() {
  return (
    <div className="space-y-4 py-6" aria-busy="true" aria-label="Loading page">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

function LazyPage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>;
}

function ProtectedAdminRoute({ children }: { children: React.ReactNode }) {
  const user = useAdminAuthStore((state) => state.user);
  const mfaVerified = useAdminAuthStore((state) => state.mfaVerified);
  if (!user || !mfaVerified) {
    return <Navigate to="/login" replace />;
  }
  return <LazyPage>{children}</LazyPage>;
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RouteErrorBoundary><AdminLayout /></RouteErrorBoundary>,
    children: [
      { index: true, element: <Navigate to="/login" replace /> },
      { path: 'login', element: <LazyPage><AdminLoginPage /></LazyPage> },
      { path: 'dashboard', element: <ProtectedAdminRoute><AdminDashboardPage /></ProtectedAdminRoute> },
      { path: 'customers', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Customer Management" description="Powered by GET /api/v1/admin/users and suspend/reactivate actions." /></ProtectedAdminRoute> },
      { path: 'sellers', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Seller Management" description="Powered by GET /api/v1/admin/sellers and moderation endpoints." /></ProtectedAdminRoute> },
      { path: 'sellers/pending', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Pending Seller Verification" description="Review documents and approve/reject via /api/v1/admin/sellers/:id/{approve,reject}." /></ProtectedAdminRoute> },
      { path: 'products', element: <ProtectedAdminRoute><AdminPlaceholderPage title="All Products" description="Powered by GET /api/v1/admin/products." /></ProtectedAdminRoute> },
      { path: 'products/pending', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Pending Product Approval" description="Approve, reject, or archive via /api/v1/admin/products/:id/{approve,reject,archive}." /></ProtectedAdminRoute> },
      { path: 'categories', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Category Management" description="Hierarchical categories protected against circular references." /></ProtectedAdminRoute> },
      { path: 'brands', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Brand Management" description="Create and update marketplace brands." /></ProtectedAdminRoute> },
      { path: 'listings', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Seller Listings" description="Inspect and moderate individual seller offers." /></ProtectedAdminRoute> },
      { path: 'inventory', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Inventory Monitoring" description="Read-only marketplace inventory monitoring (low-stock & out-of-stock)." /></ProtectedAdminRoute> },
      { path: 'orders', element: <ProtectedAdminRoute><AdminOrdersPage /></ProtectedAdminRoute> },
      { path: 'orders/:id', element: <ProtectedAdminRoute><AdminOrderDetailPage /></ProtectedAdminRoute> },
      { path: 'inventory/reservations', element: <ProtectedAdminRoute><AdminReservationsPage /></ProtectedAdminRoute> },
      { path: 'delivery', element: <ProtectedAdminRoute><AdminDeliveryPage /></ProtectedAdminRoute> },
      { path: 'delivery/shipments', element: <ProtectedAdminRoute><AdminDeliveryPage /></ProtectedAdminRoute> },
      { path: 'returns', element: <ProtectedAdminRoute><AdminReturnsPage /></ProtectedAdminRoute> },
      { path: 'support', element: <ProtectedAdminRoute><AdminSupportPage /></ProtectedAdminRoute> },
      { path: 'disputes', element: <ProtectedAdminRoute><AdminDisputesPage /></ProtectedAdminRoute> },
      { path: 'finance/commissions', element: <ProtectedAdminRoute><CommissionRulesPage /></ProtectedAdminRoute> },
      { path: 'finance/payments', element: <ProtectedAdminRoute><AdminPaymentsPage /></ProtectedAdminRoute> },
      { path: 'finance/ledger', element: <ProtectedAdminRoute><AdminLedgerPage /></ProtectedAdminRoute> },
      { path: 'finance/settlements', element: <ProtectedAdminRoute><AdminSettlementsPage /></ProtectedAdminRoute> },
      { path: 'finance/refunds', element: <ProtectedAdminRoute><AdminRefundsPage /></ProtectedAdminRoute> },
      { path: 'finance/reconciliation', element: <ProtectedAdminRoute><AdminSettlementsPage /></ProtectedAdminRoute> },
      { path: 'marketing/banners', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Marketing & Banners" description="Banner & coupon configuration (redemption supported in commerce engine)." /></ProtectedAdminRoute> },
      { path: 'reports', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Reports & Analytics" description="Data-backed customer, seller, product, and inventory reports." /></ProtectedAdminRoute> },
      { path: 'storage', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Storage Management" description="MongoDB GridFS usage monitoring via GET /api/v1/admin/storage/usage." /></ProtectedAdminRoute> },
      { path: 'administrators', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Administrators & Roles" description="Least-privilege role and admin account overview." /></ProtectedAdminRoute> },
      { path: 'audit-logs', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Audit Logs" description="Read-only sensitive action history via GET /api/v1/admin/audit-logs." /></ProtectedAdminRoute> },
      { path: 'system/jobs', element: <ProtectedAdminRoute><AdminSystemJobsPage /></ProtectedAdminRoute> },
      { path: 'system/dead-letter', element: <ProtectedAdminRoute><AdminSystemJobsPage /></ProtectedAdminRoute> },
      { path: 'notifications', element: <ProtectedAdminRoute><AdminNotificationsPage /></ProtectedAdminRoute> },
      { path: 'settings', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Marketplace Settings" description="Non-secret marketplace settings (secret-like keys blocked)." /></ProtectedAdminRoute> },
    ],
  },
]);
