import type { BridgeAdapter } from '../storage/BridgeAdapter';
import type {
  AppSettings,
  BackupReason,
  BridgeLogEntry,
  BridgeLogType,
  GameProject,
  RestoreBackupResult,
  SaveBackup,
  SaveMode,
  SaveProfile,
  SyncState,
  VirtualSaveFile,
} from '../types/bridge';
import { toSafeSlug } from './slug';

export const FOLDER_MODE_LABEL = 'Вся папка (*)';

export interface FolderManifestEntry {
  name: string;
  size: number;
  hash: string;
}

export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    globalThis.crypto.subtle &&
    typeof globalThis.crypto.subtle.digest === 'function'
  ) {
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', buffer);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Deterministic fallback for restricted non-secure contexts
  const view = new Uint8Array(buffer);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < view.length; i += 1) {
    h1 = Math.imul(h1 ^ view[i], 2654435761);
    h2 = Math.imul(h2 ^ view[i], 1597334677);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`.repeat(4);
}

export async function computeTextSha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return computeSha256Hex(copy);
}

/**
 * Deterministically hashes an entire folder manifest by sorting entries by filename
 * (tie-breaking on size and hash) and computing a single SHA-256 digest.
 */
export async function computeFolderManifestHash(
  entries: FolderManifestEntry[]
): Promise<string> {
  const sorted = [...entries].sort((a, b) => {
    if (a.name < b.name) return -1;
    if (a.name > b.name) return 1;
    if (a.size !== b.size) return a.size - b.size;
    if (a.hash < b.hash) return -1;
    if (a.hash > b.hash) return 1;
    return 0;
  });

  const payload = [
    `folder-v1:${sorted.length}`,
    ...sorted.map((entry) => `${entry.name}\0${entry.size}\0${entry.hash}`),
  ].join('\n');

  return computeTextSha256Hex(payload);
}

export function formatFileCount(count: number): string {
  const normalized = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const mod100 = normalized % 100;
  const mod10 = normalized % 10;
  if (mod100 >= 11 && mod100 <= 14) {
    return `${normalized} файлів`;
  }
  if (mod10 === 1) {
    return `${normalized} файл`;
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return `${normalized} файли`;
  }
  return `${normalized} файлів`;
}

export function shortHash(hash: string | null | undefined): string {
  if (!hash) {
    return '—';
  }
  return hash.slice(0, 8);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 Б';
  }
  if (bytes < 1024) {
    return `${bytes} Б`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} КБ`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export function formatDateTime(timestamp: number): string {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) {
    return '—';
  }
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const sec = String(d.getSeconds()).padStart(2, '0');
  return `${dd}.${mm} ${hh}:${min}:${sec}`;
}

export function buildProfileFilePreview(
  storageRootDir: string,
  gameSlug: string,
  profileName: string,
  saveFileName: string,
  saveMode: SaveMode = 'file'
): string {
  const cleanRoot =
    storageRootDir.trim().replace(/[\\/]+$/, '') || 'D:\\Games\\ProjectSiena';
  const cleanGameSlug = gameSlug.trim() || 'game';
  const profileSlug = toSafeSlug(profileName, 'new-profile');
  if (saveMode === 'folder') {
    return `${cleanRoot}\\${cleanGameSlug}\\profiles\\${profileSlug}\\*`;
  }
  const cleanFile = saveFileName.trim() || 'save.dat';
  return `${cleanRoot}\\${cleanGameSlug}\\profiles\\${profileSlug}\\${cleanFile}`;
}

/**
 * Pure file-state analyzer comparing the actual file in `gameSaveDir`
 * against the game's active profile and last sync metadata.
 */
