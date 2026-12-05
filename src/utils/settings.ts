import type {
  AccentColorMode,
  AppSettings,
  AppThemeMode,
  BackupLimitOption,
  CategoryDisplayMode,
  DirectOverlayPlacement,
  DirectOverlaySearchPosition,
  DirectOverlaySourceType,
  GameProject,
  IconFrameMode,
  LibrarySortOrder,
  OverlayBackdropMode,
  SavedAccentSwatch,
  StartupViewOption,
} from '../types/bridge';
import {
  DEFAULT_ACCENT_HEX,
  DEFAULT_SAVED_ACCENT_SWATCHES,
  normalizeHexColor,
} from './accentTheme';
import {
  BUILTIN_APPS_CATEGORY_ID,
  BUILTIN_GAMES_CATEGORY_ID,
  DEFAULT_DIRECT_OVERLAY_SHORTCUT,
  DEFAULT_OVERLAY_SHORTCUT,
  normalizeOptionalShortcut,
  normalizeOverlayShortcut,
} from './overlay';

export const ALLOWED_BACKUP_LIMITS: readonly BackupLimitOption[] = [
  3, 5, 10, 20,
] as const;

export const ALLOWED_LIBRARY_SORTS: readonly LibrarySortOrder[] = [
  'recent',
  'name',
] as const;

export const ALLOWED_STARTUP_VIEWS: readonly StartupViewOption[] = [
  'hub',
  'library',
  'apps',
  'categories',
] as const;

export const ALLOWED_DIRECT_OVERLAY_SOURCES: readonly DirectOverlaySourceType[] =
  ['category', 'custom_list'] as const;

export const ALLOWED_DIRECT_OVERLAY_PLACEMENTS: readonly DirectOverlayPlacement[] =
  ['left', 'right', 'top', 'bottom', 'center'] as const;

export const ALLOWED_DIRECT_OVERLAY_SEARCH_POSITIONS: readonly DirectOverlaySearchPosition[] =
  ['top-center', 'center', 'bottom-center'] as const;

export const ALLOWED_CATEGORY_DISPLAY_MODES: readonly CategoryDisplayMode[] = [
  'cards',
  'icons',
] as const;

export const ALLOWED_ICON_FRAME_MODES: readonly IconFrameMode[] = [
  'ambient_poster',
  'obsidian_badge',
  'borderless',
] as const;

export const ALLOWED_ACCENT_COLOR_MODES: readonly AccentColorMode[] = [
  'system',
  'custom',
] as const;

export const ALLOWED_THEME_MODES: readonly AppThemeMode[] = [
  'system',
  'dark',
  'light',
] as const;

export const DIRECT_OVERLAY_GRID_MAX = 12;
export const DIRECT_OVERLAY_TILE_SIZE_MIN = 56;
export const DIRECT_OVERLAY_TILE_SIZE_MAX = 144;
export const DIRECT_OVERLAY_TILE_SIZE_DEFAULT = 96;

export const LIBRARY_ICON_SIZE_MIN = 64;
export const LIBRARY_ICON_SIZE_MAX = 144;
export const LIBRARY_ICON_SIZE_DEFAULT = 96;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultStorageRootDir: 'D:\\Games\\ProjectSiena',
  maxBackupsPerGame: 5,
  librarySort: 'recent',
  startupView: 'hub',
  startupCategoryId: null,
  launchAtStartup: false,
  devModeEnabled: false,
  overlayEnabled: false,
  overlayPrewarmEnabled: true,
  overlayShortcut: DEFAULT_OVERLAY_SHORTCUT,
  overlayBackdropMode: 'transparent',
  overlayLeftCategoryIds: [BUILTIN_GAMES_CATEGORY_ID],
  overlayRightCategoryIds: [BUILTIN_APPS_CATEGORY_ID],
  builtInCategoryCovers: {
    games: null,
    apps: null,
  },
  builtInCategoryShortcuts: {
    games: null,
    apps: null,
  },
  directOverlayEnabled: false,
  directOverlayShortcut: DEFAULT_DIRECT_OVERLAY_SHORTCUT,
  directOverlaySourceType: 'category',
  directOverlayCategoryId: BUILTIN_GAMES_CATEGORY_ID,
  directOverlayCustomItemIds: [],
  directOverlayPlacement: 'left',
  directOverlayShowSearch: false,
  directOverlaySearchPosition: 'top-center',
  directOverlayColumns: 0,
  directOverlayRows: 0,
  directOverlayTileSize: DIRECT_OVERLAY_TILE_SIZE_DEFAULT,
  directOverlayGap: 18,
  directOverlayShowLabels: true,
  categoryDisplayMode: 'cards',
  categoryIconsShowLabels: true,
  iconFrameMode: 'ambient_poster',
  libraryIconSize: LIBRARY_ICON_SIZE_DEFAULT,
  themeMode: 'dark',
  accentColorMode: 'custom',
  customAccentHex: DEFAULT_ACCENT_HEX,
  savedAccentSwatches: DEFAULT_SAVED_ACCENT_SWATCHES.map((swatch) => ({
    ...swatch,
  })),
};

