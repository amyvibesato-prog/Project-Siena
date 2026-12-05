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
import {
  computeTextSha256Hex,
  executeRestoreBackup,
  FOLDER_MODE_LABEL,
} from '../utils/bridgeEngine';
import {
  normalizeCustomCategory,
  normalizeLibraryItem,
} from '../utils/hub';
import { DEFAULT_APP_SETTINGS, normalizeAppSettings } from '../utils/settings';
import type { BridgeAdapter, SeedResult } from './BridgeAdapter';
import {
  createDemoAppsSeed,
  createDemoSeedData,
  DEMO_PROJECT_IDS,
  isDemoProject,
} from './demoSeed';

const DB_NAME = 'ProjectSienaDB';
const DB_VERSION = 4;
const STORE_GAMES = 'games';
const STORE_PROFILES = 'profiles';
const STORE_META = 'meta';
const STORE_SETTINGS = 'settings';
const STORE_GAME_FOLDER_FILES = 'gameFolderFiles';
const STORE_BACKUPS = 'backups';
const STORE_LOGS = 'logs';
const STORE_CATEGORIES = 'categories';
const META_SEEDED_KEY = 'initial_seed_completed';
const META_APPS_SEEDED_KEY = 'apps_demo_seed_completed';
const META_SIMULATED_MISSING_KEY = 'simulated_missing_games';
const SETTINGS_RECORD_KEY = 'app_settings';

interface GameFolderRecord {
  gameId: string;
  file: VirtualSaveFile | null;
}

