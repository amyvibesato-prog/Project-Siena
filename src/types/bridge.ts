export type SyncState =
  | 'synced'
  | 'modified_by_game'
  | 'needs_swap'
  | 'unknown_conflict'
  | 'no_profiles';

export type LibraryItemType = 'game' | 'app';

export type SaveMode = 'file' | 'folder';

export interface CustomCategory {
  id: string;
  slug: string;
  name: string;
  coverDataUrl: string | null;
  defaultItemType: LibraryItemType;
  shortcut?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface GameProject {
  id: string;
  slug: string;
  name: string;
  itemType: LibraryItemType;
  categoryId?: string | null;
  coverDataUrl: string | null;
  iconDataUrl?: string | null;
  gameSaveDir: string;
  saveFileName: string;
  storageRootDir: string;
  launchTarget: string;
  saveBridgeEnabled: boolean;
  saveMode: SaveMode;
  isMissing?: boolean;
  isDemo?: boolean;
  activeProfileId: string | null;
  lastLaunchAt: string | null;
  lastSyncedMtime: number | null;
  lastSyncedHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaveProfile {
  id: string;
  gameId: string;
  slug: string;
  name: string;
  note?: string;
  updatedAt: string;
  lastLaunchAt: string | null;
  fileSizeBytes: number;
  fileHash: string | null;
  mtime: number | null;
  fileCount?: number;
}

export interface DeleteGameOptions {
  deleteFilesAndBackups: boolean;
}

export interface GameFormValues {
  name: string;
  itemType: LibraryItemType;
  categoryId?: string | null;
  coverDataUrl: string | null;
  iconDataUrl?: string | null;
  gameSaveDir: string;
  saveFileName: string;
  storageRootDir: string;
  launchTarget: string;
  saveBridgeEnabled: boolean;
  saveMode: SaveMode;
}

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
}

export type AppView =
  | 'hub'
  | 'library'
  | 'apps'
  | 'categories'
  | 'backups'
  | 'logs'
  | 'settings';

export type BackupLimitOption = 3 | 5 | 10 | 20;

export type LibrarySortOrder = 'recent' | 'name';

export type StartupViewOption = 'hub' | 'library' | 'apps' | 'categories';

export interface BuiltInCategoryCovers {
  games: string | null;
  apps: string | null;
}

export interface BuiltInCategoryShortcuts {
  games: string | null;
  apps: string | null;
}

export type OverlayModeVariant = 'vertical_line' | 'direct_dock';

export type OverlayBackdropMode = 'transparent' | 'dim' | 'blur';

export type CategoryDisplayMode = 'cards' | 'icons';

export type IconFrameMode = 'ambient_poster' | 'obsidian_badge' | 'borderless';

export type AccentColorMode = 'system' | 'custom';

export type AppThemeMode = 'system' | 'dark' | 'light';

export interface SavedAccentSwatch {
  id: string;
  hex: string;
  name?: string;
}

export type DirectOverlaySourceType = 'category' | 'custom_list';

export type DirectOverlayPlacement =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'center';

export type DirectOverlaySearchPosition =
  | 'top-center'
  | 'center'
  | 'bottom-center';

export interface AppSettings {
  defaultStorageRootDir: string;
  maxBackupsPerGame: BackupLimitOption;
  librarySort: LibrarySortOrder;
  startupView: StartupViewOption;
  startupCategoryId?: string | null;
  launchAtStartup: boolean;
  devModeEnabled: boolean;
  overlayEnabled: boolean;
  overlayPrewarmEnabled?: boolean;
  overlayShortcut: string;
  overlayBackdropMode: OverlayBackdropMode;
  overlayLeftCategoryIds: string[];
  overlayRightCategoryIds: string[];
  builtInCategoryCovers?: BuiltInCategoryCovers;
  builtInCategoryShortcuts?: BuiltInCategoryShortcuts;
  directOverlayEnabled: boolean;
  directOverlayShortcut: string;
  directOverlaySourceType: DirectOverlaySourceType;
  directOverlayCategoryId: string;
  directOverlayCustomItemIds: string[];
  directOverlayPlacement: DirectOverlayPlacement;
  directOverlayShowSearch: boolean;
  directOverlaySearchPosition: DirectOverlaySearchPosition;
  directOverlayColumns: number;
  directOverlayRows: number;
  directOverlayTileSize: number;
  directOverlayGap: number;
  directOverlayShowLabels: boolean;
  categoryDisplayMode: CategoryDisplayMode;
  categoryIconsShowLabels: boolean;
  iconFrameMode: IconFrameMode;
  libraryIconSize: number;
  themeMode: AppThemeMode;
  accentColorMode: AccentColorMode;
  customAccentHex: string;
  savedAccentSwatches: SavedAccentSwatch[];
}

export interface VirtualSaveFile {
  fileName: string;
  mtime: number;
  fileHash: string;
  fileSizeBytes: number;
  fileCount?: number;
  isExternalUnknown?: boolean;
}

export type BackupReason = 'pre_swap' | 'conflict_override' | 'pre_restore';

export interface SaveBackup {
  id: string;
  gameId: string;
  gameName: string;
  profileId: string | null;
  profileName: string;
  fileName: string;
  createdAt: number;
  fileSizeBytes: number;
  fileHash: string;
  fileCount?: number;
  reason: BackupReason;
}

export type BridgeLogType =
  | 'sync_back'
  | 'swap'
  | 'launch'
  | 'backup'
  | 'backup_restored'
  | 'conflict_resolved'
  | 'profile_created'
  | 'profile_deleted';

export interface BridgeLogEntry {
  id: string;
  gameId: string;
  gameName: string;
  type: BridgeLogType;
  message: string;
  timestamp: number;
}

export interface RestoreBackupResult {
  backup: SaveBackup;
  game: GameProject;
  profiles: SaveProfile[];
  gameFolderFile: VirtualSaveFile;
  restoredProfile: SaveProfile | null;
  safetyBackupCreated: boolean;
}

export type ProfileSourceMode =
  | 'import_game_folder'
  | 'upload_pc_file'
  | 'empty_slot';
