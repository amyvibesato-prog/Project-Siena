import type {
  BuiltInCategoryCovers,
  CustomCategory,
  DirectOverlayPlacement,
  DirectOverlaySearchPosition,
  DirectOverlaySourceType,
  GameProject,
  LibraryItemType,
  LibrarySortOrder,
} from '../types/bridge';
import { getCategoryPreviewItem, pickHubFeaturedItem } from './hub';
import type { KeyboardShortcutEventLike } from './shortcuts';

function parseIsoTimestamp(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sortOverlayItems(
  items: GameProject[],
  sortOrder: LibrarySortOrder
): GameProject[] {
  const copy = [...items];
  if (sortOrder === 'name') {
    return copy.sort((a, b) =>
      a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' })
    );
  }
  return copy.sort((a, b) => {
    const aLaunch = parseIsoTimestamp(a.lastLaunchAt);
    const bLaunch = parseIsoTimestamp(b.lastLaunchAt);
    if (aLaunch !== bLaunch) return bLaunch - aLaunch;
    const aUpdated = parseIsoTimestamp(a.updatedAt);
    const bUpdated = parseIsoTimestamp(b.updatedAt);
    if (aUpdated !== bUpdated) return bUpdated - aUpdated;
    return a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' });
  });
}

export const BUILTIN_GAMES_CATEGORY_ID = '__games__';
export const BUILTIN_APPS_CATEGORY_ID = '__apps__';
export const DEFAULT_OVERLAY_SHORTCUT = 'Alt+Space';
export const DEFAULT_DIRECT_OVERLAY_SHORTCUT = 'Alt+KeyQ';

export const OVERLAY_SHORTCUT_PRESETS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: 'Alt+Space', label: 'Alt + Space' },
  { value: 'Ctrl+Shift+Space', label: 'Ctrl + Shift + Space' },
  { value: 'Alt+KeyQ', label: 'Alt + Q' },
];

export const DIRECT_OVERLAY_SHORTCUT_PRESETS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: 'Alt+KeyQ', label: 'Alt + Q' },
  { value: 'Alt+Space', label: 'Alt + Space' },
  { value: 'Ctrl+Shift+Space', label: 'Ctrl + Shift + Space' },
];

export const OVERLAY_REVEAL_DEADZONE_PX = 24;
export const OVERLAY_REVEAL_MAX_PX = 220;
export const DIRECT_DOCK_PROXIMITY_RADIUS_PX = 85;

export interface OverlayCategoryOption {
  id: string;
  name: string;
  kind: 'builtin_games' | 'builtin_apps' | 'custom';
}

export interface OverlayResolvedCategory {
  id: string;
  name: string;
  kind: 'builtin_games' | 'builtin_apps' | 'custom';
  defaultItemType: LibraryItemType;
  coverDataUrl: string | null;
  items: GameProject[];
}

export interface SideRevealFactors {
  left: number;
  right: number;
}

interface ParsedShortcut {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  keyCode: string;
}

const MODIFIER_ONLY_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'ShiftLeft',
  'ShiftRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
]);

function isValidKeyCode(code: string): boolean {
  if (!code || MODIFIER_ONLY_CODES.has(code)) return false;
  return (
    code === 'Space' ||
    code === 'Tab' ||
    code === 'Enter' ||
    code === 'NumpadEnter' ||
    code === 'Backquote' ||
    code === 'Minus' ||
    code === 'Equal' ||
    code === 'BracketLeft' ||
    code === 'BracketRight' ||
    code === 'Backslash' ||
    code === 'Semicolon' ||
    code === 'Quote' ||
    code === 'Comma' ||
    code === 'Period' ||
    code === 'Slash' ||
    /^Key[A-Z]$/.test(code) ||
    /^Digit[0-9]$/.test(code) ||
    /^F([1-9]|1[0-2])$/.test(code) ||
    /^Numpad[0-9]$/.test(code)
  );
}

