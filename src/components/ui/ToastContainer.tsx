import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useOffly } from '@/store/useOfflyStore';

export function ToastContainer() {
  const { toasts, dismissToast } = useOffly();

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-4 bottom-10 z-50 flex w-80 flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((item) => {
        const Icon =
          item.variant === 'success'
            ? CheckCircle2
            : item.variant === 'error'
              ? AlertCircle
              : item.variant === 'warning'
                ? TriangleAlert
                : Info;
        return (
          <div
            key={item.id}
            className="animate-offly-in pointer-events-auto flex items-start gap-2.5 rounded-md border border-border bg-bg-elevated px-3.5 py-2.5 shadow-lg"
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-text-primary" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-text-primary">{item.title}</div>
              {item.message && (
                <div className="mt-0.5 truncate text-[11px] text-text-secondary">
                  {item.message}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              className="text-text-muted hover:text-text-primary"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
