import { Navigate, createBrowserRouter } from 'react-router-dom';
import { SellerLayout } from '../layouts/SellerLayout';
import { DashboardPage, SellerPlaceholderPage } from '../pages/Pages';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <SellerLayout />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', element: <DashboardPage /> },
      {
        path: 'products',
        element: (
          <SellerPlaceholderPage
            title="Products"
            description="Foundation page for managing seller listings and submitting products for approval."
          />
        ),
      },
      {
        path: 'inventory',
        element: (
          <SellerPlaceholderPage
            title="Inventory"
            description="Foundation page for tracking stock quantities and low-stock alerts."
          />
        ),
      },
      {
        path: 'orders',
        element: (
          <SellerPlaceholderPage
            title="Orders"
            description="Foundation page for accepting, packing, shipping, and confirming seller-managed deliveries."
          />
        ),
      },
      {
        path: 'earnings',
        element: (
          <SellerPlaceholderPage
            title="Earnings & Settlements"
            description="Foundation page for commission history, ledger entries, and settlement payouts."
          />
        ),
      },
      {
        path: 'settings',
        element: (
          <SellerPlaceholderPage
            title="Settings"
            description="Foundation page for business profile, delivery coverage, and account settings."
          />
        ),
      },
      {
        path: 'login',
        element: (
          <SellerPlaceholderPage
            title="Seller Login"
            description="Foundation page for seller authentication (Phase 5)."
          />
        ),
      },
      {
        path: 'register',
        element: (
          <SellerPlaceholderPage
            title="Seller Registration"
            description="Foundation page for seller onboarding and verification (Phase 5 & Phase 7)."
          />
        ),
      },
    ],
  },
]);
