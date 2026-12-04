import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameProject } from '../types/bridge';
import {
  formatCategoryCountLabel,
  formatCategoryLastCaption,
  formatHubCountPill,
  formatHubLastCaption,
  getCategoryPreviewItem,
  normalizeCategoryId,
  normalizeCustomCategory,
  normalizeItemType,
  normalizeLibraryItem,
  normalizeSaveMode,
  pickHubFeaturedItem,
} from './hub';

const baseItem: Omit<
  GameProject,
  'id' | 'slug' | 'name' | 'itemType' | 'lastLaunchAt' | 'updatedAt' | 'createdAt'
> = {
  coverDataUrl: null,
  gameSaveDir: '',
  saveFileName: '',
  storageRootDir: '',
  launchTarget: 'C:\\Program Files\\App\\app.exe',
  saveBridgeEnabled: false,
  saveMode: 'file',
  isMissing: false,
  activeProfileId: null,
  lastSyncedMtime: null,
  lastSyncedHash: null,
};

test('normalizeItemType defaults legacy/unknown values to game and preserves app', () => {
  assert.equal(normalizeItemType('app'), 'app');
  assert.equal(normalizeItemType('game'), 'game');
  assert.equal(normalizeItemType(undefined), 'game');
  assert.equal(normalizeItemType(null), 'game');
  assert.equal(normalizeItemType('unknown'), 'game');
});