export function parseOverlayShortcut(raw?: string | null): ParsedShortcut | null {
  if (typeof raw !== 'string') return null;
  const tokens = raw
    .split('+')
    .map((token) => token.trim())
    .filter(Boolean);

  if (tokens.length === 0) return null;

  let ctrl = false;
  let alt = false;
  let shift = false;
  let keyCode: string | null = null;

  for (const token of tokens) {
    const upper = token.toUpperCase();
    if (upper === 'CTRL' || upper === 'CONTROL' || upper === 'META' || upper === 'CMDORCTRL') {
      ctrl = true;
      continue;
    }
    if (upper === 'ALT' || upper === 'OPTION') {
      alt = true;
      continue;
    }
    if (upper === 'SHIFT') {
      shift = true;
      continue;
    }

    let candidate = token;
    if (/^[A-Za-z]$/.test(token)) {
      candidate = `Key${token.toUpperCase()}`;
    } else if (/^[0-9]$/.test(token)) {
      candidate = `Digit${token}`;
    } else if (upper === 'SPACE') {
      candidate = 'Space';
    } else if (upper === 'TAB') {
      candidate = 'Tab';
    } else if (upper === 'ENTER' || upper === 'RETURN') {
      candidate = 'Enter';
    } else if (/^KEY([A-Z])$/.test(upper)) {
      candidate = `Key${upper.slice(3)}`;
    } else if (/^DIGIT([0-9])$/.test(upper)) {
      candidate = `Digit${upper.slice(5)}`;
    } else if (/^F([1-9]|1[0-2])$/.test(upper)) {
      candidate = upper;
    }

    if (!isValidKeyCode(candidate) || keyCode !== null) {
      return null;
    }
    keyCode = candidate;
  }

  if (!keyCode) return null;
  const isFunctionKey = /^F([1-9]|1[0-2])$/.test(keyCode);
  if (!ctrl && !alt && !shift && !isFunctionKey) {
    return null;
  }

  return { ctrl, alt, shift, keyCode };
}

export function formatParsedShortcut(parsed: ParsedShortcut): string {
  const parts: string[] = [];
  if (parsed.ctrl) parts.push('Ctrl');
  if (parsed.alt) parts.push('Alt');
  if (parsed.shift) parts.push('Shift');
  parts.push(parsed.keyCode);
  return parts.join('+');
}

export function normalizeOptionalShortcut(raw?: string | null): string | null {
  const parsed = parseOverlayShortcut(raw);
  return parsed ? formatParsedShortcut(parsed) : null;
}

export function normalizeOverlayShortcut(
  raw?: string | null,
  fallback: string = DEFAULT_OVERLAY_SHORTCUT
): string {
  const parsed = parseOverlayShortcut(raw);
  return parsed ? formatParsedShortcut(parsed) : fallback;
}

export type CategoryShortcutTarget =
  | { kind: 'games' }
  | { kind: 'apps' }
  | { kind: 'category'; categoryId: string };

export function resolveCategoryShortcutTarget(
  e: KeyboardShortcutEventLike,
  categories: CustomCategory[],
  builtInShortcuts?: { games?: string | null; apps?: string | null } | null
): CategoryShortcutTarget | null {
  if (builtInShortcuts?.games && matchesOverlayShortcut(e, builtInShortcuts.games)) {
    return { kind: 'games' };
  }
  if (builtInShortcuts?.apps && matchesOverlayShortcut(e, builtInShortcuts.apps)) {
    return { kind: 'apps' };
  }
  for (const cat of categories) {
    if (cat.shortcut && matchesOverlayShortcut(e, cat.shortcut)) {
      return { kind: 'category', categoryId: cat.id };
    }
  }
  return null;
}

export function buildOverlayShortcutFromEvent(
  event: KeyboardShortcutEventLike
): string | null {
  if (!event.code || event.code === 'Escape' || MODIFIER_ONLY_CODES.has(event.code)) {
    return null;
  }
  const hasModifier =
    event.ctrlKey || event.metaKey || event.altKey || Boolean(event.shiftKey);
  const isFunctionKey = /^F([1-9]|1[0-2])$/.test(event.code);

  if (!hasModifier && !isFunctionKey) {
    return null;
  }
  if (!isValidKeyCode(event.code)) {
    return null;
  }

  const normalizedCode = event.code === 'NumpadEnter' ? 'Enter' : event.code;
  return formatParsedShortcut({
    ctrl: event.ctrlKey || event.metaKey,
    alt: event.altKey,
    shift: Boolean(event.shiftKey),
    keyCode: normalizedCode,
  });
}

export function matchesOverlayShortcut(
  event: KeyboardShortcutEventLike,
  shortcut: string
): boolean {
  const parsed = parseOverlayShortcut(shortcut);
  if (!parsed) return false;

  const eventCtrl = event.ctrlKey || event.metaKey;
  if (eventCtrl !== parsed.ctrl) return false;
  if (event.altKey !== parsed.alt) return false;
  if (Boolean(event.shiftKey) !== parsed.shift) return false;

  if (parsed.keyCode === 'Enter') {
    return event.code === 'Enter' || event.code === 'NumpadEnter';
  }
  return event.code === parsed.keyCode;
}

export function formatOverlayShortcutLabel(shortcut: string): string {
  const parsed = parseOverlayShortcut(shortcut);
  if (!parsed) return 'Alt + Space';

  const parts: string[] = [];
  if (parsed.ctrl) parts.push('Ctrl');
  if (parsed.alt) parts.push('Alt');
  if (parsed.shift) parts.push('Shift');

  let keyLabel = parsed.keyCode;
  if (keyLabel.startsWith('Key')) {
    keyLabel = keyLabel.slice(3);
  } else if (keyLabel.startsWith('Digit')) {
    keyLabel = keyLabel.slice(5);
  } else if (keyLabel.startsWith('Numpad')) {
    keyLabel = `Num ${keyLabel.slice(6)}`;
  } else if (keyLabel === 'Backquote') {
    keyLabel = '~';
  }

  parts.push(keyLabel);
  return parts.join(' + ');
}

