import test from 'node:test';
import assert from 'node:assert/strict';
import type { CustomCategory, GameProject } from '../types/bridge';
import {
  BUILTIN_APPS_CATEGORY_ID,
  BUILTIN_GAMES_CATEGORY_ID,
  buildOverlayShortcutFromEvent,
  computeCenterSearchTileAdjustment,
  computeDebouncedCenterSearchOffset,
  computeDirectDockBleed,
  computeDirectDockLayout,
  computeSideReveal,
  computeTileProximityTransform,
  formatOverlayShortcutLabel,
  matchesOverlayShortcut,
  normalizeOverlayShortcut,
  resolveCategoryShortcutTarget,
  resolveDirectDockItems,
  resolveOverlayCategoriesList,
  resolveOverlayCategory,
  searchGlobalOverlayCatalog,
  splitDirectDockItemsForCenterSearch,
} from './overlay';

test('overlay shortcut parsing, formatting, capture, and matching work layout-independently via e.code', () => {
  assert.equal(normalizeOverlayShortcut('Alt+Space'), 'Alt+Space');
  assert.equal(normalizeOverlayShortcut('alt + q'), 'Alt+KeyQ');
  assert.equal(normalizeOverlayShortcut('Control+Shift+Space'), 'Ctrl+Shift+Space');
  assert.equal(normalizeOverlayShortcut('invalid-alone'), 'Alt+Space');

  assert.equal(formatOverlayShortcutLabel('Alt+Space'), 'Alt + Space');
  assert.equal(formatOverlayShortcutLabel('Ctrl+Shift+Space'), 'Ctrl + Shift + Space');
  assert.equal(formatOverlayShortcutLabel('Alt+KeyQ'), 'Alt + Q');

  assert.equal(
    buildOverlayShortcutFromEvent({
      code: 'KeyQ',
      ctrlKey: false,
      metaKey: false,
      altKey: true,
      shiftKey: false,
    }),
    'Alt+KeyQ'
  );
  // Bare modifiers or Escape are rejected
  assert.equal(
    buildOverlayShortcutFromEvent({
      code: 'AltLeft',
      ctrlKey: false,
      metaKey: false,
      altKey: true,
      shiftKey: false,
    }),
    null
  );
  assert.equal(
    buildOverlayShortcutFromEvent({
      code: 'Escape',
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: false,
    }),
    null
  );

  // Matches Alt+Space strictly via code + modifiers
  assert.equal(
    matchesOverlayShortcut(
      { code: 'Space', ctrlKey: false, metaKey: false, altKey: true, shiftKey: false },
      'Alt+Space'
    ),
    true
  );
  assert.equal(
    matchesOverlayShortcut(
      { code: 'Space', ctrlKey: true, metaKey: false, altKey: true, shiftKey: false },
      'Alt+Space'
    ),
    false
  );
  assert.equal(
    matchesOverlayShortcut(
      { code: 'KeyQ', ctrlKey: false, metaKey: false, altKey: true, shiftKey: false },
      'Alt+KeyQ'
    ),
    true
  );

  // Built-in & custom category shortcut matching (Alt+1..0)
  const testCats: CustomCategory[] = [
    {
      id: 'cat-work',
      slug: 'work',
      name: 'Робота',
      coverDataUrl: null,
      defaultItemType: 'app',
      shortcut: 'Alt+Digit3',
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  const testBuiltIn = { games: 'Alt+Digit1', apps: 'Alt+Digit2' };
  assert.deepEqual(
    resolveCategoryShortcutTarget(
      { code: 'Digit1', ctrlKey: false, metaKey: false, altKey: true, shiftKey: false },
      testCats,
      testBuiltIn
    ),
    { kind: 'games' }
  );
  assert.deepEqual(
    resolveCategoryShortcutTarget(
      { code: 'Digit2', ctrlKey: false, metaKey: false, altKey: true, shiftKey: false },
      testCats,
      testBuiltIn
    ),
    { kind: 'apps' }
  );
  assert.deepEqual(
    resolveCategoryShortcutTarget(
      { code: 'Digit3', ctrlKey: false, metaKey: false, altKey: true, shiftKey: false },
      testCats,
      testBuiltIn
    ),
    { kind: 'category', categoryId: 'cat-work' }
  );
});

test('computeSideReveal returns 0 inside center deadzone and smoothly interpolates 0..1 outward', () => {
  assert.deepEqual(computeSideReveal(0), { left: 0, right: 0 });
  assert.deepEqual(computeSideReveal(-24), { left: 0, right: 0 });
  assert.deepEqual(computeSideReveal(24), { left: 0, right: 0 });

  const midLeft = computeSideReveal(-122);
  assert.ok(midLeft.left > 0.45 && midLeft.left < 0.55);
  assert.equal(midLeft.right, 0);

  const fullLeft = computeSideReveal(-220);
  assert.deepEqual(fullLeft, { left: 1, right: 0 });
  assert.deepEqual(computeSideReveal(-500), { left: 1, right: 0 });

  const midRight = computeSideReveal(122);
  assert.equal(midRight.left, 0);
  assert.ok(midRight.right > 0.45 && midRight.right < 0.55);

  const fullRight = computeSideReveal(220);
  assert.deepEqual(fullRight, { left: 0, right: 1 });
  assert.deepEqual(computeSideReveal(500), { left: 0, right: 1 });
});

test('resolveOverlayCategory resolves built-in games, built-in apps, and custom categories', () => {
  const customCat: CustomCategory = {
    id: 'cat-work',
    slug: 'work',
    name: 'Робота',
    coverDataUrl: null,
    defaultItemType: 'app',
    createdAt: 100,
    updatedAt: 100,
  };

  const base: Omit<
    GameProject,
    'id' | 'slug' | 'name' | 'itemType' | 'categoryId' | 'coverDataUrl' | 'lastLaunchAt'
  > = {
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: '',
    launchTarget: 'C:\\bin\\item.exe',
    saveBridgeEnabled: false,
    saveMode: 'file',
    activeProfileId: null,
    lastSyncedMtime: null,
    lastSyncedHash: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const items: GameProject[] = [
    {
      ...base,
      id: 'g-1',
      slug: 'ds3',
      name: 'Dark Souls III',
      itemType: 'game',
      categoryId: null,
      coverDataUrl: 'data:image/svg+xml,game1',
      lastLaunchAt: '2026-12-04T10:00:00.000Z',
    },
    {
      ...base,
      id: 'a-1',
      slug: 'figma',
      name: 'Figma',
      itemType: 'app',
      categoryId: 'cat-work',
      coverDataUrl: 'data:image/svg+xml,app1',
      lastLaunchAt: '2026-12-04T12:00:00.000Z',
    },
  ];

  const gamesResolved = resolveOverlayCategory(
    BUILTIN_GAMES_CATEGORY_ID,
    items,
    [customCat],
    'recent'
  );
  assert.ok(gamesResolved);
  assert.equal(gamesResolved.name, 'Ігри');
  assert.deepEqual(gamesResolved.items.map((i) => i.id), ['g-1']);
  assert.equal(gamesResolved.coverDataUrl, 'data:image/svg+xml,game1');

  const appsResolved = resolveOverlayCategory(
    BUILTIN_APPS_CATEGORY_ID,
    items,
    [customCat],
    'recent'
  );
  assert.ok(appsResolved);
  assert.equal(appsResolved.name, 'Програми');
  assert.deepEqual(appsResolved.items.map((i) => i.id), ['a-1']);

  const workResolved = resolveOverlayCategory('cat-work', items, [customCat], 'recent');
  assert.ok(workResolved);
  assert.equal(workResolved.name, 'Робота');
  assert.equal(workResolved.coverDataUrl, 'data:image/svg+xml,app1');
  assert.deepEqual(workResolved.items.map((i) => i.id), ['a-1']);

  assert.equal(resolveOverlayCategory('cat-missing', items, [customCat]), null);

  const list = resolveOverlayCategoriesList(
    [BUILTIN_GAMES_CATEGORY_ID, 'cat-missing', 'cat-work'],
    items,
    [customCat]
  );
  assert.deepEqual(list.map((entry) => entry.id), [BUILTIN_GAMES_CATEGORY_ID, 'cat-work']);

  // Manual built-in category covers override auto-selected item covers
  const customGamesCover = resolveOverlayCategory(
    BUILTIN_GAMES_CATEGORY_ID,
    items,
    [customCat],
    'recent',
    { games: 'data:image/png;base64,CUSTOM_GAMES', apps: null }
  );
  assert.equal(customGamesCover?.coverDataUrl, 'data:image/png;base64,CUSTOM_GAMES');

  const customAppsCover = resolveOverlayCategory(
    BUILTIN_APPS_CATEGORY_ID,
    items,
    [customCat],
    'recent',
    { games: null, apps: 'data:image/png;base64,CUSTOM_APPS' }
  );
  assert.equal(customAppsCover?.coverDataUrl, 'data:image/png;base64,CUSTOM_APPS');
});

test('resolveDirectDockItems resolves both single-category and ordered custom_list sources', () => {
  const customCat: CustomCategory = {
    id: 'cat-work',
    slug: 'work',
    name: 'Робота',
    coverDataUrl: null,
    defaultItemType: 'app',
    createdAt: 100,
    updatedAt: 100,
  };

  const base: Omit<
    GameProject,
    'id' | 'slug' | 'name' | 'itemType' | 'categoryId' | 'lastLaunchAt'
  > = {
    coverDataUrl: null,
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: '',
    launchTarget: 'C:\\bin\\item.exe',
    saveBridgeEnabled: false,
    saveMode: 'file',
    activeProfileId: null,
    lastSyncedMtime: null,
    lastSyncedHash: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const items: GameProject[] = [
    {
      ...base,
      id: 'g-ds3',
      slug: 'ds3',
      name: 'Dark Souls III',
      itemType: 'game',
      categoryId: null,
      lastLaunchAt: '2026-12-04T10:00:00.000Z',
    },
    {
      ...base,
      id: 'a-obs',
      slug: 'obs',
      name: 'OBS Studio',
      itemType: 'app',
      categoryId: 'cat-work',
      lastLaunchAt: '2026-12-04T12:00:00.000Z',
    },
    {
      ...base,
      id: 'a-discord',
      slug: 'discord',
      name: 'Discord',
      itemType: 'app',
      categoryId: null,
      lastLaunchAt: '2026-12-04T09:00:00.000Z',
    },
  ];

  // Category mode (custom category)
  const catResolved = resolveDirectDockItems(
    { sourceType: 'category', categoryId: 'cat-work', customItemIds: [] },
    items,
    [customCat],
    'recent'
  );
  assert.deepEqual(
    catResolved.map((i) => i.id),
    ['a-obs']
  );

  // Category mode (built-in apps)
  const appsResolved = resolveDirectDockItems(
    {
      sourceType: 'category',
      categoryId: BUILTIN_APPS_CATEGORY_ID,
      customItemIds: [],
    },
    items,
    [customCat],
    'recent'
  );
  assert.deepEqual(
    appsResolved.map((i) => i.id),
    ['a-obs', 'a-discord']
  );

  // Custom curated multi-category list preserves exact user ordering & ignores deleted/duplicate IDs
  const customResolved = resolveDirectDockItems(
    {
      sourceType: 'custom_list',
      categoryId: BUILTIN_GAMES_CATEGORY_ID,
      customItemIds: ['a-discord', 'missing-id', 'g-ds3', 'a-discord', 'a-obs'],
    },
    items,
    [customCat],
    'recent'
  );
  assert.deepEqual(
    customResolved.map((i) => i.id),
    ['a-discord', 'g-ds3', 'a-obs']
  );
});

test('searchGlobalOverlayCatalog filters across all games, apps, and custom categories', () => {
  const customCat: CustomCategory = {
    id: 'cat-work',
    slug: 'work',
    name: 'Стрімінг',
    coverDataUrl: null,
    defaultItemType: 'app',
    createdAt: 100,
    updatedAt: 100,
  };

  const base: Omit<
    GameProject,
    'id' | 'slug' | 'name' | 'itemType' | 'categoryId' | 'lastLaunchAt'
  > = {
    coverDataUrl: null,
    gameSaveDir: '',
    saveFileName: '',
    storageRootDir: '',
    launchTarget: 'C:\\bin\\item.exe',
    saveBridgeEnabled: false,
    saveMode: 'file',
    activeProfileId: null,
    lastSyncedMtime: null,
    lastSyncedHash: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const items: GameProject[] = [
    {
      ...base,
      id: 'g-1',
      slug: 'ds3',
      name: 'Dark Souls III',
      itemType: 'game',
      categoryId: null,
      lastLaunchAt: '2026-12-04T10:00:00.000Z',
    },
    {
      ...base,
      id: 'a-1',
      slug: 'obs',
      name: 'OBS Studio',
      itemType: 'app',
      categoryId: 'cat-work',
      lastLaunchAt: '2026-12-04T12:00:00.000Z',
    },
    {
      ...base,
      id: 'a-2',
      slug: 'discord',
      name: 'Discord',
      itemType: 'app',
      categoryId: null,
      lastLaunchAt: '2026-12-04T09:00:00.000Z',
    },
  ];

  assert.deepEqual(searchGlobalOverlayCatalog('   ', items, [customCat]), []);

  assert.deepEqual(
    searchGlobalOverlayCatalog('souls', items, [customCat]).map((i) => i.id),
    ['g-1']
  );

  // Matches by custom category name
  assert.deepEqual(
    searchGlobalOverlayCatalog('стрім', items, [customCat]).map((i) => i.id),
    ['a-1']
  );

  // Matches across multiple items by base type label
  assert.deepEqual(
    searchGlobalOverlayCatalog('програм', items, [customCat]).map((i) => i.id),
    ['a-1', 'a-2']
  );

  // Matches space-separated multi-token queries (name + roman numeral or name + category)
  assert.deepEqual(
    searchGlobalOverlayCatalog('dark  iii', items, [customCat]).map((i) => i.id),
    ['g-1']
  );
  assert.deepEqual(
    searchGlobalOverlayCatalog('obs стрім', items, [customCat]).map((i) => i.id),
    ['a-1']
  );
});

test('splitDirectDockItemsForCenterSearch keeps single row below search and splits multi-row lists around search gap', () => {
  assert.deepEqual(splitDirectDockItemsForCenterSearch([1, 2, 3], 3), {
    topItems: [],
    bottomItems: [1, 2, 3],
  });

  // 5 items with 3 columns -> 2 rows: row 1 (3 items) above search, row 2 (2 items) below search
  assert.deepEqual(splitDirectDockItemsForCenterSearch([1, 2, 3, 4, 5], 3), {
    topItems: [1, 2, 3],
    bottomItems: [4, 5],
  });

  // 12 items with 3 columns -> 4 rows: 2 rows (6 items) above, 2 rows (6 items) below
  assert.deepEqual(
    splitDirectDockItemsForCenterSearch(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      3
    ),
    {
      topItems: [1, 2, 3, 4, 5, 6],
      bottomItems: [7, 8, 9, 10, 11, 12],
    }
  );
});

test('computeTileProximityTransform returns edge-facing transformOrigin near edges and uniform centered hover inside rect', () => {
  const rect = { left: 100, top: 200, width: 100, height: 100 };

  // Null cursor or far outside -> idle
  const idleNull = computeTileProximityTransform(null, rect);
  assert.equal(idleNull.mode, 'idle');
  assert.equal(idleNull.scale, 1);
  assert.equal(idleNull.transformOrigin, '50% 50%');

  const idleFar = computeTileProximityTransform({ x: 400, y: 250 }, rect);
  assert.equal(idleFar.mode, 'idle');
  assert.equal(idleFar.scale, 1);

  // Near RIGHT edge (dx = +20, vertically centered) -> origin faces right edge (100% 50%)
  const nearRight = computeTileProximityTransform({ x: 220, y: 250 }, rect, 85);
  assert.equal(nearRight.mode, 'proximity');
  assert.equal(nearRight.originX, 100);
  assert.equal(nearRight.originY, 50);
  assert.equal(nearRight.transformOrigin, '100.0% 50.0%');
  assert.ok(nearRight.scale > 1 && nearRight.scale < 1.12);
  assert.ok(nearRight.rotateY < 0);
  assert.equal(nearRight.rotateX, 0);

  // Near TOP-LEFT corner -> origin faces (0% 0%)
  const nearTopLeft = computeTileProximityTransform({ x: 80, y: 180 }, rect, 85);
  assert.equal(nearTopLeft.mode, 'proximity');
  assert.equal(nearTopLeft.originX, 0);
  assert.equal(nearTopLeft.originY, 0);
  assert.equal(nearTopLeft.transformOrigin, '0.0% 0.0%');
  assert.ok(nearTopLeft.rotateY > 0);
  assert.ok(nearTopLeft.rotateX < 0);

  // Inside rect -> full hover centered at 50% 50%, flat tilt, scale 1.16
  const inside = computeTileProximityTransform({ x: 150, y: 250 }, rect, 85);
  assert.equal(inside.mode, 'hover');
  assert.equal(inside.originX, 50);
  assert.equal(inside.originY, 50);
  assert.equal(inside.transformOrigin, '50% 50%');
  assert.equal(inside.scale, 1.16);
  assert.equal(inside.rotateX, 0);
  assert.equal(inside.rotateY, 0);
  assert.equal(inside.zIndex, 30);
});

test('computeDirectDockLayout clamps columns to fixed viewport width and positions inline search without empty rows', () => {
  // 1280px screen with 140px icons: usableWidth = 1280 - 96 - 44 - 12 = 1128px, gap = 22px
  // maxFittingColumns = floor((1128 + 22) / (140 + 22)) = floor(1150 / 162) = 7
  const clampedCols = computeDirectDockLayout({
    viewportWidth: 1280,
    viewportHeight: 800,
    placement: 'center',
    requestedColumns: 9,
    requestedRows: 0,
    tileSize: 140,
    itemCount: 14,
    showSearch: false,
    searchPosition: 'top-center',
  });
  assert.equal(clampedCols.maxFittingColumns, 7);
  assert.equal(clampedCols.effectiveColumns, 7);
  assert.equal(clampedCols.exceedsWidth, true);
  assert.equal(clampedCols.exceedsReason, 'columns');
  assert.ok(clampedCols.gridWidthPx <= clampedCols.usableWidthPx);

  // Explicit rows = 2 with 20 items -> needs 10 columns, clamped to maxFittingColumns (7)
  const clampedRows = computeDirectDockLayout({
    viewportWidth: 1280,
    viewportHeight: 800,
    placement: 'bottom',
    requestedColumns: 0,
    requestedRows: 2,
    tileSize: 140,
    itemCount: 20,
    showSearch: false,
    searchPosition: 'top-center',
  });
  assert.equal(clampedRows.neededColumnsForRows, 10);
  assert.equal(clampedRows.effectiveColumns, 7);
  assert.equal(clampedRows.exceedsWidth, true);
  assert.equal(clampedRows.exceedsReason, 'rows');

  // Auto center with centered search scales up to 7 cols while keeping fixed-width bounds
  const autoCenter = computeDirectDockLayout({
    viewportWidth: 1440,
    viewportHeight: 900,
    placement: 'center',
    requestedColumns: 0,
    requestedRows: 0,
    tileSize: 96,
    itemCount: 15,
    showSearch: true,
    searchPosition: 'center',
  });
  assert.equal(autoCenter.exceedsWidth, false);
  assert.equal(autoCenter.effectiveColumns, 7);
  assert.equal(autoCenter.inlineSearch, null);
});

test('computeDebouncedCenterSearchOffset finds nearest inter-row gap clamped strictly within ±44px', () => {
  // Two rows whose inter-row gap sits 28px below viewportCenterY (450) -> nudges +28px into gap
  const nudgeIntoGap = computeDebouncedCenterSearchOffset(
    [
      { top: 340, bottom: 460, centerY: 400 },
      { top: 496, bottom: 616, centerY: 556 },
    ],
    450,
    46
  );
  // Gap midpoint = (460 + 496) / 2 = 478 => offset = +28px
  assert.equal(nudgeIntoGap, 28);

  // Odd row right on center with gaps at ±75px -> clamped strictly to -44px / +44px
  const clampedNegative = computeDebouncedCenterSearchOffset(
    [
      { top: 240, bottom: 360, centerY: 300 },
      { top: 390, bottom: 510, centerY: 450 },
      { top: 540, bottom: 660, centerY: 600 },
    ],
    450,
    46
  );
  // Midpoints at 375 (-75) and 525 (+75); clamps to -44
  assert.equal(Math.abs(clampedNegative), 44);
});

test('computeCenterSearchTileAdjustment scales side tiles beside search without empty horizontal voids while keeping all tiles 100% interactive', () => {
  // 1440x900 viewport, 7-column 780px grid centered at [330..1110], search centered at [550..890, y=428..472]
  const gridRect = { left: 330, top: 180, width: 780, height: 540 };
  const searchRect = { left: 550, top: 428, width: 340, height: 44 };

  // 1. Tile clearly outside search vertical band -> outside-band, scale = 1, translateX/Y = 0
  const farAbove = computeCenterSearchTileAdjustment(
    { left: 672, top: 100, width: 96, height: 118 },
    searchRect,
    gridRect
  );
  assert.equal(farAbove.zone, 'outside-band');
  assert.equal(farAbove.translateX, 0);
  assert.equal(farAbove.translateY, 0);
  assert.equal(farAbove.scale, 1);
  assert.equal(farAbove.opacity, 1);
  assert.equal(farAbove.pointerEventsNone, false);

  // 2. Side tile to the LEFT of centered search -> scales down (~0.65-0.75), stays beside search (translateY === 0), stays inside grid/clearance
  const sideLeftSlot = { left: 444, top: 392, width: 96, height: 118 };
  const sideLeft = computeCenterSearchTileAdjustment(sideLeftSlot, searchRect, gridRect);
  assert.equal(sideLeft.zone, 'side-left');
  assert.ok(sideLeft.scale >= 0.64 && sideLeft.scale <= 0.76);
  assert.equal(sideLeft.translateY, 0);
  assert.equal(sideLeft.opacity, 1);
  assert.equal(sideLeft.pointerEventsNone, false);
  const leftCenterAfter = sideLeftSlot.left + sideLeftSlot.width / 2 + sideLeft.translateX;
  const leftScaledHalf = (sideLeftSlot.width * sideLeft.scale) / 2;
  assert.ok(leftCenterAfter - leftScaledHalf >= gridRect.left - 0.5);
  assert.ok(leftCenterAfter + leftScaledHalf <= searchRect.left - 14 + 0.5);

  // 3. Side tile to the RIGHT of centered search -> scales down (~0.65-0.75), stays beside search (translateY === 0), stays inside clearance/grid
  const sideRightSlot = { left: 900, top: 392, width: 96, height: 118 };
  const sideRight = computeCenterSearchTileAdjustment(sideRightSlot, searchRect, gridRect);
  assert.equal(sideRight.zone, 'side-right');
  assert.ok(sideRight.scale >= 0.64 && sideRight.scale <= 0.76);
  assert.equal(sideRight.translateY, 0);
  assert.equal(sideRight.opacity, 1);
  assert.equal(sideRight.pointerEventsNone, false);
  const rightCenterAfter = sideRightSlot.left + sideRightSlot.width / 2 + sideRight.translateX;
  const rightScaledHalf = (sideRightSlot.width * sideRight.scale) / 2;
  assert.ok(rightCenterAfter - rightScaledHalf >= searchRect.left + searchRect.width + 14 - 0.5);
  assert.ok(rightCenterAfter + rightScaledHalf <= gridRect.left + gridRect.width + 0.5);

  // 4. Center-column tile overlapping search box -> 100% visible & clickable with only minimal local scale/nudge
  const centerTouching = computeCenterSearchTileAdjustment(
    { left: 672, top: 392, width: 96, height: 118 },
    searchRect,
    gridRect
  );
  assert.equal(centerTouching.zone, 'center-box');
  assert.equal(centerTouching.opacity, 1);
  assert.equal(centerTouching.pointerEventsNone, false);
  assert.ok(centerTouching.scale >= 0.75 && centerTouching.scale <= 1);
  assert.ok(Math.abs(centerTouching.translateY) <= 14);
  assert.equal(centerTouching.translateX, 0);

  // 5. Center-column tile when search is nudged cleanly into an inter-row gap (overlapY === 0) -> outside-band
  const centerInGap = computeCenterSearchTileAdjustment(
    { left: 672, top: 310, width: 96, height: 110 },
    searchRect,
    gridRect
  );
  assert.equal(centerInGap.zone, 'outside-band');
  assert.equal(centerInGap.scale, 1);
  assert.equal(centerInGap.translateY, 0);

  // 6. Completely separate left dock grid does not trigger adjustment
  const leftDock = computeCenterSearchTileAdjustment(
    { left: 60, top: 400, width: 96, height: 118 },
    searchRect,
    { left: 60, top: 100, width: 96, height: 600 }
  );
  assert.equal(leftDock.zone, 'outside-band');
  assert.equal(leftDock.translateY, 0);
  assert.equal(leftDock.opacity, 1);
  assert.equal(leftDock.pointerEventsNone, false);
});

test('computeDirectDockBleed scales bleed with tileSize, adds center-search clearance, and disables scroll clipping when rows fit', () => {
  // Single row at 96px fits easily inside 776px height -> needsScroll === false, maxHeightPx === null
  const singleRowCenterSearch = computeDirectDockBleed({
    clampedTileSize: 96,
    tileGapPx: 18,
    effectiveColumns: 5,
    itemCount: 5,
    requestedRows: 0,
    showLabels: true,
    showSearch: true,
    searchPosition: 'center',
    hasTopCenterSearch: false,
    hasBottomCenterSearch: false,
    isSearching: false,
    availableHeightPx: 776,
    gridWidthPx: 552,
    maxOuterWidthPx: 1408,
  });
  assert.equal(singleRowCenterSearch.needsScroll, false);
  assert.equal(singleRowCenterSearch.maxHeightPx, null);
  assert.equal(singleRowCenterSearch.bleedX, Math.ceil(96 * 0.22) + 20);
  assert.ok(singleRowCenterSearch.bleedTop >= 72);
  assert.ok(singleRowCenterSearch.bleedBottom >= 88);

  // Larger tileSize (144px XL) produces larger dynamic bleed than small tileSize (56px S)
  const smallBleed = computeDirectDockBleed({
    clampedTileSize: 56,
    tileGapPx: 14,
    effectiveColumns: 4,
    itemCount: 4,
    requestedRows: 0,
    showLabels: true,
    showSearch: false,
    searchPosition: 'top-center',
    hasTopCenterSearch: false,
    hasBottomCenterSearch: false,
    isSearching: false,
    availableHeightPx: 776,
    gridWidthPx: 266,
    maxOuterWidthPx: 1408,
  });
  const xlBleed = computeDirectDockBleed({
    clampedTileSize: 144,
    tileGapPx: 22,
    effectiveColumns: 4,
    itemCount: 4,
    requestedRows: 0,
    showLabels: true,
    showSearch: false,
    searchPosition: 'top-center',
    hasTopCenterSearch: false,
    hasBottomCenterSearch: false,
    isSearching: false,
    availableHeightPx: 776,
    gridWidthPx: 642,
    maxOuterWidthPx: 1408,
  });
  assert.ok(xlBleed.bleedX > smallBleed.bleedX);
  assert.ok(xlBleed.bleedTop > smallBleed.bleedTop);
  assert.ok(xlBleed.bleedBottom > smallBleed.bleedBottom);

  // When explicit rows cap is lower than totalRows -> needsScroll === true and maxHeightPx includes bleedTop + bleedBottom
  const scrollableExplicitRows = computeDirectDockBleed({
    clampedTileSize: 96,
    tileGapPx: 18,
    effectiveColumns: 4,
    itemCount: 16,
    requestedRows: 2,
    showLabels: true,
    showSearch: false,
    searchPosition: 'top-center',
    hasTopCenterSearch: false,
    hasBottomCenterSearch: false,
    isSearching: false,
    availableHeightPx: 776,
    gridWidthPx: 438,
    maxOuterWidthPx: 1408,
  });
  assert.equal(scrollableExplicitRows.needsScroll, true);
  assert.equal(scrollableExplicitRows.totalRows, 4);
  assert.ok(
    scrollableExplicitRows.maxHeightPx !== null &&
      scrollableExplicitRows.maxHeightPx >=
        2 * scrollableExplicitRows.estimatedRowHeight +
          18 +
          scrollableExplicitRows.bleedTop +
          scrollableExplicitRows.bleedBottom
  );
});

