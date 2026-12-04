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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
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
        className={`w-full max-w-[420px] rounded-2xl bg-[#131720] border shadow-[0_24px_64px_rgba(0,0,0,0.7)] p-6 ${
          isAccent ? 'border-[#E5A93C]/30' : 'border-white/[0.1]'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isAccent
                ? 'bg-[#E5A93C]/15 border border-[#E5A93C]/30'
                : 'bg-rose-500/15 border border-rose-500/25'
            }`}
          >
            {isAccent ? (
              <RotateCcw
                className="w-5 h-5 text-[#E5A93C]"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="w-5 h-5 text-rose-400"
                aria-hidden="true"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-[16px] font-semibold text-slate-100">
              {title}
            </h2>
            <p className="mt-1.5 text-[13px] text-[#8B94A6] leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg bg-[#181D27] hover:bg-[#1F2633] border border-white/[0.08] text-[13px] font-medium text-slate-200 transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={
              isAccent
                ? 'px-4 py-2 rounded-lg bg-gradient-to-b from-[#EAB34B] to-[#D4932A] hover:from-[#F0BC58] hover:to-[#DC9B32] text-[#141008] text-[13px] font-semibold transition-all'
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
