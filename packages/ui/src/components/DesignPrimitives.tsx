import { Component, type ErrorInfo, type ReactNode } from 'react';
import { cn } from '@marketplace/utilities';
import { Button } from './Button.js';
import { Badge, Card } from './Card.js';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-lg bg-slate-200/80 motion-reduce:animate-none', className)}
    />
  );
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: string;
  badgeTone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
  actions?: ReactNode;
}

export function PageHeader({ title, description, badge, badgeTone = 'info', actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          {badge && <Badge tone={badgeTone}>{badge}</Badge>}
        </div>
        {description && <p className="text-sm text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class RouteErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Intentionally omit stack/internal details from user-facing UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <Card className="mx-auto my-8 max-w-lg space-y-3 text-center" role="alert">
          <h2 className="text-lg font-semibold text-slate-900">
            {this.props.fallbackTitle ?? 'Something went wrong loading this view'}
          </h2>
          <p className="text-sm text-slate-600">
            Please try again or return to the previous page.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <Button onClick={() => this.setState({ hasError: false })}>Try again</Button>
            <Button variant="outline" onClick={() => window.location.assign('/')}>
              Go home
            </Button>
          </div>
        </Card>
      );
    }
    return this.props.children;
  }
}

export interface NotificationRowItem {
  id: string;
  notificationType: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationListProps {
  items: NotificationRowItem[];
  unreadCount: number;
  isLoading?: boolean;
  onMarkRead?: (id: string) => void;
  onMarkAllRead?: () => void;
  emptyMessage?: string;
}

export function NotificationList({
  items,
  unreadCount,
  isLoading,
  onMarkRead,
  onMarkAllRead,
  emptyMessage = 'You have no notifications yet.',
}: NotificationListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading notifications">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-600">Unread:</span>
          <Badge tone={unreadCount > 0 ? 'info' : 'neutral'}>{unreadCount}</Badge>
        </div>
        {unreadCount > 0 && onMarkAllRead && (
          <Button variant="outline" size="sm" onClick={onMarkAllRead}>
            Mark all as read
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-600">{emptyMessage}</Card>
      ) : (
        <ul className="space-y-2" aria-live="polite">
          {items.map((n) => (
            <li key={n.id}>
              <Card
                className={cn(
                  'flex flex-wrap items-start justify-between gap-3 transition-colors',
                  !n.isRead && 'border-indigo-200 bg-indigo-50/40',
                )}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    {!n.isRead && <Badge tone="info">New</Badge>}
                  </div>
                  <p className="text-xs text-slate-600">{n.message}</p>
                  <p className="text-[11px] text-slate-600">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
                {!n.isRead && onMarkRead && (
                  <Button variant="ghost" size="sm" onClick={() => onMarkRead(n.id)}>
                    Mark read
                  </Button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
