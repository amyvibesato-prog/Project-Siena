import React, { useState } from 'react';
import {
  AppWindow,
  FolderKanban,
  Gamepad2,
  Grid3x3,
  LayoutGrid,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  CategoryDisplayMode,
  CustomCategory,
  GameProject,
} from '../types/bridge';
import { generateFallbackCover } from '../utils/defaultCovers';
import {
  formatCategoryCountLabel,
  formatCategoryLastCaption,
  getCategoryPreviewItem,
} from '../utils/hub';

interface CategoriesViewProps {
  categories: CustomCategory[];
  items: GameProject[];
  isLoading: boolean;
  displayMode?: CategoryDisplayMode;
  showIconLabels?: boolean;
  onDisplayModeChange?: (mode: CategoryDisplayMode) => void;
  onShowIconLabelsChange?: (showLabels: boolean) => void;
  onOpenCategory: (categoryId: string) => void;
  onCreateCategory: () => void;
  onEditCategory: (category: CustomCategory) => void;
  onDeleteCategory: (category: CustomCategory) => void;
}

interface CategoryPortalCardProps {
  category: CustomCategory;
  categoryItems: GameProject[];
  previewItem: GameProject | null;
  showLabel?: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const CategoryPortalCard: React.FC<CategoryPortalCardProps> = ({
  category,
  categoryItems,
  previewItem,
  showLabel = true,
  onOpen,
  onEdit,
  onDelete,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const isGameDefault = category.defaultItemType === 'game';
  const Icon = isGameDefault ? Gamepad2 : AppWindow;

  const autoPreviewCover =
    previewItem && !imgFailed
      ? previewItem.coverDataUrl ||
        generateFallbackCover(previewItem.name, previewItem.itemType)
      : null;

  const coverSrc = !imgFailed
    ? category.coverDataUrl || autoPreviewCover
    : null;

  const countLabel = formatCategoryCountLabel(categoryItems.length);
  const captionLabel = formatCategoryLastCaption(previewItem);

  return (
    <div
      data-testid={`category-card-${category.id}`}
      className="group relative rounded-2xl overflow-hidden bg-[#131720] border border-white/[0.09] hover:border-[#E5A93C]/75 hover:shadow-[0_24px_64px_rgba(0,0,0,0.68),0_0_32px_rgba(229,169,60,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
    >
      {/* Top-Right Subtle Hover Actions (Sibling to main button to avoid nested buttons) */}
      <div className="absolute top-5 right-5 z-20 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200">
        <button
          type="button"
          data-testid={`edit-category-${category.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          title="Редагувати категорію"
          aria-label={`Редагувати категорію «${category.name}»`}
          className="w-8 h-8 rounded-lg bg-[#0B0D12]/80 hover:bg-[#181D27] backdrop-blur-md border border-white/[0.12] hover:border-[#E5A93C]/60 flex items-center justify-center text-slate-300 hover:text-[#F3C264] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          data-testid={`delete-category-${category.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          title="Видалити категорію"
          aria-label={`Видалити категорію «${category.name}»`}
          className="w-8 h-8 rounded-lg bg-[#0B0D12]/80 hover:bg-rose-500/20 backdrop-blur-md border border-white/[0.12] hover:border-rose-400/50 flex items-center justify-center text-slate-300 hover:text-rose-300 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        data-testid={`open-category-${category.id}`}
        onClick={onOpen}
        title={category.name}
        aria-label={`${category.name} — ${countLabel}. ${captionLabel}`}
        className="relative w-full min-h-[320px] sm:min-h-[350px] text-left flex flex-col justify-between p-6 sm:p-7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E5A93C]"
      >
        {/* Background Cover or Atmospheric Fallback Gradient */}
        {coverSrc ? (
          <img
            src={coverSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              showLabel
                ? 'opacity-55 group-hover:opacity-65'
                : 'opacity-85 group-hover:opacity-95'
            }`}
          />
        ) : (
          <div
            aria-hidden="true"
            className={`absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-105 ${
              isGameDefault
                ? 'bg-[radial-gradient(ellipse_at_50%_22%,rgba(229,169,60,0.22),rgba(19,23,32,0.92)_62%,#0B0D12_100%)]'
                : 'bg-[radial-gradient(ellipse_at_50%_22%,rgba(100,116,139,0.24),rgba(19,23,32,0.94)_62%,#0B0D12_100%)]'
            }`}
          />
        )}

        {/* Rich Dark Gradient Scrim for High-Contrast Typography */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${
            showLabel
              ? 'bg-gradient-to-b from-[#0B0D12]/55 via-[#0B0D12]/45 to-[#0B0D12]/95'
              : 'bg-gradient-to-b from-[#0B0D12]/35 via-transparent to-[#0B0D12]/35'
          }`}
        />
        {showLabel && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/35 to-transparent opacity-90"
          />
        )}

        {/* Subtle Warm Top Rim Highlight on Hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E5A93C]/0 to-transparent group-hover:via-[#E5A93C]/70 transition-all duration-300"
        />

        {/* Top Row: Category Emblem + Item Count Pill */}
        <div className="relative z-10 flex items-center gap-2.5 pr-20">
          <div className="w-10 h-10 rounded-xl bg-[#0B0D12]/75 backdrop-blur-md border border-white/[0.1] group-hover:border-[#E5A93C]/50 flex items-center justify-center transition-colors shrink-0">
            <Icon
              className="w-4.5 h-4.5 text-[#E5A93C] transition-transform duration-300 group-hover:scale-110"
              aria-hidden="true"
            />
          </div>

          <span
            data-testid={`category-count-${category.id}`}
            className="px-3 py-1 rounded-full bg-[#0B0D12]/75 backdrop-blur-md border border-white/[0.1] text-[12px] font-medium text-slate-200 tabular-nums whitespace-nowrap"
          >
            {countLabel}
          </span>
        </div>

        {/* Bottom Row: Category Name + Last Launched Caption */}
        {showLabel && (
          <div
            data-testid={`category-card-meta-${category.id}`}
            className="relative z-10 pt-10 min-w-0"
          >
            <h2
              data-testid={`category-card-label-${category.id}`}
              className="text-[24px] sm:text-[27px] font-bold tracking-tight text-white leading-tight truncate"
            >
              {category.name}
            </h2>
            <p
              data-testid={`category-caption-${category.id}`}
              className="mt-2 text-[13px] text-[#C5CCD9] truncate"
            >
              {captionLabel}
            </p>
          </div>
        )}
      </button>
    </div>
  );
};

interface CategoryIconTileProps {
  category: CustomCategory;
  categoryItems: GameProject[];
  previewItem: GameProject | null;
  showLabel: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const CategoryIconTile: React.FC<CategoryIconTileProps> = ({
  category,
  categoryItems,
  previewItem,
  showLabel,
  onOpen,
  onEdit,
  onDelete,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const isGameDefault = category.defaultItemType === 'game';
  const Icon = isGameDefault ? Gamepad2 : AppWindow;

  const autoPreviewCover =
    previewItem && !imgFailed
      ? previewItem.coverDataUrl || null
      : null;

  const coverSrc = !imgFailed
    ? category.coverDataUrl || autoPreviewCover
    : null;

  const countLabel = formatCategoryCountLabel(categoryItems.length);

  return (
    <div
      data-testid={`category-card-${category.id}`}
      data-view-variant="icon"
      className="group relative flex flex-col items-center"
    >
      {/* Top-Right Hover Actions */}
      <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200">
        <button
          type="button"
          data-testid={`edit-category-${category.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          title="Редагувати категорію"
          aria-label={`Редагувати категорію «${category.name}»`}
          className="w-7 h-7 rounded-lg bg-[#0B0D12]/85 hover:bg-[#181D27] backdrop-blur-md border border-white/[0.12] hover:border-[#E5A93C]/60 flex items-center justify-center text-slate-300 hover:text-[#F3C264] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
        >
          <Pencil className="w-3 h-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          data-testid={`delete-category-${category.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          title="Видалити категорію"
          aria-label={`Видалити категорію «${category.name}»`}
          className="w-7 h-7 rounded-lg bg-[#0B0D12]/85 hover:bg-rose-500/20 backdrop-blur-md border border-white/[0.12] hover:border-rose-400/50 flex items-center justify-center text-slate-300 hover:text-rose-300 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
        >
          <Trash2 className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        data-testid={`open-category-${category.id}`}
        onClick={onOpen}
        title={category.name}
        aria-label={`${category.name} — ${countLabel}`}
        className="relative w-full aspect-square rounded-2xl overflow-hidden bg-[#131720] border border-white/[0.09] group-hover:border-[#E5A93C]/75 group-hover:shadow-[0_18px_44px_rgba(0,0,0,0.62),0_0_26px_rgba(229,169,60,0.16)] group-hover:-translate-y-0.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
      >
        {coverSrc ? (
          <img
            src={coverSrc}
            alt={category.name}
            draggable={false}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
          />
        ) : (
          <div
            className={`w-full h-full flex items-center justify-center transition-transform duration-300 group-hover:scale-[1.04] ${
              isGameDefault
                ? 'bg-[radial-gradient(circle_at_50%_35%,rgba(229,169,60,0.2),rgba(19,23,32,0.95)_70%,#0B0D12_100%)]'
                : 'bg-[radial-gradient(circle_at_50%_35%,rgba(100,116,139,0.22),rgba(19,23,32,0.96)_70%,#0B0D12_100%)]'
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-[#0B0D12]/80 border border-white/[0.1] flex items-center justify-center shadow-lg">
              <Icon className="w-6 h-6 text-[#E5A93C]" aria-hidden="true" />
            </div>
          </div>
        )}
      </button>

      {showLabel && (
        <span
          data-testid={`category-icon-label-${category.id}`}
          className="mt-2 px-1 text-[13px] font-semibold leading-tight text-slate-100 text-center truncate w-full block"
        >
          {category.name}
        </span>
      )}
    </div>
  );
};

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  categories,
  items,
  isLoading,
  displayMode = 'cards',
  showIconLabels = true,
  onDisplayModeChange,
  onShowIconLabelsChange,
  onOpenCategory,
  onCreateCategory,
  onEditCategory,
  onDeleteCategory,
}) => {
  const isIconsMode = displayMode === 'icons';

  return (
    <section
      aria-label="Категорії"
      data-testid="categories-view"
      className="flex-1 min-h-0 overflow-y-auto bg-[#0B0D12] px-6 sm:px-10 py-8 pb-24"
    >
      <div className="w-full max-w-[1180px] mx-auto flex flex-col gap-7">
        {/* Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[24px] sm:text-[26px] font-bold tracking-tight text-slate-100">
            Категорії
          </h1>

          <div className="flex flex-wrap items-center gap-2.5">
            {onDisplayModeChange && (
              <div
                role="radiogroup"
                aria-label="Режим відображення категорій"
                data-testid="categories-display-mode-toggle"
                className="inline-flex items-center p-0.5 rounded-full bg-[#131720] border border-white/[0.08] shrink-0"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={!isIconsMode}
                  data-testid="categories-display-mode-cards"
                  onClick={() => onDisplayModeChange('cards')}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                    !isIconsMode
                      ? 'bg-[#E5A93C]/[0.16] text-[#F3C264] border border-[#E5A93C]/45'
                      : 'text-[#8B94A6] border border-transparent hover:text-slate-200'
                  }`}
                >
                  <LayoutGrid
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Картки</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={isIconsMode}
                  data-testid="categories-display-mode-icons"
                  onClick={() => onDisplayModeChange('icons')}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                    isIconsMode
                      ? 'bg-[#E5A93C]/[0.16] text-[#F3C264] border border-[#E5A93C]/45'
                      : 'text-[#8B94A6] border border-transparent hover:text-slate-200'
                  }`}
                >
                  <Grid3x3
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Іконки</span>
                </button>
              </div>
            )}

            {onShowIconLabelsChange && (
              <div
                role="radiogroup"
                aria-label="Відображення назв категорій"
                data-testid="categories-icon-labels-toggle"
                className="inline-flex items-center p-0.5 rounded-full bg-[#131720] border border-white/[0.08] shrink-0"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={showIconLabels}
                  data-testid="categories-icon-labels-on"
                  onClick={() => onShowIconLabelsChange(true)}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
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
                  data-testid="categories-icon-labels-off"
                  onClick={() => onShowIconLabelsChange(false)}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                    !showIconLabels
                      ? 'bg-[#E5A93C]/[0.16] text-[#F3C264] border border-[#E5A93C]/45'
                      : 'text-[#8B94A6] border border-transparent hover:text-slate-200'
                  }`}
                >
                  Без назв
                </button>
              </div>
            )}

            <button
              type="button"
              data-testid="new-category-btn"
              onClick={onCreateCategory}
              className="px-4 py-2 rounded-lg border border-[#E5A93C]/55 bg-[#E5A93C]/[0.08] hover:bg-[#E5A93C]/[0.16] text-[#F3C264] text-[13px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]/70"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Нова категорія</span>
            </button>
          </div>
        </header>

        {/* Loading State */}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="min-h-[320px] sm:min-h-[350px] rounded-2xl bg-[#131720] border border-white/[0.06] animate-pulse"
              />
            ))}
          </div>
        ) : categories.length === 0 ? (
          /* Empty State */
          <div className="min-h-[360px] flex items-center justify-center py-8">
            <div
              data-testid="empty-categories-card"
              className="w-full max-w-[460px] rounded-2xl bg-[#131720]/85 border border-white/[0.07] px-8 py-10 flex flex-col items-center text-center shadow-[0_20px_56px_rgba(0,0,0,0.45)]"
            >
              <div className="w-14 h-14 rounded-2xl bg-[#0B0D12] border border-[#E5A93C]/25 flex items-center justify-center mb-4 shadow-[0_0_24px_rgba(229,169,60,0.08)]">
                <FolderKanban
                  className="w-7 h-7 text-[#E5A93C]"
                  aria-hidden="true"
                />
              </div>
              <h2 className="text-[18px] font-semibold text-slate-100 tracking-tight">
                Власних категорій ще немає
              </h2>
              <p className="mt-2 text-[13.5px] text-[#8B94A6] leading-relaxed">
                Створіть власні категорії, щоб розкласти програми й ігри під
                себе — наприклад «Робота», «3D та монтаж» або «Кооп»
              </p>
              <button
                type="button"
                data-testid="empty-create-category-btn"
                onClick={onCreateCategory}
                className="mt-6 px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#EAB34B] to-[#D4932A] hover:from-[#F0BC58] hover:to-[#DC9B32] text-[#141008] text-[13.5px] font-semibold inline-flex items-center gap-2 transition-all shadow-[0_6px_20px_rgba(229,169,60,0.2)]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Створити категорію</span>
              </button>
            </div>
          </div>
        ) : isIconsMode ? (
          /* Icons Grid Mode */
          <div
            data-testid="categories-grid"
            data-display-mode="icons"
            className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-5"
          >
            {categories.map((category) => {
              const categoryItems = items.filter(
                (item) => item.categoryId === category.id
              );
              const previewItem = getCategoryPreviewItem(items, category.id);
              return (
                <CategoryIconTile
                  key={category.id}
                  category={category}
                  categoryItems={categoryItems}
                  previewItem={previewItem}
                  showLabel={showIconLabels}
                  onOpen={() => onOpenCategory(category.id)}
                  onEdit={() => onEditCategory(category)}
                  onDelete={() => onDeleteCategory(category)}
                />
              );
            })}
          </div>
        ) : (
          /* Portal Cards Grid (existing mode) */
          <div
            data-testid="categories-grid"
            data-display-mode="cards"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {categories.map((category) => {
              const categoryItems = items.filter(
                (item) => item.categoryId === category.id
              );
              const previewItem = getCategoryPreviewItem(items, category.id);
              return (
                <CategoryPortalCard
                  key={category.id}
                  category={category}
                  categoryItems={categoryItems}
                  previewItem={previewItem}
                  showLabel={showIconLabels}
                  onOpen={() => onOpenCategory(category.id)}
                  onEdit={() => onEditCategory(category)}
                  onDelete={() => onDeleteCategory(category)}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
