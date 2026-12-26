import { Navigate, createBrowserRouter } from 'react-router-dom';
import { AdminLayout } from '../layouts/AdminLayout';
import { AdminDashboardPage, AdminPlaceholderPage } from '../pages/Pages';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AdminLayout />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', element: <AdminDashboardPage /> },
      {
        path: 'customers',
        element: (
          <AdminPlaceholderPage
            title="Customer Management"
            description="Foundation page for managing buyer accounts and deletion requests."
          />
        ),
      },
      {
        path: 'sellers',
        element: (
          <AdminPlaceholderPage
            title="Seller Management"
            description="Foundation page for seller verification, approvals, and suspensions."
          />
        ),
      },
      {
        path: 'products',
        element: (
          <AdminPlaceholderPage
            title="Product Management"
            description="Foundation page for reviewing and approving seller-submitted products."
          />
        ),
      },
      {
        path: 'categories',
        element: (
          <AdminPlaceholderPage
            title="Category Management"
            description="Foundation page for marketplace categories and hierarchy."
          />
        ),
      },
      {
        path: 'orders',
        element: (
          <AdminPlaceholderPage
            title="Order Management"
            description="Foundation page for monitoring multi-seller orders and shipments."
          />
        ),
      },
      {
        path: 'payments',
        element: (
          <AdminPlaceholderPage
            title="Payment Management"
            description="Foundation page for payment reconciliation and refunds."
          />
        ),
      },
      {
        path: 'settlements',
        element: (
          <AdminPlaceholderPage
            title="Seller Settlements"
            description="Foundation page for commission calculation and seller payout approvals."
          />
        ),
      },
      {
        path: 'reports',
        element: (
          <AdminPlaceholderPage
            title="Reports & Analytics"
            description="Foundation page for marketplace reporting and audit reviews."
          />
        ),
      },
      {
        path: 'settings',
        element: (
          <AdminPlaceholderPage
            title="Marketplace Settings"
            description="Foundation page for platform policies, commissions, and admin permissions."
          />
        ),
      },
      {
        path: 'login',
        element: (
          <AdminPlaceholderPage
            title="Admin Login"
            description="Foundation page for privileged admin authentication (Phase 5)."
          />
        ),
      },
    ],
  },
]);
