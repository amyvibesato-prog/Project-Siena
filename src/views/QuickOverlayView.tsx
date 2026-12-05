import React, { useEffect, useMemo, useState } from 'react';
import { AppWindow, ArrowLeft, Gamepad2, X } from 'lucide-react';
import type {
  BuiltInCategoryCovers,
  CustomCategory,
  GameProject,
  IconFrameMode,
  LibrarySortOrder,
  OverlayBackdropMode,
} from '../types/bridge';
import {
  getAppIconFramePresentation,
  isWrappedIconPoster,
} from '../utils/appIcons';
import { formatCategoryCountLabel } from '../utils/hub';
import {
  type OverlayResolvedCategory,
  computeSideReveal,
  resolveOverlayCategoriesList,
} from '../utils/overlay';

interface QuickOverlayViewProps {
  items: GameProject[];
  customCategories: CustomCategory[];
  leftCategoryIds: string[];
  rightCategoryIds: string[];
  builtInCategoryCovers?: BuiltInCategoryCovers;
  iconFrameMode?: IconFrameMode;
  sortOrder?: LibrarySortOrder;
  backdropMode?: OverlayBackdropMode;
  isStandaloneOverlay?: boolean;
  isLoading?: boolean;
  onLaunchItem: (item: GameProject) => Promise<void> | void;
  onClose: () => void;
}

