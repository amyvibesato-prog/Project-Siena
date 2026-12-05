import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../types/bridge';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-5 left-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const tone = toast.tone ?? 'info';
        const Icon =
          tone === 'success'
            ? CheckCircle2
            : tone === 'warning' || tone === 'error'
              ? AlertCircle
              : Info;
        const iconColor =
          tone === 'success'
            ? 'text-[#34D399] light:text-emerald-600'
            : tone === 'warning'
              ? 'text-[var(--siena-accent-text)]'
              : tone === 'error'
                ? 'text-rose-400 light:text-rose-600'
                : 'text-[var(--siena-accent-text)]';

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-[var(--siena-toast-bg)] border border-[var(--siena-border-strong)] shadow-[var(--siena-shadow-island)] backdrop-blur-md text-[13px] text-[var(--siena-text)]"
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} aria-hidden="true" />
            <span className="flex-1 min-w-0 leading-snug [overflow-wrap:anywhere]">
              {toast.message}
            </span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Закрити сповіщення"
              className="text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
