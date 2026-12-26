import { Navigate, createBrowserRouter } from 'react-router-dom';
import { BuyerLayout } from '../layouts/BuyerLayout';
import { BuyerLoginPage, BuyerRegisterPage } from '../pages/AuthPages';
import { HomePage, PlaceholderPage } from '../pages/Pages';
import { useAuthStore } from '../stores/authStore';

function ProtectedBuyerRoute({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((state) => state.user);
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <BuyerLayout />,
    children: [
      { index: true, element: <HomePage /> },
      {
        path: 'products',
        element: (
          <PlaceholderPage
            title="Products"
            description="Foundation page for browsing approved multi-seller products. MongoDB integration arrives in later phases."
          />
        ),
      },
      {
        path: 'cart',
        element: (
          <PlaceholderPage
            title="Shopping Cart"
            description="Foundation page for the multi-seller shopping cart and checkout flow."
          />
        ),
      },
      { path: 'login', element: <BuyerLoginPage /> },
      { path: 'register', element: <BuyerRegisterPage /> },
      {
        path: 'account',
        element: (
          <ProtectedBuyerRoute>
            <PlaceholderPage
              title="My Account"
              description="Authenticated buyer account hub (profile, addresses, security, sessions)."
            />
          </ProtectedBuyerRoute>
        ),
      },
      {
        path: 'account/profile',
        element: (
          <ProtectedBuyerRoute>
            <PlaceholderPage title="Profile" description="Manage your Sk infinity buyer profile." />
          </ProtectedBuyerRoute>
        ),
      },
      {
        path: 'account/addresses',
        element: (
          <ProtectedBuyerRoute>
            <PlaceholderPage title="Addresses" description="Manage your saved delivery addresses." />
          </ProtectedBuyerRoute>
        ),
      },
      {
        path: 'account/security',
        element: (
          <ProtectedBuyerRoute>
            <PlaceholderPage title="Security" description="Change password and manage account deletion requests." />
          </ProtectedBuyerRoute>
        ),
      },
      {
        path: 'account/sessions',
        element: (
          <ProtectedBuyerRoute>
            <PlaceholderPage title="Active Sessions" description="View and revoke active login sessions." />
          </ProtectedBuyerRoute>
        ),
      },
    ],
  },
]);