export const QuickOverlayView: React.FC<QuickOverlayViewProps> = ({
  items,
  customCategories,
  leftCategoryIds,
  rightCategoryIds,
  builtInCategoryCovers,
  iconFrameMode = 'ambient_poster',
  sortOrder = 'recent',
  backdropMode = 'transparent',
  isStandaloneOverlay = false,
  isLoading = false,
  onLaunchItem,
  onClose,
}) => {
  const [cursorDx, setCursorDx] = useState(0);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [wrappedPosterIds, setWrappedPosterIds] = useState<Set<string>>(
    () => new Set()
  );

  const leftCategories = useMemo(
    () =>
      resolveOverlayCategoriesList(
        leftCategoryIds,
        items,
        customCategories,
        sortOrder,
        builtInCategoryCovers
      ),
    [
      leftCategoryIds,
      items,
      customCategories,
      sortOrder,
      builtInCategoryCovers,
    ]
  );

  const rightCategories = useMemo(
    () =>
      resolveOverlayCategoriesList(
        rightCategoryIds,
        items,
        customCategories,
        sortOrder,
        builtInCategoryCovers
      ),
    [
      rightCategoryIds,
      items,
      customCategories,
      sortOrder,
      builtInCategoryCovers,
    ]
  );

  const activeCategory = useMemo(() => {
    if (!activeCategoryId) return null;
    return (
      leftCategories.find((cat) => cat.id === activeCategoryId) ??
      rightCategories.find((cat) => cat.id === activeCategoryId) ??
      null
    );
  }, [activeCategoryId, leftCategories, rightCategories]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  const { left: leftReveal, right: rightReveal } = useMemo(
    () => computeSideReveal(cursorDx),
    [cursorDx]
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeCategory) return;
    setCursorDx(e.clientX - window.innerWidth / 2);
  };

  const handlePointerLeave = () => {
    if (!activeCategory) {
      setCursorDx(0);
    }
  };

  const handleBackToLine = () => {
    setActiveCategoryId(null);
    setCursorDx(0);
  };

  const renderCategoryFrame = (
    cat: OverlayResolvedCategory,
    side: 'left' | 'right',
    totalOnSide: number
  ) => {
    const isUltraDense = totalOnSide >= 10;
    const isMediumDense = totalOnSide >= 5 && totalOnSide < 10;
    const isDense = totalOnSide >= 3 && totalOnSide < 5;
    const fallbackIconClass = isUltraDense
      ? 'w-8 h-8'
      : isMediumDense
        ? 'w-10 h-10'
        : isDense
          ? 'w-12 h-12'
          : 'w-16 h-16';
    const paddingClass = isUltraDense
      ? 'p-3'
      : isMediumDense
        ? 'p-4'
        : isDense
          ? 'p-5'
          : 'p-7 sm:p-8';
    const titleClass = isUltraDense
      ? 'text-[15px] sm:text-[17px] leading-tight'
      : isMediumDense
        ? 'text-[17px] sm:text-[20px] leading-tight'
        : isDense
          ? 'text-[20px] sm:text-[24px] leading-tight'
          : 'text-[28px] sm:text-[36px] leading-none';

    return (
      <button
        key={`${side}-${cat.id}`}
        type="button"
        data-testid={`overlay-category-${cat.id}`}
        onClick={() => setActiveCategoryId(cat.id)}
        className="group relative flex-1 min-h-0 w-full h-full rounded-2xl border border-[rgba(var(--siena-accent-rgb),0.35)] hover:border-[var(--siena-accent)] bg-[#10141C]/82 backdrop-blur-md overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.62)] text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)]"
      >
        {cat.coverDataUrl ? (
          <img
            src={cat.coverDataUrl}
            alt={cat.name}
            referrerPolicy="no-referrer"
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
          />
        ) : (
          <div
            className={`absolute inset-0 flex items-center justify-center transition-transform duration-500 ease-out group-hover:scale-[1.03] ${
              cat.kind === 'builtin_apps' || cat.defaultItemType === 'app'
                ? 'bg-[radial-gradient(ellipse_at_50%_28%,rgba(100,116,139,0.28),rgba(16,20,28,0.94)_64%,#0B0D12_100%)]'
                : 'bg-[radial-gradient(ellipse_at_50%_28%,rgba(var(--siena-accent-rgb),0.24),rgba(16,20,28,0.92)_64%,#0B0D12_100%)]'
            }`}
          >
            {cat.kind === 'builtin_apps' || cat.defaultItemType === 'app' ? (
              <AppWindow
                className={`${fallbackIconClass} text-[rgba(var(--siena-accent-rgb),0.3)]`}
                aria-hidden="true"
              />
            ) : (
              <Gamepad2
                className={`${fallbackIconClass} text-[rgba(var(--siena-accent-rgb),0.3)]`}
                aria-hidden="true"
              />
            )}
          </div>
        )}

        {/* Measured contrast scrim so full-bleed cover artwork shines while title remains crisp */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090E]/92 via-[#07090E]/32 to-[#07090E]/12 group-hover:via-[#07090E]/20 transition-colors duration-300"
        />

        {/* Subtle warm top rim highlight on hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[rgba(var(--siena-accent-rgb),0)] to-transparent group-hover:via-[rgba(var(--siena-accent-rgb),0.8)] transition-all duration-300"
        />

        <div
          className={`relative z-10 h-full flex flex-col justify-end min-w-0 ${paddingClass}`}
        >
          <div
            className={`font-bold text-white tracking-tight truncate drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] ${titleClass}`}
          >
            {cat.name}
          </div>
          <div
            className={`${
              isUltraDense ? 'mt-1 text-[11.5px]' : 'mt-2 text-[13px] sm:text-[14px]'
            } text-[var(--siena-accent-light)] font-medium tabular-nums drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]`}
          >
            {formatCategoryCountLabel(cat.items.length)}
          </div>
        </div>
      </button>
    );
  };

  const getSideContainerLayout = (count: number) => {
    if (count >= 10) return 'grid grid-cols-4 auto-rows-fr gap-2.5';
    if (count >= 5) return 'grid grid-cols-3 auto-rows-fr gap-3';
    if (count >= 3) return 'grid grid-cols-2 auto-rows-fr gap-3.5';
    return 'flex flex-col gap-4';
  };

  const [backdropSnapshot, setBackdropSnapshot] = useState<string | null>(null);

  useEffect(() => {
    if (!isStandaloneOverlay || backdropMode !== 'blur') {
      setBackdropSnapshot(null);
      return;
    }
    let cancelled = false;
    void window.sienaDesktop?.overlay
      ?.getBackdropSnapshot?.()
      .then((url) => {
        if (!cancelled) setBackdropSnapshot(url ?? null);
      })
      .catch(() => {
        if (!cancelled) setBackdropSnapshot(null);
      });
    return () => {
      cancelled = true;
    };
  }, [backdropMode, isStandaloneOverlay]);

  const rootBgClass = !isStandaloneOverlay
    ? backdropMode === 'blur'
      ? 'bg-black/55 backdrop-blur-md'
      : backdropMode === 'dim'
        ? 'bg-black/55'
        : 'bg-black/35 backdrop-blur-[2px]'
    : backdropMode === 'dim'
      ? 'bg-[#06080D]/55'
      : backdropMode === 'blur' && !backdropSnapshot
        ? 'bg-[#06080D]/55'
        : 'bg-transparent';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Швидкий оверлей"
      data-testid="quick-overlay-root"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onContextMenu={(e) => {
        if (activeCategory) {
          e.preventDefault();
          handleBackToLine();
        }
      }}
      className={`fixed inset-0 z-50 overflow-hidden select-none ${rootBgClass}`}
    >
      {isStandaloneOverlay && backdropMode === 'blur' && backdropSnapshot && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        >
          <img
            src={backdropSnapshot}
            alt=""
            className="w-full h-full object-cover scale-105 blur-xl brightness-[0.55]"
            draggable={false}
          />
          <div className="absolute inset-0 bg-[#06080D]/25" />
        </div>
      )}
      {/* Top-Center Minimal Controls */}
      <div className="fixed top-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5">
        {activeCategory && (
          <button
            type="button"
            data-testid="overlay-back-btn"
            aria-label="Назад до лінії"
            onClick={handleBackToLine}
            className="w-10 h-10 rounded-full bg-[#131720]/85 border border-white/15 hover:border-[rgba(var(--siena-accent-rgb),0.7)] text-white/80 hover:text-white shadow-xl flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          data-testid="overlay-close-btn"
          aria-label="Закрити оверлей"
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-[#131720]/85 border border-white/15 hover:border-[rgba(var(--siena-accent-rgb),0.7)] text-white/80 hover:text-white shadow-xl flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)]"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Stage A: Vertical Center Line + Half-Screen Cursor-Revealed Category Panels */}
      {!activeCategory && (
        <>
          <div
            aria-hidden="true"
            data-testid="overlay-center-line"
            className="pointer-events-none fixed left-1/2 -translate-x-1/2 top-16 bottom-6 w-[2px] bg-gradient-to-b from-transparent via-[var(--siena-accent)] to-transparent shadow-[0_0_18px_rgba(var(--siena-accent-rgb),0.55)]"
          />

          <div
            data-testid="overlay-left-side"
            style={{
              opacity: leftReveal,
              transform: `translateX(${(1 - leftReveal) * 20}px)`,
              clipPath: `inset(0 0 0 ${(1 - leftReveal) * 100}%)`,
              pointerEvents: leftReveal > 0.08 ? 'auto' : 'none',
            }}
            className={`fixed left-6 right-[calc(50%+18px)] top-20 bottom-6 overflow-hidden transition-[opacity] duration-75 ${getSideContainerLayout(
              leftCategories.length
            )}`}
          >
            {leftCategories.map((cat) =>
              renderCategoryFrame(cat, 'left', leftCategories.length)
            )}
          </div>

          <div
            data-testid="overlay-right-side"
            style={{
              opacity: rightReveal,
              transform: `translateX(${-(1 - rightReveal) * 20}px)`,
              clipPath: `inset(0 ${(1 - rightReveal) * 100}% 0 0)`,
              pointerEvents: rightReveal > 0.08 ? 'auto' : 'none',
            }}
            className={`fixed left-[calc(50%+18px)] right-6 top-20 bottom-6 overflow-hidden transition-[opacity] duration-75 ${getSideContainerLayout(
              rightCategories.length
            )}`}
          >
            {rightCategories.map((cat) =>
              renderCategoryFrame(cat, 'right', rightCategories.length)
            )}
          </div>
        </>
      )}

      {/* Stage B: Floating Rounded-Corner Tiles (zero panel/box container) */}
      {activeCategory && (
        <div
          data-testid="overlay-tiles-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          className="fixed inset-0 pt-24 pb-14 px-12 flex justify-center overflow-y-auto overflow-x-hidden"
        >
          {activeCategory.items.length === 0 ? (
            isLoading ? null : (
              <div
                data-testid="overlay-empty-pill"
                className="my-auto px-4 py-2 rounded-full bg-[#131720]/85 border border-white/15 text-[13px] text-slate-200 shadow-xl"
              >
                У цій категорії ще немає елементів
              </div>
            )
          ) : (
            <div
              data-testid="overlay-tiles-grid"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  onClose();
                }
              }}
              className="my-auto max-w-4xl w-full py-6 px-4 flex flex-wrap items-center justify-center gap-6"
            >
              {activeCategory.items.map((item, index) => {
                const dedicatedIcon =
                  typeof item.iconDataUrl === 'string' &&
                  item.iconDataUrl.trim()
                    ? item.iconDataUrl.trim()
                    : null;
                const tileImageSrc = dedicatedIcon || item.coverDataUrl;
                const iconFrame = getAppIconFramePresentation(
                  { itemType: item.itemType, coverDataUrl: tileImageSrc },
                  iconFrameMode
                );
                const isWrapped = wrappedPosterIds.has(item.id);
                const shouldZoomInnerPoster =
                  isWrapped &&
                  (iconFrame.isBorderless || iconFrame.isObsidianBadge);
                const shouldRenderDynamicAmbient =
                  iconFrameMode === 'ambient_poster' && !isWrapped;
                const shouldRenderObsidianInset =
                  iconFrame.isObsidianBadge && !isWrapped;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`overlay-tile-${item.id}`}
                    onClick={() => {
                      void Promise.resolve(onLaunchItem(item)).finally(() => {
                        onClose();
                      });
                    }}
                    style={{
                      animationDelay: `${Math.min(index, 12) * 28}ms`,
                    }}
                    className="animate-siena-tile-in group flex flex-col items-center gap-2 focus-visible:outline-none"
                  >
                    <div
                      data-icon-frame={
                        iconFrame.isBorderless
                          ? 'borderless'
                          : iconFrame.useZoomCrop
                            ? 'obsidian_badge'
                            : 'ambient_poster'
                      }
                      className={`relative w-24 h-24 sm:w-28 sm:h-28 ${
                        iconFrame.isObsidianBadge
                          ? 'rounded-[21.5%]'
                          : 'rounded-2xl'
                      } overflow-hidden transition-all duration-150 group-hover:scale-105 ${
                        iconFrame.isBorderless
                          ? `bg-transparent shadow-[0_14px_34px_rgba(0,0,0,0.65)] ring-0 ${
                              item.isMissing
                                ? 'ring-2 ring-rose-500/75'
                                : 'group-focus-visible:ring-2 group-focus-visible:ring-[var(--siena-accent)]'
                            }`
                          : `shadow-[0_14px_34px_rgba(0,0,0,0.65)] ring-1 group-focus-visible:ring-2 group-focus-visible:ring-[var(--siena-accent)] ${
                              iconFrame.isObsidianBadge
                                ? 'bg-[#121723]'
                                : 'bg-[#131720]/90'
                            } ${
                              item.isMissing
                                ? 'ring-rose-500/60 group-hover:ring-2 group-hover:ring-rose-400'
                                : iconFrame.isObsidianBadge
                                  ? 'ring-white/[0.14] group-hover:ring-2 group-hover:ring-[var(--siena-accent)]'
                                  : 'ring-white/15 group-hover:ring-2 group-hover:ring-[var(--siena-accent)]'
                            }`
                      }`}
                    >
                      {tileImageSrc ? (
                        shouldRenderDynamicAmbient ? (
                          <div className="relative w-full h-full flex items-center justify-center bg-[#0D1017]">
                            <img
                              src={tileImageSrc}
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-125 blur-xl opacity-55"
                            />
                            <div className="relative z-10 w-[64%] h-[64%] rounded-[22%] bg-[#121723]/90 ring-1 ring-white/[0.14] shadow-[0_8px_20px_rgba(0,0,0,0.55)] p-[10%] flex items-center justify-center overflow-hidden">
                              <img
                                src={tileImageSrc}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                onLoad={(e) => {
                                  if (
                                    isWrappedIconPoster(
                                      e.currentTarget,
                                      tileImageSrc
                                    ) &&
                                    !wrappedPosterIds.has(item.id)
                                  ) {
                                    setWrappedPosterIds((prev) =>
                                      new Set(prev).add(item.id)
                                    );
                                  }
                                }}
                                className={`w-full h-full object-cover rounded-[18%] ${
                                  item.isMissing ? 'opacity-50 grayscale-[40%]' : ''
                                }`}
                              />
                            </div>
                          </div>
                        ) : shouldRenderObsidianInset ? (
                          <div className="w-full h-full p-[16%] flex items-center justify-center bg-[#121723]">
                            <img
                              src={tileImageSrc}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              onLoad={(e) => {
                                if (
                                  isWrappedIconPoster(
                                    e.currentTarget,
                                    tileImageSrc
                                  ) &&
                                  !wrappedPosterIds.has(item.id)
                                ) {
                                  setWrappedPosterIds((prev) =>
                                    new Set(prev).add(item.id)
                                  );
                                }
                              }}
                              className={`w-full h-full object-cover rounded-[18%] ${
                                item.isMissing ? 'opacity-50 grayscale-[40%]' : ''
                              }`}
                            />
                          </div>
                        ) : (
                          <img
                            src={tileImageSrc}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            onLoad={(e) => {
                              if (
                                isWrappedIconPoster(
                                  e.currentTarget,
                                  tileImageSrc
                                ) &&
                                !wrappedPosterIds.has(item.id)
                              ) {
                                setWrappedPosterIds((prev) =>
                                  new Set(prev).add(item.id)
                                );
                              }
                            }}
                            className={`w-full h-full object-cover object-center ${
                              shouldZoomInnerPoster
                                ? 'scale-[1.84] origin-center'
                                : ''
                            } ${item.isMissing ? 'opacity-50 grayscale-[40%]' : ''}`}
                          />
                        )
                      ) : (
                        <div
                          className={`w-full h-full flex items-center justify-center ${
                            iconFrame.isObsidianBadge
                              ? 'bg-[#121723]'
                              : 'bg-gradient-to-br from-[#1C2333] to-[#0E121B]'
                          }`}
                        >
                          {item.itemType === 'app' ? (
                            <AppWindow
                              className={
                                iconFrame.isObsidianBadge
                                  ? 'w-11 h-11 sm:w-12 sm:h-12 text-[rgba(var(--siena-accent-rgb),0.85)]'
                                  : 'w-8 h-8 text-[rgba(var(--siena-accent-rgb),0.8)]'
                              }
                              aria-hidden="true"
                            />
                          ) : (
                            <Gamepad2
                              className="w-8 h-8 text-[rgba(var(--siena-accent-rgb),0.8)]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      )}
                    </div>
                    <span className="max-w-[116px] truncate text-[12.5px] font-medium text-white/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] group-hover:text-[var(--siena-accent-light)] transition-colors">
                      {item.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