export function analyzeGameFolderState(
  game: GameProject,
  profiles: SaveProfile[],
  gameFolderFile: VirtualSaveFile | null
): SyncState {
  if (profiles.length === 0) {
    return 'no_profiles';
  }

  const activeProfile = game.activeProfileId
    ? profiles.find((p) => p.id === game.activeProfileId) ?? null
    : null;

  if (gameFolderFile) {
    if (gameFolderFile.isExternalUnknown) {
      return 'unknown_conflict';
    }

    if (!activeProfile) {
      return 'unknown_conflict';
    }

    if (activeProfile.fileHash && gameFolderFile.fileHash === activeProfile.fileHash) {
      return 'synced';
    }

    const hasExpectedSession = game.lastLaunchAt !== null;
    const isNewerThanLastSync =
      game.lastSyncedMtime !== null && gameFolderFile.mtime > game.lastSyncedMtime;
    const hashChangedAfterSync =
      game.lastSyncedHash !== null &&
      gameFolderFile.fileHash !== game.lastSyncedHash;

    // Empty slot populated during a launched game session
    if (hasExpectedSession && !activeProfile.fileHash && activeProfile.fileSizeBytes === 0) {
      return 'modified_by_game';
    }

    if (hasExpectedSession && (isNewerThanLastSync || hashChangedAfterSync)) {
      return 'modified_by_game';
    }

    return 'unknown_conflict';
  }

  // No file currently in game folder
  if (!activeProfile) {
    return 'needs_swap';
  }

  // Empty active profile matches empty game folder
  if (!activeProfile.fileHash && activeProfile.fileSizeBytes === 0) {
    return 'synced';
  }

  return 'needs_swap';
}

/**
 * Given all backups for a single game, returns the older backups
 * that exceed `maxBackupsPerGame` and should be deleted.
 */
export function selectBackupsToPrune(
  backupsForGame: SaveBackup[],
  maxBackupsPerGame: number
): SaveBackup[] {
  const limit = Math.max(1, Math.floor(maxBackupsPerGame));
  if (backupsForGame.length <= limit) {
    return [];
  }
  const sortedNewestFirst = [...backupsForGame].sort(
    (a, b) => b.createdAt - a.createdAt
  );
  return sortedNewestFirst.slice(limit);
}

export type ConflictResolutionAction =
  | { action: 'save_as_new'; newProfileName: string }
  | { action: 'update_active' }
  | { action: 'backup_and_override' };

export type SwapAndLaunchResult =
  | {
      status: 'conflict_required';
      gameFolderFile: VirtualSaveFile;
      activeProfile: SaveProfile | null;
    }
  | {
      status: 'completed';
      game: GameProject;
      profiles: SaveProfile[];
      gameFolderFile: VirtualSaveFile | null;
      didSyncBack: boolean;
      didBackup: boolean;
      didSwap: boolean;
    };

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function appendLog(
  adapter: BridgeAdapter,
  game: GameProject,
  type: BridgeLogType,
  message: string
): Promise<BridgeLogEntry> {
  return adapter.addLog({
    id: makeId('log'),
    gameId: game.id,
    gameName: game.name,
    type,
    message,
    timestamp: Date.now(),
  });
}

async function createRotatedBackup(
  adapter: BridgeAdapter,
  game: GameProject,
  profile: SaveProfile | null,
  file: VirtualSaveFile,
  reason: BackupReason,
  maxBackupsPerGame: number
): Promise<SaveBackup> {
  const isFolderMode = game.saveMode === 'folder';
  const resolvedFileCount =
    typeof file.fileCount === 'number'
      ? file.fileCount
      : isFolderMode
        ? (profile?.fileCount ?? 1)
        : undefined;

  const backup: SaveBackup = {
    id: makeId('bak'),
    gameId: game.id,
    gameName: game.name,
    profileId: profile?.id ?? null,
    profileName:
      profile?.name ?? (isFolderMode ? 'Невідома папка' : 'Невідомий файл'),
    fileName:
      file.fileName || (isFolderMode ? FOLDER_MODE_LABEL : game.saveFileName),
    createdAt: Date.now(),
    fileSizeBytes: file.fileSizeBytes,
    fileHash: file.fileHash,
    ...(typeof resolvedFileCount === 'number'
      ? { fileCount: resolvedFileCount }
      : {}),
    reason,
  };

  await adapter.createBackup(backup);

  const allGameBackups = await adapter.listBackups(game.id);
  const toDelete = selectBackupsToPrune(allGameBackups, maxBackupsPerGame);
  for (const stale of toDelete) {
    await adapter.deleteBackup(stale.id);
  }

  const logMessage =
    reason === 'conflict_override'
      ? `Створено бекап конфліктного ${isFolderMode ? 'збереження папки' : 'файлу'} (${shortHash(file.fileHash)}) перед перезаписом`
      : reason === 'pre_restore'
        ? `Створено страхувальний бекап (${shortHash(file.fileHash)}) перед відновленням`
        : `Створено страхувальний бекап профілю «${backup.profileName}» (${shortHash(file.fileHash)})`;

  await appendLog(adapter, game, 'backup', logMessage);

  return backup;
}

