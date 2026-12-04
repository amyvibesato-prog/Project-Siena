import React from 'react';
import { ArrowDownToLine, CheckCircle2, Minus, Square, X } from 'lucide-react';
import type { UpdaterState } from '../types/updater';

interface TitleBarProps {
  onWindowAction: (action: 'minimize' | 'maximize' | 'close') => void;
  updaterState?: UpdaterState;
  onUpdateBadgeClick?: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  onWindowAction,
  updaterState,
  onUpdateBadgeClick,
}) => {
  const versionLabel = `${updaterState?.currentVersion ?? '1.0.0'}v`;

  const renderUpdatePill = () => {
    if (!updaterState) return null;

    if (updaterState.status === 'available') {
      const label = updaterState.availableVersion
        ? `Оновлення v${updaterState.availableVersion}`
        : 'Доступне оновлення';
      return (
        <button
          type="button"
          onClick={onUpdateBadgeClick}
          data-testid="titlebar-update-badge"
          className="px-2.5 py-0.5 rounded-full bg-[#E5A93C]/15 hover:bg-[#E5A93C]/25 border border-[#E5A93C]/45 text-[10.5px] font-semibold text-[#F3C264] inline-flex items-center gap-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
        >
          <ArrowDownToLine className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </button>
      );
    }

    if (updaterState.status === 'downloading') {
      const pct = Math.max(0, Math.min(100, Math.round(updaterState.progress ?? 0)));
      return (
        <button
          type="button"
          onClick={onUpdateBadgeClick}
          data-testid="titlebar-update-badge"
          className="px-2.5 py-0.5 rounded-full bg-[#E5A93C]/15 hover:bg-[#E5A93C]/25 border border-[#E5A93C]/40 text-[10.5px] font-semibold text-[#F3C264] inline-flex items-center gap-1.5 tabular-nums transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
        >
          <span
            className="w-1.5 h-1.5 rounded-full bg-[#E5A93C] animate-pulse shrink-0"
            aria-hidden="true"
          />
          <span>Завантаження {pct}%</span>
        </button>
      );
    }

    if (updaterState.status === 'downloaded') {
      return (
        <button
          type="button"
          onClick={onUpdateBadgeClick}
          data-testid="titlebar-update-badge"
          className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[10.5px] font-semibold text-emerald-300 inline-flex items-center gap-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
        >
          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Готово до встановлення</span>
        </button>
      );
    }

    return null;
  };

  return (
    <header className="h-[38px] shrink-0 bg-[#0B0D12] border-b border-white/[0.07] px-3.5 flex items-center justify-between select-none">
      {/* Left: Brand Ember/Bridge Mark + App Name + Version Pill + Optional Update Pill */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="w-5 h-5 rounded-md bg-[#181D27] border border-white/[0.08] flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 20 20"
            className="w-3.5 h-3.5 text-[#E5A93C]"
            fill="none"
          >
            <path
              d="M3.5 13.5C6.2 13.5 7.2 6.5 10 6.5C12.8 6.5 13.8 13.5 16.5 13.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <circle cx="10" cy="6.5" r="1.6" fill="currentColor" />
            <path
              d="M3.5 15.5H16.5"
              stroke="currentColor"
              strokeOpacity="0.45"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <span className="text-[13px] font-semibold tracking-tight text-slate-100 whitespace-nowrap">
          Project Siena
        </span>

        <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.06] text-[10.5px] font-medium text-[#8B94A6] tabular-nums whitespace-nowrap">
          {versionLabel}
        </span>

        {renderUpdatePill()}
      </div>

      {/* Right: Desktop Window Controls */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onWindowAction('minimize')}
          aria-label="Згорнути вікно"
          className="w-8 h-7 rounded-md flex items-center justify-center text-[#8B94A6] hover:text-slate-100 hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onWindowAction('maximize')}
          aria-label="Розгорнути вікно"
          className="w-8 h-7 rounded-md flex items-center justify-center text-[#8B94A6] hover:text-slate-100 hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => onWindowAction('close')}
          aria-label="Закрити вікно"
          className="w-8 h-7 rounded-md flex items-center justify-center text-[#8B94A6] hover:text-rose-200 hover:bg-rose-500/20 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
