import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/api';

export function useBackendHealth() {
  const query = useQuery({
    queryKey: ['backend-health'],
    queryFn: () => apiClient.getHealth(),
    retry: 1,
    refetchInterval: 30_000,
  });

  const status: 'loading' | 'connected' | 'unavailable' = query.isLoading
    ? 'loading'
    : query.isSuccess
      ? 'connected'
      : 'unavailable';

  return { ...query, status };
}
