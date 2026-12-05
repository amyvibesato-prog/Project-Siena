import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, AppWindow, Gamepad2, Search, X } from 'lucide-react';
import type {
  CustomCategory,
  DirectOverlayPlacement,
  DirectOverlaySearchPosition,
  DirectOverlaySourceType,
  GameProject,
  IconFrameMode,
  LibrarySortOrder,
  OverlayBackdropMode,
} from '../types/bridge';
import {
  getAppIconFramePresentation,
  isWrappedIconPoster,
} from '../utils/appIcons';
import {
  DIRECT_DOCK_EDGE_MARGIN_BOTTOM,
  DIRECT_DOCK_EDGE_MARGIN_TOP,
  DIRECT_DOCK_EDGE_MARGIN_X,
  type Point2D,
  type RowBoundsLike,
  computeCenterSearchTileAdjustment,
  computeDebouncedCenterSearchOffset,
  computeDirectDockBleed,
  computeDirectDockLayout,
  computeTileProximityTransform,
  resolveDirectDockItems,
  searchGlobalOverlayCatalog,
} from '../utils/overlay';

interface DirectDockOverlayViewProps {
  items: GameProject[];
  customCategories: CustomCategory[];
  sourceType: DirectOverlaySourceType;
  categoryId: string;
  customItemIds: string[];
  placement: DirectOverlayPlacement;
  showSearch: boolean;
  searchPosition: DirectOverlaySearchPosition;
  columns?: number;
  rows?: number;
  tileSize?: number;
  tileGap?: number;
  showLabels?: boolean;
  iconFrameMode?: IconFrameMode;
  sortOrder?: LibrarySortOrder;
  backdropMode?: OverlayBackdropMode;
  isStandaloneOverlay?: boolean;
  isLoading?: boolean;
  onLaunchItem: (item: GameProject) => Promise<void> | void;
  onClose: () => void;
}

interface TileAnimState {
  originX: number;
  originY: number;
  scale: number;
  rotateX: number;
  rotateY: number;
  translateX: number;
  translateY: number;
  wasIdle: boolean;
}

const DEFAULT_ANIM_STATE: TileAnimState = {
  originX: 50,
  originY: 50,
  scale: 1,
  rotateX: 0,
  rotateY: 0,
  translateX: 0,
  translateY: 0,
  wasIdle: true,
};

const LERP_FACTOR = 0.24;
const SEARCH_NUDGE_LERP_FACTOR = 0.16;
const SCROLL_SETTLE_DEBOUNCE_MS = 700;
const EPSILON = 0.002;

function lerp(current: number, target: number, alpha: number): number {
  return current + (target - current) * alpha;
}

