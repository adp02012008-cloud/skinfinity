import { createBrowserRouter } from 'react-router-dom';
import { BuyerLayout } from '../layouts/BuyerLayout';
import { HomePage, PlaceholderPage } from '../pages/Pages';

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
      {
        path: 'login',
        element: (
          <PlaceholderPage
            title="Buyer Login"
            description="Foundation page for buyer authentication. Argon2id + JWT authentication will be implemented in Phase 5."
          />
        ),
      },
      {
        path: 'register',
        element: (
          <PlaceholderPage
            title="Buyer Registration"
            description="Foundation page for creating a new buyer account. Implemented in Phase 5."
          />
        ),
      },
    ],
  },
]);