function normalizeBoundedInt(
  raw: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(raw)));
}

function normalizeCategoryIdList(
  rawList: unknown,
  fallback: readonly string[]
): string[] {
  if (!Array.isArray(rawList)) {
    return [...fallback];
  }
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
  }
  return cleaned;
}

function normalizeCoverDataUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeSavedAccentSwatches(
  rawList: unknown
): SavedAccentSwatch[] {
  if (!Array.isArray(rawList)) {
    return DEFAULT_SAVED_ACCENT_SWATCHES.map((swatch) => ({ ...swatch }));
  }

  const seenHexes = new Set<string>();
  const cleaned: SavedAccentSwatch[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<SavedAccentSwatch>;
    const normalizedHex = normalizeHexColor(candidate.hex);
    if (!normalizedHex || seenHexes.has(normalizedHex)) continue;
    seenHexes.add(normalizedHex);

    const id =
      typeof candidate.id === 'string' && candidate.id.trim().length > 0
        ? candidate.id.trim()
        : `swatch-${normalizedHex.slice(1).toLowerCase()}`;
    const name =
      typeof candidate.name === 'string' && candidate.name.trim().length > 0
        ? candidate.name.trim()
        : undefined;

    cleaned.push(name ? { id, hex: normalizedHex, name } : { id, hex: normalizedHex });
  }

  return cleaned;
}

