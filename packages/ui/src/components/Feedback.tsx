import { cn } from '@marketplace/utilities';

export function LoadingSpinner({ className, label = 'Loading...' }: { className?: string; label?: string }) {
  return (
    <div className={cn('inline-flex items-center gap-2 text-sm text-slate-600', className)} role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
      <span>{label}</span>
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center">
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-slate-600">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export interface ErrorMessageProps {
  title?: string;
  message: string;
}

export function ErrorMessage({ title = 'Something went wrong', message }: ErrorMessageProps) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
    >
      <p className="font-semibold">{title}</p>
      <p className="mt-0.5 text-rose-700">{message}</p>
    </div>
  );
}

export interface BackendStatusBadgeProps {
  status: 'loading' | 'connected' | 'unavailable';
}

export function BackendStatusBadge({ status }: BackendStatusBadgeProps) {
  if (status === 'loading') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
        <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400" />
        Checking backend...
      </span>
    );
  }

  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        Backend connected
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700">
      <span className="h-2 w-2 rounded-full bg-rose-500" />
      Backend unavailable
    </span>
  );
}
