import React, { useEffect, useState } from 'react';
import { AppWindow, Gamepad2, Settings } from 'lucide-react';
import type {
  BuiltInCategoryCovers,
  GameProject,
  LibraryItemType,
} from '../types/bridge';
import { generateFallbackCover } from '../utils/defaultCovers';
import {
  formatHubCountPill,
  formatHubLastCaption,
  pickHubFeaturedItem,
} from '../utils/hub';

interface StartHubViewProps {
  items: GameProject[];
  isLoading: boolean;
  builtInCategoryCovers?: BuiltInCategoryCovers;
  onSelectCategory: (view: 'library' | 'apps') => void;
  onOpenSettings?: () => void;
}

interface HubPortalCardProps {
  itemType: LibraryItemType;
  title: string;
  count: number;
  featuredItem: GameProject | null;
  customCoverDataUrl?: string | null;
  testId: string;
  onClick: () => void;
}

const HubPortalCard: React.FC<HubPortalCardProps> = ({
  itemType,
  title,
  count,
  featuredItem,
  customCoverDataUrl,
  testId,
  onClick,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const isGame = itemType === 'game';
  const Icon = isGame ? Gamepad2 : AppWindow;

  const rawCoverSrc =
    customCoverDataUrl ||
    (featuredItem
      ? featuredItem.coverDataUrl ||
        generateFallbackCover(featuredItem.name, itemType)
      : null);

  useEffect(() => {
    setImgFailed(false);
  }, [rawCoverSrc]);

  const coverSrc = !imgFailed ? rawCoverSrc : null;

  const countLabel = formatHubCountPill(count);
  const captionLabel = formatHubLastCaption(featuredItem, itemType);

  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      aria-label={`${title} — ${countLabel}. ${captionLabel}`}
      className="group relative w-full min-h-[380px] sm:min-h-[430px] rounded-2xl overflow-hidden text-left bg-[#131720] border border-[var(--siena-border-strong)] hover:border-[rgba(var(--siena-accent-rgb),0.75)] hover:shadow-[var(--siena-shadow-card),0_0_32px_rgba(var(--siena-accent-rgb),0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] flex flex-col justify-between p-7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)]"
    >
      {/* Background Cover or Atmospheric Fallback Gradient */}
      {coverSrc ? (
        <img
          src={coverSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55 group-hover:opacity-65 group-hover:scale-105 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
      ) : (
        <div
          aria-hidden="true"
          className={`absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-105 ${
            isGame
              ? 'bg-[radial-gradient(ellipse_at_50%_22%,rgba(var(--siena-accent-rgb),0.22),rgba(19,23,32,0.92)_62%,#0B0D12_100%)]'
              : 'bg-[radial-gradient(ellipse_at_50%_22%,rgba(100,116,139,0.24),rgba(19,23,32,0.94)_62%,#0B0D12_100%)]'
          }`}
        />
      )}

      {/* Rich Dark Gradient Vignette for High-Contrast Typography */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B0D12]/55 via-[#0B0D12]/45 to-[#0B0D12]/95"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/35 to-transparent opacity-90"
      />

      {/* Subtle Warm Top Rim Highlight on Hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[rgba(var(--siena-accent-rgb),0)] to-transparent group-hover:via-[rgba(var(--siena-accent-rgb),0.7)] transition-all duration-300"
      />

      {/* Top Row: Category Emblem + Count Pill */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="w-11 h-11 rounded-xl bg-[#0B0D12]/75 backdrop-blur-md border border-white/[0.1] group-hover:border-[rgba(var(--siena-accent-rgb),0.5)] flex items-center justify-center transition-colors">
          <Icon
            className="w-5 h-5 text-[var(--siena-accent)] transition-transform duration-300 group-hover:scale-110"
            aria-hidden="true"
          />
        </div>

        <span
          data-testid={`${testId}-count`}
          className="px-3 py-1 rounded-full bg-[#0B0D12]/75 backdrop-blur-md border border-white/[0.1] text-[12px] font-medium text-slate-200 tabular-nums"
        >
          {countLabel}
        </span>
      </div>

      {/* Bottom Row: Title + Last Launched Caption */}
      <div className="relative z-10 pt-12 min-w-0">
        <h2 className="text-[30px] sm:text-[34px] font-bold tracking-tight text-white leading-none">
          {title}
        </h2>
        <p
          data-testid={`${testId}-caption`}
          className="mt-2.5 text-[13.5px] text-[#C5CCD9] truncate"
        >
          {captionLabel}
        </p>
      </div>
    </button>
  );
};

export const StartHubView: React.FC<StartHubViewProps> = ({
  items,
  isLoading,
  builtInCategoryCovers,
  onSelectCategory,
  onOpenSettings,
}) => {
  const gamesCount = items.filter((item) => item.itemType !== 'app').length;
  const appsCount = items.filter((item) => item.itemType === 'app').length;

  const featuredGame = pickHubFeaturedItem(items, 'game');
  const featuredApp = pickHubFeaturedItem(items, 'app');

  return (
    <section
      aria-label="Головна — вибір розділу"
      data-testid="start-hub-view"
      className="relative flex-1 min-h-0 overflow-y-auto bg-[var(--siena-bg)] px-6 sm:px-10 py-8 flex flex-col items-center justify-center"
    >
      {onOpenSettings && (
        <button
          type="button"
          data-testid="hub-settings-btn"
          onClick={onOpenSettings}
          aria-label="Налаштування"
          title="Налаштування"
          className="absolute top-5 right-6 z-20 w-9 h-9 rounded-xl bg-[var(--siena-surface-glass)] hover:bg-[var(--siena-surface-2)] backdrop-blur-md border border-[var(--siena-border-strong)] hover:border-[rgba(var(--siena-accent-rgb),0.65)] text-[var(--siena-text-muted)] hover:text-[var(--siena-accent-text)] shadow-[var(--siena-shadow-sm)] flex items-center justify-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)]"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
      <div className="w-full max-w-[960px] flex flex-col gap-7">
        {/* Subtle Portal Header */}
        <header className="flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 text-[12px] font-medium tracking-[0.14em] uppercase text-[var(--siena-accent-text)]">
            <span
              className="w-1.5 h-1.5 rounded-full bg-[var(--siena-accent)] shadow-[0_0_8px_rgba(var(--siena-accent-rgb),0.9)]"
              aria-hidden="true"
            />
            <span>Project Siena</span>
          </div>
          <h1 className="mt-2 text-[24px] sm:text-[26px] font-bold tracking-tight text-[var(--siena-text)]">
            Оберіть розділ
          </h1>
        </header>

        {/* Two Large Symmetrical Cinematic Cards */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="min-h-[380px] sm:min-h-[430px] rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border-subtle)] animate-pulse" />
            <div className="min-h-[380px] sm:min-h-[430px] rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border-subtle)] animate-pulse" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <HubPortalCard
              itemType="game"
              title="Ігри"
              count={gamesCount}
              featuredItem={featuredGame}
              customCoverDataUrl={builtInCategoryCovers?.games ?? null}
              testId="hub-card-games"
              onClick={() => onSelectCategory('library')}
            />
            <HubPortalCard
              itemType="app"
              title="Програми"
              count={appsCount}
              featuredItem={featuredApp}
              customCoverDataUrl={builtInCategoryCovers?.apps ?? null}
              testId="hub-card-apps"
              onClick={() => onSelectCategory('apps')}
            />
          </div>
        )}
      </div>
    </section>
  );
};