/**
 * Manual sync-back without launching the game (for the "Синхронізувати зараз" button).
 */
export async function executeManualSyncBack(params: {
  adapter: BridgeAdapter;
  game: GameProject;
  profiles: SaveProfile[];
}): Promise<{
  game: GameProject;
  profiles: SaveProfile[];
  gameFolderFile: VirtualSaveFile | null;
  syncedProfile: SaveProfile;
}> {
  const { adapter, game, profiles } = params;
  const gameFolderFile = await adapter.inspectGameFolder(game.id);
  const activeProfile = profiles.find((p) => p.id === game.activeProfileId);

  if (!activeProfile || !gameFolderFile) {
    throw new Error('Немає активного профілю або файлу у папці гри для синхронізації');
  }

  const nowIso = new Date().toISOString();
  const updatedProfile: SaveProfile = {
    ...activeProfile,
    mtime: gameFolderFile.mtime,
    fileHash: gameFolderFile.fileHash,
    fileSizeBytes: gameFolderFile.fileSizeBytes,
    ...(typeof gameFolderFile.fileCount === 'number'
      ? { fileCount: gameFolderFile.fileCount }
      : {}),
    updatedAt: nowIso,
  };

  const updatedGame: GameProject = {
    ...game,
    lastSyncedMtime: gameFolderFile.mtime,
    lastSyncedHash: gameFolderFile.fileHash,
    updatedAt: nowIso,
  };

  await adapter.saveProfile(updatedProfile);
  await adapter.saveGame(updatedGame);
  await appendLog(
    adapter,
    updatedGame,
    'sync_back',
    `Синхронізовано прогрес у профіль «${updatedProfile.name}» (${shortHash(gameFolderFile.fileHash)})`
  );

  const nextProfiles = profiles.map((p) =>
    p.id === updatedProfile.id ? updatedProfile : p
  );

  return {
    game: updatedGame,
    profiles: nextProfiles,
    gameFolderFile,
    syncedProfile: updatedProfile,
  };
}

/**
 * Full Save Bridge swap & launch pipeline:
 * 1. Inspect game folder.
 * 2. Pause for ConflictResolutionModal if `unknown_conflict` and no resolution passed.
 * 3. Resolve conflict or run automatic `sync-back` if `modified_by_game`.
 * 4. Create rotated safety backup before overwriting when swapping.
 * 5. Swap target profile into game folder and update metadata.
 * 6. Launch game and log all operations.
 */
