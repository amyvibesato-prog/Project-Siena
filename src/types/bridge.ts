export type SyncState =
  | 'synced'
  | 'modified_by_game'
  | 'needs_swap'
  | 'unknown_conflict'
  | 'no_profiles';

export type LibraryItemType = 'game' | 'app';

export type SaveMode = 'file' | 'folder';

export interface GameProject {
  id: string;
  slug: string;
  name: string;
  itemType: LibraryItemType;
  coverDataUrl: string | null;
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
  coverDataUrl: string | null;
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
  | 'backups'
  | 'logs'
  | 'settings';

export type BackupLimitOption = 3 | 5 | 10 | 20;

export type LibrarySortOrder = 'recent' | 'name';

export type StartupViewOption = 'hub' | 'library' | 'apps';

export interface AppSettings {
  defaultStorageRootDir: string;
  maxBackupsPerGame: BackupLimitOption;
  librarySort: LibrarySortOrder;
  startupView: StartupViewOption;
  devModeEnabled: boolean;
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
