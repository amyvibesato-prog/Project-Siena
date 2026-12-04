import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameProject, SaveProfile } from '../types/bridge';
import {
  deriveGameSyncState,
  formatProfileSubtitle,
  getSyncStatusMeta,
  validateGameForm,
} from './syncStatus';

const baseGame: GameProject = {
  id: 'game-1',
  slug: 'dark-souls-iii',
  name: 'Dark Souls III',
  itemType: 'game',
  coverDataUrl: null,
  gameSaveDir: 'C:\\Users\\User\\AppData\\Roaming\\DarkSoulsIII\\01100001',
  saveFileName: 'DS30000.co2',
  storageRootDir: 'D:\\Games\\ProjectSiena',
  launchTarget: 'steam://rungameid/374320',
  saveBridgeEnabled: true,
  saveMode: 'file',
  activeProfileId: 'prof-1',
  lastLaunchAt: null,
  lastSyncedMtime: 1000,
  lastSyncedHash: 'abc123',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const baseProfile: SaveProfile = {
  id: 'prof-1',
  gameId: 'game-1',
  slug: 'co-op',
  name: 'Co-op з другом',
  updatedAt: '2026-12-01T14:20:00.000Z',
  lastLaunchAt: null,
  fileSizeBytes: 1024,
  fileHash: 'abc123',
  mtime: 1000,
};

test('deriveGameSyncState identifies all sync states accurately', () => {
  assert.equal(deriveGameSyncState(baseGame, []), 'no_profiles');
  assert.equal(deriveGameSyncState(baseGame, [baseProfile], 'prof-1'), 'synced');
  assert.equal(
    deriveGameSyncState(baseGame, [baseProfile, { ...baseProfile, id: 'prof-2' }], 'prof-2'),
    'needs_swap'
  );
  assert.equal(
    deriveGameSyncState(baseGame, [{ ...baseProfile, fileHash: 'changed' }]),
    'modified_by_game'
  );
  assert.equal(
    deriveGameSyncState({ ...baseGame, activeProfileId: 'missing' }, [baseProfile]),
    'unknown_conflict'
  );
});

test('getSyncStatusMeta returns Ukrainian labels and semantic dot tones', () => {
  const synced = getSyncStatusMeta('synced', new Date().toISOString());
  assert.equal(synced.dotTone, 'emerald');
  assert.match(synced.label, /^Синхронізовано/);

  const modified = getSyncStatusMeta('modified_by_game');
  assert.equal(modified.dotTone, 'amber');

  const noProfiles = getSyncStatusMeta('no_profiles');
  assert.equal(noProfiles.dotTone, 'muted');
});

test('formatProfileSubtitle formats active and inactive profiles', () => {
  assert.match(formatProfileSubtitle(baseProfile, true), /^Оновлено:/);
  assert.equal(formatProfileSubtitle(baseProfile, false), 'Неактивний');
});

test('validateGameForm catches missing fields and invalid save file names', () => {
  const emptyErrors = validateGameForm({
    name: '',
    itemType: 'game',
    coverDataUrl: null,
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: '',
    launchTarget: '',
    saveBridgeEnabled: true,
    saveMode: 'file',
  });
  assert.ok(emptyErrors.name);
  assert.ok(emptyErrors.gameSaveDir);
  assert.ok(emptyErrors.saveFileName);
  assert.ok(emptyErrors.storageRootDir);
  assert.ok(emptyErrors.launchTarget);

  const slashError = validateGameForm({
    name: 'Dark Souls III',
    itemType: 'game',
    coverDataUrl: null,
    gameSaveDir: 'C:\\Saves',
    saveFileName: 'folder\\DS30000.co2',
    storageRootDir: 'D:\\Bridge',
    launchTarget: 'game.exe',
    saveBridgeEnabled: true,
    saveMode: 'file',
  });
  assert.ok(slashError.saveFileName);

  const valid = validateGameForm({
    name: 'Dark Souls III',
    itemType: 'game',
    coverDataUrl: null,
    gameSaveDir: 'C:\\Saves',
    saveFileName: 'DS30000.co2',
    storageRootDir: 'D:\\Bridge',
    launchTarget: 'steam://rungameid/374320',
    saveBridgeEnabled: true,
    saveMode: 'file',
  });
  assert.deepEqual(valid, {});

  // Folder mode passes cleanly without saveFileName, while still requiring gameSaveDir, storageRootDir & launchTarget
  const folderValid = validateGameForm({
    name: 'Skyrim Special Edition',
    itemType: 'game',
    coverDataUrl: null,
    gameSaveDir: 'C:\\Users\\User\\Documents\\My Games\\Skyrim Special Edition\\Saves',
    saveFileName: '',
    storageRootDir: 'D:\\Games\\ProjectSiena',
    launchTarget: 'steam://rungameid/489830',
    saveBridgeEnabled: true,
    saveMode: 'folder',
  });
  assert.deepEqual(folderValid, {});

  const folderMissingDir = validateGameForm({
    name: 'Skyrim Special Edition',
    itemType: 'game',
    coverDataUrl: null,
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: '',
    launchTarget: '',
    saveBridgeEnabled: true,
    saveMode: 'folder',
  });
  assert.ok(folderMissingDir.gameSaveDir);
  assert.ok(folderMissingDir.storageRootDir);
  assert.ok(folderMissingDir.launchTarget);
  assert.equal(folderMissingDir.saveFileName, undefined);

  // Launcher-only mode requires only name & launchTarget
  const launcherValid = validateGameForm({
    name: 'Hollow Knight',
    itemType: 'game',
    coverDataUrl: null,
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: '',
    launchTarget: 'D:\\Games\\Hollow Knight.lnk',
    saveBridgeEnabled: false,
    saveMode: 'file',
  });
  assert.deepEqual(launcherValid, {});

  const launcherMissing = validateGameForm({
    name: '',
    itemType: 'game',
    coverDataUrl: null,
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: '',
    launchTarget: '',
    saveBridgeEnabled: false,
    saveMode: 'file',
  });
  assert.ok(launcherMissing.name);
  assert.ok(launcherMissing.launchTarget);
  assert.equal(launcherMissing.gameSaveDir, undefined);
  assert.equal(launcherMissing.saveFileName, undefined);
  assert.equal(launcherMissing.storageRootDir, undefined);

  // Desktop app mode always skips save-bridge validation and uses app-specific error copy
  const appValid = validateGameForm({
    name: 'OBS Studio',
    itemType: 'app',
    coverDataUrl: null,
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: '',
    launchTarget: 'C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe',
    saveBridgeEnabled: true, // even if mistakenly true, app mode ignores save fields
    saveMode: 'folder',
  });
  assert.deepEqual(appValid, {});

  const appMissing = validateGameForm({
    name: '',
    itemType: 'app',
    coverDataUrl: null,
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: '',
    launchTarget: '',
    saveBridgeEnabled: false,
    saveMode: 'file',
  });
  assert.match(appMissing.name ?? '', /програми/);
  assert.ok(appMissing.launchTarget);
  assert.equal(appMissing.gameSaveDir, undefined);
});
