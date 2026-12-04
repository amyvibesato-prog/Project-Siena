import type { GameProject, LibraryItemType, SaveMode } from '../types/bridge';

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
 * Normalizes a persisted GameProject record from IndexedDB (including records
 * saved in earlier stages without itemType, saveBridgeEnabled, saveMode, or isMissing).
 */
export function normalizeLibraryItem(
  raw: Omit<GameProject, 'itemType' | 'saveBridgeEnabled' | 'saveMode'> & {
    itemType?: unknown;
    saveBridgeEnabled?: boolean;
    saveMode?: unknown;
  }
): GameProject {
  const itemType = normalizeItemType(raw.itemType);
  return {
    ...raw,
    itemType,
    saveBridgeEnabled:
      itemType === 'app' ? false : (raw.saveBridgeEnabled ?? true),
    saveMode: itemType === 'app' ? 'file' : normalizeSaveMode(raw.saveMode),
    isMissing: raw.isMissing ?? false,
  };
}

function parseIsoMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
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

  return [...matching].sort((a, b) => {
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
  })[0];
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