test('normalizeLibraryItem defaults missing itemType to game, categoryId to null, and forces saveBridgeEnabled=false for apps', () => {
  const legacyGame = {
    ...baseItem,
    id: 'legacy-1',
    slug: 'ds3',
    name: 'Dark Souls III',
    saveBridgeEnabled: true,
    lastLaunchAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  } as Omit<GameProject, 'itemType'>;

  const normalizedGame = normalizeLibraryItem(legacyGame);
  assert.equal(normalizedGame.itemType, 'game');
  assert.equal(normalizedGame.categoryId, null);
  assert.equal(normalizedGame.saveBridgeEnabled, true);
  assert.equal(normalizedGame.isMissing, false);

  const appWithStaleBridgeFlag: GameProject = {
    ...baseItem,
    id: 'app-obs',
    slug: 'obs-studio',
    name: 'OBS Studio',
    itemType: 'app',
    categoryId: 'cat-work',
    saveBridgeEnabled: true,
    lastLaunchAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const normalizedApp = normalizeLibraryItem(appWithStaleBridgeFlag);
  assert.equal(normalizedApp.itemType, 'app');
  assert.equal(normalizedApp.categoryId, 'cat-work');
  assert.equal(normalizedApp.saveBridgeEnabled, false);
  assert.equal(normalizedApp.saveMode, 'file');
});

test('normalizeSaveMode and normalizeLibraryItem default missing saveMode to file and preserve folder for games', () => {
  assert.equal(normalizeSaveMode('folder'), 'folder');
  assert.equal(normalizeSaveMode('file'), 'file');
  assert.equal(normalizeSaveMode(undefined), 'file');
  assert.equal(normalizeSaveMode('invalid'), 'file');

  const legacyWithoutSaveMode = {
    ...baseItem,
    id: 'legacy-ds3',
    slug: 'dark-souls-iii',
    name: 'Dark Souls III',
    itemType: 'game' as const,
    saveBridgeEnabled: true,
    lastLaunchAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    saveMode: undefined,
  };
  assert.equal(normalizeLibraryItem(legacyWithoutSaveMode).saveMode, 'file');

  const folderGame = normalizeLibraryItem({
    ...legacyWithoutSaveMode,
    id: 'game-skyrim',
    slug: 'skyrim',
    name: 'Skyrim Special Edition',
    saveMode: 'folder',
  });
  assert.equal(folderGame.saveMode, 'folder');

  // Apps always normalize to saveMode: 'file'
  const appWithFolderMode = normalizeLibraryItem({
    ...legacyWithoutSaveMode,
    id: 'app-obs',
    itemType: 'app',
    saveMode: 'folder',
  });
  assert.equal(appWithFolderMode.saveMode, 'file');
});

test('pickHubFeaturedItem selects most recently launched item, falls back to newest, and returns null when empty', () => {
  const items: GameProject[] = [
    {
      ...baseItem,
      id: 'g-1',
      slug: 'elden-ring',
      name: 'Elden Ring',
      itemType: 'game',
      lastLaunchAt: '2026-12-02T10:00:00.000Z',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-04T12:00:00.000Z',
    },
    {
      ...baseItem,
      id: 'g-2',
      slug: 'dark-souls-iii',
      name: 'Dark Souls III',
      itemType: 'game',
      lastLaunchAt: '2026-12-04T09:00:00.000Z',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-04T09:00:00.000Z',
    },
    {
      ...baseItem,
      id: 'a-1',
      slug: 'discord',
      name: 'Discord',
      itemType: 'app',
      lastLaunchAt: null,
      createdAt: '2026-12-02T08:00:00.000Z',
      updatedAt: '2026-12-02T08:00:00.000Z',
    },
    {
      ...baseItem,
      id: 'a-2',
      slug: 'obs-studio',
      name: 'OBS Studio',
      itemType: 'app',
      lastLaunchAt: null,
      createdAt: '2026-12-04T08:00:00.000Z',
      updatedAt: '2026-12-04T08:00:00.000Z',
    },
  ];

  // Games: picks most recently launched (g-2), even though g-1 was updated more recently
  assert.equal(pickHubFeaturedItem(items, 'game')?.id, 'g-2');

  // Apps: neither launched yet -> falls back to newest createdAt/updatedAt (a-2)
  assert.equal(pickHubFeaturedItem(items, 'app')?.id, 'a-2');

  // Empty category -> returns null
  assert.equal(pickHubFeaturedItem([], 'game'), null);
  assert.equal(
    pickHubFeaturedItem(
      items.filter((i) => i.itemType === 'game'),
      'app'
    ),
    null
  );
});

test('formatHubCountPill and formatHubLastCaption return clean Ukrainian copy', () => {
  assert.equal(formatHubCountPill(0), '0 у бібліотеці');
  assert.equal(formatHubCountPill(3), '3 у бібліотеці');

  assert.equal(
    formatHubLastCaption(null, 'game'),
    'Ще не додано жодної гри'
  );
  assert.equal(
    formatHubLastCaption(null, 'app'),
    'Ще не додано жодної програми'
  );

  const launchedGame: GameProject = {
    ...baseItem,
    id: 'g-1',
    slug: 'ds3',
    name: 'Dark Souls III',
    itemType: 'game',
    lastLaunchAt: '2026-12-04T10:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-04T10:00:00.000Z',
  };
  assert.equal(
    formatHubLastCaption(launchedGame, 'game'),
    'Остання: Dark Souls III'
  );

  const unlaunchedApp: GameProject = {
    ...baseItem,
    id: 'a-1',
    slug: 'obs',
    name: 'OBS Studio',
    itemType: 'app',
    lastLaunchAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
  assert.equal(
    formatHubLastCaption(unlaunchedApp, 'app'),
    'Остання: OBS Studio'
  );
});

test('normalizeCustomCategory & normalizeCategoryId normalize slugs, defaults, and whitespace cleanly', () => {
  assert.equal(normalizeCategoryId('  cat-1  '), 'cat-1');
  assert.equal(normalizeCategoryId('   '), null);
  assert.equal(normalizeCategoryId(undefined), null);

  const normalized = normalizeCustomCategory({
    id: 'cat-design',
    name: '  Дизайн та 3D  ',
  });
  assert.equal(normalized.name, 'Дизайн та 3D');
  assert.equal(normalized.defaultItemType, 'app');
  assert.equal(normalized.coverDataUrl, null);
  assert.ok(normalized.slug.length > 0);

  const gameCat = normalizeCustomCategory({
    id: 'cat-coop',
    name: 'Кооп-ігри',
    defaultItemType: 'game',
    coverDataUrl: 'data:image/png;base64,abc',
  });
  assert.equal(gameCat.defaultItemType, 'game');
  assert.equal(gameCat.coverDataUrl, 'data:image/png;base64,abc');
});

test('getCategoryPreviewItem picks most recently launched item in category, falls back to newest, and returns null when empty', () => {
  const mixedItems: GameProject[] = [
    {
      ...baseItem,
      id: 'item-1',
      slug: 'blender',
      name: 'Blender',
      itemType: 'app',
      categoryId: 'cat-work',
      lastLaunchAt: '2026-12-04T11:00:00.000Z',
      createdAt: '2026-12-01T09:00:00.000Z',
      updatedAt: '2026-12-04T11:00:00.000Z',
    },
    {
      ...baseItem,
      id: 'item-2',
      slug: 'dark-souls-iii',
      name: 'Dark Souls III',
      itemType: 'game',
      categoryId: 'cat-work',
      lastLaunchAt: null,
      createdAt: '2026-12-04T12:00:00.000Z',
      updatedAt: '2026-12-04T12:00:00.000Z',
    },
    {
      ...baseItem,
      id: 'item-3',
      slug: 'figma',
      name: 'Figma',
      itemType: 'app',
      categoryId: 'cat-unlaunched',
      lastLaunchAt: null,
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    },
    {
      ...baseItem,
      id: 'item-4',
      slug: 'affinity',
      name: 'Affinity',
      itemType: 'app',
      categoryId: 'cat-unlaunched',
      lastLaunchAt: null,
      createdAt: '2026-12-03T08:00:00.000Z',
      updatedAt: '2026-12-03T08:00:00.000Z',
    },
  ];

  // Prefers item-1 (launched), even though item-2 was created later
  const previewWork = getCategoryPreviewItem(mixedItems, 'cat-work');
  assert.equal(previewWork?.id, 'item-1');
  assert.equal(formatCategoryCountLabel(2), '2 у категорії');
  assert.equal(
    formatCategoryLastCaption(previewWork),
    'Останній запуск: Blender'
  );

  // Neither launched -> falls back to newest createdAt (item-4)
  const previewUnlaunched = getCategoryPreviewItem(mixedItems, 'cat-unlaunched');
  assert.equal(previewUnlaunched?.id, 'item-4');
  assert.equal(
    formatCategoryLastCaption(previewUnlaunched),
    'Останнє: Affinity'
  );

  // Empty category -> returns null and clean empty caption
  assert.equal(getCategoryPreviewItem(mixedItems, 'cat-empty'), null);
  assert.equal(formatCategoryLastCaption(null), 'Порожня категорія');
});