function normalizeGameProject(game: GameProject): GameProject {
  return normalizeLibraryItem(game);
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (
      typeof window === 'undefined' ||
      !('indexedDB' in window) ||
      !window.indexedDB
    ) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_GAMES)) {
        db.createObjectStore(STORE_GAMES, { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains(STORE_PROFILES)) {
        const profileStore = db.createObjectStore(STORE_PROFILES, {
          keyPath: 'id',
        });
        profileStore.createIndex('by_gameId', 'gameId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }

      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }

      if (!db.objectStoreNames.contains(STORE_GAME_FOLDER_FILES)) {
        db.createObjectStore(STORE_GAME_FOLDER_FILES, { keyPath: 'gameId' });
      }

      if (!db.objectStoreNames.contains(STORE_BACKUPS)) {
        const backupStore = db.createObjectStore(STORE_BACKUPS, {
          keyPath: 'id',
        });
        backupStore.createIndex('by_gameId', 'gameId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_LOGS)) {
        const logStore = db.createObjectStore(STORE_LOGS, { keyPath: 'id' });
        logStore.createIndex('by_gameId', 'gameId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_CATEGORIES)) {
        db.createObjectStore(STORE_CATEGORIES, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function wrapRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function wrapTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export class IndexedDBBridgeAdapter implements BridgeAdapter {
  readonly isNative = false;

  private dbPromise: Promise<IDBDatabase> | null = null;
  private useMemoryFallback = false;
  private memoryGames = new Map<string, GameProject>();
  private memoryCategories = new Map<string, CustomCategory>();
  private memoryProfiles = new Map<string, SaveProfile>();
  private memorySettings: AppSettings = { ...DEFAULT_APP_SETTINGS };
  private memoryGameFolderFiles = new Map<string, VirtualSaveFile | null>();
  private memoryBackups = new Map<string, SaveBackup>();
  private memoryLogs = new Map<string, BridgeLogEntry>();
  private memoryMissingGameIds = new Set<string>();
  private memorySeeded = false;
  private memoryAppsSeeded = false;

  private async getDb(): Promise<IDBDatabase | null> {
    if (this.useMemoryFallback) {
      return null;
    }

    if (!this.dbPromise) {
      this.dbPromise = openDatabase().catch(() => {
        this.useMemoryFallback = true;
        throw new Error('Fallback to in-memory storage');
      });
    }

    try {
      return await this.dbPromise;
    } catch {
      this.useMemoryFallback = true;
      return null;
    }
  }

  async listGames(): Promise<GameProject[]> {
    const db = await this.getDb();
    if (!db) {
      return Array.from(this.memoryGames.values())
        .map(normalizeGameProject)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }

    const tx = db.transaction(STORE_GAMES, 'readonly');
    const store = tx.objectStore(STORE_GAMES);
    const items = await wrapRequest<GameProject[]>(store.getAll());
    await wrapTransaction(tx);
    return items
      .map(normalizeGameProject)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async getGame(id: string): Promise<GameProject | null> {
    const db = await this.getDb();
    if (!db) {
      const found = this.memoryGames.get(id);
      return found ? normalizeGameProject(found) : null;
    }

    const tx = db.transaction(STORE_GAMES, 'readonly');
    const store = tx.objectStore(STORE_GAMES);
    const item = await wrapRequest<GameProject | undefined>(store.get(id));
    await wrapTransaction(tx);
    return item ? normalizeGameProject(item) : null;
  }

  async saveGame(game: GameProject): Promise<GameProject> {
    const normalized = normalizeGameProject(game);
    const db = await this.getDb();
    if (!db) {
      this.memoryGames.set(normalized.id, normalized);
      return normalized;
    }

    const tx = db.transaction(STORE_GAMES, 'readwrite');
    const store = tx.objectStore(STORE_GAMES);
    await wrapRequest(store.put(normalized));
    await wrapTransaction(tx);
    return normalized;
  }

  async deleteGame(
    id: string,
    options: DeleteGameOptions = { deleteFilesAndBackups: false }
  ): Promise<void> {
    const deleteAll = options.deleteFilesAndBackups === true;
    const db = await this.getDb();
    if (!db) {
      this.memoryGames.delete(id);
      this.memoryMissingGameIds.delete(id);
      if (deleteAll) {
        this.memoryGameFolderFiles.delete(id);
        for (const [profileId, profile] of this.memoryProfiles.entries()) {
          if (profile.gameId === id) {
            this.memoryProfiles.delete(profileId);
          }
        }
        for (const [backupId, backup] of this.memoryBackups.entries()) {
          if (backup.gameId === id) {
            this.memoryBackups.delete(backupId);
          }
        }
      }
      return;
    }

    const stores = deleteAll
      ? [
          STORE_GAMES,
          STORE_PROFILES,
          STORE_GAME_FOLDER_FILES,
          STORE_BACKUPS,
          STORE_META,
        ]
      : [STORE_GAMES, STORE_META];

    const tx = db.transaction(stores, 'readwrite');
    const gameStore = tx.objectStore(STORE_GAMES);
    const metaStore = tx.objectStore(STORE_META);

    await wrapRequest(gameStore.delete(id));

    const missingRecord = await wrapRequest<
      { key: string; value: string[] } | undefined
    >(metaStore.get(META_SIMULATED_MISSING_KEY));
    if (missingRecord && Array.isArray(missingRecord.value)) {
      const nextIds = missingRecord.value.filter((item) => item !== id);
      await wrapRequest(
        metaStore.put({ key: META_SIMULATED_MISSING_KEY, value: nextIds })
      );
    }

    if (deleteAll) {
      const profileStore = tx.objectStore(STORE_PROFILES);
      const folderStore = tx.objectStore(STORE_GAME_FOLDER_FILES);
      const backupStore = tx.objectStore(STORE_BACKUPS);

      const relatedProfiles = await wrapRequest<SaveProfile[]>(
        profileStore.index('by_gameId').getAll(id)
      );
      const relatedBackups = await wrapRequest<SaveBackup[]>(
        backupStore.index('by_gameId').getAll(id)
      );

      await wrapRequest(folderStore.delete(id));
      for (const profile of relatedProfiles) {
        await wrapRequest(profileStore.delete(profile.id));
      }
      for (const backup of relatedBackups) {
        await wrapRequest(backupStore.delete(backup.id));
      }
    }

    await wrapTransaction(tx);
  }

  async listCategories(): Promise<CustomCategory[]> {
    const db = await this.getDb();
    if (!db) {
      return Array.from(this.memoryCategories.values())
        .map(normalizeCustomCategory)
        .sort((a, b) => a.createdAt - b.createdAt);
    }

    const tx = db.transaction(STORE_CATEGORIES, 'readonly');
    const store = tx.objectStore(STORE_CATEGORIES);
    const items = await wrapRequest<CustomCategory[]>(store.getAll());
    await wrapTransaction(tx);
    return items
      .map(normalizeCustomCategory)
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  async saveCategory(category: CustomCategory): Promise<CustomCategory> {
    const normalized = normalizeCustomCategory(category);
    const db = await this.getDb();
    if (!db) {
      this.memoryCategories.set(normalized.id, normalized);
      return normalized;
    }

    const tx = db.transaction(STORE_CATEGORIES, 'readwrite');
    const store = tx.objectStore(STORE_CATEGORIES);
    await wrapRequest(store.put(normalized));
    await wrapTransaction(tx);
    return normalized;
  }

  async deleteCategory(categoryId: string): Promise<void> {
    const db = await this.getDb();
    if (!db) {
      this.memoryCategories.delete(categoryId);
      for (const [gameId, item] of this.memoryGames.entries()) {
        if (item.categoryId === categoryId) {
          this.memoryGames.set(
            gameId,
            normalizeGameProject({ ...item, categoryId: null })
          );
        }
      }
      return;
    }

    const tx = db.transaction([STORE_CATEGORIES, STORE_GAMES], 'readwrite');
    const categoryStore = tx.objectStore(STORE_CATEGORIES);
    const gameStore = tx.objectStore(STORE_GAMES);

    await wrapRequest(categoryStore.delete(categoryId));
    const allGames = await wrapRequest<GameProject[]>(gameStore.getAll());
    for (const item of allGames) {
      if (item.categoryId === categoryId) {
        await wrapRequest(
          gameStore.put(
            normalizeGameProject({
              ...item,
              categoryId: null,
            })
          )
        );
      }
    }

    await wrapTransaction(tx);
  }

  async listProfiles(gameId: string): Promise<SaveProfile[]> {
    const db = await this.getDb();
    if (!db) {
      return Array.from(this.memoryProfiles.values())
        .filter((p) => p.gameId === gameId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }

    const tx = db.transaction(STORE_PROFILES, 'readonly');
    const store = tx.objectStore(STORE_PROFILES);
    const index = store.index('by_gameId');
    const profiles = await wrapRequest<SaveProfile[]>(index.getAll(gameId));
    await wrapTransaction(tx);
    return profiles.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async saveProfile(profile: SaveProfile): Promise<SaveProfile> {
    const db = await this.getDb();
    if (!db) {
      this.memoryProfiles.set(profile.id, profile);
      return profile;
    }

    const tx = db.transaction(STORE_PROFILES, 'readwrite');
    const store = tx.objectStore(STORE_PROFILES);
    await wrapRequest(store.put(profile));
    await wrapTransaction(tx);
    return profile;
  }

  async deleteProfile(id: string): Promise<void> {
    const db = await this.getDb();
    if (!db) {
      this.memoryProfiles.delete(id);
      return;
    }

    const tx = db.transaction(STORE_PROFILES, 'readwrite');
    const store = tx.objectStore(STORE_PROFILES);
    await wrapRequest(store.delete(id));
    await wrapTransaction(tx);
  }

  async seedDemoDataIfEmpty(): Promise<SeedResult> {
    const db = await this.getDb();
    if (!db) {
      if (this.memorySeeded || this.memoryGames.size > 0) {
        const currentGames = await this.listGames();
        const hasApps = currentGames.some((g) => g.itemType === 'app');
        if (!hasApps && !this.memoryAppsSeeded) {
          const demoApps = createDemoAppsSeed();
          for (const app of demoApps) {
            this.memoryGames.set(app.id, app);
          }
          this.memoryAppsSeeded = true;
          return {
            seeded: true,
            games: await this.listGames(),
            profiles: Array.from(this.memoryProfiles.values()),
          };
        }
        return {
          seeded: false,
          games: currentGames,
          profiles: Array.from(this.memoryProfiles.values()),
        };
      }
      const { games, profiles, gameFolderFiles } = createDemoSeedData();
      for (const game of games) {
        this.memoryGames.set(game.id, game);
      }
      for (const profile of profiles) {
        this.memoryProfiles.set(profile.id, profile);
      }
      for (const [gameId, file] of Object.entries(gameFolderFiles)) {
        this.memoryGameFolderFiles.set(gameId, file);
      }
      this.memorySeeded = true;
      this.memoryAppsSeeded = true;
      return { seeded: true, games, profiles };
    }

    const checkTx = db.transaction([STORE_GAMES, STORE_META], 'readonly');
    const existingGames = await wrapRequest<GameProject[]>(
      checkTx.objectStore(STORE_GAMES).getAll()
    );
    const metaRecord = await wrapRequest<
      { key: string; value: boolean } | undefined
    >(checkTx.objectStore(STORE_META).get(META_SEEDED_KEY));
    const appsMetaRecord = await wrapRequest<
      { key: string; value: boolean } | undefined
    >(checkTx.objectStore(STORE_META).get(META_APPS_SEEDED_KEY));
    await wrapTransaction(checkTx);

    if (existingGames.length > 0 || metaRecord?.value) {
      const normalizedExisting = existingGames.map(normalizeGameProject);
      const hasApps = normalizedExisting.some((item) => item.itemType === 'app');
      let seededAppsNow = false;
      let mergedGames = normalizedExisting;

      if (!hasApps && !appsMetaRecord?.value) {
        const demoApps = createDemoAppsSeed();
        const appWriteTx = db.transaction([STORE_GAMES, STORE_META], 'readwrite');
        const appGameStore = appWriteTx.objectStore(STORE_GAMES);
        const appMetaStore = appWriteTx.objectStore(STORE_META);
        for (const app of demoApps) {
          await wrapRequest(appGameStore.put(app));
        }
        await wrapRequest(
          appMetaStore.put({ key: META_APPS_SEEDED_KEY, value: true })
        );
        await wrapTransaction(appWriteTx);
        mergedGames = [...normalizedExisting, ...demoApps];
        seededAppsNow = true;
      }

      const profileTx = db.transaction(STORE_PROFILES, 'readonly');
      const existingProfiles = await wrapRequest<SaveProfile[]>(
        profileTx.objectStore(STORE_PROFILES).getAll()
      );
      await wrapTransaction(profileTx);
      return {
        seeded: seededAppsNow,
        games: mergedGames.sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt)
        ),
        profiles: existingProfiles,
      };
    }

    const { games, profiles, gameFolderFiles } = createDemoSeedData();
    const writeTx = db.transaction(
      [STORE_GAMES, STORE_PROFILES, STORE_META, STORE_GAME_FOLDER_FILES],
      'readwrite'
    );
    const gameStore = writeTx.objectStore(STORE_GAMES);
    const profileStore = writeTx.objectStore(STORE_PROFILES);
    const metaStore = writeTx.objectStore(STORE_META);
    const folderStore = writeTx.objectStore(STORE_GAME_FOLDER_FILES);

    for (const game of games) {
      await wrapRequest(gameStore.put(game));
    }
    for (const profile of profiles) {
      await wrapRequest(profileStore.put(profile));
    }
    for (const [gameId, file] of Object.entries(gameFolderFiles)) {
      await wrapRequest(folderStore.put({ gameId, file }));
    }
    await wrapRequest(metaStore.put({ key: META_SEEDED_KEY, value: true }));
    await wrapRequest(metaStore.put({ key: META_APPS_SEEDED_KEY, value: true }));
    await wrapTransaction(writeTx);

    return { seeded: true, games, profiles };
  }

  async seedDemoProjects(): Promise<number> {
    const { games, profiles, gameFolderFiles } = createDemoSeedData();
    const db = await this.getDb();

    if (!db) {
      const addedGameIds = new Set<string>();
      for (const game of games) {
        if (!this.memoryGames.has(game.id)) {
          this.memoryGames.set(game.id, normalizeGameProject(game));
          addedGameIds.add(game.id);
        }
      }
      if (addedGameIds.size === 0) {
        return 0;
      }
      for (const profile of profiles) {
        if (addedGameIds.has(profile.gameId)) {
          this.memoryProfiles.set(profile.id, profile);
        }
      }
      for (const [gameId, file] of Object.entries(gameFolderFiles)) {
        if (addedGameIds.has(gameId)) {
          this.memoryGameFolderFiles.set(gameId, file);
        }
      }
      return addedGameIds.size;
    }

    const readTx = db.transaction(STORE_GAMES, 'readonly');
    const existingGames = await wrapRequest<GameProject[]>(
      readTx.objectStore(STORE_GAMES).getAll()
    );
    await wrapTransaction(readTx);

    const existingIds = new Set(existingGames.map((item) => item.id));
    const missingDemoGames = games.filter((item) => !existingIds.has(item.id));
    if (missingDemoGames.length === 0) {
      return 0;
    }

    const addedIds = new Set(missingDemoGames.map((item) => item.id));
    const writeTx = db.transaction(
      [STORE_GAMES, STORE_PROFILES, STORE_GAME_FOLDER_FILES],
      'readwrite'
    );
    const gameStore = writeTx.objectStore(STORE_GAMES);
    const profileStore = writeTx.objectStore(STORE_PROFILES);
    const folderStore = writeTx.objectStore(STORE_GAME_FOLDER_FILES);

    for (const game of missingDemoGames) {
      await wrapRequest(gameStore.put(normalizeGameProject(game)));
    }
    for (const profile of profiles) {
      if (addedIds.has(profile.gameId)) {
        await wrapRequest(profileStore.put(profile));
      }
    }
    for (const [gameId, file] of Object.entries(gameFolderFiles)) {
      if (addedIds.has(gameId)) {
        await wrapRequest(folderStore.put({ gameId, file }));
      }
    }
    await wrapTransaction(writeTx);

    return missingDemoGames.length;
  }

  async clearDemoProjects(): Promise<number> {
    const db = await this.getDb();

    if (!db) {
      const demoGames = Array.from(this.memoryGames.values()).filter((item) =>
        isDemoProject(item)
      );
      const demoIds = new Set<string>(DEMO_PROJECT_IDS);
      for (const item of demoGames) {
        demoIds.add(item.id);
        this.memoryGames.delete(item.id);
      }

      for (const demoId of demoIds) {
        this.memoryGameFolderFiles.delete(demoId);
        this.memoryMissingGameIds.delete(demoId);
      }
      for (const [profileId, profile] of this.memoryProfiles.entries()) {
        if (demoIds.has(profile.gameId)) {
          this.memoryProfiles.delete(profileId);
        }
      }
      for (const [backupId, backup] of this.memoryBackups.entries()) {
        if (demoIds.has(backup.gameId)) {
          this.memoryBackups.delete(backupId);
        }
      }
      for (const [logId, log] of this.memoryLogs.entries()) {
        if (demoIds.has(log.gameId)) {
          this.memoryLogs.delete(logId);
        }
      }

      return demoGames.length;
    }

    const tx = db.transaction(
      [
        STORE_GAMES,
        STORE_PROFILES,
        STORE_GAME_FOLDER_FILES,
        STORE_BACKUPS,
        STORE_LOGS,
        STORE_META,
      ],
      'readwrite'
    );
    const gameStore = tx.objectStore(STORE_GAMES);
    const profileStore = tx.objectStore(STORE_PROFILES);
    const folderStore = tx.objectStore(STORE_GAME_FOLDER_FILES);
    const backupStore = tx.objectStore(STORE_BACKUPS);
    const logStore = tx.objectStore(STORE_LOGS);
    const metaStore = tx.objectStore(STORE_META);

    const allGames = await wrapRequest<GameProject[]>(gameStore.getAll());
    const demoGames = allGames.filter((item) => isDemoProject(item));
    const demoIds = new Set<string>(DEMO_PROJECT_IDS);
    for (const item of demoGames) {
      demoIds.add(item.id);
      await wrapRequest(gameStore.delete(item.id));
    }

    for (const demoId of demoIds) {
      await wrapRequest(folderStore.delete(demoId));

      const relatedProfiles = await wrapRequest<SaveProfile[]>(
        profileStore.index('by_gameId').getAll(demoId)
      );
      for (const profile of relatedProfiles) {
        await wrapRequest(profileStore.delete(profile.id));
      }

      const relatedBackups = await wrapRequest<SaveBackup[]>(
        backupStore.index('by_gameId').getAll(demoId)
      );
      for (const backup of relatedBackups) {
        await wrapRequest(backupStore.delete(backup.id));
      }

      const relatedLogs = await wrapRequest<BridgeLogEntry[]>(
        logStore.index('by_gameId').getAll(demoId)
      );
      for (const log of relatedLogs) {
        await wrapRequest(logStore.delete(log.id));
      }
    }

    const missingRecord = await wrapRequest<
      { key: string; value: string[] } | undefined
    >(metaStore.get(META_SIMULATED_MISSING_KEY));
    if (missingRecord && Array.isArray(missingRecord.value)) {
      const nextIds = missingRecord.value.filter((id) => !demoIds.has(id));
      await wrapRequest(
        metaStore.put({ key: META_SIMULATED_MISSING_KEY, value: nextIds })
      );
    }

    await wrapTransaction(tx);
    return demoGames.length;
  }

  async getSettings(): Promise<AppSettings> {
    const db = await this.getDb();
    if (!db) {
      return normalizeAppSettings(this.memorySettings);
    }

    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const store = tx.objectStore(STORE_SETTINGS);
    const record = await wrapRequest<
      { key: string; value: Partial<AppSettings> } | undefined
    >(store.get(SETTINGS_RECORD_KEY));
    await wrapTransaction(tx);

    return normalizeAppSettings(record?.value);
  }

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    const normalized = normalizeAppSettings(settings);
    const db = await this.getDb();
    if (!db) {
      this.memorySettings = normalized;
      return normalized;
    }

    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    const store = tx.objectStore(STORE_SETTINGS);
    await wrapRequest(
      store.put({ key: SETTINGS_RECORD_KEY, value: normalized })
    );
    await wrapTransaction(tx);
    return normalized;
  }

  async inspectGameFolder(gameId: string): Promise<VirtualSaveFile | null> {
    const db = await this.getDb();
    if (!db) {
      if (this.memoryGameFolderFiles.has(gameId)) {
        return this.memoryGameFolderFiles.get(gameId) ?? null;
      }
      const hydrated = await this.hydrateVirtualFolderFromActiveProfile(gameId);
      this.memoryGameFolderFiles.set(gameId, hydrated);
      return hydrated;
    }

    const tx = db.transaction(STORE_GAME_FOLDER_FILES, 'readonly');
    const store = tx.objectStore(STORE_GAME_FOLDER_FILES);
    const record = await wrapRequest<GameFolderRecord | undefined>(
      store.get(gameId)
    );
    await wrapTransaction(tx);

    if (record !== undefined) {
      return record.file;
    }

    // Lazily hydrate virtual folder for games upgraded from DB v1/v2
    const hydrated = await this.hydrateVirtualFolderFromActiveProfile(gameId);
    await this.writeGameFolderFile(gameId, hydrated);
    return hydrated;
  }

  private async hydrateVirtualFolderFromActiveProfile(
    gameId: string
  ): Promise<VirtualSaveFile | null> {
    const game = await this.getGame(gameId);
    if (!game || !game.activeProfileId) {
      return null;
    }
    const profiles = await this.listProfiles(gameId);
    const active = profiles.find((p) => p.id === game.activeProfileId);
    if (!active || !active.fileHash) {
      return null;
    }
    const isFolderMode = game.saveMode === 'folder';
    return {
      fileName: isFolderMode ? FOLDER_MODE_LABEL : game.saveFileName,
      mtime: active.mtime ?? Date.now(),
      fileHash: active.fileHash,
      fileSizeBytes: active.fileSizeBytes,
      ...(isFolderMode
        ? { fileCount: active.fileCount ?? 1 }
        : typeof active.fileCount === 'number'
          ? { fileCount: active.fileCount }
          : {}),
      isExternalUnknown: false,
    };
  }

  async writeGameFolderFile(
    gameId: string,
    file: VirtualSaveFile | null
  ): Promise<void> {
    const db = await this.getDb();
    if (!db) {
      this.memoryGameFolderFiles.set(gameId, file);
      return;
    }

    const tx = db.transaction(STORE_GAME_FOLDER_FILES, 'readwrite');
    const store = tx.objectStore(STORE_GAME_FOLDER_FILES);
    await wrapRequest(store.put({ gameId, file } satisfies GameFolderRecord));
    await wrapTransaction(tx);
  }

  async simulateGameSaveUpdate(gameId: string): Promise<VirtualSaveFile> {
    const game = await this.getGame(gameId);
    const existing = await this.inspectGameFolder(gameId);
    const isFolderMode = game?.saveMode === 'folder';
    const now = Date.now();
    const baseSize = existing?.fileSizeBytes || 4_194_304;
    const nextSize = baseSize + 32_768 + Math.floor(Math.random() * 65_536);
    const nextFileCount = isFolderMode
      ? (existing?.fileCount ?? 0) + 1
      : undefined;
    const fileHash = await computeTextSha256Hex(
      `sim-game-save:${gameId}:${now}:${nextSize}:${nextFileCount ?? 1}:${Math.random()}`
    );

    const updatedFile: VirtualSaveFile = {
      fileName: isFolderMode
        ? FOLDER_MODE_LABEL
        : (game?.saveFileName || existing?.fileName || 'save.dat'),
      mtime: now,
      fileHash,
      fileSizeBytes: nextSize,
      ...(typeof nextFileCount === 'number' ? { fileCount: nextFileCount } : {}),
      isExternalUnknown: false,
    };

    await this.writeGameFolderFile(gameId, updatedFile);
    return updatedFile;
  }

  async simulateExternalUnknownFile(gameId: string): Promise<VirtualSaveFile> {
    const game = await this.getGame(gameId);
    const existing = await this.inspectGameFolder(gameId);
    const isFolderMode = game?.saveMode === 'folder';
    const now = Date.now();
    const nextSize = 9_437_184 + Math.floor(Math.random() * 262_144);
    const nextFileCount = isFolderMode
      ? Math.max(2, (existing?.fileCount ?? 1) + 2)
      : undefined;
    const fileHash = await computeTextSha256Hex(
      `sim-external-unknown:${gameId}:${now}:${nextSize}:${nextFileCount ?? 1}:${Math.random()}`
    );

    const unknownFile: VirtualSaveFile = {
      fileName: isFolderMode
        ? FOLDER_MODE_LABEL
        : (game?.saveFileName || 'unknown.sav'),
      mtime: now,
      fileHash,
      fileSizeBytes: nextSize,
      ...(typeof nextFileCount === 'number' ? { fileCount: nextFileCount } : {}),
      isExternalUnknown: true,
    };

    await this.writeGameFolderFile(gameId, unknownFile);
    return unknownFile;
  }

  async listBackups(gameId?: string): Promise<SaveBackup[]> {
    const db = await this.getDb();
    if (!db) {
      const items = Array.from(this.memoryBackups.values());
      const filtered = gameId
        ? items.filter((b) => b.gameId === gameId)
        : items;
      return filtered.sort((a, b) => b.createdAt - a.createdAt);
    }

    const tx = db.transaction(STORE_BACKUPS, 'readonly');
    const store = tx.objectStore(STORE_BACKUPS);
    const items = gameId
      ? await wrapRequest<SaveBackup[]>(store.index('by_gameId').getAll(gameId))
      : await wrapRequest<SaveBackup[]>(store.getAll());
    await wrapTransaction(tx);
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }

  async createBackup(backup: SaveBackup): Promise<SaveBackup> {
    const db = await this.getDb();
    if (!db) {
      this.memoryBackups.set(backup.id, backup);
      return backup;
    }

    const tx = db.transaction(STORE_BACKUPS, 'readwrite');
    const store = tx.objectStore(STORE_BACKUPS);
    await wrapRequest(store.put(backup));
    await wrapTransaction(tx);
    return backup;
  }

  async deleteBackup(id: string): Promise<void> {
    const db = await this.getDb();
    if (!db) {
      this.memoryBackups.delete(id);
      return;
    }

    const tx = db.transaction(STORE_BACKUPS, 'readwrite');
    const store = tx.objectStore(STORE_BACKUPS);
    await wrapRequest(store.delete(id));
    await wrapTransaction(tx);
  }

  async restoreBackup(backupId: string): Promise<RestoreBackupResult> {
    return executeRestoreBackup({
      adapter: this,
      backupId,
    });
  }

  async listLogs(gameId?: string): Promise<BridgeLogEntry[]> {
    const db = await this.getDb();
    if (!db) {
      const items = Array.from(this.memoryLogs.values());
      const filtered = gameId
        ? items.filter((l) => l.gameId === gameId)
        : items;
      return filtered.sort((a, b) => b.timestamp - a.timestamp);
    }

    const tx = db.transaction(STORE_LOGS, 'readonly');
    const store = tx.objectStore(STORE_LOGS);
    const items = gameId
      ? await wrapRequest<BridgeLogEntry[]>(
          store.index('by_gameId').getAll(gameId)
        )
      : await wrapRequest<BridgeLogEntry[]>(store.getAll());
    await wrapTransaction(tx);
    return items.sort((a, b) => b.timestamp - a.timestamp);
  }

  async addLog(entry: BridgeLogEntry): Promise<BridgeLogEntry> {
    const db = await this.getDb();
    if (!db) {
      this.memoryLogs.set(entry.id, entry);
      return entry;
    }

    const tx = db.transaction(STORE_LOGS, 'readwrite');
    const store = tx.objectStore(STORE_LOGS);
    await wrapRequest(store.put(entry));
    await wrapTransaction(tx);
    return entry;
  }

  async clearLogs(): Promise<void> {
    const db = await this.getDb();
    if (!db) {
      this.memoryLogs.clear();
      return;
    }

    const tx = db.transaction(STORE_LOGS, 'readwrite');
    const store = tx.objectStore(STORE_LOGS);
    await wrapRequest(store.clear());
    await wrapTransaction(tx);
  }

  async launchGame(_game: GameProject): Promise<void> {
    // Web sandbox: simulated launch (Electron NativeFsAdapter will spawn child process / shell.openExternal)
    return Promise.resolve();
  }

  async openSaveFolder(_game: GameProject): Promise<void> {
    // Web sandbox: UI shows toast with folder path (Electron NativeFsAdapter calls shell.openPath)
    return Promise.resolve();
  }

  private async getSimulatedMissingIds(): Promise<Set<string>> {
    const db = await this.getDb();
    if (!db) {
      return new Set(this.memoryMissingGameIds);
    }

    const tx = db.transaction(STORE_META, 'readonly');
    const store = tx.objectStore(STORE_META);
    const record = await wrapRequest<
      { key: string; value: string[] } | undefined
    >(store.get(META_SIMULATED_MISSING_KEY));
    await wrapTransaction(tx);

    return new Set(Array.isArray(record?.value) ? record.value : []);
  }

  async checkGameAvailability(game: GameProject): Promise<boolean> {
    if (!game.launchTarget.trim()) {
      return false;
    }
    const missingIds = await this.getSimulatedMissingIds();
    return !missingIds.has(game.id);
  }

  async setSimulatedGameMissing(
    gameId: string,
    missing: boolean
  ): Promise<void> {
    const db = await this.getDb();
    if (!db) {
      if (missing) {
        this.memoryMissingGameIds.add(gameId);
      } else {
        this.memoryMissingGameIds.delete(gameId);
      }
      const existing = this.memoryGames.get(gameId);
      if (existing) {
        this.memoryGames.set(gameId, {
          ...existing,
          isMissing: missing,
        });
      }
      return;
    }

    const tx = db.transaction([STORE_META, STORE_GAMES], 'readwrite');
    const metaStore = tx.objectStore(STORE_META);
    const gameStore = tx.objectStore(STORE_GAMES);

    const record = await wrapRequest<
      { key: string; value: string[] } | undefined
    >(metaStore.get(META_SIMULATED_MISSING_KEY));
    const nextSet = new Set(Array.isArray(record?.value) ? record.value : []);
    if (missing) {
      nextSet.add(gameId);
    } else {
      nextSet.delete(gameId);
    }
    await wrapRequest(
      metaStore.put({
        key: META_SIMULATED_MISSING_KEY,
        value: Array.from(nextSet),
      })
    );

    const existing = await wrapRequest<GameProject | undefined>(
      gameStore.get(gameId)
    );
    if (existing) {
      await wrapRequest(
        gameStore.put(
          normalizeGameProject({
            ...existing,
            isMissing: missing,
          })
        )
      );
    }

    await wrapTransaction(tx);
  }
}

const webFallbackBridgeAdapter: BridgeAdapter = new IndexedDBBridgeAdapter();

function resolveActiveBridgeAdapter(): BridgeAdapter {
  if (typeof window !== 'undefined' && window.sienaDesktop?.nativeBridge) {
    return window.sienaDesktop.nativeBridge;
  }
  return webFallbackBridgeAdapter;
}

export const bridgeAdapter: BridgeAdapter = new Proxy(webFallbackBridgeAdapter, {
  get(_target, prop, receiver) {
    const active = resolveActiveBridgeAdapter();
    const value = Reflect.get(active, prop, receiver);
    return typeof value === 'function' ? value.bind(active) : value;
  },
});
