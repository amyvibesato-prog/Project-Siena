import React, { useId } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'accent';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Видалити',
  cancelLabel = 'Скасувати',
  tone = 'danger',
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();

  if (!isOpen) {
    return null;
  }

  const isAccent = tone === 'accent';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--siena-backdrop)] backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full max-w-[420px] rounded-2xl bg-[var(--siena-surface)] border shadow-[var(--siena-shadow-modal)] p-6 ${
          isAccent
            ? 'border-[rgba(var(--siena-accent-rgb),0.3)]'
            : 'border-[var(--siena-border-strong)]'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isAccent
                ? 'bg-[rgba(var(--siena-accent-rgb),0.15)] border border-[rgba(var(--siena-accent-rgb),0.3)]'
                : 'bg-rose-500/15 border border-rose-500/25'
            }`}
          >
            {isAccent ? (
              <RotateCcw
                className="w-5 h-5 text-[var(--siena-accent)]"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="w-5 h-5 text-rose-400 light:text-rose-600"
                aria-hidden="true"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-[16px] font-semibold text-[var(--siena-text)]">
              {title}
            </h2>
            <p className="mt-1.5 text-[13px] text-[var(--siena-text-muted)] leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[13px] font-medium text-[var(--siena-text-secondary)] transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={
              isAccent
                ? 'px-4 py-2 rounded-lg bg-gradient-to-b from-[var(--siena-accent)] to-[var(--siena-accent-dark)] hover:from-[var(--siena-accent-light)] hover:to-[var(--siena-accent)] text-[var(--siena-accent-contrast)] text-[13px] font-semibold transition-all'
                : 'px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[13px] font-semibold transition-colors'
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
