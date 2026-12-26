import { Navigate, createBrowserRouter } from 'react-router-dom';
import { AdminLayout } from '../layouts/AdminLayout';
import { AdminLoginPage } from '../pages/AuthPages';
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
    element: <AdminLayout />,
    children: [
      { index: true, element: <Navigate to="/login" replace /> },
      { path: 'login', element: <AdminLoginPage /> },
      { path: 'dashboard', element: <ProtectedAdminRoute><AdminDashboardPage /></ProtectedAdminRoute> },
      { path: 'customers', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Customer Management" description="Foundation page for managing buyer accounts and deletion requests." /></ProtectedAdminRoute> },
      { path: 'sellers', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Seller Management" description="Foundation page for seller verification, approvals, and suspensions." /></ProtectedAdminRoute> },
      { path: 'products', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Product Management" description="Foundation page for reviewing and approving seller-submitted products." /></ProtectedAdminRoute> },
      { path: 'categories', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Category Management" description="Foundation page for marketplace categories and hierarchy." /></ProtectedAdminRoute> },
      { path: 'orders', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Order Management" description="Foundation page for monitoring multi-seller orders and shipments." /></ProtectedAdminRoute> },
      { path: 'payments', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Payment Management" description="Foundation page for payment reconciliation and refunds." /></ProtectedAdminRoute> },
      { path: 'settlements', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Seller Settlements" description="Foundation page for commission calculation and seller payout approvals." /></ProtectedAdminRoute> },
      { path: 'reports', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Reports & Analytics" description="Foundation page for marketplace reporting and audit reviews." /></ProtectedAdminRoute> },
      { path: 'settings', element: <ProtectedAdminRoute><AdminPlaceholderPage title="Marketplace Settings" description="Foundation page for platform policies, commissions, and admin permissions." /></ProtectedAdminRoute> },
    ],
  },
]);
