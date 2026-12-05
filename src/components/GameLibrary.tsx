import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  ArrowLeft,
  FileUp,
  FolderInput,
  FolderKanban,
  Gamepad2,
  Grid3x3,
  ImagePlus,
  LayoutGrid,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { appIconLookupAdapter } from '../storage/AppIconLookupAdapter';
import type {
  CategoryDisplayMode,
  CustomCategory,
  GameProject,
  IconFrameMode,
  LibraryItemType,
  LibrarySortOrder,
  SaveProfile,
  VirtualSaveFile,
} from '../types/bridge';
import {
  extractAppSearchTerms,
  matchKnownAppIcon,
} from '../utils/appIcons';
import {
  extractGameNameFromLaunchTarget,
  isSupportedShortcutFile,
  resolveDesktopFilePath,
} from '../utils/launchTarget';
import {
  LIBRARY_ICON_SIZE_DEFAULT,
  LIBRARY_ICON_SIZE_MAX,
  LIBRARY_ICON_SIZE_MIN,
} from '../utils/settings';
import { GameCard } from './GameCard';

export interface DroppedShortcutPayload {
  launchTarget: string;
  suggestedName: string;
  extractedIconDataUrl?: string | null;
  iconHintTarget?: string | null;
}

export interface LibraryCategoryHeader {
  category: CustomCategory;
  onBack: () => void;
  onEditCategory: () => void;
}

interface GameLibraryProps {
  itemType?: LibraryItemType;
  categoryHeader?: LibraryCategoryHeader | null;
  games: GameProject[];
  totalGamesCount: number;
  profilesByGameId: Record<string, SaveProfile[]>;
  gameFolderFilesByGameId: Record<string, VirtualSaveFile | null>;
  selectedGameId: string | null;
  selectedGameIds?: string[];
  categories?: CustomCategory[];
  searchQuery: string;
  sortOrder: LibrarySortOrder;
  displayMode?: CategoryDisplayMode;
  showIconLabels?: boolean;
  iconFrameMode?: IconFrameMode;
  iconSize?: number;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  isLoading: boolean;
  onSearchChange: (value: string) => void;
  onSortChange: (sortOrder: LibrarySortOrder) => void;
  onDisplayModeChange?: (mode: CategoryDisplayMode) => void;
  onShowIconLabelsChange?: (showLabels: boolean) => void;
  onResetSearch: () => void;
  onSelectGame: (gameId: string) => void;
  onMultiSelectChange?: (ids: string[]) => void;
  onBatchAssignCategory?: (ids: string[], categoryId: string | null) => void;
  onBatchExtractIcons?: (ids: string[]) => void;
  onBatchDeleteGames?: (ids: string[]) => void;
  onDoubleClickGame: (game: GameProject) => void;
  onEditGame?: (game: GameProject) => void;
  onOpenAddGame: () => void;
  onBatchRelocateShortcuts?: () => void;
  isRelocatingShortcuts?: boolean;
  onDropShortcut: (payload: DroppedShortcutPayload) => void;
  onDropShortcutsBatch?: (payloads: DroppedShortcutPayload[]) => void;
  onUnsupportedShortcutDrop?: () => void;
}

function isFileDragEvent(e: React.DragEvent): boolean {
  const types = Array.from(e.dataTransfer?.types ?? []);
  return types.includes('Files') || (e.dataTransfer?.files?.length ?? 0) > 0;
}