/**
 * Computes smooth reveal factors [0..1] for Left and Right sides relative to screen center.
 * Deadzone: |dx| <= 24px -> both 0. Full reveal at |dx| >= 220px.
 */
export function computeSideReveal(dx: number): SideRevealFactors {
  if (!Number.isFinite(dx)) {
    return { left: 0, right: 0 };
  }

  const span = OVERLAY_REVEAL_MAX_PX - OVERLAY_REVEAL_DEADZONE_PX;
  if (dx < -OVERLAY_REVEAL_DEADZONE_PX) {
    const progress = Math.min(1, Math.max(0, (-dx - OVERLAY_REVEAL_DEADZONE_PX) / span));
    return { left: progress, right: 0 };
  }
  if (dx > OVERLAY_REVEAL_DEADZONE_PX) {
    const progress = Math.min(1, Math.max(0, (dx - OVERLAY_REVEAL_DEADZONE_PX) / span));
    return { left: 0, right: progress };
  }
  return { left: 0, right: 0 };
}

export function getOverlayCategoryOptions(
  customCategories: CustomCategory[]
): OverlayCategoryOption[] {
  return [
    { id: BUILTIN_GAMES_CATEGORY_ID, name: 'Ігри', kind: 'builtin_games' },
    { id: BUILTIN_APPS_CATEGORY_ID, name: 'Програми', kind: 'builtin_apps' },
    ...customCategories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      kind: 'custom' as const,
    })),
  ];
}

export function resolveOverlayCategory(
  categoryId: string,
  allItems: GameProject[],
  customCategories: CustomCategory[],
  sortOrder: LibrarySortOrder = 'recent',
  builtInCovers?: BuiltInCategoryCovers
): OverlayResolvedCategory | null {
  if (categoryId === BUILTIN_GAMES_CATEGORY_ID) {
    const items = sortOverlayItems(
      allItems.filter((item) => item.itemType !== 'app'),
      sortOrder
    );
    const coverDataUrl =
      builtInCovers?.games ??
      pickHubFeaturedItem(allItems, 'game')?.coverDataUrl ??
      items.find((item) => Boolean(item.coverDataUrl))?.coverDataUrl ??
      null;
    return {
      id: BUILTIN_GAMES_CATEGORY_ID,
      name: 'Ігри',
      kind: 'builtin_games',
      defaultItemType: 'game',
      coverDataUrl,
      items,
    };
  }

  if (categoryId === BUILTIN_APPS_CATEGORY_ID) {
    const items = sortOverlayItems(
      allItems.filter((item) => item.itemType === 'app'),
      sortOrder
    );
    const coverDataUrl =
      builtInCovers?.apps ??
      pickHubFeaturedItem(allItems, 'app')?.coverDataUrl ??
      items.find((item) => Boolean(item.coverDataUrl))?.coverDataUrl ??
      null;
    return {
      id: BUILTIN_APPS_CATEGORY_ID,
      name: 'Програми',
      kind: 'builtin_apps',
      defaultItemType: 'app',
      coverDataUrl,
      items,
    };
  }

  const custom = customCategories.find((cat) => cat.id === categoryId);
  if (!custom) {
    return null;
  }

  const items = sortOverlayItems(
    allItems.filter((item) => item.categoryId === custom.id),
    sortOrder
  );
  const preview = getCategoryPreviewItem(allItems, custom.id);
  const coverDataUrl = custom.coverDataUrl ?? preview?.coverDataUrl ?? null;

  return {
    id: custom.id,
    name: custom.name,
    kind: 'custom',
    defaultItemType: custom.defaultItemType,
    coverDataUrl,
    items,
  };
}

export function resolveOverlayCategoriesList(
  categoryIds: string[],
  allItems: GameProject[],
  customCategories: CustomCategory[],
  sortOrder: LibrarySortOrder = 'recent',
  builtInCovers?: BuiltInCategoryCovers
): OverlayResolvedCategory[] {
  const seen = new Set<string>();
  const resolved: OverlayResolvedCategory[] = [];

  for (const id of categoryIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const entry = resolveOverlayCategory(
      id,
      allItems,
      customCategories,
      sortOrder,
      builtInCovers
    );
    if (entry) {
      resolved.push(entry);
    }
  }

  return resolved;
}

export interface DirectDockSourceConfig {
  sourceType: DirectOverlaySourceType;
  categoryId: string;
  customItemIds: string[];
}

/**
 * Resolves the ordered list of items displayed in the Direct Dock overlay
 * for either single-category mode or curated multi-category custom list mode.
 */