export async function executeSwapAndLaunch(params: {
  adapter: BridgeAdapter;
  game: GameProject;
  profiles: SaveProfile[];
  targetProfile: SaveProfile;
  settings: AppSettings;
  conflictResolution?: ConflictResolutionAction;
}): Promise<SwapAndLaunchResult> {
  const { adapter, settings, conflictResolution } = params;
  let currentGame: GameProject = { ...params.game };
  let currentProfiles: SaveProfile[] = [...params.profiles];
  let currentTarget: SaveProfile = { ...params.targetProfile };

  let gameFolderFile = await adapter.inspectGameFolder(currentGame.id);
  const folderState = analyzeGameFolderState(
    currentGame,
    currentProfiles,
    gameFolderFile
  );
  const activeProfile = currentGame.activeProfileId
    ? currentProfiles.find((p) => p.id === currentGame.activeProfileId) ?? null
    : null;

  if (folderState === 'unknown_conflict' && gameFolderFile && !conflictResolution) {
    return {
      status: 'conflict_required',
      gameFolderFile,
      activeProfile,
    };
  }

  let didSyncBack = false;
  let didBackup = false;
  let didSwap = false;
  const nowIso = new Date().toISOString();

  // Handle explicit conflict resolution
  if (folderState === 'unknown_conflict' && gameFolderFile && conflictResolution) {
    if (conflictResolution.action === 'save_as_new') {
      const cleanName = conflictResolution.newProfileName.trim();
      const createdProfile: SaveProfile = {
        id: makeId('prof'),
        gameId: currentGame.id,
        slug: toSafeSlug(cleanName, 'saved-conflict'),
        name: cleanName,
        updatedAt: nowIso,
        lastLaunchAt: null,
        fileSizeBytes: gameFolderFile.fileSizeBytes,
        fileHash: gameFolderFile.fileHash,
        mtime: gameFolderFile.mtime,
        ...(typeof gameFolderFile.fileCount === 'number'
          ? { fileCount: gameFolderFile.fileCount }
          : {}),
      };
      await adapter.saveProfile(createdProfile);
      currentProfiles = [createdProfile, ...currentProfiles];
      await appendLog(
        adapter,
        currentGame,
        'profile_created',
        `Створено профіль «${createdProfile.name}» із невідомого ${currentGame.saveMode === 'folder' ? 'вмісту папки гри' : 'файлу папки гри'}`
      );
      await appendLog(
        adapter,
        currentGame,
        'conflict_resolved',
        `Конфлікт вирішено: збереження перенесено у новий профіль «${createdProfile.name}»`
      );
    } else if (conflictResolution.action === 'update_active' && activeProfile) {
      const updatedActive: SaveProfile = {
        ...activeProfile,
        mtime: gameFolderFile.mtime,
        fileHash: gameFolderFile.fileHash,
        fileSizeBytes: gameFolderFile.fileSizeBytes,
        ...(typeof gameFolderFile.fileCount === 'number'
          ? { fileCount: gameFolderFile.fileCount }
          : {}),
        updatedAt: nowIso,
      };
      await adapter.saveProfile(updatedActive);
      currentProfiles = currentProfiles.map((p) =>
        p.id === updatedActive.id ? updatedActive : p
      );
      if (currentTarget.id === updatedActive.id) {
        currentTarget = updatedActive;
      }
      currentGame = {
        ...currentGame,
        lastSyncedMtime: gameFolderFile.mtime,
        lastSyncedHash: gameFolderFile.fileHash,
      };
      // Clear external flag since user explicitly accepted this file into active profile
      const acceptedFile: VirtualSaveFile = {
        ...gameFolderFile,
        isExternalUnknown: false,
      };
      await adapter.writeGameFolderFile(currentGame.id, acceptedFile);
      gameFolderFile = acceptedFile;
      didSyncBack = true;

      await appendLog(
        adapter,
        currentGame,
        'sync_back',
        `Оновлено активний профіль «${updatedActive.name}» файлом із папки гри`
      );
      await appendLog(
        adapter,
        currentGame,
        'conflict_resolved',
        `Конфлікт вирішено: оновлено активний профіль «${updatedActive.name}»`
      );
    } else if (conflictResolution.action === 'backup_and_override') {
      await createRotatedBackup(
        adapter,
        currentGame,
        activeProfile,
        gameFolderFile,
        'conflict_override',
        settings.maxBackupsPerGame
      );
      didBackup = true;
      await appendLog(
        adapter,
        currentGame,
        'conflict_resolved',
        `Конфлікт вирішено: створено бекап і перезаписано профілем «${currentTarget.name}»`
      );
    }
  } else if (
    folderState === 'modified_by_game' &&
    activeProfile &&
    gameFolderFile
  ) {
    // Automatic sync-back before swapping or re-launching
    const syncedActive: SaveProfile = {
      ...activeProfile,
      mtime: gameFolderFile.mtime,
      fileHash: gameFolderFile.fileHash,
      fileSizeBytes: gameFolderFile.fileSizeBytes,
      ...(typeof gameFolderFile.fileCount === 'number'
        ? { fileCount: gameFolderFile.fileCount }
        : {}),
      updatedAt: nowIso,
    };
    await adapter.saveProfile(syncedActive);
    currentProfiles = currentProfiles.map((p) =>
      p.id === syncedActive.id ? syncedActive : p
    );
    if (currentTarget.id === syncedActive.id) {
      currentTarget = syncedActive;
    }
    currentGame = {
      ...currentGame,
      lastSyncedMtime: gameFolderFile.mtime,
      lastSyncedHash: gameFolderFile.fileHash,
    };
    didSyncBack = true;

    await appendLog(
      adapter,
      currentGame,
      'sync_back',
      `Автосинхронізація профілю «${syncedActive.name}» (${shortHash(gameFolderFile.fileHash)})`
    );
  }

  // Determine whether game folder file needs to be swapped/replaced with targetProfile
  const isDifferentProfile = currentTarget.id !== currentGame.activeProfileId;
  const mustOverrideConflictFile =
    conflictResolution?.action === 'backup_and_override' ||
    conflictResolution?.action === 'save_as_new';
  const isMissingTargetFileInFolder =
    !gameFolderFile && Boolean(currentTarget.fileHash);
  const shouldSwap =
    isDifferentProfile || mustOverrideConflictFile || isMissingTargetFileInFolder;

  if (shouldSwap) {
    if (gameFolderFile && !didBackup) {
      await createRotatedBackup(
        adapter,
        currentGame,
        activeProfile,
        gameFolderFile,
        'pre_swap',
        settings.maxBackupsPerGame
      );
      didBackup = true;
    }

    if (currentTarget.fileHash) {
      const isFolderMode = currentGame.saveMode === 'folder';
      const nextFolderFile: VirtualSaveFile = {
        fileName: isFolderMode ? FOLDER_MODE_LABEL : currentGame.saveFileName,
        mtime: currentTarget.mtime ?? Date.now(),
        fileHash: currentTarget.fileHash,
        fileSizeBytes: currentTarget.fileSizeBytes,
        ...(isFolderMode
          ? { fileCount: currentTarget.fileCount ?? 1 }
          : typeof currentTarget.fileCount === 'number'
            ? { fileCount: currentTarget.fileCount }
            : {}),
        isExternalUnknown: false,
      };
      await adapter.writeGameFolderFile(currentGame.id, nextFolderFile);
      gameFolderFile = nextFolderFile;
    } else {
      // Empty slot: clear folder so the game starts a fresh save
      await adapter.writeGameFolderFile(currentGame.id, null);
      gameFolderFile = null;
    }

    currentGame = {
      ...currentGame,
      activeProfileId: currentTarget.id,
      lastSyncedMtime: currentTarget.mtime,
      lastSyncedHash: currentTarget.fileHash,
    };
    didSwap = true;

    await appendLog(
      adapter,
      currentGame,
      'swap',
      `Підмінено активний сейв на профіль «${currentTarget.name}»`
    );
  }

  // Update launch timestamps and persist
  const launchedTarget: SaveProfile = {
    ...currentTarget,
    lastLaunchAt: nowIso,
  };
  currentProfiles = currentProfiles.map((p) =>
    p.id === launchedTarget.id ? launchedTarget : p
  );
  currentGame = {
    ...currentGame,
    activeProfileId: launchedTarget.id,
    lastLaunchAt: nowIso,
    updatedAt: nowIso,
  };

  await adapter.saveProfile(launchedTarget);
  await adapter.saveGame(currentGame);

  await adapter.launchGame(currentGame);
  await appendLog(
    adapter,
    currentGame,
    'launch',
    `Запуск ${currentGame.name} • Профіль «${launchedTarget.name}»`
  );

  return {
    status: 'completed',
    game: currentGame,
    profiles: currentProfiles,
    gameFolderFile,
    didSyncBack,
    didBackup,
    didSwap,
  };
}