export const GameLibrary: React.FC<GameLibraryProps> = ({
  itemType = 'game',
  categoryHeader = null,
  games,
  totalGamesCount,
  profilesByGameId,
  gameFolderFilesByGameId,
  selectedGameId,
  selectedGameIds = [],
  categories = [],
  searchQuery,
  sortOrder,
  displayMode = 'cards',
  showIconLabels = true,
  iconFrameMode = 'ambient_poster',
  iconSize = LIBRARY_ICON_SIZE_DEFAULT,
  searchInputRef,
  isLoading,
  onSearchChange,
  onSortChange,
  onDisplayModeChange,
  onShowIconLabelsChange,
  onResetSearch,
  onSelectGame,
  onMultiSelectChange,
  onBatchAssignCategory,
  onBatchExtractIcons,
  onBatchDeleteGames,
  onDoubleClickGame,
  onEditGame,
  onOpenAddGame,
  onBatchRelocateShortcuts,
  isRelocatingShortcuts = false,
  onDropShortcut,
  onDropShortcutsBatch,
  onUnsupportedShortcutDrop,
}) => {
  const isAppMode = itemType === 'app';
  const isCategoryMode = Boolean(categoryHeader);
  const isIconsMode = displayMode === 'icons';
  const resolvedIconSize = Math.min(
    LIBRARY_ICON_SIZE_MAX,
    Math.max(
      LIBRARY_ICON_SIZE_MIN,
      Math.round(
        Number.isFinite(iconSize) ? iconSize : LIBRARY_ICON_SIZE_DEFAULT
      )
    )
  );
  const iconsGridGapClass = resolvedIconSize >= 116 ? 'gap-5' : 'gap-4';
  const [isDragOver, setIsDragOver] = useState(false);
  const dragDepthRef = useRef(0);
  const anchorIdRef = useRef<string | null>(selectedGameId);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [batchCategoryMenuOpen, setBatchCategoryMenuOpen] = useState(false);

  const selectedSet = useMemo(() => {
    if (selectedGameIds.length > 0) {
      return new Set(selectedGameIds);
    }
    return selectedGameId ? new Set([selectedGameId]) : new Set<string>();
  }, [selectedGameIds, selectedGameId]);

  const multiSelectedIds = useMemo(
    () => Array.from(selectedSet),
    [selectedSet]
  );

  useEffect(() => {
    if (selectedGameIds.length <= 1) {
      setBatchCategoryMenuOpen(false);
    }
  }, [selectedGameIds.length]);

  const handleCardSelect = (
    gameId: string,
    modifiers?: { ctrlKey: boolean; shiftKey: boolean }
  ) => {
    const ctrlKey = Boolean(modifiers?.ctrlKey);
    const shiftKey = Boolean(modifiers?.shiftKey);

    if (shiftKey && onMultiSelectChange) {
      const anchor = anchorIdRef.current ?? selectedGameId ?? games[0]?.id;
      const startIdx = games.findIndex((g) => g.id === anchor);
      const endIdx = games.findIndex((g) => g.id === gameId);
      if (startIdx >= 0 && endIdx >= 0) {
        const [from, to] =
          startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        const rangeIds = games.slice(from, to + 1).map((g) => g.id);
        if (ctrlKey) {
          const merged = new Set([...multiSelectedIds, ...rangeIds]);
          onMultiSelectChange(Array.from(merged));
        } else {
          onMultiSelectChange(rangeIds);
        }
        onSelectGame(gameId);
        return;
      }
    }

    if (ctrlKey && onMultiSelectChange) {
      const next = new Set(multiSelectedIds);
      if (next.has(gameId)) {
        next.delete(gameId);
      } else {
        next.add(gameId);
      }
      anchorIdRef.current = gameId;
      onMultiSelectChange(Array.from(next));
      onSelectGame(gameId);
      return;
    }

    anchorIdRef.current = gameId;
    onMultiSelectChange?.([]);
    onSelectGame(gameId);
  };

  const handleGridMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !onMultiSelectChange || games.length === 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        '[data-game-card-id], button, input, a, [role="button"]'
      )
    ) {
      return;
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const additive = e.ctrlKey || e.metaKey || e.shiftKey;
    const baseSelection = additive ? new Set(multiSelectedIds) : new Set<string>();
    let hasDragged = false;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!hasDragged && Math.hypot(dx, dy) < 6) {
        return;
      }
      hasDragged = true;

      const left = Math.min(startX, moveEvent.clientX);
      const top = Math.min(startY, moveEvent.clientY);
      const width = Math.abs(dx);
      const height = Math.abs(dy);
      setMarqueeRect({ left, top, width, height });

      const right = left + width;
      const bottom = top + height;
      const next = new Set(baseSelection);
      const container = scrollContainerRef.current;
      if (container) {
        const cards = container.querySelectorAll<HTMLElement>('[data-game-card-id]');
        cards.forEach((cardEl) => {
          const id = cardEl.dataset.gameCardId;
          if (!id) return;
          const rect = cardEl.getBoundingClientRect();
          const intersects =
            rect.left < right &&
            rect.right > left &&
            rect.top < bottom &&
            rect.bottom > top;
          if (intersects) {
            next.add(id);
          }
        });
      }
      onMultiSelectChange(Array.from(next));
    };

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      setMarqueeRect(null);
      if (!hasDragged && !additive) {
        onMultiSelectChange([]);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleDragEnter = (e: React.DragEvent<HTMLElement>) => {
    if (!isFileDragEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragOver(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (!isFileDragEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragOver) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLElement>) => {
    if (!isDragOver) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (
      dragDepthRef.current === 0 ||
      !e.currentTarget.contains(e.relatedTarget as Node | null)
    ) {
      dragDepthRef.current = 0;
      setIsDragOver(false);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragOver(false);

    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length === 0) {
      return;
    }

    const supportedFiles = files.filter((file) =>
      isSupportedShortcutFile(resolveDesktopFilePath(file))
    );
    if (supportedFiles.length === 0) {
      onUnsupportedShortcutDrop?.();
      return;
    }

    const buildPayloadForFile = async (
      file: File
    ): Promise<DroppedShortcutPayload> => {
      const fallbackPath = resolveDesktopFilePath(file);
      const inspected = await appIconLookupAdapter
        .extractFromFile(file)
        .catch(() => null);
      const isAbsoluteDesktopPath =
        /^[a-zA-Z]:[\\/]/.test(fallbackPath) || fallbackPath.startsWith('\\\\');
      const rawPath = (
        isAbsoluteDesktopPath
          ? fallbackPath
          : inspected?.resolvedLaunchTarget || fallbackPath
      ).trim();
      const iconHint = inspected?.iconLocationHint || rawPath;
      const suggestedName =
        extractGameNameFromLaunchTarget(fallbackPath) ??
        extractGameNameFromLaunchTarget(rawPath) ??
        inspected?.suggestedName ??
        (isAppMode
          ? (matchKnownAppIcon(iconHint)?.entry.title ??
            extractAppSearchTerms(iconHint)[0] ??
            '')
          : '');
      return {
        launchTarget: rawPath,
        suggestedName,
        extractedIconDataUrl: inspected?.posterDataUrl ?? null,
        iconHintTarget: inspected?.iconLocationHint ?? null,
      };
    };

    if (supportedFiles.length === 1 || !onDropShortcutsBatch) {
      const payload = await buildPayloadForFile(supportedFiles[0]);
      onDropShortcut(payload);
      return;
    }

    const payloads = await Promise.all(
      supportedFiles.map((file) => buildPayloadForFile(file))
    );
    onDropShortcutsBatch(payloads);
  };

  return (
    <section
      aria-label={
        categoryHeader
          ? `Категорія ${categoryHeader.category.name}`
          : isAppMode
            ? 'Бібліотека програм'
            : 'Бібліотека ігор'
      }
      data-testid="game-library-drop-zone"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex-1 min-w-0 flex flex-col bg-[var(--siena-bg)] overflow-hidden transition-colors duration-200"
    >
      {/* Clean Top Category Strip when viewing a specific custom category */}
      {categoryHeader && (
        <div
          data-testid="active-category-header"
          className="px-6 pt-5 pb-1 flex items-center justify-between gap-3 shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-testid="back-to-categories-btn"
              onClick={categoryHeader.onBack}
              className="px-3 py-1.5 rounded-lg bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] hover:border-[rgba(var(--siena-accent-rgb),0.45)] text-[12.5px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[var(--siena-accent)]" aria-hidden="true" />
              <span>Усі категорії</span>
            </button>

            <span className="h-4 w-px bg-[var(--siena-border-strong)] shrink-0" aria-hidden="true" />

            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-[20px] font-bold tracking-tight text-[var(--siena-text)] truncate">
                {categoryHeader.category.name}
              </h1>
              <button
                type="button"
                data-testid="edit-active-category-btn"
                onClick={categoryHeader.onEditCategory}
                title="Редагувати категорію"
                aria-label={`Редагувати категорію «${categoryHeader.category.name}»`}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--siena-text-muted)] hover:text-[var(--siena-accent-text)] hover:bg-[var(--siena-hover-overlay)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Toolbar */}
      <div
        className={`px-6 ${
          categoryHeader ? 'pt-3' : 'pt-5'
        } pb-4 flex flex-wrap items-center justify-between gap-2.5 shrink-0`}
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
          <div className="relative w-full max-w-[260px]">
            <Search
              className="w-4 h-4 text-[var(--siena-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={
                isCategoryMode
                  ? 'Пошук у категорії...'
                  : isAppMode
                    ? 'Пошук програми...'
                    : 'Пошук гри...'
              }
              aria-label={
                isCategoryMode
                  ? 'Пошук у категорії'
                  : isAppMode
                    ? 'Пошук програми'
                    : 'Пошук гри'
              }
              className="w-full bg-[var(--siena-surface)] border border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)] rounded-lg pl-9 pr-8 py-2 text-[13px] text-[var(--siena-text)] placeholder:text-[var(--siena-text-muted)] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={onResetSearch}
                aria-label="Очистити пошук"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded flex items-center justify-center text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay-2)] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Lightweight Library Sort Segmented Pill */}
          <div
            role="radiogroup"
            aria-label="Сортування бібліотеки"
            data-testid="library-sort-toggle"
            className="inline-flex items-center p-0.5 rounded-full bg-[var(--siena-surface)] border border-[var(--siena-border)] shrink-0"
          >
            {(
              [
                { id: 'recent', label: 'Останні' },
                { id: 'name', label: 'А–Я' },
              ] as const
            ).map((option) => {
              const isSelected = sortOrder === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  data-testid={`sort-option-${option.id}`}
                  onClick={() => onSortChange(option.id)}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                    isSelected
                      ? 'bg-[rgba(var(--siena-accent-rgb),0.16)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.45)]'
                      : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text-secondary)]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {/* View Mode Switcher: Cards (existing) vs Icons Only */}
          {onDisplayModeChange && (
            <div
              role="radiogroup"
              aria-label="Режим відображення"
              data-testid="library-display-mode-toggle"
              className="inline-flex items-center p-0.5 rounded-full bg-[var(--siena-surface)] border border-[var(--siena-border)] shrink-0"
            >
              <button
                type="button"
                role="radio"
                aria-checked={!isIconsMode}
                data-testid="library-display-mode-cards"
                onClick={() => onDisplayModeChange('cards')}
                className={`px-3 py-1 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                  !isIconsMode
                    ? 'bg-[rgba(var(--siena-accent-rgb),0.16)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.45)]'
                    : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text-secondary)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Картки</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={isIconsMode}
                data-testid="library-display-mode-icons"
                onClick={() => onDisplayModeChange('icons')}
                className={`px-3 py-1 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                  isIconsMode
                    ? 'bg-[rgba(var(--siena-accent-rgb),0.16)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.45)]'
                    : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text-secondary)]'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Іконки</span>
              </button>
            </div>
          )}

          {/* Labels Visibility Switch (available in both Cards and Icons modes) */}
          {onShowIconLabelsChange && (
            <div
              role="radiogroup"
              aria-label="Відображення назв"
              data-testid="library-icon-labels-toggle"
              className="inline-flex items-center p-0.5 rounded-full bg-[var(--siena-surface)] border border-[var(--siena-border)] shrink-0"
            >
              <button
                type="button"
                role="radio"
                aria-checked={showIconLabels}
                data-testid="library-icon-labels-on"
                onClick={() => onShowIconLabelsChange(true)}
                className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                  showIconLabels
                    ? 'bg-[rgba(var(--siena-accent-rgb),0.16)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.45)]'
                    : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text-secondary)]'
                }`}
              >
                З назвами
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={!showIconLabels}
                data-testid="library-icon-labels-off"
                onClick={() => onShowIconLabelsChange(false)}
                className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                  !showIconLabels
                    ? 'bg-[rgba(var(--siena-accent-rgb),0.16)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.45)]'
                    : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text-secondary)]'
                }`}
              >
                Без назв
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onBatchRelocateShortcuts && totalGamesCount > 0 && (
            <button
              type="button"
              data-testid="batch-relocate-shortcuts-btn"
              disabled={isRelocatingShortcuts}
              onClick={onBatchRelocateShortcuts}
              title="Обрати нову папку з ярликами та автоматично переприв'язати шляхи для всієї категорії"
              className="px-3.5 py-2 rounded-lg border border-[var(--siena-border)] bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] hover:border-[rgba(var(--siena-accent-rgb),0.45)] disabled:opacity-50 text-[var(--siena-text-secondary)] hover:text-[var(--siena-text)] text-[13px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(var(--siena-accent-rgb),0.7)]"
            >
              <FolderInput className="w-4 h-4 text-[var(--siena-accent)]" aria-hidden="true" />
              <span>
                {isRelocatingShortcuts
                  ? 'Оновлення...'
                  : 'Змінити папку ярликів'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAddGame}
            className="px-4 py-2 rounded-lg border border-[rgba(var(--siena-accent-rgb),0.55)] bg-[rgba(var(--siena-accent-rgb),0.08)] hover:bg-[rgba(var(--siena-accent-rgb),0.16)] text-[var(--siena-accent-text)] text-[13px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(var(--siena-accent-rgb),0.7)]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{isAppMode ? 'Додати програму' : 'Додати гру'}</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div
        ref={scrollContainerRef}
        onMouseDown={handleGridMouseDown}
        className="flex-1 min-h-0 overflow-y-auto px-6 pt-5 pb-24 select-none"
      >
        {isLoading ? (
          isIconsMode ? (
            <div
              className={`grid ${iconsGridGapClass} items-start justify-start px-1`}
              style={{
                gridTemplateColumns: `repeat(auto-fill, ${resolvedIconSize}px)`,
              }}
            >
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex flex-col items-center gap-2 animate-pulse"
                >
                  <div className="w-full aspect-square rounded-[21.5%] bg-[var(--siena-surface)] border border-[var(--siena-border-subtle)]" />
                  {showIconLabels && (
                    <div className="h-3.5 w-3/4 rounded bg-[var(--siena-surface)]" />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5 px-1">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="flex flex-col gap-2.5 animate-pulse">
                  <div className="w-full aspect-[2/3] rounded-xl bg-[var(--siena-surface)] border border-[var(--siena-border-subtle)]" />
                  <div className="h-4 w-3/4 rounded bg-[var(--siena-surface)]" />
                  <div className="h-5 w-1/2 rounded-full bg-[var(--siena-surface)]" />
                </div>
              ))}
            </div>
          )
        ) : totalGamesCount === 0 ? (
          <div className="h-full min-h-[340px] flex flex-col items-center justify-center px-6">
            <div
              data-testid="empty-library-card"
              className="w-full max-w-[420px] rounded-2xl bg-[var(--siena-surface-soft)] border border-[var(--siena-border-subtle)] px-8 py-9 flex flex-col items-center text-center shadow-[var(--siena-shadow-card)]"
            >
              <div className="w-14 h-14 rounded-2xl bg-[var(--siena-surface-inset)] border border-[rgba(var(--siena-accent-rgb),0.25)] flex items-center justify-center mb-4 shadow-[0_0_24px_rgba(var(--siena-accent-rgb),0.08)]">
                {isCategoryMode ? (
                  <FolderKanban
                    className="w-7 h-7 text-[var(--siena-accent)]"
                    aria-hidden="true"
                  />
                ) : isAppMode ? (
                  <AppWindow
                    className="w-7 h-7 text-[var(--siena-accent)]"
                    aria-hidden="true"
                  />
                ) : (
                  <Gamepad2
                    className="w-7 h-7 text-[var(--siena-accent)]"
                    aria-hidden="true"
                  />
                )}
              </div>
              <h2 className="text-[18px] font-semibold text-[var(--siena-text)] tracking-tight">
                {categoryHeader
                  ? `Категорія «${categoryHeader.category.name}» порожня`
                  : isAppMode
                    ? 'Бібліотека програм порожня'
                    : 'Бібліотека порожня'}
              </h2>
              <p className="mt-2 text-[13.5px] text-[var(--siena-text-muted)] leading-relaxed">
                {categoryHeader
                  ? 'Перетягніть ярлик (.lnk, .exe або .url) прямо сюди або додайте перший елемент у цю категорію'
                  : isAppMode
                    ? 'Перетягніть ярлик програми (.lnk або .exe) сюди або натисніть «+ Додати програму»'
                    : 'Перетягніть ярлик гри (.lnk або .exe) прямо сюди або натисніть «+ Додати гру»'}
              </p>
              <button
                type="button"
                onClick={onOpenAddGame}
                className="mt-6 px-5 py-2.5 rounded-xl bg-gradient-to-b from-[var(--siena-accent)] to-[var(--siena-accent-dark)] hover:from-[var(--siena-accent-light)] hover:to-[var(--siena-accent)] text-[var(--siena-accent-contrast)] text-[13.5px] font-semibold inline-flex items-center gap-2 transition-all shadow-[0_6px_20px_rgba(var(--siena-accent-rgb),0.2)]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{isAppMode ? 'Додати програму' : 'Додати гру'}</span>
              </button>
            </div>
          </div>
        ) : games.length === 0 ? (
          <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-6">
            <div className="w-12 h-12 rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border)] flex items-center justify-center mb-3.5">
              <Search className="w-5 h-5 text-[var(--siena-text-muted)]" aria-hidden="true" />
            </div>
            <h2 className="text-[16px] font-semibold text-[var(--siena-text)]">
              Нічого не знайдено
            </h2>
            <p className="mt-1 text-[13px] text-[var(--siena-text-muted)]">
              {isCategoryMode
                ? `За запитом «${searchQuery}» у цій категорії нічого не знайдено.`
                : isAppMode
                  ? `За запитом «${searchQuery}» програм у бібліотеці немає.`
                  : `За запитом «${searchQuery}» ігор у бібліотеці немає.`}
            </p>
            <button
              type="button"
              onClick={onResetSearch}
              className="mt-4 px-3.5 py-2 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[13px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-2 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Скинути пошук</span>
            </button>
          </div>
        ) : (
          <div
            data-testid="game-grid"
            data-display-mode={isIconsMode ? 'icons' : 'cards'}
            data-icon-size={isIconsMode ? resolvedIconSize : undefined}
            style={
              isIconsMode
                ? {
                    gridTemplateColumns: `repeat(auto-fill, ${resolvedIconSize}px)`,
                  }
                : undefined
            }
            className={
              isIconsMode
                ? `grid ${iconsGridGapClass} items-start justify-start px-1`
                : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5 px-1'
            }
          >
            {games.map((game) => (
              <GameCard
                key={game.id}
                game={game}
                profiles={profilesByGameId[game.id] ?? []}
                gameFolderFile={
                  Object.prototype.hasOwnProperty.call(
                    gameFolderFilesByGameId,
                    game.id
                  )
                    ? gameFolderFilesByGameId[game.id]
                    : undefined
                }
                isSelected={selectedSet.has(game.id)}
                variant={isIconsMode ? 'icons' : 'cards'}
                showLabel={showIconLabels}
                iconFrameMode={iconFrameMode}
                onSelect={handleCardSelect}
                onDoubleClick={onDoubleClickGame}
                onEdit={onEditGame}
              />
            ))}
          </div>
        )}
      </div>

      {/* Marquee Drag Selection Box */}
      {marqueeRect && (
        <div
          aria-hidden="true"
          style={{
            left: `${marqueeRect.left}px`,
            top: `${marqueeRect.top}px`,
            width: `${marqueeRect.width}px`,
            height: `${marqueeRect.height}px`,
          }}
          className="pointer-events-none fixed z-40 rounded border border-[var(--siena-accent)] bg-[rgba(var(--siena-accent-rgb),0.14)]"
        />
      )}

      {/* Multi-Select Batch Action Bar */}
      {multiSelectedIds.length > 1 && onMultiSelectChange && (
        <div
          data-testid="library-batch-action-bar"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-2xl bg-[var(--siena-surface)]/95 backdrop-blur-md border border-[rgba(var(--siena-accent-rgb),0.45)] shadow-[0_12px_36px_rgba(0,0,0,0.5)]"
        >
          <span className="text-[12.5px] font-semibold text-[var(--siena-text)] pr-2 border-r border-[var(--siena-border)]">
            Вибрано: {multiSelectedIds.length}
          </span>

          {onBatchAssignCategory && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setBatchCategoryMenuOpen((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-1.5 transition-colors"
              >
                <FolderKanban className="w-3.5 h-3.5 text-[var(--siena-accent)]" />
                <span>В категорію</span>
              </button>
              {batchCategoryMenuOpen && (
                <div className="absolute bottom-full mb-2 left-0 min-w-[200px] max-h-[240px] overflow-y-auto rounded-xl bg-[var(--siena-surface)] border border-[var(--siena-border-strong)] p-1.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      onBatchAssignCategory(multiSelectedIds, null);
                      setBatchCategoryMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-[12px] text-[var(--siena-text-muted)] hover:bg-[var(--siena-hover-overlay)] hover:text-[var(--siena-text)] transition-colors"
                  >
                    Без категорії
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        onBatchAssignCategory(multiSelectedIds, cat.id);
                        setBatchCategoryMenuOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-[12px] text-[var(--siena-text-secondary)] hover:bg-[var(--siena-hover-overlay)] hover:text-[var(--siena-text)] truncate transition-colors"
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {onBatchExtractIcons && (
            <button
              type="button"
              onClick={() => onBatchExtractIcons(multiSelectedIds)}
              className="px-3 py-1.5 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-1.5 transition-colors"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[var(--siena-accent)]" />
              <span>Підтягти іконки</span>
            </button>
          )}

          {onBatchDeleteGames && (
            <button
              type="button"
              onClick={() => onBatchDeleteGames(multiSelectedIds)}
              className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-[12px] font-medium text-rose-300 inline-flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Видалити</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onMultiSelectChange([])}
            aria-label="Скинути виділення"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Frosted Shortcut Drop Overlay */}
      {isDragOver && (
        <div
          data-testid="library-drop-overlay"
          className="pointer-events-none absolute inset-4 z-30 rounded-2xl bg-[var(--siena-drop-overlay)] backdrop-blur-md border-2 border-dashed border-[var(--siena-accent)] shadow-[0_0_40px_rgba(var(--siena-accent-rgb),0.18)] flex flex-col items-center justify-center text-center px-6 transition-all"
        >
          <div className="w-14 h-14 rounded-2xl bg-[rgba(var(--siena-accent-rgb),0.14)] border border-[rgba(var(--siena-accent-rgb),0.4)] flex items-center justify-center mb-3.5">
            <FileUp className="w-7 h-7 text-[var(--siena-accent)]" aria-hidden="true" />
          </div>
          <p className="text-[17px] font-semibold text-[var(--siena-text)]">
            {isAppMode
              ? 'Відпустіть ярлик, щоб додати програму в Project Siena'
              : 'Відпустіть ярлик, щоб додати гру в Project Siena'}
          </p>
          <p className="mt-1.5 text-[13px] text-[var(--siena-text-muted)]">
            Підтримуються файли запуску та ярлики .lnk, .exe і .url
          </p>
        </div>
      )}
    </section>
  );
};
