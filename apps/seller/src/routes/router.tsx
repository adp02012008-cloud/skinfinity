import { RouteErrorBoundary, Skeleton } from '@marketplace/ui';
import { Suspense, lazy } from 'react';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { SellerLayout } from '../layouts/SellerLayout';
import { useSellerAuthStore } from '../stores/authStore';

const SellerLoginPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.SellerLoginPage })));
const SellerStatusPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.SellerStatusPage })));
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
const AddProductPage = lazy(() => import('../pages/ProductsPages').then((m) => ({ default: m.AddProductPage })));
const SellerSectionPage = lazy(() => import('../pages/ProductsPages').then((m) => ({ default: m.SellerSectionPage })));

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

function ProtectedSellerRoute({ children }: { children: React.ReactNode }) {
  const user = useSellerAuthStore((state) => state.user);
  const activeSeller = useSellerAuthStore((state) => state.activeSeller);
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (activeSeller && activeSeller.accountStatus === 'SUSPENDED') {
    return <Navigate to="/account-suspended" replace />;
  }
  if (activeSeller && activeSeller.verificationStatus !== 'APPROVED') {
    return <Navigate to="/verification-pending" replace />;
  }
  return <LazyPage>{children}</LazyPage>;
}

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
              description="Review the rejection reason and resubmit corrected onboarding documents."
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
      {
        path: 'products',
        element: (
          <ProtectedSellerRoute>
            <SellerSectionPage
              title="Products"
              description="Manage your draft, pending, approved, and rejected product submissions."
              emptyTitle="No products yet"
              emptyDescription="Create your first product draft or list an approved master product."
              actionTo="/products/new"
              actionLabel="Add Product"
            />
          </ProtectedSellerRoute>
        ),
      },
      { path: 'products/new', element: <ProtectedSellerRoute><AddProductPage /></ProtectedSellerRoute> },
      {
        path: 'listings',
        element: (
          <ProtectedSellerRoute>
            <SellerSectionPage
              title="Seller Listings"
              description="Set your independent SKUs, selling prices (in paise/INR), and active status."
              emptyTitle="No listings yet"
              emptyDescription="Add a listing for an approved product to start selling on Sk infinity."
            />
          </ProtectedSellerRoute>
        ),
      },
      {
        path: 'inventory',
        element: (
          <ProtectedSellerRoute>
            <SellerSectionPage
              title="Inventory Management"
              description="Track available vs. reserved stock, safety-stock thresholds, and movement history."
              emptyTitle="No inventory records"
              emptyDescription="Inventory records are created automatically when you create a listing."
            />
          </ProtectedSellerRoute>
        ),
      },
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
      {
        path: 'business/profile',
        element: (
          <ProtectedSellerRoute>
            <SellerSectionPage
              title="Business Profile"
              description="Manage store display name, branding logo/banner, and contact details."
              emptyTitle="Connect MongoDB to edit store profile"
              emptyDescription="Powered by GET/PATCH /api/v1/seller/profile."
            />
          </ProtectedSellerRoute>
        ),
      },
      {
        path: 'business/documents',
        element: (
          <ProtectedSellerRoute>
            <SellerSectionPage
              title="Verification Documents"
              description="Upload and track business verification documents stored privately in GridFS."
              emptyTitle="No documents uploaded"
              emptyDescription="Powered by GET/POST /api/v1/seller/documents."
            />
          </ProtectedSellerRoute>
        ),
      },
      {
        path: 'business/staff',
        element: (
          <ProtectedSellerRoute>
            <SellerSectionPage
              title="Staff Management"
              description="Manage SELLER_OWNER, SELLER_MANAGER, and SELLER_STAFF memberships."
              emptyTitle="No additional staff members"
              emptyDescription="Powered by GET/PATCH/DELETE /api/v1/seller/staff."
            />
          </ProtectedSellerRoute>
        ),
      },
      {
        path: 'settings/delivery',
        element: (
          <ProtectedSellerRoute>
            <SellerSectionPage
              title="Delivery Settings"
              description="Configure serviceable PIN codes, shipping charges, and estimated delivery days."
              emptyTitle="No delivery rules configured"
              emptyDescription="Powered by GET/POST/DELETE /api/v1/seller/serviceability."
            />
          </ProtectedSellerRoute>
        ),
      },
      { path: 'notifications', element: <ProtectedSellerRoute><SellerNotificationsPage /></ProtectedSellerRoute> },
      { path: 'support', element: <ProtectedSellerRoute><SellerSupportPage /></ProtectedSellerRoute> },
    ],
  },
]);