/**
 * 1-click backup restore pipeline:
 * 1. Creates a rotated `pre_restore` safety backup if a different file currently exists in the game folder.
 * 2. Writes the restored backup snapshot back into the game folder with a fresh mtime.
 * 3. Updates the matching save profile (if it still exists) and syncs the game metadata.
 * 4. Persists a `backup_restored` entry in the operation log.
 */
export async function executeRestoreBackup(params: {
  adapter: BridgeAdapter;
  backupId: string;
  maxBackupsPerGame?: number;
}): Promise<RestoreBackupResult> {
  const { adapter, backupId } = params;
  const allBackups = await adapter.listBackups();
  const backup = allBackups.find((b) => b.id === backupId);

  if (!backup) {
    throw new Error('Обраний бекап не знайдено');
  }

  const game = await adapter.getGame(backup.gameId);
  if (!game) {
    throw new Error('Гру для цього бекапу не знайдено у бібліотеці');
  }

  const profiles = await adapter.listProfiles(game.id);
  const currentFolderFile = await adapter.inspectGameFolder(game.id);
  const maxLimit =
    params.maxBackupsPerGame ?? (await adapter.getSettings()).maxBackupsPerGame;

  let safetyBackupCreated = false;
  if (currentFolderFile && currentFolderFile.fileHash !== backup.fileHash) {
    const activeProfile = game.activeProfileId
      ? profiles.find((p) => p.id === game.activeProfileId) ?? null
      : null;

    await createRotatedBackup(
      adapter,
      game,
      activeProfile,
      currentFolderFile,
      'pre_restore',
      maxLimit
    );
    safetyBackupCreated = true;
  }

  const freshMtime = Date.now();
  const nowIso = new Date().toISOString();
  const isFolderMode = game.saveMode === 'folder';
  const restoredFileCount =
    typeof backup.fileCount === 'number'
      ? backup.fileCount
      : isFolderMode
        ? 1
        : undefined;
  const restoredFile: VirtualSaveFile = {
    fileName:
      backup.fileName || (isFolderMode ? FOLDER_MODE_LABEL : game.saveFileName),
    mtime: freshMtime,
    fileHash: backup.fileHash,
    fileSizeBytes: backup.fileSizeBytes,
    ...(typeof restoredFileCount === 'number'
      ? { fileCount: restoredFileCount }
      : {}),
    isExternalUnknown: false,
  };

  await adapter.writeGameFolderFile(game.id, restoredFile);

  const matchingProfile = backup.profileId
    ? profiles.find((p) => p.id === backup.profileId) ?? null
    : null;

  let nextProfiles = profiles;
  let restoredProfile: SaveProfile | null = null;
  let updatedGame: GameProject;

  if (matchingProfile) {
    const updatedProfile: SaveProfile = {
      ...matchingProfile,
      mtime: freshMtime,
      fileHash: backup.fileHash,
      fileSizeBytes: backup.fileSizeBytes,
      ...(typeof restoredFileCount === 'number'
        ? { fileCount: restoredFileCount }
        : {}),
      updatedAt: nowIso,
    };
    await adapter.saveProfile(updatedProfile);
    restoredProfile = updatedProfile;
    nextProfiles = profiles.map((p) =>
      p.id === updatedProfile.id ? updatedProfile : p
    );

    updatedGame = {
      ...game,
      activeProfileId: updatedProfile.id,
      lastSyncedMtime: freshMtime,
      lastSyncedHash: backup.fileHash,
      updatedAt: nowIso,
    };
  } else {
    updatedGame = {
      ...game,
      lastSyncedMtime: freshMtime,
      lastSyncedHash: backup.fileHash,
      updatedAt: nowIso,
    };
  }

  await adapter.saveGame(updatedGame);

  await appendLog(
    adapter,
    updatedGame,
    'backup_restored',
    restoredProfile
      ? `Відновлено бекап у профіль «${restoredProfile.name}» (${shortHash(backup.fileHash)})`
      : `Відновлено бекап (${shortHash(backup.fileHash)}) у папку гри (вихідний профіль відсутній)`
  );

  return {
    backup,
    game: updatedGame,
    profiles: nextProfiles,
    gameFolderFile: restoredFile,
    restoredProfile,
    safetyBackupCreated,
  };
}

