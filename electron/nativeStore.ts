import crypto from 'crypto';
import { shell } from 'electron';
import fs from 'fs';
import path from 'path';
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
} from '../src/types/bridge';
import {
  FOLDER_MODE_LABEL,
  selectBackupsToPrune,
} from '../src/utils/bridgeEngine';
import {
  normalizeCustomCategory,
  normalizeLibraryItem,
} from '../src/utils/hub';
import { DEFAULT_APP_SETTINGS, normalizeAppSettings } from '../src/utils/settings';

interface PersistedData {
  version: number;
  games: GameProject[];
  categories: CustomCategory[];
  profiles: SaveProfile[];
  backups: SaveBackup[];
  logs: BridgeLogEntry[];
  settings: AppSettings;
}

const DATA_VERSION = 1;

function createDefaultData(): PersistedData {
  return {
    version: DATA_VERSION,
    games: [],
    categories: [],
    profiles: [],
    backups: [],
    logs: [],
    settings: { ...DEFAULT_APP_SETTINGS },
  };
}

function hashFileSync(filePath: string): string {
  const hash = crypto.createHash('sha256');
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return hash.digest('hex');
}

function walkFilesRecursive(baseDir: string, currentDir: string = baseDir): string[] {
  if (!fs.existsSync(currentDir)) return [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFilesRecursive(baseDir, full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function inspectDirectorySnapshot(dirPath: string): VirtualSaveFile | null {
  if (!dirPath || !fs.existsSync(dirPath)) return null;
  const files = walkFilesRecursive(dirPath);
  if (files.length === 0) return null;

  const manifestEntries: Array<{ name: string; size: number; hash: string }> = [];
  let totalSize = 0;
  let maxMtime = 0;

  for (const full of files) {
    const stat = fs.statSync(full);
    const rel = path.relative(dirPath, full).replace(/\\/g, '/');
    const fileHash = hashFileSync(full);
    totalSize += stat.size;
    if (stat.mtimeMs > maxMtime) {
      maxMtime = stat.mtimeMs;
    }
    manifestEntries.push({ name: rel, size: stat.size, hash: fileHash });
  }

  manifestEntries.sort((a, b) => {
    if (a.name < b.name) return -1;
    if (a.name > b.name) return 1;
    if (a.size !== b.size) return a.size - b.size;
    if (a.hash < b.hash) return -1;
    if (a.hash > b.hash) return 1;
    return 0;
  });

  const payload = [
    `folder-v1:${manifestEntries.length}`,
    ...manifestEntries.map((e) => `${e.name}\0${e.size}\0${e.hash}`),
  ].join('\n');

  const manifestHash = crypto.createHash('sha256').update(payload, 'utf8').digest('hex');

  return {
    fileName: FOLDER_MODE_LABEL,
    mtime: Math.round(maxMtime),
    fileHash: manifestHash,
    fileSizeBytes: totalSize,
    fileCount: manifestEntries.length,
  };
}

function inspectSingleFileSnapshot(
  dirPath: string,
  fileName: string
): VirtualSaveFile | null {
  if (!dirPath || !fileName) return null;
  const fullPath = path.join(dirPath, fileName);
  if (!fs.existsSync(fullPath)) return null;
  const stat = fs.statSync(fullPath);
  if (!stat.isFile()) return null;
  return {
    fileName,
    mtime: Math.round(stat.mtimeMs),
    fileHash: hashFileSync(fullPath),
    fileSizeBytes: stat.size,
  };
}

function clearDirectoryContents(dirPath: string): void {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath)) {
    fs.rmSync(path.join(dirPath, entry), { recursive: true, force: true });
  }
}

function copyFolderContents(srcDir: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  clearDirectoryContents(destDir);
  if (!fs.existsSync(srcDir)) return;
  for (const entry of fs.readdirSync(srcDir)) {
    fs.cpSync(path.join(srcDir, entry), path.join(destDir, entry), {
      recursive: true,
      force: true,
    });
  }
}

export class NativeFsStore {
  private readonly dataFilePath: string;
  private data: PersistedData;

  constructor(userDataDir: string) {
    this.dataFilePath = path.join(userDataDir, 'siena-data.json');
    this.data = this.loadFromDisk();
  }

  private loadFromDisk(): PersistedData {
    try {
      if (!fs.existsSync(this.dataFilePath)) {
        return createDefaultData();
      }
      const raw = JSON.parse(
        fs.readFileSync(this.dataFilePath, 'utf8')
      ) as Partial<PersistedData>;
      return {
        version: DATA_VERSION,
        games: Array.isArray(raw.games)
          ? raw.games.map((g) => normalizeLibraryItem(g))
          : [],
        categories: Array.isArray(raw.categories)
          ? raw.categories.map((c) => normalizeCustomCategory(c))
          : [],
        profiles: Array.isArray(raw.profiles) ? raw.profiles : [],
        backups: Array.isArray(raw.backups) ? raw.backups : [],
        logs: Array.isArray(raw.logs) ? raw.logs : [],
        settings: normalizeAppSettings(raw.settings),
      };
    } catch {
      return createDefaultData();
    }
  }

  private persist(): void {
    const dir = path.dirname(this.dataFilePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.dataFilePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.dataFilePath);
  }

  private getGameStorageRoot(game: GameProject): string {
    const base =
      game.storageRootDir?.trim() ||
      this.data.settings.defaultStorageRootDir ||
      'D:\\Games\\ProjectSiena';
    return path.join(base, game.slug || game.id);
  }

  private getProfileDir(game: GameProject, profile: SaveProfile): string {
    return path.join(this.getGameStorageRoot(game), 'profiles', profile.slug || profile.id);
  }

  private getBackupDir(game: GameProject, backupId: string): string {
    return path.join(this.getGameStorageRoot(game), '_backups', backupId);
  }

  private copyGameFolderTo(game: GameProject, destDir: string): void {
    fs.mkdirSync(destDir, { recursive: true });
    if (game.saveMode === 'folder') {
      copyFolderContents(game.gameSaveDir, destDir);
    } else if (game.gameSaveDir && game.saveFileName) {
      const srcFile = path.join(game.gameSaveDir, game.saveFileName);
      if (fs.existsSync(srcFile)) {
        fs.copyFileSync(srcFile, path.join(destDir, game.saveFileName));
      }
    }
  }

  private copySnapshotToGameFolder(game: GameProject, srcDir: string): void {
    fs.mkdirSync(game.gameSaveDir, { recursive: true });
    if (game.saveMode === 'folder') {
      copyFolderContents(srcDir, game.gameSaveDir);
    } else if (game.saveFileName) {
      const srcFile = path.join(srcDir, game.saveFileName);
      if (fs.existsSync(srcFile)) {
        fs.copyFileSync(srcFile, path.join(game.gameSaveDir, game.saveFileName));
      } else {
        // Fallback: copy first file found inside srcDir
        const files = fs.existsSync(srcDir)
          ? fs.readdirSync(srcDir).filter((f) => fs.statSync(path.join(srcDir, f)).isFile())
          : [];
        if (files.length > 0) {
          fs.copyFileSync(
            path.join(srcDir, files[0]),
            path.join(game.gameSaveDir, game.saveFileName)
          );
        }
      }
    }
  }

  // ---- Games ----
  listGames(): GameProject[] {
    return this.data.games.map((g) => ({ ...g }));
  }

  getGame(id: string): GameProject | null {
    const found = this.data.games.find((g) => g.id === id);
    return found ? { ...found } : null;
  }

  saveGame(game: GameProject): GameProject {
    const normalized = normalizeLibraryItem(game);
    const idx = this.data.games.findIndex((g) => g.id === normalized.id);
    if (idx >= 0) {
      this.data.games[idx] = normalized;
    } else {
      this.data.games.push(normalized);
    }
    if (normalized.saveBridgeEnabled && normalized.storageRootDir?.trim()) {
      try {
        fs.mkdirSync(path.join(this.getGameStorageRoot(normalized), 'profiles'), {
          recursive: true,
        });
      } catch {
        // Defer folder creation if drive is currently unavailable
      }
    }
    this.persist();
    return { ...normalized };
  }

  deleteGame(id: string, options?: DeleteGameOptions): void {
    const game = this.data.games.find((g) => g.id === id);
    this.data.games = this.data.games.filter((g) => g.id !== id);
    if (options?.deleteFilesAndBackups) {
      this.data.profiles = this.data.profiles.filter((p) => p.gameId !== id);
      this.data.backups = this.data.backups.filter((b) => b.gameId !== id);
      this.data.logs = this.data.logs.filter((l) => l.gameId !== id);
      if (game && game.saveBridgeEnabled) {
        const storageDir = this.getGameStorageRoot(game);
        try {
          if (fs.existsSync(storageDir)) {
            fs.rmSync(storageDir, { recursive: true, force: true });
          }
        } catch {
          // Non-fatal
        }
      }
    }
    this.persist();
  }

  // ---- Categories ----
  listCategories(): CustomCategory[] {
    return this.data.categories.map((c) => ({ ...c }));
  }

  saveCategory(category: CustomCategory): CustomCategory {
    const normalized = normalizeCustomCategory(category);
    const idx = this.data.categories.findIndex((c) => c.id === normalized.id);
    if (idx >= 0) {
      this.data.categories[idx] = normalized;
    } else {
      this.data.categories.push(normalized);
    }
    this.persist();
    return { ...normalized };
  }

  deleteCategory(categoryId: string): void {
    this.data.categories = this.data.categories.filter((c) => c.id !== categoryId);
    this.data.games = this.data.games.map((g) =>
      g.categoryId === categoryId ? { ...g, categoryId: null } : g
    );
    this.persist();
  }

  // ---- Profiles ----
  listProfiles(gameId: string): SaveProfile[] {
    return this.data.profiles
      .filter((p) => p.gameId === gameId)
      .map((p) => ({ ...p }));
  }

  saveProfile(profile: SaveProfile): SaveProfile {
    const idx = this.data.profiles.findIndex((p) => p.id === profile.id);
    const existing = idx >= 0 ? this.data.profiles[idx] : null;
    if (idx >= 0) {
      this.data.profiles[idx] = { ...profile };
    } else {
      this.data.profiles.push({ ...profile });
    }

    const game = this.data.games.find((g) => g.id === profile.gameId);
    if (game && game.saveBridgeEnabled) {
      const profileDir = this.getProfileDir(game, profile);
      // Handle profile rename if slug changed
      if (existing && existing.slug !== profile.slug) {
        const oldDir = this.getProfileDir(game, existing);
        if (fs.existsSync(oldDir) && !fs.existsSync(profileDir)) {
          fs.mkdirSync(path.dirname(profileDir), { recursive: true });
          fs.renameSync(oldDir, profileDir);
        }
      }
      fs.mkdirSync(profileDir, { recursive: true });

      // If profile hash matches current game folder, sync real files into profile slot
      if (profile.fileHash) {
        const currentFolderFile = this.inspectGameFolder(game.id);
        if (currentFolderFile && currentFolderFile.fileHash === profile.fileHash) {
          this.copyGameFolderTo(game, profileDir);
        }
      }
    }

    this.persist();
    return { ...profile };
  }

  deleteProfile(id: string): void {
    const profile = this.data.profiles.find((p) => p.id === id);
    this.data.profiles = this.data.profiles.filter((p) => p.id !== id);
    if (profile) {
      const game = this.data.games.find((g) => g.id === profile.gameId);
      if (game && game.saveBridgeEnabled) {
        const profileDir = this.getProfileDir(game, profile);
        try {
          if (fs.existsSync(profileDir)) {
            fs.rmSync(profileDir, { recursive: true, force: true });
          }
        } catch {
          // Non-fatal
        }
      }
    }
    this.persist();
  }

  // ---- Settings ----
  getSettings(): AppSettings {
    return normalizeAppSettings(this.data.settings);
  }

  saveSettings(settings: AppSettings): AppSettings {
    this.data.settings = normalizeAppSettings(settings);
    this.persist();
    return { ...this.data.settings };
  }

  // ---- Real Disk Inspection & Swap ----
  inspectGameFolder(gameId: string): VirtualSaveFile | null {
    const game = this.data.games.find((g) => g.id === gameId);
    if (!game || !game.saveBridgeEnabled || !game.gameSaveDir?.trim()) {
      return null;
    }
    if (game.saveMode === 'folder') {
      return inspectDirectorySnapshot(game.gameSaveDir);
    }
    return inspectSingleFileSnapshot(game.gameSaveDir, game.saveFileName);
  }

  writeGameFolderFile(gameId: string, file: VirtualSaveFile | null): void {
    const game = this.data.games.find((g) => g.id === gameId);
    if (!game || !game.saveBridgeEnabled || !game.gameSaveDir?.trim()) {
      return;
    }

    if (file === null) {
      if (game.saveMode === 'folder') {
        clearDirectoryContents(game.gameSaveDir);
      } else if (game.saveFileName) {
        const targetFile = path.join(game.gameSaveDir, game.saveFileName);
        if (fs.existsSync(targetFile)) {
          fs.rmSync(targetFile, { force: true });
        }
      }
      return;
    }

    // Locate matching snapshot folder on disk (profiles first, then backups)
    const profiles = this.data.profiles.filter((p) => p.gameId === gameId);
    const matchingProfile = profiles.find((p) => p.fileHash === file.fileHash);
    if (matchingProfile) {
      const profileDir = this.getProfileDir(game, matchingProfile);
      if (fs.existsSync(profileDir)) {
        this.copySnapshotToGameFolder(game, profileDir);
        return;
      }
    }

    const backups = this.data.backups.filter((b) => b.gameId === gameId);
    const matchingBackup = backups.find((b) => b.fileHash === file.fileHash);
    if (matchingBackup) {
      const backupDir = this.getBackupDir(game, matchingBackup.id);
      if (fs.existsSync(backupDir)) {
        this.copySnapshotToGameFolder(game, backupDir);
        return;
      }
    }
  }

  // ---- Backups ----
  listBackups(gameId?: string): SaveBackup[] {
    const list = gameId
      ? this.data.backups.filter((b) => b.gameId === gameId)
      : this.data.backups;
    return [...list].sort((a, b) => b.createdAt - a.createdAt);
  }

  createBackup(backup: SaveBackup): SaveBackup {
    const game = this.data.games.find((g) => g.id === backup.gameId);
    if (game && game.saveBridgeEnabled) {
      const backupDir = this.getBackupDir(game, backup.id);
      this.copyGameFolderTo(game, backupDir);
    }
    this.data.backups.unshift({ ...backup });
    this.persist();
    return { ...backup };
  }

  deleteBackup(id: string): void {
    const backup = this.data.backups.find((b) => b.id === id);
    this.data.backups = this.data.backups.filter((b) => b.id !== id);
    if (backup) {
      const game = this.data.games.find((g) => g.id === backup.gameId);
      if (game && game.saveBridgeEnabled) {
        const backupDir = this.getBackupDir(game, backup.id);
        try {
          if (fs.existsSync(backupDir)) {
            fs.rmSync(backupDir, { recursive: true, force: true });
          }
        } catch {
          // Non-fatal
        }
      }
    }
    this.persist();
  }

  restoreBackup(backupId: string): RestoreBackupResult {
    const backup = this.data.backups.find((b) => b.id === backupId);
    if (!backup) {
      throw new Error('Бекап не знайдено.');
    }
    const game = this.data.games.find((g) => g.id === backup.gameId);
    if (!game) {
      throw new Error('Гру для цього бекапу не знайдено.');
    }

    const currentFile = this.inspectGameFolder(game.id);
    let safetyBackupCreated = false;
    if (currentFile && currentFile.fileHash !== backup.fileHash) {
      const activeProfile = game.activeProfileId
        ? this.data.profiles.find((p) => p.id === game.activeProfileId) ?? null
        : null;
      const preRestoreBackup: SaveBackup = {
        id: `bak-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        gameId: game.id,
        gameName: game.name,
        profileId: activeProfile?.id ?? null,
        profileName:
          activeProfile?.name ??
          (game.saveMode === 'folder' ? 'Поточна папка' : 'Поточний файл'),
        fileName:
          currentFile.fileName ||
          (game.saveMode === 'folder' ? FOLDER_MODE_LABEL : game.saveFileName),
        createdAt: Date.now(),
        fileSizeBytes: currentFile.fileSizeBytes,
        fileHash: currentFile.fileHash,
        ...(typeof currentFile.fileCount === 'number'
          ? { fileCount: currentFile.fileCount }
          : {}),
        reason: 'pre_restore',
      };
      this.createBackup(preRestoreBackup);
      safetyBackupCreated = true;

      const toPrune = selectBackupsToPrune(
        this.listBackups(game.id),
        this.data.settings.maxBackupsPerGame
      );
      for (const old of toPrune) {
        if (old.id !== backupId) {
          this.deleteBackup(old.id);
        }
      }
    }

    const backupDir = this.getBackupDir(game, backup.id);
    if (fs.existsSync(backupDir)) {
      this.copySnapshotToGameFolder(game, backupDir);
    }

    const inspectedAfter = this.inspectGameFolder(game.id);
    const freshMtime = inspectedAfter?.mtime ?? Date.now();
    const restoredFile: VirtualSaveFile = inspectedAfter ?? {
      fileName: backup.fileName,
      mtime: freshMtime,
      fileHash: backup.fileHash,
      fileSizeBytes: backup.fileSizeBytes,
      ...(typeof backup.fileCount === 'number'
        ? { fileCount: backup.fileCount }
        : {}),
    };

    const nowIso = new Date().toISOString();
    const matchingProfile = backup.profileId
      ? this.data.profiles.find(
          (p) => p.id === backup.profileId && p.gameId === game.id
        ) ?? null
      : null;

    let restoredProfile: SaveProfile | null = null;
    if (matchingProfile) {
      restoredProfile = {
        ...matchingProfile,
        mtime: freshMtime,
        fileHash: restoredFile.fileHash,
        fileSizeBytes: restoredFile.fileSizeBytes,
        ...(typeof restoredFile.fileCount === 'number'
          ? { fileCount: restoredFile.fileCount }
          : {}),
        updatedAt: nowIso,
      };
      this.saveProfile(restoredProfile);
    }

    const updatedGame: GameProject = {
      ...game,
      activeProfileId: restoredProfile ? restoredProfile.id : game.activeProfileId,
      lastSyncedMtime: freshMtime,
      lastSyncedHash: restoredFile.fileHash,
      updatedAt: nowIso,
    };
    this.saveGame(updatedGame);

    this.addLog({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      gameId: game.id,
      gameName: game.name,
      type: 'backup_restored',
      message: restoredProfile
        ? `Відновлено бекап для профілю «${restoredProfile.name}».`
        : `Відновлено бекап «${backup.profileName}» у папку гри.`,
      timestamp: Date.now(),
    });

    return {
      backup,
      game: updatedGame,
      profiles: this.listProfiles(game.id),
      gameFolderFile: restoredFile,
      restoredProfile,
      safetyBackupCreated,
    };
  }

  // ---- Logs ----
  listLogs(gameId?: string): BridgeLogEntry[] {
    const list = gameId
      ? this.data.logs.filter((l) => l.gameId === gameId)
      : this.data.logs;
    return [...list].sort((a, b) => b.timestamp - a.timestamp);
  }

  addLog(entry: BridgeLogEntry): BridgeLogEntry {
    this.data.logs.unshift({ ...entry });
    if (this.data.logs.length > 500) {
      this.data.logs = this.data.logs.slice(0, 500);
    }
    this.persist();
    return { ...entry };
  }

  clearLogs(): void {
    this.data.logs = [];
    this.persist();
  }

  // ---- OS Launch / Folder / Availability ----
  async launchGame(game: GameProject): Promise<void> {
    const target = game.launchTarget.trim().replace(/^["']|["']$/g, '');
    if (!target) {
      throw new Error('Шлях запуску не вказано.');
    }
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(target)) {
      await shell.openExternal(target);
      return;
    }
    if (!fs.existsSync(target)) {
      const err = new Error(`Файл не знайдено: ${target}`) as NodeJS.ErrnoException;
      err.code = 'ENOENT';
      throw err;
    }
    const errMsg = await shell.openPath(target);
    if (errMsg) {
      throw new Error(errMsg);
    }
  }

  async openSaveFolder(game: GameProject): Promise<void> {
    const dir = game.gameSaveDir?.trim();
    if (!dir) {
      throw new Error('Папка сейвів не вказана.');
    }
    if (!fs.existsSync(dir)) {
      const err = new Error(`Папку не знайдено: ${dir}`) as NodeJS.ErrnoException;
      err.code = 'ENOENT';
      throw err;
    }
    const errMsg = await shell.openPath(dir);
    if (errMsg) {
      throw new Error(errMsg);
    }
  }

  checkGameAvailability(game: GameProject): boolean {
    const target = game.launchTarget.trim().replace(/^["']|["']$/g, '');
    if (!target) return false;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(target)) {
      return true;
    }
    return fs.existsSync(target);
  }
}