export const DirectDockOverlayView: React.FC<DirectDockOverlayViewProps> = ({
  items,
  customCategories,
  sourceType,
  categoryId,
  customItemIds,
  placement,
  showSearch,
  searchPosition,
  columns = 0,
  rows = 0,
  tileSize = 96,
  tileGap,
  showLabels = true,
  iconFrameMode = 'ambient_poster',
  sortOrder = 'recent',
  backdropMode = 'transparent',
  isStandaloneOverlay = false,
  isLoading = false,
  onLaunchItem,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [wrappedPosterIds, setWrappedPosterIds] = useState<Set<string>>(
    () => new Set()
  );
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const wasSearchFocusedRef = useRef(false);

  const centerSearchActiveRef = useRef(false);
  centerSearchActiveRef.current = showSearch && searchPosition === 'center';

  const searchOffsetTargetRef = useRef(0);
  const searchOffsetCurrentRef = useRef(0);
  const scrollSettleTimerRef = useRef<number | null>(null);

  const slotRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const visualRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const boxRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const animStatesRef = useRef<Map<string, TileAnimState>>(new Map());
  const pointerRef = useRef<Point2D | null>(null);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () =>
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const dockItems = useMemo(
    () =>
      resolveDirectDockItems(
        { sourceType, categoryId, customItemIds },
        items,
        customCategories,
        sortOrder
      ),
    [sourceType, categoryId, customItemIds, items, customCategories, sortOrder]
  );

  const isSearching = showSearch && searchQuery.trim().length > 0;

  const searchResults = useMemo(() => {
    if (!isSearching) return [];
    return searchGlobalOverlayCatalog(
      searchQuery,
      items,
      customCategories,
      sortOrder
    );
  }, [isSearching, searchQuery, items, customCategories, sortOrder]);

  const displayedItems = isSearching ? searchResults : dockItems;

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

  const stopAnimationLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const clearScrollSettleTimer = useCallback(() => {
    if (scrollSettleTimerRef.current !== null) {
      window.clearTimeout(scrollSettleTimerRef.current);
      scrollSettleTimerRef.current = null;
    }
  }, []);

  const stepPhysics = useCallback(() => {
    const cursor = pointerRef.current;
    const tileAlpha = LERP_FACTOR;
    const nudgeAlpha = SEARCH_NUDGE_LERP_FACTOR;

    let needsAnotherFrame = false;

    // 1. Smoothly lerp fixed center search bar toward its debounced inter-row gap offset (±44px)
    const searchEl = searchContainerRef.current;
    let searchRect: DOMRect | null = null;
    if (centerSearchActiveRef.current && searchEl) {
      const targetOffsetY = searchOffsetTargetRef.current;
      const nextOffsetY = lerp(
        searchOffsetCurrentRef.current,
        targetOffsetY,
        nudgeAlpha
      );
      const searchSettled = Math.abs(nextOffsetY - targetOffsetY) < 0.05;
      const finalOffsetY = searchSettled ? targetOffsetY : nextOffsetY;
      searchOffsetCurrentRef.current = finalOffsetY;

      searchEl.style.transform =
        Math.abs(finalOffsetY) < 0.05
          ? 'translate3d(0px, 0px, 0px)'
          : `translate3d(0px, ${finalOffsetY.toFixed(2)}px, 0px)`;
      searchEl.dataset.searchNudgeY = finalOffsetY.toFixed(1);

      searchRect = searchEl.getBoundingClientRect();
      if (!searchSettled) {
        needsAnotherFrame = true;
      }
    } else if (searchEl) {
      searchOffsetTargetRef.current = 0;
      searchOffsetCurrentRef.current = 0;
      searchEl.style.transform = '';
      searchEl.dataset.searchNudgeY = '0.0';
    }

    const gridRect =
      searchRect && gridRef.current
        ? gridRef.current.getBoundingClientRect()
        : null;

    // 2. Apply side-tile scaling beside center search + 85px cursor-proximity & 1.16x hover on 100% interactive tiles
    slotRefs.current.forEach((slotEl, id) => {
      const visualEl = visualRefs.current.get(id);
      if (!visualEl) return;

      const boxEl = boxRefs.current.get(id);
      const rect = slotEl.getBoundingClientRect();

      const centerAdj = computeCenterSearchTileAdjustment(
        rect,
        searchRect,
        gridRect
      );
      const proximityTarget = computeTileProximityTransform(cursor, rect);

      let centerTranslateY = centerAdj.translateY;
      if (
        searchRect &&
        gridRect &&
        centerAdj.zone !== 'side-left' &&
        centerAdj.zone !== 'side-right'
      ) {
        const tileCenterX = rect.left + rect.width / 2;
        if (
          tileCenterX >= searchRect.left &&
          tileCenterX <= searchRect.left + searchRect.width
        ) {
          const verticalClearancePx = 18;
          const tileCenterY = rect.top + rect.height / 2;
          const searchCenterY = searchRect.top + searchRect.height / 2;
          if (tileCenterY < searchCenterY) {
            const overlapTop = rect.bottom - (searchRect.top - verticalClearancePx);
            if (overlapTop > 0 && rect.top < searchRect.bottom + verticalClearancePx) {
              centerTranslateY = -Math.min(28, overlapTop * 0.75);
            }
          } else {
            const overlapBottom = searchRect.bottom + verticalClearancePx - rect.top;
            if (overlapBottom > 0 && rect.bottom > searchRect.top - verticalClearancePx) {
              centerTranslateY = Math.min(28, overlapBottom * 0.75);
            }
          }
        }
      }

      const targetScale = proximityTarget.scale * centerAdj.scale;
      const targetTx = proximityTarget.translateX + centerAdj.translateX;
      const targetTy = proximityTarget.translateY + centerTranslateY;
      const targetRotateX = proximityTarget.rotateX;
      const targetRotateY = proximityTarget.rotateY;
      const targetOriginX = proximityTarget.originX;
      const targetOriginY = proximityTarget.originY;
      const targetZIndex =
        proximityTarget.mode === 'hover' ? 25 : proximityTarget.zIndex;

      const prev = animStatesRef.current.get(id) ?? { ...DEFAULT_ANIM_STATE };

      let nextOriginX = lerp(prev.originX, targetOriginX, tileAlpha);
      let nextOriginY = lerp(prev.originY, targetOriginY, tileAlpha);
      if (prev.wasIdle && proximityTarget.mode === 'proximity') {
        nextOriginX = targetOriginX;
        nextOriginY = targetOriginY;
      }

      const nextScale = lerp(prev.scale, targetScale, tileAlpha);
      const nextRotateX = lerp(prev.rotateX, targetRotateX, tileAlpha);
      const nextRotateY = lerp(prev.rotateY, targetRotateY, tileAlpha);
      const nextTx = lerp(prev.translateX, targetTx, tileAlpha);
      const nextTy = lerp(prev.translateY, targetTy, tileAlpha);

      const settled =
        Math.abs(nextScale - targetScale) < EPSILON &&
        Math.abs(nextRotateX - targetRotateX) < 0.05 &&
        Math.abs(nextRotateY - targetRotateY) < 0.05 &&
        Math.abs(nextTx - targetTx) < 0.05 &&
        Math.abs(nextTy - targetTy) < 0.05 &&
        Math.abs(nextOriginX - targetOriginX) < 0.2 &&
        Math.abs(nextOriginY - targetOriginY) < 0.2;

      const finalOriginX = settled ? targetOriginX : nextOriginX;
      const finalOriginY = settled ? targetOriginY : nextOriginY;
      const finalScale = settled ? targetScale : nextScale;
      const finalRotateX = settled ? targetRotateX : nextRotateX;
      const finalRotateY = settled ? targetRotateY : nextRotateY;
      const finalTx = settled ? targetTx : nextTx;
      const finalTy = settled ? targetTy : nextTy;

      const isPureIdle =
        proximityTarget.mode === 'idle' &&
        centerAdj.zone === 'outside-band' &&
        Math.abs(centerTranslateY) < 0.05 &&
        settled;

      animStatesRef.current.set(id, {
        originX: finalOriginX,
        originY: finalOriginY,
        scale: finalScale,
        rotateX: finalRotateX,
        rotateY: finalRotateY,
        translateX: finalTx,
        translateY: finalTy,
        wasIdle: isPureIdle,
      });

      visualEl.style.transformOrigin = `${finalOriginX.toFixed(1)}% ${finalOriginY.toFixed(1)}%`;
      visualEl.style.transform = isPureIdle
        ? 'perspective(700px) translate3d(0px, 0px, 0px) scale(1) rotateX(0deg) rotateY(0deg)'
        : `perspective(700px) translate3d(${finalTx.toFixed(2)}px, ${finalTy.toFixed(2)}px, 0px) scale(${finalScale.toFixed(4)}) rotateX(${finalRotateX.toFixed(2)}deg) rotateY(${finalRotateY.toFixed(2)}deg)`;
      visualEl.style.opacity = '1';
      visualEl.style.pointerEvents = '';
      slotEl.style.pointerEvents = '';

      slotEl.style.zIndex = String(targetZIndex);
      visualEl.dataset.proximityMode = proximityTarget.mode;
      visualEl.dataset.searchZone = centerAdj.zone;
      visualEl.dataset.searchFactor = centerAdj.verticalFactor.toFixed(2);
      visualEl.dataset.searchPushY = centerTranslateY.toFixed(1);
      visualEl.dataset.tileScale = finalScale.toFixed(3);

      if (boxEl) {
        if (proximityTarget.mode === 'hover') {
          boxEl.style.boxShadow =
            '0 18px 40px rgba(0, 0, 0, 0.72), 0 0 0 2px rgba(var(--siena-accent-rgb), 0.92), 0 0 26px rgba(var(--siena-accent-rgb), 0.35)';
        } else if (proximityTarget.mode === 'proximity') {
          const glowAlpha = (0.18 + proximityTarget.proximity * 0.45).toFixed(
            2
          );
          boxEl.style.boxShadow = `0 16px 36px rgba(0, 0, 0, 0.68), 0 0 0 1.5px rgba(var(--siena-accent-rgb), ${glowAlpha})`;
        } else {
          boxEl.style.boxShadow = '';
        }
      }

      if (!settled) {
        needsAnotherFrame = true;
      }
    });

    if (needsAnotherFrame) {
      rafIdRef.current = window.requestAnimationFrame(stepPhysics);
    } else {
      rafIdRef.current = null;
    }
  }, []);

  const ensureLoopRunning = useCallback(() => {
    if (rafIdRef.current === null) {
      rafIdRef.current = window.requestAnimationFrame(stepPhysics);
    }
  }, [stepPhysics]);

  const computeAndScheduleCenterNudge = useCallback(() => {
    if (!centerSearchActiveRef.current) {
      searchOffsetTargetRef.current = 0;
      ensureLoopRunning();
      return;
    }

    const searchEl = searchContainerRef.current;
    const gridEl = gridRef.current;
    if (!searchEl || !gridEl) {
      searchOffsetTargetRef.current = 0;
      ensureLoopRunning();
      return;
    }

    const sRect = searchEl.getBoundingClientRect();
    const gRect = gridEl.getBoundingClientRect();
    if (
      gRect.left >= sRect.right + 14 ||
      gRect.right <= sRect.left - 14 ||
      slotRefs.current.size === 0
    ) {
      searchOffsetTargetRef.current = 0;
      ensureLoopRunning();
      return;
    }

    // Group tile slots into visual rows by un-transformed slot top Y
    const rawSlots: Array<{ top: number; bottom: number }> = [];
    slotRefs.current.forEach((slotEl) => {
      const r = slotEl.getBoundingClientRect();
      if (r.height > 0) {
        rawSlots.push({ top: r.top, bottom: r.bottom });
      }
    });
    rawSlots.sort((a, b) => a.top - b.top);

    const groupedRows: RowBoundsLike[] = [];
    for (const slot of rawSlots) {
      const prevRow = groupedRows[groupedRows.length - 1];
      if (prevRow && Math.abs(slot.top - prevRow.top) <= 12) {
        prevRow.top = Math.min(prevRow.top, slot.top);
        prevRow.bottom = Math.max(prevRow.bottom, slot.bottom);
        prevRow.centerY = (prevRow.top + prevRow.bottom) / 2;
      } else {
        groupedRows.push({
          top: slot.top,
          bottom: slot.bottom,
          centerY: (slot.top + slot.bottom) / 2,
        });
      }
    }

    const viewportCenterY =
      typeof window !== 'undefined' ? window.innerHeight / 2 : 450;

    searchOffsetTargetRef.current = computeDebouncedCenterSearchOffset(
      groupedRows,
      viewportCenterY,
      sRect.height || 46
    );
    ensureLoopRunning();
  }, [ensureLoopRunning]);

  useEffect(() => {
    return () => {
      stopAnimationLoop();
      clearScrollSettleTimer();
    };
  }, [stopAnimationLoop, clearScrollSettleTimer]);

  const layout = useMemo(
    () =>
      computeDirectDockLayout({
        viewportWidth: viewportSize.width,
        viewportHeight: viewportSize.height,
        placement,
        requestedColumns: columns,
        requestedRows: rows,
        tileSize,
        tileGap,
        itemCount: displayedItems.length,
        showSearch,
        searchPosition,
        isSearching,
      }),
    [
      viewportSize.width,
      viewportSize.height,
      placement,
      columns,
      rows,
      tileSize,
      tileGap,
      displayedItems.length,
      showSearch,
      searchPosition,
      isSearching,
    ]
  );

  // Settle initial nudge on open and whenever layout/search parameters change
  useEffect(() => {
    const activeIds = new Set(displayedItems.map((i) => i.id));
    animStatesRef.current.forEach((_state, id) => {
      if (!activeIds.has(id)) {
        animStatesRef.current.delete(id);
      }
    });
    clearScrollSettleTimer();
    const frameId = window.requestAnimationFrame(() => {
      computeAndScheduleCenterNudge();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [
    displayedItems,
    showSearch,
    searchPosition,
    placement,
    columns,
    rows,
    tileSize,
    showLabels,
    viewportSize,
    clearScrollSettleTimer,
    computeAndScheduleCenterNudge,
  ]);

  useEffect(() => {
    if (
      wasSearchFocusedRef.current &&
      searchInputRef.current &&
      document.activeElement !== searchInputRef.current
    ) {
      searchInputRef.current.focus();
    }
  }, [isSearching]);

  // While actively scrolling, hold search offset steady and part rows smoothly;
  // ~700ms after scroll settles, compute the nearest inter-row gap nudge (±44px).
  const handleDockScroll = useCallback(() => {
    ensureLoopRunning();
    if (!centerSearchActiveRef.current) return;

    clearScrollSettleTimer();
    scrollSettleTimerRef.current = window.setTimeout(() => {
      scrollSettleTimerRef.current = null;
      computeAndScheduleCenterNudge();
    }, SCROLL_SETTLE_DEBOUNCE_MS);
  }, [ensureLoopRunning, clearScrollSettleTimer, computeAndScheduleCenterNudge]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerRef.current = { x: e.clientX, y: e.clientY };
    ensureLoopRunning();
  };

  const handlePointerLeave = () => {
    pointerRef.current = null;
    ensureLoopRunning();
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchResults.length > 0) {
      e.preventDefault();
      void Promise.resolve(onLaunchItem(searchResults[0])).finally(() => {
        onClose();
      });
    }
  };

  const { clampedTileSize, tileGapPx } = layout;
  const tileRadiusClass =
    clampedTileSize < 72
      ? 'rounded-xl'
      : clampedTileSize > 116
        ? 'rounded-[20px]'
        : 'rounded-2xl';
  const tileLabelFontPx =
    clampedTileSize < 72 ? 11 : clampedTileSize > 116 ? 13 : 12;
  const fallbackIconPx = Math.max(20, Math.round(clampedTileSize * 0.3));
  const obsidianFallbackIconPx = Math.max(
    26,
    Math.round(clampedTileSize * 0.44)
  );

  const hasTopCenterSearch = showSearch && searchPosition === 'top-center';
  const hasBottomCenterSearch = showSearch && searchPosition === 'bottom-center';

  const closeBtnPositionClass = hasTopCenterSearch
    ? 'fixed top-6 right-6 z-40'
    : 'fixed top-5 right-6 z-40';

  const registerSlotRef = (id: string, el: HTMLDivElement | null) => {
    if (el) {
      slotRefs.current.set(id, el);
    } else {
      slotRefs.current.delete(id);
    }
  };

  const registerVisualRef = (id: string, el: HTMLButtonElement | null) => {
    if (el) {
      visualRefs.current.set(id, el);
    } else {
      visualRefs.current.delete(id);
    }
  };

  const registerBoxRef = (id: string, el: HTMLDivElement | null) => {
    if (el) {
      boxRefs.current.set(id, el);
    } else {
      boxRefs.current.delete(id);
    }
  };

  const topBound = hasTopCenterSearch ? 12 : DIRECT_DOCK_EDGE_MARGIN_TOP;
  const bottomBound = hasBottomCenterSearch ? 12 : DIRECT_DOCK_EDGE_MARGIN_BOTTOM;
  const isSideDockWithCenterSearch =
    !isSearching &&
    showSearch &&
    searchPosition === 'center' &&
    viewportSize.width >= 960 &&
    (placement === 'left' || placement === 'right');
  const outerFrameInsetX = Math.min(DIRECT_DOCK_EDGE_MARGIN_X, 16);
  const availableFrameHeight = Math.max(
    120,
    viewportSize.height - topBound - bottomBound
  );
  const maxOuterFrameWidth = isSideDockWithCenterSearch
    ? Math.max(clampedTileSize + 44, Math.floor(viewportSize.width / 2) - 252 - outerFrameInsetX)
    : Math.max(clampedTileSize + 44, viewportSize.width - outerFrameInsetX * 2);

  const bleed = useMemo(
    () =>
      computeDirectDockBleed({
        clampedTileSize,
        tileGapPx,
        effectiveColumns: layout.effectiveColumns,
        itemCount: displayedItems.length,
        requestedRows: rows,
        showLabels,
        showSearch,
        searchPosition,
        hasTopCenterSearch,
        hasBottomCenterSearch,
        isSearching,
        availableHeightPx: availableFrameHeight,
        gridWidthPx: layout.gridWidthPx,
        maxOuterWidthPx: maxOuterFrameWidth,
      }),
    [
      clampedTileSize,
      tileGapPx,
      layout.effectiveColumns,
      displayedItems.length,
      rows,
      showLabels,
      showSearch,
      searchPosition,
      hasTopCenterSearch,
      hasBottomCenterSearch,
      isSearching,
      availableFrameHeight,
      layout.gridWidthPx,
      maxOuterFrameWidth,
    ]
  );

  // Fixed horizontal bounds so tiles never overflow horizontally or trigger horizontal scrollbars,
  // while leaving generous bleed inset for 1.16x hover scale, 3D tilt, and ambient glow rings.
  const dockFrameStyle = useMemo<React.CSSProperties>(() => {
    const base: React.CSSProperties = {
      position: 'fixed',
      left: `${outerFrameInsetX}px`,
      right: `${outerFrameInsetX}px`,
      top: `${topBound}px`,
      bottom: `${bottomBound}px`,
    };

    if (isSideDockWithCenterSearch) {
      if (placement === 'left') {
        return {
          ...base,
          right: 'calc(50vw + 252px)',
        };
      }
      if (placement === 'right') {
        return {
          ...base,
          left: 'calc(50vw + 252px)',
        };
      }
    }

    return base;
  }, [
    outerFrameInsetX,
    topBound,
    bottomBound,
    isSideDockWithCenterSearch,
    placement,
  ]);

  const dockFrameAlignClasses = useMemo(() => {
    if (isSearching) {
      if (searchPosition === 'bottom-center') {
        return 'flex items-end justify-center pointer-events-none';
      }
      return 'flex items-start justify-center pointer-events-none';
    }

    switch (placement) {
      case 'left':
        return 'flex items-start justify-start pointer-events-none';
      case 'right':
        return 'flex items-start justify-end pointer-events-none';
      case 'top':
        return 'flex items-start justify-center pointer-events-none';
      case 'bottom':
        return 'flex items-end justify-center pointer-events-none';
      case 'center':
      default:
        return 'flex items-center justify-center pointer-events-none';
    }
  }, [isSearching, searchPosition, placement]);

  // Fixed-column grid style (strict column width = clampedTileSize; never overflows configured max width)
  const gridStyle = useMemo<React.CSSProperties>(() => {
    return {
      display: 'grid',
      gridTemplateColumns: `repeat(${layout.effectiveColumns}, ${clampedTileSize}px)`,
      gridAutoFlow: 'row',
      justifyItems: 'center',
      alignItems: 'start',
      gap: `${tileGapPx}px`,
      width: `${layout.gridWidthPx}px`,
      maxWidth: '100%',
    };
  }, [layout.effectiveColumns, layout.gridWidthPx, clampedTileSize, tileGapPx]);

  const scrollContainerMaxHeight = useMemo<string | undefined>(() => {
    if (!bleed.needsScroll || bleed.maxHeightPx === null) {
      return undefined;
    }
    return `min(100%, ${bleed.maxHeightPx}px)`;
  }, [bleed.needsScroll, bleed.maxHeightPx]);

  const fixedSearchPositionClasses = useMemo(() => {
    switch (searchPosition) {
      case 'center':
        return 'fixed z-30 left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 w-[min(360px,calc(100vw-6rem))]';
      case 'bottom-center':
        return 'fixed z-30 left-1/2 -translate-x-1/2 bottom-6 w-[min(380px,calc(100vw-6rem))]';
      case 'top-center':
      default:
        return 'fixed z-30 left-1/2 -translate-x-1/2 top-6 w-[min(380px,calc(100vw-7rem))]';
    }
  }, [searchPosition]);

  const renderTile = (item: GameProject, index: number) => {
    const dedicatedIcon =
      typeof item.iconDataUrl === 'string' && item.iconDataUrl.trim()
        ? item.iconDataUrl.trim()
        : null;
    const tileImageSrc = dedicatedIcon || item.coverDataUrl;
    const iconFrame = getAppIconFramePresentation(
      { itemType: item.itemType, coverDataUrl: tileImageSrc },
      iconFrameMode
    );
    const isWrapped = wrappedPosterIds.has(item.id);
    const shouldZoomInnerPoster =
      isWrapped && (iconFrame.isBorderless || iconFrame.isObsidianBadge);
    const shouldRenderDynamicAmbient =
      iconFrameMode === 'ambient_poster' && !isWrapped;
    const shouldRenderObsidianInset =
      iconFrame.isObsidianBadge && !isWrapped;
    const tileFallbackIconPx = iconFrame.isObsidianBadge
      ? obsidianFallbackIconPx
      : fallbackIconPx;
    const tileBoxRadiusClass = iconFrame.isObsidianBadge
      ? 'rounded-[21.5%]'
      : tileRadiusClass;

    return (
      <div
        key={item.id}
        ref={(el) => registerSlotRef(item.id, el)}
        data-testid={`direct-overlay-slot-${item.id}`}
        style={{ width: `${clampedTileSize}px` }}
        className="relative pointer-events-auto shrink-0"
      >
        <button
          ref={(el) => registerVisualRef(item.id, el)}
          type="button"
          data-testid={`direct-overlay-tile-${item.id}`}
          data-proximity-mode="idle"
          aria-label={item.name}
          title={showLabels ? undefined : item.name}
          onClick={() => {
            void Promise.resolve(onLaunchItem(item)).finally(() => {
              onClose();
            });
          }}
          style={{ willChange: 'transform', width: `${clampedTileSize}px` }}
          className="group focus-visible:outline-none block"
        >
          <div
            style={{
              animationDelay: `${Math.min(index, 14) * 24}ms`,
            }}
            className="animate-siena-tile-in flex flex-col items-center gap-1.5 w-full"
          >
            <div
              ref={(el) => registerBoxRef(item.id, el)}
              data-icon-frame={
                iconFrame.isBorderless
                  ? 'borderless'
                  : iconFrame.useZoomCrop
                    ? 'obsidian_badge'
                    : 'ambient_poster'
              }
              style={{
                width: `${clampedTileSize}px`,
                height: `${clampedTileSize}px`,
              }}
              className={`relative ${tileBoxRadiusClass} overflow-hidden transition-shadow duration-150 ${
                iconFrame.isBorderless
                  ? `bg-transparent shadow-[0_14px_34px_rgba(0,0,0,0.65)] ring-0 ${
                      item.isMissing
                        ? 'ring-2 ring-rose-500/75'
                        : 'group-focus-visible:ring-2 group-focus-visible:ring-[var(--siena-accent)]'
                    }`
                  : `shadow-[0_14px_34px_rgba(0,0,0,0.65)] ring-1 group-focus-visible:ring-2 group-focus-visible:ring-[var(--siena-accent)] ${
                      iconFrame.isObsidianBadge ? 'bg-[#121723]' : 'bg-[#131720]/90'
                    } ${
                      item.isMissing
                        ? 'ring-rose-500/65'
                        : iconFrame.isObsidianBadge
                          ? 'ring-white/[0.14]'
                          : 'ring-white/15'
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
                        draggable={false}
                        onLoad={(e) => {
                          if (
                            isWrappedIconPoster(e.currentTarget, tileImageSrc) &&
                            !wrappedPosterIds.has(item.id)
                          ) {
                            setWrappedPosterIds((prev) => new Set(prev).add(item.id));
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
                      draggable={false}
                      onLoad={(e) => {
                        if (
                          isWrappedIconPoster(e.currentTarget, tileImageSrc) &&
                          !wrappedPosterIds.has(item.id)
                        ) {
                          setWrappedPosterIds((prev) => new Set(prev).add(item.id));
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
                    draggable={false}
                    onLoad={(e) => {
                      if (
                        isWrappedIconPoster(e.currentTarget, tileImageSrc) &&
                        !wrappedPosterIds.has(item.id)
                      ) {
                        setWrappedPosterIds((prev) => new Set(prev).add(item.id));
                      }
                    }}
                    className={`w-full h-full object-cover object-center ${
                      shouldZoomInnerPoster ? 'scale-[1.84] origin-center' : ''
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
                      style={{
                        width: `${tileFallbackIconPx}px`,
                        height: `${tileFallbackIconPx}px`,
                      }}
                      className="text-[rgba(var(--siena-accent-rgb),0.85)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Gamepad2
                      style={{
                        width: `${tileFallbackIconPx}px`,
                        height: `${tileFallbackIconPx}px`,
                      }}
                      className="text-[rgba(var(--siena-accent-rgb),0.85)]"
                      aria-hidden="true"
                    />
                  )}
                </div>
              )}
            </div>
          {showLabels && (
            <span
              data-testid={`direct-overlay-label-${item.id}`}
              style={{
                maxWidth: `${clampedTileSize}px`,
                fontSize: `${tileLabelFontPx}px`,
              }}
              className="w-full text-center truncate font-medium text-white/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] group-hover:text-[var(--siena-accent-light)] transition-colors"
            >
              {item.name}
            </span>
          )}
        </div>
      </button>
    </div>
    );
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
      aria-label="Швидка панель ярликів"
      data-testid="direct-overlay-root"
      data-placement={placement}
      onPointerEnter={handlePointerMove}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={handleBackdropClick}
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
      {/* Minimal Floating Close Control */}
      <button
        type="button"
        data-testid="direct-overlay-close-btn"
        aria-label="Закрити швидку панель"
        onClick={onClose}
        className={`${closeBtnPositionClass} w-10 h-10 rounded-full bg-[#131720]/85 border border-white/15 hover:border-[rgba(var(--siena-accent-rgb),0.7)] text-white/80 hover:text-white shadow-xl flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)]`}
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>

      {/* Subtle Width-Clamp Notice if requested layout exceeded fixed width */}
      {layout.exceedsWidth && (
        <div
          data-testid="direct-overlay-width-notice"
          className={`pointer-events-none fixed left-6 z-40 max-w-[calc(100vw-8rem)] inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#131720]/95 border border-[rgba(var(--siena-accent-rgb),0.45)] text-[11.5px] text-[var(--siena-accent-light)] shadow-lg ${
            hasTopCenterSearch ? 'bottom-3' : 'top-5'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {layout.exceedsReason === 'columns'
              ? `Задано ${columns} стовп., але вміщується ${layout.effectiveColumns} — зменште стовпці або розмір ярлика`
              : `Ширина зафіксована на ${layout.effectiveColumns} стовп. — зменште розмір ярлика або збільште стрічки`}
          </span>
        </div>
      )}

      {/* Fixed Non-Scrolling Search Bar (nudges ±44px after scroll settles when centered) */}
      {showSearch && (
        <div
          ref={searchContainerRef}
          data-testid="direct-overlay-search-container"
          data-search-position={searchPosition}
          data-search-nudge-y="0.0"
          style={{ willChange: searchPosition === 'center' ? 'transform' : undefined }}
          className={`pointer-events-auto ${fixedSearchPositionClasses}`}
        >
          <div className="relative flex items-center rounded-2xl bg-[#10141C]/92 backdrop-blur-md border border-white/15 focus-within:border-[rgba(var(--siena-accent-rgb),0.8)] shadow-[0_16px_42px_rgba(0,0,0,0.68)] transition-colors">
            <Search
              className="w-4 h-4 text-[var(--siena-accent)] shrink-0 ml-3.5"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => {
                wasSearchFocusedRef.current = true;
              }}
              onBlur={() => {
                wasSearchFocusedRef.current = false;
              }}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              data-testid="direct-overlay-search-input"
              aria-label="Пошук по каталогу Project Siena"
              placeholder="Пошук по каталогу Project Siena..."
              className="w-full min-w-0 bg-transparent px-2.5 py-2.5 text-[13px] text-slate-100 placeholder:text-[#8B94A6] focus:outline-none"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                data-testid="direct-overlay-search-clear"
                aria-label="Очистити пошук"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                className="mr-2 w-6 h-6 rounded-full flex items-center justify-center text-[#8B94A6] hover:text-slate-100 hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Viewport-bounded Fixed-Width Vertical-Scrollable Dock / Search Grid */}
      <div
        data-testid={
          isSearching ? 'direct-overlay-search-results' : 'direct-overlay-dock'
        }
        data-requested-columns={columns}
        data-effective-columns={layout.effectiveColumns}
        data-max-columns={layout.maxFittingColumns}
        data-width-exceeded={layout.exceedsWidth ? 'true' : 'false'}
        data-rows={rows}
        data-tile-size={clampedTileSize}
        data-show-labels={showLabels ? 'true' : 'false'}
        style={dockFrameStyle}
        onClick={handleBackdropClick}
        className={dockFrameAlignClasses}
      >
        {displayedItems.length === 0 ? (
          isLoading ? null : (
            <div
              data-testid="direct-overlay-empty-pill"
              className={`pointer-events-auto px-4 py-2 rounded-full bg-[#131720]/85 border border-white/15 text-[13px] text-slate-200 shadow-xl ${
                showSearch && searchPosition === 'center' ? 'mt-24' : ''
              }`}
            >
              {isSearching
                ? 'Нічого не знайдено у каталозі'
                : sourceType === 'custom_list'
                  ? 'У власному списку ще не вибрано ярликів'
                  : 'У вибраній категорії ще немає елементів'}
            </div>
          )
        ) : (
          <div
            data-testid="direct-overlay-scroll"
            data-needs-scroll={bleed.needsScroll ? 'true' : 'false'}
            onScroll={handleDockScroll}
            onClick={handleBackdropClick}
            style={{
              maxHeight: scrollContainerMaxHeight,
              maxWidth: '100%',
              paddingTop: `${bleed.bleedTop}px`,
              paddingBottom: `${bleed.bleedBottom}px`,
              paddingLeft: `${bleed.bleedX}px`,
              paddingRight: `${bleed.bleedX}px`,
            }}
            className={`pointer-events-auto flex flex-col items-center gap-3 ${
              bleed.needsScroll
                ? 'overflow-y-auto overflow-x-hidden'
                : 'overflow-visible'
            }`}
          >
            <div
              ref={gridRef}
              data-testid="direct-overlay-grid"
              style={gridStyle}
              onClick={handleBackdropClick}
            >
              {displayedItems.map((item, index) => renderTile(item, index))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
