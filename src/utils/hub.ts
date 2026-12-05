import type {
  CustomCategory,
  GameProject,
  LibraryItemType,
  SaveMode,
} from '../types/bridge';
import { normalizeOptionalShortcut } from './overlay';
import { toSafeSlug } from './slug';

/**
 * Normalizes persisted itemType with backward-compatible default ('game').
 */
export function normalizeItemType(value: unknown): LibraryItemType {
  return value === 'app' ? 'app' : 'game';
}

/**
 * Normalizes persisted saveMode with backward-compatible default ('file').
 */
export function normalizeSaveMode(value: unknown): SaveMode {
  return value === 'folder' ? 'folder' : 'file';
}

/**
 * Normalizes optional categoryId with backward-compatible default (null).
 */
export function normalizeCategoryId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes a persisted GameProject record from IndexedDB (including records
 * saved in earlier stages without itemType, saveBridgeEnabled, saveMode, categoryId, or isMissing).
 */
export function normalizeLibraryItem(
  raw: Omit<GameProject, 'itemType' | 'saveBridgeEnabled' | 'saveMode'> & {
    itemType?: unknown;
    saveBridgeEnabled?: boolean;
    saveMode?: unknown;
    categoryId?: unknown;
  }
): GameProject {
  const itemType = normalizeItemType(raw.itemType);
  return {
    ...raw,
    itemType,
    categoryId: normalizeCategoryId(raw.categoryId),
    iconDataUrl:
      typeof raw.iconDataUrl === 'string' && raw.iconDataUrl.trim().length > 0
        ? raw.iconDataUrl
        : null,
    saveBridgeEnabled:
      itemType === 'app' ? false : (raw.saveBridgeEnabled ?? true),
    saveMode: itemType === 'app' ? 'file' : normalizeSaveMode(raw.saveMode),
    isMissing: raw.isMissing ?? false,
  };
}

/**
 * Normalizes a CustomCategory record with backward-compatible defaults.
 */
export function normalizeCustomCategory(
  raw: Partial<CustomCategory> & Pick<CustomCategory, 'id' | 'name'>
): CustomCategory {
  const cleanName = raw.name.trim() || 'Категорія';
  const now = Date.now();
  return {
    id: raw.id,
    slug:
      typeof raw.slug === 'string' && raw.slug.trim()
        ? raw.slug.trim()
        : toSafeSlug(cleanName, 'category'),
    name: cleanName,
    coverDataUrl:
      typeof raw.coverDataUrl === 'string' && raw.coverDataUrl.trim()
        ? raw.coverDataUrl
        : null,
    defaultItemType: raw.defaultItemType === 'game' ? 'game' : 'app',
    shortcut: normalizeOptionalShortcut(raw.shortcut),
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  };
}

function parseIsoMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sortItemsByRecency(items: GameProject[]): GameProject[] {
  return [...items].sort((a, b) => {
    const aLaunch = parseIsoMs(a.lastLaunchAt);
    const bLaunch = parseIsoMs(b.lastLaunchAt);
    if (aLaunch !== bLaunch) {
      return bLaunch - aLaunch;
    }

    const aCreated = parseIsoMs(a.createdAt);
    const bCreated = parseIsoMs(b.createdAt);
    if (aCreated !== bCreated) {
      return bCreated - aCreated;
    }

    const aUpdated = parseIsoMs(a.updatedAt);
    const bUpdated = parseIsoMs(b.updatedAt);
    if (aUpdated !== bUpdated) {
      return bUpdated - aUpdated;
    }

    return a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' });
  });
}

/**
 * Picks the featured item for a Startup Hub card:
 * 1. Most recently launched item (lastLaunchAt desc)
 * 2. Fallback to newest item (createdAt desc, then updatedAt desc)
 * 3. Null if category is empty
 */
export function pickHubFeaturedItem(
  items: GameProject[],
  itemType: LibraryItemType
): GameProject | null {
  const matching = items.filter(
    (item) => normalizeItemType(item.itemType) === itemType
  );
  if (matching.length === 0) {
    return null;
  }

  return sortItemsByRecency(matching)[0];
}

/**
 * Picks the preview item for a Custom Category portal card:
 * 1. Most recently launched item inside the category (lastLaunchAt desc)
 * 2. Fallback to newest item inside the category (createdAt desc, then updatedAt desc)
 * 3. Null if the category has no items
 */
export function getCategoryPreviewItem(
  items: GameProject[],
  categoryId: string
): GameProject | null {
  const matching = items.filter(
    (item) => normalizeCategoryId(item.categoryId) === categoryId
  );
  if (matching.length === 0) {
    return null;
  }

  return sortItemsByRecency(matching)[0];
}

export function formatHubCountPill(count: number): string {
  return `${count} у бібліотеці`;
}

export function formatHubLastCaption(
  item: GameProject | null,
  itemType: LibraryItemType
): string {
  if (item) {
    return `Остання: ${item.name}`;
  }
  return itemType === 'app'
    ? 'Ще не додано жодної програми'
    : 'Ще не додано жодної гри';
}

export function formatCategoryCountLabel(count: number): string {
  return `${count} у категорії`;
}

export function formatCategoryLastCaption(
  previewItem: GameProject | null
): string {
  if (!previewItem) {
    return 'Порожня категорія';
  }
  return previewItem.lastLaunchAt
    ? `Останній запуск: ${previewItem.name}`
    : `Останнє: ${previewItem.name}`;
}
