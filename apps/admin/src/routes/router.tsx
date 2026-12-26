import { RouteErrorBoundary } from '@marketplace/ui';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { AdminLayout } from '../layouts/AdminLayout';
import { AdminLoginPage } from '../pages/AuthPages';
import { CommissionRulesPage } from '../pages/CommissionRulesPage';
import { AdminDeliveryPage } from '../pages/DeliveryPages';
import { AdminLedgerPage, AdminPaymentsPage, AdminRefundsPage, AdminSettlementsPage } from '../pages/FinancePages';
import { AdminNotificationsPage } from '../pages/NotificationsPage';
import { AdminOrderDetailPage, AdminOrdersPage, AdminReservationsPage } from '../pages/OrdersPages';
import { AdminDisputesPage, AdminReturnsPage, AdminSupportPage } from '../pages/ReturnsSupportPages';
import { AdminSystemJobsPage } from '../pages/SystemJobsPage';
import { AdminDashboardPage, AdminPlaceholderPage } from '../pages/Pages';
import { useAdminAuthStore } from '../stores/authStore';

function ProtectedAdminRoute({ children }: { children: React.ReactNode }) {
  const user = useAdminAuthStore((state) => state.user);
  const mfaVerified = useAdminAuthStore((state) => state.mfaVerified);
  if (!user || !mfaVerified) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RouteErrorBoundary><AdminLayout /></RouteErrorBoundary>,
    children: [
      { index: true, element: <Navigate to="/login" replace /> },
      { path: 'login', element: <AdminLoginPage /> },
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
      { path: 'marketing/banners', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Marketing & Banners" description="Banner & coupon configuration (redemption opens in Phase 10)." /></ProtectedAdminRoute> },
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