export function resolveDirectDockItems(
  config: DirectDockSourceConfig,
  allItems: GameProject[],
  customCategories: CustomCategory[],
  sortOrder: LibrarySortOrder = 'recent'
): GameProject[] {
  if (config.sourceType === 'custom_list') {
    const byId = new Map<string, GameProject>();
    for (const item of allItems) {
      byId.set(item.id, item);
    }

    const seen = new Set<string>();
    const picked: GameProject[] = [];
    for (const id of config.customItemIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      const found = byId.get(id);
      if (found) {
        picked.push(found);
      }
    }
    return picked;
  }

  const resolvedCategory =
    resolveOverlayCategory(
      config.categoryId,
      allItems,
      customCategories,
      sortOrder
    ) ??
    resolveOverlayCategory(
      BUILTIN_GAMES_CATEGORY_ID,
      allItems,
      customCategories,
      sortOrder
    );

  return resolvedCategory ? resolvedCategory.items : [];
}

/**
 * Searches across ALL items added inside Project Siena (games, apps, and custom categories).
 * Matches against item name and assigned category name (never scans the host OS).
 */
export function searchGlobalOverlayCatalog(
  query: string,
  allItems: GameProject[],
  customCategories: CustomCategory[],
  sortOrder: LibrarySortOrder = 'recent'
): GameProject[] {
  const normalized = query.trim().toLocaleLowerCase('uk-UA');
  if (!normalized) {
    return [];
  }

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return [];
  }

  const categoryNameById = new Map<string, string>();
  for (const cat of customCategories) {
    categoryNameById.set(cat.id, cat.name.toLocaleLowerCase('uk-UA'));
  }

  const matched = allItems.filter((item) => {
    const baseTypeLabel = item.itemType === 'app' ? 'програми' : 'ігри';
    const catName = item.categoryId
      ? (categoryNameById.get(item.categoryId) ?? '')
      : '';
    const searchable = `${item.name.toLocaleLowerCase('uk-UA')} ${baseTypeLabel} ${catName}`;
    return tokens.every((token) => searchable.includes(token));
  });

  return sortOverlayItems(matched, sortOrder);
}

/**
 * Splits a centered dock list into top and bottom groups around a center-positioned
 * search bar so the search bar carves a clean visual gap through the app list
 * instead of overlapping any tiles.
 */
export function splitDirectDockItemsForCenterSearch<T>(
  items: readonly T[],
  effectiveColumns: number
): { topItems: T[]; bottomItems: T[] } {
  const safeCols = Math.max(1, Math.floor(effectiveColumns));
  if (items.length <= safeCols) {
    return { topItems: [], bottomItems: [...items] };
  }
  const totalRows = Math.ceil(items.length / safeCols);
  const topRows = Math.floor(totalRows / 2);
  const splitIndex = Math.max(safeCols, topRows * safeCols);
  return {
    topItems: items.slice(0, splitIndex),
    bottomItems: items.slice(splitIndex),
  };
}

export const DIRECT_DOCK_EDGE_MARGIN_X = 48;
export const DIRECT_DOCK_EDGE_MARGIN_TOP = 76;
export const DIRECT_DOCK_EDGE_MARGIN_BOTTOM = 48;
export const DIRECT_DOCK_SEARCH_CLEARANCE = 104;
export const DIRECT_DOCK_SCROLL_PADDING = 22;

export interface DirectDockLayoutParams {
  viewportWidth: number;
  viewportHeight: number;
  placement: DirectOverlayPlacement;
  requestedColumns: number;
  requestedRows: number;
  tileSize: number;
  tileGap?: number;
  itemCount: number;
  showSearch: boolean;
  searchPosition: DirectOverlaySearchPosition;
  isSearching?: boolean;
}

export interface DirectDockInlineSearchLayout {
  startColumn: number;
  spanColumns: number;
  targetRow: number;
  widthPx: number;
}

export interface DirectDockLayoutResult {
  clampedTileSize: number;
  tileGapPx: number;
  frameWidthPx: number;
  usableWidthPx: number;
  maxFittingColumns: number;
  effectiveColumns: number;
  gridWidthPx: number;
  neededColumnsForRows: number | null;
  exceedsWidth: boolean;
  exceedsReason: 'none' | 'columns' | 'rows';
  inlineSearch: DirectDockInlineSearchLayout | null;
}

/**
 * Computes fixed-width grid metrics for Direct Dock so tiles NEVER exceed screen width
 * or produce a horizontal scrollbar, automatically clamping columns when necessary.
 */
