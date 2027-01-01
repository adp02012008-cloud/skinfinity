import { RouteErrorBoundary } from '@marketplace/ui';
import { lazy } from 'react';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { SellerLayout } from '../layouts/SellerLayout';
import { LazyPage, ProtectedSellerRoute } from './RouteGuards';

const SellerLoginPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.SellerLoginPage })));
const SellerStatusPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.SellerStatusPage })));
const SellerProfilePage = lazy(() => import('../pages/BusinessPages').then((m) => ({ default: m.SellerProfilePage })));
const SellerDocumentsPage = lazy(() => import('../pages/BusinessPages').then((m) => ({ default: m.SellerDocumentsPage })));
const SellerDeliverySettingsPage = lazy(() => import('../pages/BusinessPages').then((m) => ({ default: m.SellerDeliverySettingsPage })));
const SellerStaffPage = lazy(() => import('../pages/BusinessPages').then((m) => ({ default: m.SellerStaffPage })));
const SellerEarningsPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.SellerEarningsPage })));
const SellerLedgerPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.SellerLedgerPage })));
const SellerSettlementsPage = lazy(() => import('../pages/FinancePages').then((m) => ({ default: m.SellerSettlementsPage })));
const SellerNotificationsPage = lazy(() => import('../pages/NotificationsPage').then((m) => ({ default: m.SellerNotificationsPage })));
const OnboardingPage = lazy(() => import('../pages/OnboardingPage').then((m) => ({ default: m.OnboardingPage })));
const SellerOrderDetailPage = lazy(() => import('../pages/OrdersPages').then((m) => ({ default: m.SellerOrderDetailPage })));
const SellerOrdersPage = lazy(() => import('../pages/OrdersPages').then((m) => ({ default: m.SellerOrdersPage })));
const SellerReturnsPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.SellerReturnsPage })));
const SellerSupportPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.SellerSupportPage })));
const SellerShipmentDetailPage = lazy(() => import('../pages/ShipmentsPages').then((m) => ({ default: m.SellerShipmentDetailPage })));
const SellerShipmentsPage = lazy(() => import('../pages/ShipmentsPages').then((m) => ({ default: m.SellerShipmentsPage })));
const DashboardPage = lazy(() => import('../pages/Pages').then((m) => ({ default: m.DashboardPage })));
const SellerProductsPage = lazy(() => import('../pages/ProductsPages').then((m) => ({ default: m.SellerProductsPage })));
const AddProductPage = lazy(() => import('../pages/UnifiedProductWizard').then((m) => ({ default: m.UnifiedAddProductPage })));
const EditProductPage = lazy(() => import('../pages/ProductsPages').then((m) => ({ default: m.EditProductPage })));
const SellerListingsPage = lazy(() => import('../pages/ProductsPages').then((m) => ({ default: m.SellerListingsPage })));
const SellerInventoryPage = lazy(() => import('../pages/ProductsPages').then((m) => ({ default: m.SellerInventoryPage })));

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RouteErrorBoundary><SellerLayout /></RouteErrorBoundary>,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'login', element: <LazyPage><SellerLoginPage /></LazyPage> },
      { path: 'register', element: <LazyPage><OnboardingPage /></LazyPage> },
      { path: 'onboarding', element: <LazyPage><OnboardingPage /></LazyPage> },
      {
        path: 'verification-pending',
        element: (
          <LazyPage>
            <SellerStatusPage
              title="Verification Pending"
              badge="Pending Review"
              description="Your seller store is awaiting administrator approval. Dashboard, orders, and settlements remain restricted until approved."
            />
          </LazyPage>
        ),
      },
      {
        path: 'verification-rejected',
        element: (
          <LazyPage>
            <SellerStatusPage
              title="Verification Rejected"
              badge="Action Required"
              description="Review the rejection reason and resubmit corrected onboarding details."
            />
          </LazyPage>
        ),
      },
      {
        path: 'account-suspended',
        element: (
          <LazyPage>
            <SellerStatusPage
              title="Account Suspended"
              badge="Suspended"
              description="This seller account is currently suspended. Contact Skinfinity support for assistance."
            />
          </LazyPage>
        ),
      },
      { path: 'dashboard', element: <ProtectedSellerRoute><DashboardPage /></ProtectedSellerRoute> },
      { path: 'products', element: <ProtectedSellerRoute><SellerProductsPage /></ProtectedSellerRoute> },
      { path: 'products/new', element: <ProtectedSellerRoute><AddProductPage /></ProtectedSellerRoute> },
      { path: 'products/:id/edit', element: <ProtectedSellerRoute><EditProductPage /></ProtectedSellerRoute> },
      { path: 'listings', element: <ProtectedSellerRoute><SellerListingsPage /></ProtectedSellerRoute> },
      { path: 'inventory', element: <ProtectedSellerRoute><SellerInventoryPage /></ProtectedSellerRoute> },
      { path: 'orders', element: <ProtectedSellerRoute><SellerOrdersPage /></ProtectedSellerRoute> },
      { path: 'orders/new', element: <ProtectedSellerRoute><SellerOrdersPage statusFilter="CONFIRMED" /></ProtectedSellerRoute> },
      { path: 'orders/accepted', element: <ProtectedSellerRoute><SellerOrdersPage statusFilter="ACCEPTED" /></ProtectedSellerRoute> },
      { path: 'orders/packing', element: <ProtectedSellerRoute><SellerOrdersPage statusFilter="PACKING" /></ProtectedSellerRoute> },
      { path: 'orders/cancelled', element: <ProtectedSellerRoute><SellerOrdersPage statusFilter="CANCELLED" /></ProtectedSellerRoute> },
      { path: 'orders/:id', element: <ProtectedSellerRoute><SellerOrderDetailPage /></ProtectedSellerRoute> },
      { path: 'shipments', element: <ProtectedSellerRoute><SellerShipmentsPage /></ProtectedSellerRoute> },
      { path: 'shipments/failed', element: <ProtectedSellerRoute><SellerShipmentsPage statusFilter="FAILED" /></ProtectedSellerRoute> },
      { path: 'shipments/delivered', element: <ProtectedSellerRoute><SellerShipmentsPage statusFilter="DELIVERED" /></ProtectedSellerRoute> },
      { path: 'shipments/rto', element: <ProtectedSellerRoute><SellerShipmentsPage statusFilter="RETURNED" /></ProtectedSellerRoute> },
      { path: 'shipments/:id', element: <ProtectedSellerRoute><SellerShipmentDetailPage /></ProtectedSellerRoute> },
      { path: 'returns', element: <ProtectedSellerRoute><SellerReturnsPage /></ProtectedSellerRoute> },
      { path: 'finance/earnings', element: <ProtectedSellerRoute><SellerEarningsPage /></ProtectedSellerRoute> },
      { path: 'finance/commission', element: <ProtectedSellerRoute><SellerEarningsPage /></ProtectedSellerRoute> },
      { path: 'finance/ledger', element: <ProtectedSellerRoute><SellerLedgerPage /></ProtectedSellerRoute> },
      { path: 'finance/settlements', element: <ProtectedSellerRoute><SellerSettlementsPage /></ProtectedSellerRoute> },
      { path: 'business/profile', element: <ProtectedSellerRoute><SellerProfilePage /></ProtectedSellerRoute> },
      { path: 'business/documents', element: <ProtectedSellerRoute><SellerDocumentsPage /></ProtectedSellerRoute> },
      { path: 'business/staff', element: <ProtectedSellerRoute><SellerStaffPage /></ProtectedSellerRoute> },
      { path: 'settings/delivery', element: <ProtectedSellerRoute><SellerDeliverySettingsPage /></ProtectedSellerRoute> },
      { path: 'notifications', element: <ProtectedSellerRoute><SellerNotificationsPage /></ProtectedSellerRoute> },
      { path: 'support', element: <ProtectedSellerRoute><SellerSupportPage /></ProtectedSellerRoute> },
    ],
  },
]);
