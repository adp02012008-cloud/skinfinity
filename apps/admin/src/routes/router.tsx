import { RouteErrorBoundary } from '@marketplace/ui';
import { lazy } from 'react';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { AdminLayout } from '../layouts/AdminLayout';
import { LazyPage, ProtectedAdminRoute } from './RouteGuards';

const AdminLoginPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.AdminLoginPage })));
const AdminProductsPage = lazy(() => import('../pages/CatalogueAdminPages').then((m) => ({ default: m.AdminProductsPage })));
const AdminProductDetailPage = lazy(() => import('../pages/CatalogueAdminPages').then((m) => ({ default: m.AdminProductDetailPage })));
const AdminCategoriesPage = lazy(() => import('../pages/CatalogueAdminPages').then((m) => ({ default: m.AdminCategoriesPage })));
const AdminBrandsPage = lazy(() => import('../pages/CatalogueAdminPages').then((m) => ({ default: m.AdminBrandsPage })));
const AdminListingsPage = lazy(() => import('../pages/CatalogueAdminPages').then((m) => ({ default: m.AdminListingsPage })));
const AdminInventoryPage = lazy(() => import('../pages/CatalogueAdminPages').then((m) => ({ default: m.AdminInventoryPage })));
const CommissionRulesPage = lazy(() => import('../pages/CommissionRulesPage').then((m) => ({ default: m.CommissionRulesPage })));
const AdminDeliveryPage = lazy(() => import('../pages/DeliveryPages').then((m) => ({ default: m.AdminDeliveryPage })));
const AdminLedgerPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.AdminLedgerPage })));
const AdminPaymentsPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.AdminPaymentsPage })));
const AdminReconciliationPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.AdminReconciliationPage })));
const AdminRefundsPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.AdminRefundsPage })));
const AdminSettlementsPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.AdminSettlementsPage })));
const AdminReportsPage = lazy(() => import('../pages/ReportsPage').then((m) => ({ default: m.AdminReportsPage })));
const AdminNotificationsPage = lazy(() => import('../pages/NotificationsPage').then((m) => ({ default: m.AdminNotificationsPage })));
const AdminOrderDetailPage = lazy(() => import('../pages/OrdersPages').then((m) => ({ default: m.AdminOrderDetailPage })));
const AdminOrdersPage = lazy(() => import('../pages/OrdersPages').then((m) => ({ default: m.AdminOrdersPage })));
const AdminReservationsPage = lazy(() => import('../pages/OrdersPages').then((m) => ({ default: m.AdminReservationsPage })));
const AdminDisputesPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.AdminDisputesPage })));
const AdminReturnsPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.AdminReturnsPage })));
const AdminSupportPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.AdminSupportPage })));
const AdminStoragePage = lazy(() => import('../pages/SystemAdminPages').then((m) => ({ default: m.AdminStoragePage })));
const AdminAdministratorsPage = lazy(() => import('../pages/SystemAdminPages').then((m) => ({ default: m.AdminAdministratorsPage })));
const AdminAuditLogsPage = lazy(() => import('../pages/SystemAdminPages').then((m) => ({ default: m.AdminAuditLogsPage })));
const AdminDeferredFeaturePage = lazy(() => import('../pages/SystemAdminPages').then((m) => ({ default: m.AdminDeferredFeaturePage })));
const AdminSettingsPage = lazy(() => import('../pages/SystemAdminPages').then((m) => ({ default: m.AdminSettingsPage })));
const AdminSystemJobsPage = lazy(() => import('../pages/SystemJobsPage').then((m) => ({ default: m.AdminSystemJobsPage })));
const AdminDashboardPage = lazy(() => import('../pages/Pages').then((m) => ({ default: m.AdminDashboardPage })));
const AdminCustomersPage = lazy(() => import('../pages/UsersSellersPages').then((m) => ({ default: m.AdminCustomersPage })));
const AdminSellersPage = lazy(() => import('../pages/UsersSellersPages').then((m) => ({ default: m.AdminSellersPage })));
const AdminSellerDetailPage = lazy(() => import('../pages/UsersSellersPages').then((m) => ({ default: m.AdminSellerDetailPage })));

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RouteErrorBoundary><AdminLayout /></RouteErrorBoundary>,
    children: [
      { index: true, element: <Navigate to="/login" replace /> },
      { path: 'login', element: <LazyPage><AdminLoginPage /></LazyPage> },
      { path: 'dashboard', element: <ProtectedAdminRoute><AdminDashboardPage /></ProtectedAdminRoute> },
      { path: 'customers', element: <ProtectedAdminRoute><AdminCustomersPage /></ProtectedAdminRoute> },
      { path: 'sellers', element: <ProtectedAdminRoute><AdminSellersPage /></ProtectedAdminRoute> },
      { path: 'sellers/pending', element: <ProtectedAdminRoute><AdminSellersPage pendingOnly /></ProtectedAdminRoute> },
      { path: 'sellers/:id', element: <ProtectedAdminRoute><AdminSellerDetailPage /></ProtectedAdminRoute> },
      { path: 'products', element: <ProtectedAdminRoute><AdminProductsPage /></ProtectedAdminRoute> },
      { path: 'products/pending', element: <ProtectedAdminRoute><AdminProductsPage pendingOnly /></ProtectedAdminRoute> },
      { path: 'products/:id', element: <ProtectedAdminRoute><AdminProductDetailPage /></ProtectedAdminRoute> },
      { path: 'categories', element: <ProtectedAdminRoute><AdminCategoriesPage /></ProtectedAdminRoute> },
      { path: 'brands', element: <ProtectedAdminRoute><AdminBrandsPage /></ProtectedAdminRoute> },
      { path: 'listings', element: <ProtectedAdminRoute><AdminListingsPage /></ProtectedAdminRoute> },
      { path: 'inventory', element: <ProtectedAdminRoute><AdminInventoryPage /></ProtectedAdminRoute> },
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
      { path: 'finance/reconciliation', element: <ProtectedAdminRoute><AdminReconciliationPage /></ProtectedAdminRoute> },
      { path: 'marketing/banners', element: <ProtectedAdminRoute><AdminDeferredFeaturePage title="Marketing & Banners" description="Promotional banner CMS management for Sk infinity." /></ProtectedAdminRoute> },
      { path: 'reports', element: <ProtectedAdminRoute><AdminReportsPage /></ProtectedAdminRoute> },
      { path: 'storage', element: <ProtectedAdminRoute><AdminStoragePage /></ProtectedAdminRoute> },
      { path: 'administrators', element: <ProtectedAdminRoute><AdminAdministratorsPage /></ProtectedAdminRoute> },
      { path: 'audit-logs', element: <ProtectedAdminRoute><AdminAuditLogsPage /></ProtectedAdminRoute> },
      { path: 'system/jobs', element: <ProtectedAdminRoute><AdminSystemJobsPage /></ProtectedAdminRoute> },
      { path: 'system/dead-letter', element: <ProtectedAdminRoute><AdminSystemJobsPage deadLetterOnly /></ProtectedAdminRoute> },
      { path: 'notifications', element: <ProtectedAdminRoute><AdminNotificationsPage /></ProtectedAdminRoute> },
      { path: 'settings', element: <ProtectedAdminRoute><AdminSettingsPage /></ProtectedAdminRoute> },
    ],
  },
]);
