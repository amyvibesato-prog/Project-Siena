import type {
  AppSettings,
  BridgeLogEntry,
  CustomCategory,
  DeleteGameOptions,
  GameProject,
  RestoreBackupResult,
  SaveBackup,
  SaveProfile,
  VirtualSaveFile,
} from '../types/bridge';

export interface SeedResult {
  seeded: boolean;
  games: GameProject[];
  profiles: SaveProfile[];
}

export interface BridgeAdapter {
  readonly isNative: boolean;
  listGames(): Promise<GameProject[]>;
  getGame(id: string): Promise<GameProject | null>;
  saveGame(game: GameProject): Promise<GameProject>;
  deleteGame(id: string, options?: DeleteGameOptions): Promise<void>;
  listCategories(): Promise<CustomCategory[]>;
  saveCategory(category: CustomCategory): Promise<CustomCategory>;
  deleteCategory(categoryId: string): Promise<void>;
  listProfiles(gameId: string): Promise<SaveProfile[]>;
  saveProfile(profile: SaveProfile): Promise<SaveProfile>;
  deleteProfile(id: string): Promise<void>;
  seedDemoDataIfEmpty(): Promise<SeedResult>;
  seedDemoProjects(): Promise<number>;
  clearDemoProjects(): Promise<number>;
  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<AppSettings>;
  inspectGameFolder(gameId: string): Promise<VirtualSaveFile | null>;
  writeGameFolderFile(
    gameId: string,
    file: VirtualSaveFile | null
  ): Promise<void>;
  simulateGameSaveUpdate(gameId: string): Promise<VirtualSaveFile>;
  simulateExternalUnknownFile(gameId: string): Promise<VirtualSaveFile>;
  listBackups(gameId?: string): Promise<SaveBackup[]>;
  createBackup(backup: SaveBackup): Promise<SaveBackup>;
  deleteBackup(id: string): Promise<void>;
  restoreBackup(backupId: string): Promise<RestoreBackupResult>;
  listLogs(gameId?: string): Promise<BridgeLogEntry[]>;
  addLog(entry: BridgeLogEntry): Promise<BridgeLogEntry>;
  clearLogs(): Promise<void>;
  launchGame(game: GameProject): Promise<void>;
  openSaveFolder(game: GameProject): Promise<void>;
  checkGameAvailability(game: GameProject): Promise<boolean>;
  setSimulatedGameMissing(gameId: string, missing: boolean): Promise<void>;
}
