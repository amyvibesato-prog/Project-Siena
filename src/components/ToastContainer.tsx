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
            ? 'text-[#34D399]'
            : tone === 'warning'
              ? 'text-[#E5A93C]'
              : tone === 'error'
                ? 'text-rose-400'
                : 'text-[#E5A93C]';

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#181D27]/95 border border-white/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-md text-[13px] text-slate-100"
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} aria-hidden="true" />
            <span className="flex-1 min-w-0 leading-snug [overflow-wrap:anywhere]">
              {toast.message}
            </span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Закрити сповіщення"
              className="text-[#8B94A6] hover:text-slate-100 transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
