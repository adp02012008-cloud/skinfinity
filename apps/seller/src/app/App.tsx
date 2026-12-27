import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { restoreSellerSession } from '../lib/secureAuth';
import { router } from '../routes/router';

const queryClient = new QueryClient();

export function App() {
  useEffect(() => {
    void restoreSellerSession();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
