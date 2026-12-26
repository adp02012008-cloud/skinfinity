import { Navigate, createBrowserRouter } from 'react-router-dom';
import { SellerLayout } from '../layouts/SellerLayout';
import { SellerLoginPage, SellerStatusPage } from '../pages/AuthPages';
import { DashboardPage, SellerPlaceholderPage } from '../pages/Pages';
import { useSellerAuthStore } from '../stores/authStore';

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
  return <>{children}</>;
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <SellerLayout />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'login', element: <SellerLoginPage /> },
      {
        path: 'register',
        element: (
          <SellerStatusPage
            title="Seller Registration"
            badge="Onboarding"
            description="Seller registration connects to POST /api/v1/seller/register. New stores start as PENDING and cannot publish products until approved by an administrator."
          />
        ),
      },
      {
        path: 'onboarding',
        element: (
          <SellerStatusPage
            title="Business Onboarding"
            badge="Draft"
            description="Complete your business details and verification documents (GridFS upload arrives in Phase 6)."
          />
        ),
      },
      {
        path: 'verification-pending',
        element: (
          <SellerStatusPage
            title="Verification Pending"
            badge="Pending Review"
            description="Your seller store is awaiting administrator approval. Dashboard, orders, and settlements remain restricted until approved."
          />
        ),
      },
      {
        path: 'verification-rejected',
        element: (
          <SellerStatusPage
            title="Verification Rejected"
            badge="Action Required"
            description="Review the rejection reason and update your business submission."
          />
        ),
      },
      {
        path: 'account-suspended',
        element: (
          <SellerStatusPage
            title="Account Suspended"
            badge="Suspended"
            description="This seller account is currently suspended. Contact Skinfinity support for assistance."
          />
        ),
      },
      { path: 'dashboard', element: <ProtectedSellerRoute><DashboardPage /></ProtectedSellerRoute> },
      {
        path: 'products',
        element: (
          <ProtectedSellerRoute>
            <SellerPlaceholderPage title="Products" description="Foundation page for managing seller listings and submitting products for approval." />
          </ProtectedSellerRoute>
        ),
      },
      {
        path: 'inventory',
        element: (
          <ProtectedSellerRoute>
            <SellerPlaceholderPage title="Inventory" description="Foundation page for tracking stock quantities and low-stock alerts." />
          </ProtectedSellerRoute>
        ),
      },
      {
        path: 'orders',
        element: (
          <ProtectedSellerRoute>
            <SellerPlaceholderPage title="Orders" description="Foundation page for accepting, packing, shipping, and confirming seller-managed deliveries." />
          </ProtectedSellerRoute>
        ),
      },
      {
        path: 'earnings',
        element: (
          <ProtectedSellerRoute>
            <SellerPlaceholderPage title="Earnings & Settlements" description="Foundation page for commission history, ledger entries, and settlement payouts." />
          </ProtectedSellerRoute>
        ),
      },
      {
        path: 'settings',
        element: (
          <ProtectedSellerRoute>
            <SellerPlaceholderPage title="Settings" description="Foundation page for business profile, delivery coverage, and account settings." />
          </ProtectedSellerRoute>
        ),
      },
    ],
  },
]);