export function normalizeAppSettings(
  raw?: Partial<AppSettings> | null
): AppSettings {
  const dir =
    typeof raw?.defaultStorageRootDir === 'string' &&
    raw.defaultStorageRootDir.trim().length > 0
      ? raw.defaultStorageRootDir.trim()
      : DEFAULT_APP_SETTINGS.defaultStorageRootDir;

  const limit = ALLOWED_BACKUP_LIMITS.includes(
    raw?.maxBackupsPerGame as BackupLimitOption
  )
    ? (raw?.maxBackupsPerGame as BackupLimitOption)
    : DEFAULT_APP_SETTINGS.maxBackupsPerGame;

  const librarySort = ALLOWED_LIBRARY_SORTS.includes(
    raw?.librarySort as LibrarySortOrder
  )
    ? (raw?.librarySort as LibrarySortOrder)
    : DEFAULT_APP_SETTINGS.librarySort;

  const startupView = ALLOWED_STARTUP_VIEWS.includes(
    raw?.startupView as StartupViewOption
  )
    ? (raw?.startupView as StartupViewOption)
    : DEFAULT_APP_SETTINGS.startupView;

  const startupCategoryId =
    startupView === 'categories' &&
    typeof raw?.startupCategoryId === 'string' &&
    raw.startupCategoryId.trim().length > 0
      ? raw.startupCategoryId.trim()
      : null;

  const launchAtStartup = raw?.launchAtStartup === true;
  const devModeEnabled = raw?.devModeEnabled === true;
  const overlayEnabled = raw?.overlayEnabled === true;
  const overlayPrewarmEnabled = raw?.overlayPrewarmEnabled !== false;
  const overlayShortcut = normalizeOverlayShortcut(
    raw?.overlayShortcut,
    DEFAULT_OVERLAY_SHORTCUT
  );
  const rawBackdropMode = raw?.overlayBackdropMode as string | undefined;
  const overlayBackdropMode: OverlayBackdropMode =
    rawBackdropMode === 'dim' || rawBackdropMode === 'blur'
      ? 'dim'
      : 'transparent';
  const overlayLeftCategoryIds = normalizeCategoryIdList(
    raw?.overlayLeftCategoryIds,
    DEFAULT_APP_SETTINGS.overlayLeftCategoryIds
  );
  const overlayRightCategoryIds = normalizeCategoryIdList(
    raw?.overlayRightCategoryIds,
    DEFAULT_APP_SETTINGS.overlayRightCategoryIds
  );
  const builtInCategoryCovers = {
    games: normalizeCoverDataUrl(raw?.builtInCategoryCovers?.games),
    apps: normalizeCoverDataUrl(raw?.builtInCategoryCovers?.apps),
  };
  const builtInCategoryShortcuts = {
    games: normalizeOptionalShortcut(raw?.builtInCategoryShortcuts?.games),
    apps: normalizeOptionalShortcut(raw?.builtInCategoryShortcuts?.apps),
  };

  const directOverlayEnabled = raw?.directOverlayEnabled === true;
  const directOverlayShortcut = normalizeOverlayShortcut(
    raw?.directOverlayShortcut,
    DEFAULT_DIRECT_OVERLAY_SHORTCUT
  );
  const directOverlaySourceType = ALLOWED_DIRECT_OVERLAY_SOURCES.includes(
    raw?.directOverlaySourceType as DirectOverlaySourceType
  )
    ? (raw?.directOverlaySourceType as DirectOverlaySourceType)
    : DEFAULT_APP_SETTINGS.directOverlaySourceType;

  const directOverlayCategoryId =
    typeof raw?.directOverlayCategoryId === 'string' &&
    raw.directOverlayCategoryId.trim().length > 0
      ? raw.directOverlayCategoryId.trim()
      : DEFAULT_APP_SETTINGS.directOverlayCategoryId;

  const directOverlayCustomItemIds = normalizeCategoryIdList(
    raw?.directOverlayCustomItemIds,
    DEFAULT_APP_SETTINGS.directOverlayCustomItemIds
  );

  const directOverlayPlacement = ALLOWED_DIRECT_OVERLAY_PLACEMENTS.includes(
    raw?.directOverlayPlacement as DirectOverlayPlacement
  )
    ? (raw?.directOverlayPlacement as DirectOverlayPlacement)
    : DEFAULT_APP_SETTINGS.directOverlayPlacement;

  const directOverlayShowSearch = raw?.directOverlayShowSearch === true;
  const directOverlaySearchPosition =
    ALLOWED_DIRECT_OVERLAY_SEARCH_POSITIONS.includes(
      raw?.directOverlaySearchPosition as DirectOverlaySearchPosition
    )
      ? (raw?.directOverlaySearchPosition as DirectOverlaySearchPosition)
      : DEFAULT_APP_SETTINGS.directOverlaySearchPosition;

  const directOverlayColumns = normalizeBoundedInt(
    raw?.directOverlayColumns,
    0,
    DIRECT_OVERLAY_GRID_MAX,
    DEFAULT_APP_SETTINGS.directOverlayColumns
  );
  const directOverlayRows = normalizeBoundedInt(
    raw?.directOverlayRows,
    0,
    DIRECT_OVERLAY_GRID_MAX,
    DEFAULT_APP_SETTINGS.directOverlayRows
  );
  const directOverlayTileSize = normalizeBoundedInt(
    raw?.directOverlayTileSize,
    DIRECT_OVERLAY_TILE_SIZE_MIN,
    DIRECT_OVERLAY_TILE_SIZE_MAX,
    DEFAULT_APP_SETTINGS.directOverlayTileSize
  );
  const directOverlayGap = normalizeBoundedInt(
    raw?.directOverlayGap,
    8,
    44,
    DEFAULT_APP_SETTINGS.directOverlayGap
  );
  const directOverlayShowLabels = raw?.directOverlayShowLabels !== false;
  const categoryDisplayMode = ALLOWED_CATEGORY_DISPLAY_MODES.includes(
    raw?.categoryDisplayMode as CategoryDisplayMode
  )
    ? (raw?.categoryDisplayMode as CategoryDisplayMode)
    : DEFAULT_APP_SETTINGS.categoryDisplayMode;
  const categoryIconsShowLabels = raw?.categoryIconsShowLabels !== false;
  const iconFrameMode = ALLOWED_ICON_FRAME_MODES.includes(
    raw?.iconFrameMode as IconFrameMode
  )
    ? (raw?.iconFrameMode as IconFrameMode)
    : DEFAULT_APP_SETTINGS.iconFrameMode;
  const libraryIconSize = normalizeBoundedInt(
    raw?.libraryIconSize,
    LIBRARY_ICON_SIZE_MIN,
    LIBRARY_ICON_SIZE_MAX,
    DEFAULT_APP_SETTINGS.libraryIconSize
  );
  const themeMode = ALLOWED_THEME_MODES.includes(
    raw?.themeMode as AppThemeMode
  )
    ? (raw?.themeMode as AppThemeMode)
    : DEFAULT_APP_SETTINGS.themeMode;
  const accentColorMode = ALLOWED_ACCENT_COLOR_MODES.includes(
    raw?.accentColorMode as AccentColorMode
  )
    ? (raw?.accentColorMode as AccentColorMode)
    : DEFAULT_APP_SETTINGS.accentColorMode;
  const customAccentHex =
    normalizeHexColor(raw?.customAccentHex) ??
    DEFAULT_APP_SETTINGS.customAccentHex;
  const savedAccentSwatches = normalizeSavedAccentSwatches(
    raw?.savedAccentSwatches
  );

  return {
    defaultStorageRootDir: dir,
    maxBackupsPerGame: limit,
    librarySort,
    startupView,
    startupCategoryId,
    launchAtStartup,
    devModeEnabled,
    overlayEnabled,
    overlayPrewarmEnabled,
    overlayShortcut,
    overlayBackdropMode,
    overlayLeftCategoryIds,
    overlayRightCategoryIds,
    builtInCategoryCovers,
    builtInCategoryShortcuts,
    directOverlayEnabled,
    directOverlayShortcut,
    directOverlaySourceType,
    directOverlayCategoryId,
    directOverlayCustomItemIds,
    directOverlayPlacement,
    directOverlayShowSearch,
    directOverlaySearchPosition,
    directOverlayColumns,
    directOverlayRows,
    directOverlayTileSize,
    directOverlayGap,
    directOverlayShowLabels,
    categoryDisplayMode,
    categoryIconsShowLabels,
    iconFrameMode,
    libraryIconSize,
    themeMode,
    accentColorMode,
    customAccentHex,
    savedAccentSwatches,
  };
}

export function validateSettingsPath(path: string): string | null {
  if (!path.trim()) {
    return 'Вкажіть базову папку-сховище за замовчуванням';
  }
  return null;
}

function parseTimestamp(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function sortGames(
  games: GameProject[],
  sortOrder: LibrarySortOrder
): GameProject[] {
  const copy = [...games];
  if (sortOrder === 'name') {
    return copy.sort((a, b) =>
      a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' })
    );
  }

  return copy.sort((a, b) => {
    const aLaunch = parseTimestamp(a.lastLaunchAt);
    const bLaunch = parseTimestamp(b.lastLaunchAt);
    if (aLaunch !== bLaunch) {
      return bLaunch - aLaunch;
    }
    const aUpdated = parseTimestamp(a.updatedAt);
    const bUpdated = parseTimestamp(b.updatedAt);
    if (aUpdated !== bUpdated) {
      return bUpdated - aUpdated;
    }
    return a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' });
  });
}