export function computeDirectDockLayout(
  params: DirectDockLayoutParams
): DirectDockLayoutResult {
  const {
    viewportWidth,
    placement,
    requestedColumns,
    requestedRows,
    tileSize,
    tileGap,
    itemCount,
    showSearch,
    searchPosition,
    isSearching = false,
  } = params;

  const clampedTileSize = Math.min(144, Math.max(56, Math.round(tileSize)));
  const tileGapPx =
    typeof tileGap === 'number' && Number.isFinite(tileGap)
      ? Math.min(44, Math.max(8, Math.round(tileGap)))
      : clampedTileSize < 76
        ? 14
        : clampedTileSize > 116
          ? 22
          : 18;

  const isSideDockWithCenterSearch =
    !isSearching &&
    showSearch &&
    searchPosition === 'center' &&
    (placement === 'left' || placement === 'right') &&
    viewportWidth >= 960;

  const rawFrameWidth = isSideDockWithCenterSearch
    ? Math.floor(viewportWidth / 2) - 252 - DIRECT_DOCK_EDGE_MARGIN_X
    : viewportWidth - DIRECT_DOCK_EDGE_MARGIN_X * 2;

  const minFrameWidth =
    clampedTileSize + DIRECT_DOCK_SCROLL_PADDING * 2 + 12;
  const frameWidthPx = Math.max(minFrameWidth, rawFrameWidth);
  const usableWidthPx = Math.max(
    clampedTileSize,
    frameWidthPx - DIRECT_DOCK_SCROLL_PADDING * 2 - 12
  );

  const maxFittingColumns = Math.max(
    1,
    Math.floor((usableWidthPx + tileGapPx) / (clampedTileSize + tileGapPx))
  );

  let effectiveColumns = 1;
  let neededColumnsForRows: number | null = null;
  let exceedsWidth = false;
  let exceedsReason: 'none' | 'columns' | 'rows' = 'none';

  const safeRequestedCols = Math.max(0, Math.round(requestedColumns));
  const safeRequestedRows = Math.max(0, Math.round(requestedRows));

  if (safeRequestedCols > 0) {
    effectiveColumns = Math.min(safeRequestedCols, maxFittingColumns);
    if (safeRequestedCols > maxFittingColumns) {
      exceedsWidth = true;
      exceedsReason = 'columns';
    }
  } else if (safeRequestedRows > 0 && !isSearching) {
    const neededCols = Math.max(
      1,
      Math.ceil(Math.max(1, itemCount) / safeRequestedRows)
    );
    neededColumnsForRows = neededCols;
    if (neededCols > maxFittingColumns) {
      effectiveColumns = maxFittingColumns;
      exceedsWidth = true;
      exceedsReason = 'rows';
    } else {
      effectiveColumns = neededCols;
    }
  } else if (placement === 'left' || placement === 'right') {
    effectiveColumns = isSearching
      ? Math.min(Math.max(1, itemCount), maxFittingColumns)
      : 1;
  } else {
    // Auto (center, top, bottom)
    const autoCap =
      placement === 'center'
        ? showSearch && searchPosition === 'center'
          ? 7
          : 6
        : maxFittingColumns;
    effectiveColumns = Math.min(
      Math.max(1, itemCount),
      Math.min(maxFittingColumns, autoCap)
    );
  }

  effectiveColumns = Math.max(1, Math.min(effectiveColumns, maxFittingColumns));

  const gridWidthPx =
    effectiveColumns * clampedTileSize +
    Math.max(0, effectiveColumns - 1) * tileGapPx;

  return {
    clampedTileSize,
    tileGapPx,
    frameWidthPx,
    usableWidthPx,
    maxFittingColumns,
    effectiveColumns,
    gridWidthPx,
    neededColumnsForRows,
    exceedsWidth,
    exceedsReason,
    inlineSearch: null,
  };
}

export interface DirectDockBleedParams {
  clampedTileSize: number;
  tileGapPx: number;
  effectiveColumns: number;
  itemCount: number;
  requestedRows: number;
  showLabels: boolean;
  showSearch: boolean;
  searchPosition: DirectOverlaySearchPosition;
  hasTopCenterSearch: boolean;
  hasBottomCenterSearch: boolean;
  isSearching: boolean;
  availableHeightPx: number;
  gridWidthPx: number;
  maxOuterWidthPx: number;
}

export interface DirectDockBleedResult {
  bleedX: number;
  bleedTop: number;
  bleedBottom: number;
  needsScroll: boolean;
  totalRows: number;
  estimatedRowHeight: number;
  maxHeightPx: number | null;
}

/**
 * Computes dynamic bleed padding (for 1.16x hover scale, 3D perspective tilt,
 * ambient glow rings, bottom labels, and center-search vertical pushes) and
 * determines whether vertical scrolling is actually required.
 */
