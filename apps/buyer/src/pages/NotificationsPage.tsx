import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NotificationList, PageHeader, type NotificationRowItem } from '@marketplace/ui';
import { apiClient } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

interface NotificationsResponse {
  items: NotificationRowItem[];
  unreadCount: number;
}

export function BuyerNotificationsPage() {
  const token = useAuthStore((s) => s.accessToken);
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
  const qc = useQueryClient();

  const { data, isLoading } = useQuery<NotificationsResponse>({
    queryKey: ['buyer-notifications'],
    queryFn: () => apiClient.request('/notifications', { headers, query: { page: 1, limit: 30 } }),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => apiClient.request(`/notifications/${id}/read`, { method: 'PATCH', headers }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['buyer-notifications'] }),
  });

  const markAllRead = useMutation({
    mutationFn: () => apiClient.request('/notifications/read-all', { method: 'POST', headers }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['buyer-notifications'] }),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description="In-app updates for your Sk infinity orders, shipments, returns, and support tickets."
        badge="In-App Only"
      />
      <NotificationList
        items={data?.items ?? []}
        unreadCount={data?.unreadCount ?? 0}
        isLoading={isLoading}
        onMarkRead={(id) => markRead.mutate(id)}
        onMarkAllRead={() => markAllRead.mutate()}
      />
    </div>
  );
}
