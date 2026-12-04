import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameProject } from '../types/bridge';
import {
  DEFAULT_APP_SETTINGS,
  normalizeAppSettings,
  sortGames,
  validateSettingsPath,
} from './settings';

test('normalizeAppSettings falls back cleanly to defaults for missing or invalid values', () => {
  assert.deepEqual(normalizeAppSettings(null), DEFAULT_APP_SETTINGS);
  assert.deepEqual(
    normalizeAppSettings({
      defaultStorageRootDir: '   ',
      maxBackupsPerGame: 99 as never,
      librarySort: 'invalid' as never,
      startupView: 'invalid' as never,
    }),
    DEFAULT_APP_SETTINGS
  );
});

test('normalizeAppSettings trims valid storage path and preserves backup counts, sort order, startupView, and devModeEnabled', () => {
  assert.deepEqual(
    normalizeAppSettings({
      defaultStorageRootDir: '  E:\\Vault\\Siena  ',
      maxBackupsPerGame: 10,
      librarySort: 'name',
      startupView: 'apps',
      devModeEnabled: true,
    }),
    {
      defaultStorageRootDir: 'E:\\Vault\\Siena',
      maxBackupsPerGame: 10,
      librarySort: 'name',
      startupView: 'apps',
      devModeEnabled: true,
    }
  );

  assert.equal(
    normalizeAppSettings({ startupView: 'library' }).startupView,
    'library'
  );

  // Backward compatibility: persisted settings without newer fields default safely
  const legacyNormalized = normalizeAppSettings({
    defaultStorageRootDir: 'D:\\Games\\ProjectSiena',
    maxBackupsPerGame: 5,
  });
  assert.equal(legacyNormalized.librarySort, 'recent');
  assert.equal(legacyNormalized.startupView, 'hub');
  assert.equal(legacyNormalized.devModeEnabled, false);
  assert.equal(DEFAULT_APP_SETTINGS.startupView, 'hub');
  assert.equal(DEFAULT_APP_SETTINGS.devModeEnabled, false);
});

test('validateSettingsPath rejects empty path and accepts non-empty Windows path', () => {
  assert.ok(validateSettingsPath('   '));
  assert.equal(validateSettingsPath('D:\\Games\\ProjectSiena'), null);
});

test('sortGames orders games by recent launch/update or alphabetically by name', () => {
  const baseGame: Omit<GameProject, 'id' | 'slug' | 'name' | 'lastLaunchAt' | 'updatedAt'> = {
    itemType: 'game',
    coverDataUrl: null,
    gameSaveDir: 'C:\\Saves',
    saveFileName: 'save.dat',
    storageRootDir: 'D:\\Games\\ProjectSiena',
    launchTarget: 'D:\\Games\\game.exe',
    saveBridgeEnabled: true,
    saveMode: 'file',
    activeProfileId: null,
    lastSyncedMtime: null,
    lastSyncedHash: null,
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  const games: GameProject[] = [
    {
      ...baseGame,
      id: 'g-elden',
      slug: 'elden-ring',
      name: 'Elden Ring',
      lastLaunchAt: '2026-12-03T12:00:00.000Z',
      updatedAt: '2026-12-03T12:00:00.000Z',
    },
    {
      ...baseGame,
      id: 'g-bg3',
      slug: 'baldurs-gate-3',
      name: "Baldur's Gate 3",
      lastLaunchAt: null,
      updatedAt: '2026-12-04T09:00:00.000Z',
    },
    {
      ...baseGame,
      id: 'g-ds3',
      slug: 'dark-souls-iii',
      name: 'Dark Souls III',
      lastLaunchAt: '2026-12-04T08:00:00.000Z',
      updatedAt: '2026-12-04T08:00:00.000Z',
    },
  ];

  assert.deepEqual(
    sortGames(games, 'recent').map((g) => g.id),
    ['g-ds3', 'g-elden', 'g-bg3']
  );

  assert.deepEqual(
    sortGames(games, 'name').map((g) => g.id),
    ['g-bg3', 'g-ds3', 'g-elden']
  );
});