export function computeDirectDockBleed(
  params: DirectDockBleedParams
): DirectDockBleedResult {
  const {
    clampedTileSize,
    tileGapPx,
    effectiveColumns,
    itemCount,
    requestedRows,
    showLabels,
    showSearch,
    searchPosition,
    hasTopCenterSearch,
    hasBottomCenterSearch,
    isSearching,
    availableHeightPx,
    gridWidthPx,
    maxOuterWidthPx,
  } = params;

  const hoverTiltGlowBleed = Math.ceil(clampedTileSize * 0.22) + 20;
  const centerNudgeExtraY =
    showSearch && searchPosition === 'center' && !isSearching ? 30 : 0;
  const labelScaleExtraY = showLabels
    ? Math.ceil(clampedTileSize * 0.08) + 10
    : 0;

  const bleedTop = hasTopCenterSearch
    ? Math.max(84, hoverTiltGlowBleed + 28)
    : hoverTiltGlowBleed + centerNudgeExtraY;

  const bleedBottom = hasBottomCenterSearch
    ? Math.max(100, hoverTiltGlowBleed + labelScaleExtraY + 24)
    : hoverTiltGlowBleed + centerNudgeExtraY + labelScaleExtraY;

  const safeCols = Math.max(1, Math.floor(effectiveColumns));
  const totalRows = itemCount <= 0 ? 0 : Math.ceil(itemCount / safeCols);
  const estimatedRowHeight = clampedTileSize + (showLabels ? 28 : 4);
  const contentGridHeight =
    totalRows * estimatedRowHeight + Math.max(0, totalRows - 1) * tileGapPx;
  const safeAvailableHeight = Math.max(estimatedRowHeight + 48, availableHeightPx);

  const exceedsExplicitRows =
    !isSearching && requestedRows > 0 && totalRows > requestedRows;
  const exceedsViewportHeight =
    totalRows > 0 && contentGridHeight + bleedTop + bleedBottom > safeAvailableHeight;

  const needsScroll = totalRows > 0 && (exceedsExplicitRows || exceedsViewportHeight);

  const maxFittingHorizontalBleed = Math.max(
    DIRECT_DOCK_SCROLL_PADDING,
    Math.floor((maxOuterWidthPx - gridWidthPx) / 2)
  );
  const bleedX = needsScroll
    ? Math.min(hoverTiltGlowBleed, maxFittingHorizontalBleed)
    : hoverTiltGlowBleed;

  let maxHeightPx: number | null = null;
  if (needsScroll) {
    if (exceedsExplicitRows) {
      const explicitHeight =
        requestedRows * estimatedRowHeight +
        Math.max(0, requestedRows - 1) * tileGapPx +
        bleedTop +
        bleedBottom;
      maxHeightPx = Math.min(safeAvailableHeight, explicitHeight);
    } else {
      maxHeightPx = safeAvailableHeight;
    }
  }

  return {
    bleedX,
    bleedTop,
    bleedBottom,
    needsScroll,
    totalRows,
    estimatedRowHeight,
    maxHeightPx,
  };
}

export interface RowBoundsLike {
  top: number;
  bottom: number;
  centerY: number;
}

export const CENTER_SEARCH_MAX_NUDGE_PX = 44;

/**
 * Computes a bounded vertical nudge (`offsetY` clamped to ±44px) to glide the
 * centered fixed search bar into the nearest inter-row gap once scrolling settles.
 */
export function computeDebouncedCenterSearchOffset(
  rows: readonly RowBoundsLike[],
  viewportCenterY: number,
  searchHeight: number,
  maxNudge: number = CENTER_SEARCH_MAX_NUDGE_PX
): number {
  if (rows.length === 0 || maxNudge <= 0 || viewportCenterY <= 0) {
    return 0;
  }

  const sorted = [...rows].sort((a, b) => a.centerY - b.centerY);
  const candidates: number[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    candidates.push((sorted[i].bottom + sorted[i + 1].top) / 2);
  }

  const edgeClearance = Math.max(24, searchHeight / 2 + 12);
  candidates.push(sorted[0].top - edgeClearance);
  candidates.push(sorted[sorted.length - 1].bottom + edgeClearance);

  let bestGapY = candidates[0];
  let bestDist = Math.abs(bestGapY - viewportCenterY);
  for (let i = 1; i < candidates.length; i++) {
    const dist = Math.abs(candidates[i] - viewportCenterY);
    if (dist < bestDist) {
      bestDist = dist;
      bestGapY = candidates[i];
    }
  }

  const rawOffset = bestGapY - viewportCenterY;
  return Math.max(-maxNudge, Math.min(maxNudge, rawOffset));
}

export interface CenterSearchTileAdjustment {
  zone: 'outside-band' | 'side-left' | 'side-right' | 'center-box';
  verticalFactor: number;
  scale: number;
  translateX: number;
  translateY: number;
  opacity: number;
  pointerEventsNone: boolean;
}

const CENTER_SEARCH_CLEARANCE_X = 14;

/**
 * Computes Fix 14 layout adjustments around the debounced-nudged centered search bar:
 * - Side tiles (`left` / `right`) stay directly beside the search bar (zero empty void, zero row-parting)
 *   and smoothly scale down (~0.65–0.75) to fit within the grid's max width.
 * - Center-box tiles directly touching the search box remain 100% visible (`opacity: 1`) and
 *   clickable (`pointerEventsNone: false`), receiving only a minimal local scale/nudge if edges touch.
 * - Tiles outside the search vertical band remain at 1.0x scale & 0 offset.
 */
