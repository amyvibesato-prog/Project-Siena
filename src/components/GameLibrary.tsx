import React, { useRef, useState } from 'react';
import {
  AppWindow,
  ArrowLeft,
  FileUp,
  FolderKanban,
  Gamepad2,
  Grid3x3,
  LayoutGrid,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { appIconLookupAdapter } from '../storage/AppIconLookupAdapter';
import type {
  CategoryDisplayMode,
  CustomCategory,
  GameProject,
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
} from '../utils/launchTarget';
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
  searchQuery: string;
  sortOrder: LibrarySortOrder;
  displayMode?: CategoryDisplayMode;
  showIconLabels?: boolean;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  isLoading: boolean;
  onSearchChange: (value: string) => void;
  onSortChange: (sortOrder: LibrarySortOrder) => void;
  onDisplayModeChange?: (mode: CategoryDisplayMode) => void;
  onShowIconLabelsChange?: (showLabels: boolean) => void;
  onResetSearch: () => void;
  onSelectGame: (gameId: string) => void;
  onDoubleClickGame: (game: GameProject) => void;
  onOpenAddGame: () => void;
  onDropShortcut: (payload: DroppedShortcutPayload) => void;
  onUnsupportedShortcutDrop?: () => void;
}

type ElectronFile = File & { path?: string };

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
  searchQuery,
  sortOrder,
  displayMode = 'cards',
  showIconLabels = true,
  searchInputRef,
  isLoading,
  onSearchChange,
  onSortChange,
  onDisplayModeChange,
  onShowIconLabelsChange,
  onResetSearch,
  onSelectGame,
  onDoubleClickGame,
  onOpenAddGame,
  onDropShortcut,
  onUnsupportedShortcutDrop,
}) => {
  const isAppMode = itemType === 'app';
  const isCategoryMode = Boolean(categoryHeader);
  const isIconsMode = displayMode === 'icons';
  const [isDragOver, setIsDragOver] = useState(false);
  const dragDepthRef = useRef(0);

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

    const files = Array.from(e.dataTransfer.files ?? []) as ElectronFile[];
    if (files.length === 0) {
      return;
    }

    const supportedFile = files.find((file) =>
      isSupportedShortcutFile(file.path || file.name)
    );
    if (!supportedFile) {
      onUnsupportedShortcutDrop?.();
      return;
    }

    const fallbackPath = (supportedFile.path || supportedFile.name).trim();
    const inspected = await appIconLookupAdapter
      .extractFromFile(supportedFile)
      .catch(() => null);
    const rawPath = (inspected?.resolvedLaunchTarget || fallbackPath).trim();
    const iconHint = inspected?.iconLocationHint || rawPath;
    const suggestedName =
      extractGameNameFromLaunchTarget(rawPath) ??
      inspected?.suggestedName ??
      extractGameNameFromLaunchTarget(fallbackPath) ??
      (isAppMode
        ? (matchKnownAppIcon(iconHint)?.entry.title ??
          extractAppSearchTerms(iconHint)[0] ??
          '')
        : '');
    onDropShortcut({
      launchTarget: rawPath,
      suggestedName,
      extractedIconDataUrl: inspected?.posterDataUrl ?? null,
      iconHintTarget: inspected?.iconLocationHint ?? null,
    });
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
      className="relative flex-1 min-w-0 flex flex-col bg-[#0B0D12] overflow-hidden"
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
              className="px-3 py-1.5 rounded-lg bg-[#131720] hover:bg-[#1A202C] border border-white/[0.08] hover:border-[#E5A93C]/45 text-[12.5px] font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#E5A93C]" aria-hidden="true" />
              <span>Усі категорії</span>
            </button>

            <span className="h-4 w-px bg-white/[0.1] shrink-0" aria-hidden="true" />

            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-[20px] font-bold tracking-tight text-slate-100 truncate">
                {categoryHeader.category.name}
              </h1>
              <button
                type="button"
                data-testid="edit-active-category-btn"
                onClick={categoryHeader.onEditCategory}
                title="Редагувати категорію"
                aria-label={`Редагувати категорію «${categoryHeader.category.name}»`}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#8B94A6] hover:text-[#F3C264] hover:bg-white/[0.06] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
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
              className="w-4 h-4 text-[#8B94A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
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
              className="w-full bg-[#131720] border border-white/[0.08] focus:border-[#E5A93C]/70 rounded-lg pl-9 pr-8 py-2 text-[13px] text-slate-100 placeholder:text-[#8B94A6] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={onResetSearch}
                aria-label="Очистити пошук"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded flex items-center justify-center text-[#8B94A6] hover:text-slate-100 hover:bg-white/[0.08] transition-colors"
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
            className="inline-flex items-center p-0.5 rounded-full bg-[#131720] border border-white/[0.08] shrink-0"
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
                  className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                    isSelected
                      ? 'bg-[#E5A93C]/[0.16] text-[#F3C264] border border-[#E5A93C]/45'
                      : 'text-[#8B94A6] border border-transparent hover:text-slate-200'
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
              className="inline-flex items-center p-0.5 rounded-full bg-[#131720] border border-white/[0.08] shrink-0"
            >
              <button
                type="button"
                role="radio"
                aria-checked={!isIconsMode}
                data-testid="library-display-mode-cards"
                onClick={() => onDisplayModeChange('cards')}
                className={`px-3 py-1 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                  !isIconsMode
                    ? 'bg-[#E5A93C]/[0.16] text-[#F3C264] border border-[#E5A93C]/45'
                    : 'text-[#8B94A6] border border-transparent hover:text-slate-200'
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
                className={`px-3 py-1 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                  isIconsMode
                    ? 'bg-[#E5A93C]/[0.16] text-[#F3C264] border border-[#E5A93C]/45'
                    : 'text-[#8B94A6] border border-transparent hover:text-slate-200'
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
              className="inline-flex items-center p-0.5 rounded-full bg-[#131720] border border-white/[0.08] shrink-0"
            >
              <button
                type="button"
                role="radio"
                aria-checked={showIconLabels}
                data-testid="library-icon-labels-on"
                onClick={() => onShowIconLabelsChange(true)}
                className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                  showIconLabels
                    ? 'bg-[#E5A93C]/[0.16] text-[#F3C264] border border-[#E5A93C]/45'
                    : 'text-[#8B94A6] border border-transparent hover:text-slate-200'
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
                className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                  !showIconLabels
                    ? 'bg-[#E5A93C]/[0.16] text-[#F3C264] border border-[#E5A93C]/45'
                    : 'text-[#8B94A6] border border-transparent hover:text-slate-200'
                }`}
              >
                Без назв
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenAddGame}
          className="px-4 py-2 rounded-lg border border-[#E5A93C]/55 bg-[#E5A93C]/[0.08] hover:bg-[#E5A93C]/[0.16] text-[#F3C264] text-[13px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]/70"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{isAppMode ? 'Додати програму' : 'Додати гру'}</span>
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-24">
        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="flex flex-col gap-2.5 animate-pulse">
                <div className="w-full aspect-[2/3] rounded-xl bg-[#131720] border border-white/[0.05]" />
                <div className="h-4 w-3/4 rounded bg-[#131720]" />
                <div className="h-5 w-1/2 rounded-full bg-[#131720]" />
              </div>
            ))}
          </div>
        ) : totalGamesCount === 0 ? (
          <div className="h-full min-h-[340px] flex flex-col items-center justify-center px-6">
            <div
              data-testid="empty-library-card"
              className="w-full max-w-[420px] rounded-2xl bg-[#131720]/80 border border-white/[0.07] px-8 py-9 flex flex-col items-center text-center shadow-[0_20px_56px_rgba(0,0,0,0.45)]"
            >
              <div className="w-14 h-14 rounded-2xl bg-[#0B0D12] border border-[#E5A93C]/25 flex items-center justify-center mb-4 shadow-[0_0_24px_rgba(229,169,60,0.08)]">
                {isCategoryMode ? (
                  <FolderKanban
                    className="w-7 h-7 text-[#E5A93C]"
                    aria-hidden="true"
                  />
                ) : isAppMode ? (
                  <AppWindow
                    className="w-7 h-7 text-[#E5A93C]"
                    aria-hidden="true"
                  />
                ) : (
                  <Gamepad2
                    className="w-7 h-7 text-[#E5A93C]"
                    aria-hidden="true"
                  />
                )}
              </div>
              <h2 className="text-[18px] font-semibold text-slate-100 tracking-tight">
                {categoryHeader
                  ? `Категорія «${categoryHeader.category.name}» порожня`
                  : isAppMode
                    ? 'Бібліотека програм порожня'
                    : 'Бібліотека порожня'}
              </h2>
              <p className="mt-2 text-[13.5px] text-[#8B94A6] leading-relaxed">
                {categoryHeader
                  ? 'Перетягніть ярлик (.lnk, .exe або .url) прямо сюди або додайте перший елемент у цю категорію'
                  : isAppMode
                    ? 'Перетягніть ярлик програми (.lnk або .exe) сюди або натисніть «+ Додати програму»'
                    : 'Перетягніть ярлик гри (.lnk або .exe) прямо сюди або натисніть «+ Додати гру»'}
              </p>
              <button
                type="button"
                onClick={onOpenAddGame}
                className="mt-6 px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#EAB34B] to-[#D4932A] hover:from-[#F0BC58] hover:to-[#DC9B32] text-[#141008] text-[13.5px] font-semibold inline-flex items-center gap-2 transition-all shadow-[0_6px_20px_rgba(229,169,60,0.2)]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{isAppMode ? 'Додати програму' : 'Додати гру'}</span>
              </button>
            </div>
          </div>
        ) : games.length === 0 ? (
          <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-6">
            <div className="w-12 h-12 rounded-2xl bg-[#131720] border border-white/[0.08] flex items-center justify-center mb-3.5">
              <Search className="w-5 h-5 text-[#8B94A6]" aria-hidden="true" />
            </div>
            <h2 className="text-[16px] font-semibold text-slate-100">
              Нічого не знайдено
            </h2>
            <p className="mt-1 text-[13px] text-[#8B94A6]">
              {isCategoryMode
                ? `За запитом «${searchQuery}» у цій категорії нічого не знайдено.`
                : isAppMode
                  ? `За запитом «${searchQuery}» програм у бібліотеці немає.`
                  : `За запитом «${searchQuery}» ігор у бібліотеці немає.`}
            </p>
            <button
              type="button"
              onClick={onResetSearch}
              className="mt-4 px-3.5 py-2 rounded-lg bg-[#181D27] hover:bg-[#1F2633] border border-white/[0.08] text-[13px] font-medium text-slate-200 inline-flex items-center gap-2 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Скинути пошук</span>
            </button>
          </div>
        ) : (
          <div
            data-testid="game-grid"
            data-display-mode={isIconsMode ? 'icons' : 'cards'}
            className={
              isIconsMode
                ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-4'
                : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5'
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
                isSelected={game.id === selectedGameId}
                variant={isIconsMode ? 'icons' : 'cards'}
                showLabel={showIconLabels}
                onSelect={onSelectGame}
                onDoubleClick={onDoubleClickGame}
              />
            ))}
          </div>
        )}
      </div>

      {/* Frosted Shortcut Drop Overlay */}
      {isDragOver && (
        <div
          data-testid="library-drop-overlay"
          className="pointer-events-none absolute inset-4 z-30 rounded-2xl bg-[#0B0D12]/85 backdrop-blur-md border-2 border-dashed border-[#E5A93C] shadow-[0_0_40px_rgba(229,169,60,0.18)] flex flex-col items-center justify-center text-center px-6 transition-all"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#E5A93C]/[0.14] border border-[#E5A93C]/40 flex items-center justify-center mb-3.5">
            <FileUp className="w-7 h-7 text-[#E5A93C]" aria-hidden="true" />
          </div>
          <p className="text-[17px] font-semibold text-slate-100">
            {isAppMode
              ? 'Відпустіть ярлик, щоб додати програму в Project Siena'
              : 'Відпустіть ярлик, щоб додати гру в Project Siena'}
          </p>
          <p className="mt-1.5 text-[13px] text-[#8B94A6]">
            Підтримуються файли запуску та ярлики .lnk, .exe і .url
          </p>
        </div>
      )}
    </section>
  );
};
