import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameProject } from '../types/bridge';
import { DEFAULT_SAVED_ACCENT_SWATCHES } from './accentTheme';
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

test('normalizeAppSettings trims valid storage path and preserves backup counts, sort order, startupView, startupCategoryId, devModeEnabled, and overlay settings', () => {
  assert.deepEqual(
    normalizeAppSettings({
      defaultStorageRootDir: '  E:\\Vault\\Siena  ',
      maxBackupsPerGame: 10,
      librarySort: 'name',
      startupView: 'apps',
      launchAtStartup: true,
      devModeEnabled: true,
      overlayEnabled: true,
      overlayPrewarmEnabled: true,
      overlayShortcut: 'Ctrl+Shift+Space',
      overlayBackdropMode: 'blur',
      overlayLeftCategoryIds: ['__games__', 'cat-1', '__games__'],
      overlayRightCategoryIds: ['  __apps__  ', ''],
      builtInCategoryCovers: {
        games: '  data:image/png;base64,AAA  ',
        apps: '   ',
      },
      directOverlayEnabled: true,
      directOverlayShortcut: 'Alt+KeyW',
      directOverlaySourceType: 'custom_list',
      directOverlayCategoryId: '  cat-work  ',
      directOverlayCustomItemIds: ['item-2', 'item-1', 'item-2', '  '],
      directOverlayPlacement: 'bottom',
      directOverlayShowSearch: true,
      directOverlaySearchPosition: 'center',
      directOverlayColumns: 4,
      directOverlayRows: 2,
      directOverlayTileSize: 120,
      directOverlayGap: 26,
      directOverlayShowLabels: false,
      categoryDisplayMode: 'icons',
      categoryIconsShowLabels: false,
      iconFrameMode: 'obsidian_badge',
      libraryIconSize: 116,
      themeMode: 'light',
      accentColorMode: 'system',
      customAccentHex: '#3b82f6ff',
      savedAccentSwatches: [
        { id: 'sw-1', hex: '#3b82f6', name: '  Мій синій  ' },
        { id: 'sw-2', hex: '#3B82F6', name: 'Duplicate hex' },
        { id: 'sw-3', hex: '#22d3ee' },
      ],
    }),
    {
      defaultStorageRootDir: 'E:\\Vault\\Siena',
      maxBackupsPerGame: 10,
      librarySort: 'name',
      startupView: 'apps',
      startupCategoryId: null,
      launchAtStartup: true,
      devModeEnabled: true,
      overlayEnabled: true,
      overlayPrewarmEnabled: true,
      overlayShortcut: 'Ctrl+Shift+Space',
      overlayBackdropMode: 'blur',
      overlayLeftCategoryIds: ['__games__', 'cat-1'],
      overlayRightCategoryIds: ['__apps__'],
      builtInCategoryCovers: {
        games: 'data:image/png;base64,AAA',
        apps: null,
      },
      builtInCategoryShortcuts: {
        games: null,
        apps: null,
      },
      directOverlayEnabled: true,
      directOverlayShortcut: 'Alt+KeyW',
      directOverlaySourceType: 'custom_list',
      directOverlayCategoryId: 'cat-work',
      directOverlayCustomItemIds: ['item-2', 'item-1'],
      directOverlayPlacement: 'bottom',
      directOverlayShowSearch: true,
      directOverlaySearchPosition: 'center',
      directOverlayColumns: 4,
      directOverlayRows: 2,
      directOverlayTileSize: 120,
      directOverlayGap: 26,
      directOverlayShowLabels: false,
      categoryDisplayMode: 'icons',
      categoryIconsShowLabels: false,
      iconFrameMode: 'obsidian_badge',
      libraryIconSize: 116,
      themeMode: 'light',
      accentColorMode: 'system',
      customAccentHex: '#3B82F6',
      savedAccentSwatches: [
        { id: 'sw-1', hex: '#3B82F6', name: 'Мій синій' },
        { id: 'sw-3', hex: '#22D3EE' },
      ],
    }
  );

  assert.equal(
    normalizeAppSettings({ startupView: 'library' }).startupView,
    'library'
  );

  assert.deepEqual(
    normalizeAppSettings({
      startupView: 'categories',
      startupCategoryId: '  cat-coop  ',
    }),
    {
      ...DEFAULT_APP_SETTINGS,
      startupView: 'categories',
      startupCategoryId: 'cat-coop',
    }
  );

  // startupCategoryId is cleared when startupView is not 'categories'
  assert.equal(
    normalizeAppSettings({
      startupView: 'hub',
      startupCategoryId: 'cat-coop',
    }).startupCategoryId,
    null
  );

  // Invalid directOverlay enum and numeric values fall back / clamp safely
  const sanitizedDirect = normalizeAppSettings({
    directOverlaySourceType: 'invalid' as never,
    directOverlayPlacement: 'diagonal' as never,
    directOverlaySearchPosition: 'left' as never,
    directOverlayShortcut: 'not-valid',
    directOverlayCategoryId: '   ',
    directOverlayColumns: 99,
    directOverlayRows: -5,
    directOverlayTileSize: 10,
    iconFrameMode: 'unknown_style' as never,
    libraryIconSize: 20,
    themeMode: 'sepia' as never,
    accentColorMode: 'invalid' as never,
    customAccentHex: 'bad-hex',
  });
  assert.equal(sanitizedDirect.directOverlaySourceType, 'category');
  assert.equal(sanitizedDirect.directOverlayPlacement, 'left');
  assert.equal(sanitizedDirect.directOverlaySearchPosition, 'top-center');
  assert.equal(sanitizedDirect.directOverlayShortcut, 'Alt+KeyQ');
  assert.equal(sanitizedDirect.directOverlayCategoryId, '__games__');
  assert.equal(sanitizedDirect.directOverlayColumns, 12);
  assert.equal(sanitizedDirect.directOverlayRows, 0);
  assert.equal(sanitizedDirect.directOverlayTileSize, 56);
  assert.equal(sanitizedDirect.iconFrameMode, 'ambient_poster');
  assert.equal(sanitizedDirect.libraryIconSize, 64);
  assert.equal(sanitizedDirect.themeMode, 'dark');
  assert.equal(sanitizedDirect.accentColorMode, 'custom');
  assert.equal(sanitizedDirect.customAccentHex, '#E5A93C');

  assert.equal(
    normalizeAppSettings({ themeMode: 'system' }).themeMode,
    'system'
  );

  assert.equal(
    normalizeAppSettings({ directOverlayTileSize: 999 }).directOverlayTileSize,
    144
  );
  assert.equal(
    normalizeAppSettings({ libraryIconSize: 999 }).libraryIconSize,
    144
  );

  // Unlimited saved accent swatches & empty swatch list support
  const manySwatches = Array.from({ length: 18 }, (_, i) => ({
    id: `custom-${i}`,
    hex: `#${(0x101010 + i * 0x0a0b0c).toString(16).padStart(6, '0')}`,
    name: `Колір ${i + 1}`,
  }));
  assert.equal(
    normalizeAppSettings({ savedAccentSwatches: manySwatches })
      .savedAccentSwatches.length,
    18
  );
  assert.deepEqual(
    normalizeAppSettings({ savedAccentSwatches: [] }).savedAccentSwatches,
    []
  );

  // Backward compatibility: persisted settings without newer fields default safely
  const legacyNormalized = normalizeAppSettings({
    defaultStorageRootDir: 'D:\\Games\\ProjectSiena',
    maxBackupsPerGame: 5,
  });
  assert.equal(legacyNormalized.librarySort, 'recent');
  assert.equal(legacyNormalized.startupView, 'hub');
  assert.equal(legacyNormalized.startupCategoryId, null);
  assert.equal(legacyNormalized.devModeEnabled, false);
  assert.equal(legacyNormalized.overlayEnabled, false);
  assert.equal(legacyNormalized.overlayShortcut, 'Alt+Space');
  assert.deepEqual(legacyNormalized.overlayLeftCategoryIds, ['__games__']);
  assert.deepEqual(legacyNormalized.overlayRightCategoryIds, ['__apps__']);
  assert.deepEqual(legacyNormalized.builtInCategoryCovers, {
    games: null,
    apps: null,
  });
  assert.equal(legacyNormalized.directOverlayEnabled, false);
  assert.equal(legacyNormalized.directOverlayShortcut, 'Alt+KeyQ');
  assert.equal(legacyNormalized.directOverlaySourceType, 'category');
  assert.equal(legacyNormalized.directOverlayCategoryId, '__games__');
  assert.deepEqual(legacyNormalized.directOverlayCustomItemIds, []);
  assert.equal(legacyNormalized.directOverlayPlacement, 'left');
  assert.equal(legacyNormalized.directOverlayShowSearch, false);
  assert.equal(legacyNormalized.directOverlaySearchPosition, 'top-center');
  assert.equal(legacyNormalized.directOverlayColumns, 0);
  assert.equal(legacyNormalized.directOverlayRows, 0);
  assert.equal(legacyNormalized.directOverlayTileSize, 96);
  assert.equal(legacyNormalized.directOverlayShowLabels, true);
  assert.equal(legacyNormalized.categoryDisplayMode, 'cards');
  assert.equal(legacyNormalized.categoryIconsShowLabels, true);
  assert.equal(legacyNormalized.iconFrameMode, 'ambient_poster');
  assert.equal(legacyNormalized.libraryIconSize, 96);
  assert.equal(legacyNormalized.themeMode, 'dark');
  assert.equal(legacyNormalized.accentColorMode, 'custom');
  assert.equal(legacyNormalized.customAccentHex, '#E5A93C');
  assert.deepEqual(
    legacyNormalized.savedAccentSwatches,
    DEFAULT_SAVED_ACCENT_SWATCHES
  );
  assert.equal(DEFAULT_APP_SETTINGS.startupView, 'hub');
  assert.equal(DEFAULT_APP_SETTINGS.startupCategoryId, null);
  assert.equal(DEFAULT_APP_SETTINGS.devModeEnabled, false);
  assert.equal(DEFAULT_APP_SETTINGS.overlayEnabled, false);
  assert.equal(DEFAULT_APP_SETTINGS.overlayShortcut, 'Alt+Space');
  assert.equal(DEFAULT_APP_SETTINGS.directOverlayEnabled, false);
  assert.equal(DEFAULT_APP_SETTINGS.directOverlayShortcut, 'Alt+KeyQ');
  assert.equal(DEFAULT_APP_SETTINGS.directOverlayColumns, 0);
  assert.equal(DEFAULT_APP_SETTINGS.directOverlayRows, 0);
  assert.equal(DEFAULT_APP_SETTINGS.directOverlayTileSize, 96);
  assert.equal(DEFAULT_APP_SETTINGS.directOverlayShowLabels, true);
  assert.equal(DEFAULT_APP_SETTINGS.categoryDisplayMode, 'cards');
  assert.equal(DEFAULT_APP_SETTINGS.categoryIconsShowLabels, true);
  assert.equal(DEFAULT_APP_SETTINGS.iconFrameMode, 'ambient_poster');
  assert.equal(DEFAULT_APP_SETTINGS.libraryIconSize, 96);
  assert.equal(DEFAULT_APP_SETTINGS.themeMode, 'dark');
  assert.equal(DEFAULT_APP_SETTINGS.accentColorMode, 'custom');
  assert.equal(DEFAULT_APP_SETTINGS.customAccentHex, '#E5A93C');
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