export function computeCenterSearchTileAdjustment(
  slotRect: TileRectLike,
  searchRect: TileRectLike | null,
  gridRect: TileRectLike | null
): CenterSearchTileAdjustment {
  if (
    !searchRect ||
    !gridRect ||
    slotRect.width <= 0 ||
    slotRect.height <= 0 ||
    searchRect.width <= 0 ||
    searchRect.height <= 0 ||
    gridRect.width <= 0
  ) {
    return {
      zone: 'outside-band',
      verticalFactor: 0,
      scale: 1,
      translateX: 0,
      translateY: 0,
      opacity: 1,
      pointerEventsNone: false,
    };
  }

  const clearLeft = searchRect.left - CENTER_SEARCH_CLEARANCE_X;
  const clearRight = searchRect.left + searchRect.width + CENTER_SEARCH_CLEARANCE_X;
  const gridRight = gridRect.left + gridRect.width;

  // Non-overlapping side docks (left/right placement on wide viewports) need zero adjustment.
  if (gridRect.left >= clearRight || gridRight <= clearLeft) {
    return {
      zone: 'outside-band',
      verticalFactor: 0,
      scale: 1,
      translateX: 0,
      translateY: 0,
      opacity: 1,
      pointerEventsNone: false,
    };
  }

  const tileCenterY = slotRect.top + slotRect.height / 2;
  const searchCenterY = searchRect.top + searchRect.height / 2;
  const fullBandHalfHeight = searchRect.height / 2 + slotRect.height * 0.25;
  const feather = Math.max(36, slotRect.height * 0.55);
  const dy = tileCenterY - searchCenterY;
  const absDy = Math.abs(dy);

  let v = 0;
  if (absDy <= fullBandHalfHeight) {
    v = 1;
  } else if (absDy < fullBandHalfHeight + feather) {
    const linear = 1 - (absDy - fullBandHalfHeight) / feather;
    v = linear * linear * (3 - 2 * linear);
  }

  if (v <= 0.001) {
    return {
      zone: 'outside-band',
      verticalFactor: 0,
      scale: 1,
      translateX: 0,
      translateY: 0,
      opacity: 1,
      pointerEventsNone: false,
    };
  }

  const tileCenterX = slotRect.left + slotRect.width / 2;
  const searchLeft = searchRect.left;
  const searchRight = searchRect.left + searchRect.width;

  const leftAvail = Math.max(0, clearLeft - gridRect.left);
  const rightAvail = Math.max(0, gridRight - clearRight);
  const minFitWidth = slotRect.width * 0.52;

  const isSideLeft = tileCenterX < searchLeft && leftAvail >= minFitWidth;
  const isSideRight = tileCenterX > searchRight && rightAvail >= minFitWidth;

  if (!isSideLeft && !isSideRight) {
    // Center-box tiles: NEVER fade or disable clicks; apply only a minimal local scale/nudge if touching
    const searchBottom = searchRect.top + searchRect.height;
    const slotBottom = slotRect.top + slotRect.height;
    const overlapY = Math.max(
      0,
      Math.min(slotBottom, searchBottom + 4) - Math.max(slotRect.top, searchRect.top - 4)
    );
    if (overlapY <= 0) {
      return {
        zone: 'outside-band',
        verticalFactor: 0,
        scale: 1,
        translateX: 0,
        translateY: 0,
        opacity: 1,
        pointerEventsNone: false,
      };
    }

    const touchRatio = Math.min(
      1,
      overlapY / Math.max(1, searchRect.height + 8)
    );
    const localScale = 1 - 0.22 * touchRatio;
    const dirY = dy < 0 ? -1 : 1;
    const localPushY = dirY * Math.min(14, overlapY * 0.65);

    return {
      zone: 'center-box',
      verticalFactor: touchRatio,
      scale: localScale,
      translateX: 0,
      translateY: localPushY,
      opacity: 1,
      pointerEventsNone: false,
    };
  }

  // Side tiles left/right of centered search: stay directly beside search, scale smoothly (~0.65..0.75)
  const availableWidth = isSideLeft ? leftAvail : rightAvail;
  const outerEdgeX = isSideLeft ? gridRect.left : gridRight;
  const nominalSpan = isSideLeft
    ? Math.max(1, searchLeft - gridRect.left)
    : Math.max(1, gridRight - searchRight);
  const dirToOuter = isSideLeft ? -1 : 1;

  const comfort = Math.max(
    0,
    Math.min(
      1,
      (availableWidth - slotRect.width * 0.65) /
        Math.max(1, slotRect.width * 1.6)
    )
  );
  let targetScale = 0.65 + 0.1 * comfort;
  if (slotRect.width * targetScale > availableWidth) {
    targetScale = Math.max(0.55, availableWidth / slotRect.width);
  }

  const scaledHalfW = (slotRect.width * targetScale) / 2;
  const innerness = Math.max(
    0,
    Math.min(1, Math.abs(tileCenterX - outerEdgeX) / nominalSpan)
  );
  const desiredTx =
    dirToOuter *
    Math.min(26, slotRect.width * (1 - targetScale) * (0.3 + 0.55 * innerness));

  const minTx = isSideLeft
    ? gridRect.left + scaledHalfW - tileCenterX
    : clearRight + scaledHalfW - tileCenterX;
  const maxTx = isSideLeft
    ? clearLeft - scaledHalfW - tileCenterX
    : gridRight - scaledHalfW - tileCenterX;

  let targetTranslateX = desiredTx;
  if (minTx <= maxTx) {
    targetTranslateX = Math.max(minTx, Math.min(maxTx, desiredTx));
  } else {
    const gridMinTx = gridRect.left + scaledHalfW - tileCenterX;
    const gridMaxTx = gridRight - scaledHalfW - tileCenterX;
    targetTranslateX = Math.max(gridMinTx, Math.min(gridMaxTx, desiredTx));
  }

  return {
    zone: isSideLeft ? 'side-left' : 'side-right',
    verticalFactor: v,
    scale: 1 - (1 - targetScale) * v,
    translateX: targetTranslateX * v,
    translateY: 0,
    opacity: 1,
    pointerEventsNone: false,
  };
}

