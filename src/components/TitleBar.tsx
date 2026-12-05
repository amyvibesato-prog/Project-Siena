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
          className="px-2.5 py-0.5 rounded-full bg-[rgba(var(--siena-accent-rgb),0.15)] hover:bg-[rgba(var(--siena-accent-rgb),0.25)] border border-[rgba(var(--siena-accent-rgb),0.45)] text-[10.5px] font-semibold text-[var(--siena-accent-text)] inline-flex items-center gap-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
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
          className="px-2.5 py-0.5 rounded-full bg-[rgba(var(--siena-accent-rgb),0.15)] hover:bg-[rgba(var(--siena-accent-rgb),0.25)] border border-[rgba(var(--siena-accent-rgb),0.4)] text-[10.5px] font-semibold text-[var(--siena-accent-text)] inline-flex items-center gap-1.5 tabular-nums transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
        >
          <span
            className="w-1.5 h-1.5 rounded-full bg-[var(--siena-accent)] animate-pulse shrink-0"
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
          className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[10.5px] font-semibold text-emerald-300 light:text-emerald-700 inline-flex items-center gap-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
        >
          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Готово до встановлення</span>
        </button>
      );
    }

    return null;
  };

  return (
    <header className="h-[38px] shrink-0 bg-[var(--siena-titlebar-bg)] border-b border-[var(--siena-border-subtle)] px-3.5 flex items-center justify-between select-none transition-colors duration-200">
      {/* Left: Brand Ember/Bridge Mark + App Name + Version Pill + Optional Update Pill */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="w-5 h-5 rounded-md bg-[var(--siena-surface-2)] border border-[var(--siena-border)] flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 20 20"
            className="w-3.5 h-3.5 text-[var(--siena-accent)]"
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

        <span className="text-[13px] font-semibold tracking-tight text-[var(--siena-text)] whitespace-nowrap">
          Project Siena
        </span>

        <span className="px-2 py-0.5 rounded-full bg-[var(--siena-hover-overlay)] border border-[var(--siena-border-subtle)] text-[10.5px] font-medium text-[var(--siena-text-muted)] tabular-nums whitespace-nowrap">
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
          className="w-8 h-7 rounded-md flex items-center justify-center text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onWindowAction('maximize')}
          aria-label="Розгорнути вікно"
          className="w-8 h-7 rounded-md flex items-center justify-center text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => onWindowAction('close')}
          aria-label="Закрити вікно"
          className="w-8 h-7 rounded-md flex items-center justify-center text-[var(--siena-text-muted)] hover:text-rose-200 light:hover:text-rose-700 hover:bg-rose-500/20 light:hover:bg-rose-500/15 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