const FILE_LOCKED_PATTERN = /\b(EBUSY|EPERM|EACCES|FILE_LOCKED)\b/i;
const NOT_FOUND_PATTERN = /\bENOENT\b/i;
const CYRILLIC_PATTERN = /[А-Яа-яІіЇїЄєҐґ]/;

/**
 * Translates filesystem / OS error codes (e.g. Windows EBUSY/EPERM when a game
 * still holds an open lock on its save file) into clear Ukrainian user messages.
 */
export function formatBridgeError(error: unknown): string {
  let code = '';
  let message = '';

  if (typeof error === 'string') {
    message = error;
  } else if (error && typeof error === 'object') {
    const errObj = error as { code?: unknown; message?: unknown };
    if (typeof errObj.code === 'string') {
      code = errObj.code;
    }
    if (typeof errObj.message === 'string') {
      message = errObj.message;
    }
  }

  const combined = `${code} ${message}`.trim();

  if (FILE_LOCKED_PATTERN.test(combined)) {
    return 'Файл сейву зараз зайнятий іншою програмою — закрийте гру перед підміною або відновленням.';
  }

  if (NOT_FOUND_PATTERN.test(combined)) {
    return 'Не вдалося знайти файл або папку за вказаним шляхом.';
  }

  // Preserve intentional Ukrainian domain errors thrown by bridgeEngine
  if (message.trim() && CYRILLIC_PATTERN.test(message)) {
    return message.trim();
  }

  return 'Сталася помилка під час роботи з файлами збережень. Перевірте шляхи та спробуйте ще раз.';
}

