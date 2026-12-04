import type {
  AppSettings,
  BackupLimitOption,
  GameProject,
  LibrarySortOrder,
  StartupViewOption,
} from '../types/bridge';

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
] as const;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultStorageRootDir: 'D:\\Games\\ProjectSiena',
  maxBackupsPerGame: 5,
  librarySort: 'recent',
  startupView: 'hub',
  devModeEnabled: false,
};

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

  const devModeEnabled = raw?.devModeEnabled === true;

  return {
    defaultStorageRootDir: dir,
    maxBackupsPerGame: limit,
    librarySort,
    startupView,
    devModeEnabled,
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