export interface Point2D {
  x: number;
  y: number;
}

export interface TileRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TileProximityTransform {
  mode: 'idle' | 'proximity' | 'hover';
  proximity: number;
  originX: number;
  originY: number;
  transformOrigin: string;
  scale: number;
  rotateX: number;
  rotateY: number;
  translateX: number;
  translateY: number;
  zIndex: number;
}

/**
 * Pure directional edge-proximity magnification math for Direct Dock tiles.
 * - Outside within radius (~85px): dynamically anchors transformOrigin to the facing edge/corner
 *   and smoothly swells/lifts only that facing side toward the cursor.
 * - Inside rect (hovered): centers transformOrigin at 50% 50%, flattens tilt, and scales uniformly to 1.16.
 * - Outside beyond radius: idle state (scale 1, centered origin).
 */
export function computeTileProximityTransform(
  cursor: Point2D | null,
  rect: TileRectLike,
  radius: number = DIRECT_DOCK_PROXIMITY_RADIUS_PX
): TileProximityTransform {
  if (!cursor || rect.width <= 0 || rect.height <= 0 || radius <= 0) {
    return {
      mode: 'idle',
      proximity: 0,
      originX: 50,
      originY: 50,
      transformOrigin: '50% 50%',
      scale: 1,
      rotateX: 0,
      rotateY: 0,
      translateX: 0,
      translateY: 0,
      zIndex: 1,
    };
  }

  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;

  const closestX = Math.max(rect.left, Math.min(cursor.x, right));
  const closestY = Math.max(rect.top, Math.min(cursor.y, bottom));

  const dx = cursor.x - closestX;
  const dy = cursor.y - closestY;
  const dist = Math.hypot(dx, dy);

  // Cursor is inside the tile -> full uniform hover scale centered at 50% 50%
  if (dist === 0) {
    return {
      mode: 'hover',
      proximity: 1,
      originX: 50,
      originY: 50,
      transformOrigin: '50% 50%',
      scale: 1.16,
      rotateX: 0,
      rotateY: 0,
      translateX: 0,
      translateY: 0,
      zIndex: 30,
    };
  }

  // Cursor outside proximity radius -> standard idle state
  if (dist >= radius) {
    return {
      mode: 'idle',
      proximity: 0,
      originX: 50,
      originY: 50,
      transformOrigin: '50% 50%',
      scale: 1,
      rotateX: 0,
      rotateY: 0,
      translateX: 0,
      translateY: 0,
      zIndex: 1,
    };
  }

  // Smooth ease-out proximity factor [0..1]
  const linear = 1 - dist / radius;
  const p = 1 - Math.pow(1 - linear, 2);

  const originX = Math.max(
    0,
    Math.min(100, ((closestX - rect.left) / rect.width) * 100)
  );
  const originY = Math.max(
    0,
    Math.min(100, ((closestY - rect.top) / rect.height) * 100)
  );

  const dirX = dx / dist;
  const dirY = dy / dist;

  return {
    mode: 'proximity',
    proximity: p,
    originX,
    originY,
    transformOrigin: `${originX.toFixed(1)}% ${originY.toFixed(1)}%`,
    scale: 1 + 0.11 * p,
    rotateX: dirY * 11 * p,
    rotateY: -dirX * 11 * p,
    translateX: dirX * 3.5 * p,
    translateY: dirY * 3.5 * p,
    zIndex: Math.round(2 + p * 12),
  };
}

