import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  Columns2,
  Database,
  FlaskConical,
  FolderCog,
  FolderKanban,
  FolderOpen,
  Gamepad2,
  Home,
  ImagePlus,
  Info,
  Keyboard,
  LayoutGrid,
  ListChecks,
  Loader2,
  Minus,
  Monitor,
  Moon,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { dialogAdapter } from '../storage/DialogAdapter';
import { themeAdapter } from '../storage/ThemeAdapter';
import type {
  AccentColorMode,
  AppSettings,
  AppThemeMode,
  BackupLimitOption,
  CustomCategory,
  DirectOverlayPlacement,
  DirectOverlaySearchPosition,
  GameProject,
  IconFrameMode,
  SavedAccentSwatch,
  StartupViewOption,
  ToastItem,
} from '../types/bridge';
import type { UpdaterState } from '../types/updater';
import {
  computeAccentPalette,
  DEFAULT_ACCENT_HEX,
  normalizeHexColor,
} from '../utils/accentTheme';
import { formatCategoryCountLabel } from '../utils/hub';
import {
  BUILTIN_APPS_CATEGORY_ID,
  BUILTIN_GAMES_CATEGORY_ID,
  DIRECT_OVERLAY_SHORTCUT_PRESETS,
  OVERLAY_SHORTCUT_PRESETS,
  buildOverlayShortcutFromEvent,
  computeDirectDockLayout,
  formatOverlayShortcutLabel,
  getOverlayCategoryOptions,
  resolveDirectDockItems,
} from '../utils/overlay';
import {
  ALLOWED_BACKUP_LIMITS,
  DIRECT_OVERLAY_GRID_MAX,
  DIRECT_OVERLAY_TILE_SIZE_MAX,
  DIRECT_OVERLAY_TILE_SIZE_MIN,
  LIBRARY_ICON_SIZE_MAX,
  LIBRARY_ICON_SIZE_MIN,
  validateSettingsPath,
} from '../utils/settings';

export type OverlaySettingsPatch = Partial<
  Pick<
    AppSettings,
    | 'launchAtStartup'
    | 'overlayEnabled'
    | 'overlayPrewarmEnabled'
    | 'overlayShortcut'
    | 'overlayBackdropMode'
    | 'overlayLeftCategoryIds'
    | 'overlayRightCategoryIds'
    | 'directOverlayEnabled'
    | 'directOverlayShortcut'
    | 'directOverlaySourceType'
    | 'directOverlayCategoryId'
    | 'directOverlayCustomItemIds'
    | 'directOverlayPlacement'
    | 'directOverlayShowSearch'
    | 'directOverlaySearchPosition'
    | 'directOverlayColumns'
    | 'directOverlayRows'
    | 'directOverlayTileSize'
    | 'directOverlayGap'
    | 'directOverlayShowLabels'
    | 'iconFrameMode'
    | 'libraryIconSize'
    | 'themeMode'
    | 'accentColorMode'
    | 'customAccentHex'
    | 'savedAccentSwatches'
  >
>;

interface SettingsViewProps {
  settings: AppSettings;
  systemAccentHex?: string;
  categories?: CustomCategory[];
  items?: GameProject[];
  updaterState: UpdaterState;
  isDemoActionBusy?: boolean;
  onSaveSettings: (nextSettings: AppSettings) => Promise<void>;
  onUpdateOverlaySettings?: (patch: OverlaySettingsPatch) => Promise<void>;
  onOpenOverlayPreview?: () => void;
  onOpenDirectOverlayPreview?: () => void;
  onCreateCategory?: () => void;
  onEditCategory?: (category: CustomCategory) => void;
  onDeleteCategory?: (category: CustomCategory) => void;
  onUpdateBuiltInCategoryCover?: (
    kind: 'games' | 'apps',
    coverDataUrl: string | null
  ) => Promise<void>;
  onUpdateBuiltInCategoryShortcut?: (
    kind: 'games' | 'apps',
    shortcut: string | null
  ) => Promise<void>;
  onUpdateCustomCategoryCover?: (
    category: CustomCategory,
    coverDataUrl: string | null
  ) => Promise<void>;
  onUpdateCustomCategoryShortcut?: (
    category: CustomCategory,
    shortcut: string | null
  ) => Promise<void>;
  onToggleDevMode: (enabled: boolean) => Promise<void>;
  onSeedDemoProjects: () => Promise<void>;
  onClearDemoProjects: () => Promise<void>;
  onCheckForUpdates: () => Promise<void>;
  onDownloadUpdate: () => Promise<void>;
  onInstallUpdate: () => Promise<void>;
  onToast?: (message: string, tone?: ToastItem['tone']) => void;
}

const KEYBOARD_SHORTCUT_ROWS: Array<{ label: string; keys: string }> = [
  { label: 'Пошук у бібліотеці ігор або програм', keys: 'Ctrl + F' },
  { label: 'Додати нову гру або програму', keys: 'Ctrl + N' },
  { label: 'Запустити обрану гру або програму', keys: 'Ctrl + Enter' },
  { label: 'Вибір розділу на Головній (1–2) або профілю сейву (1–9)', keys: '1 – 9' },
  { label: 'Закрити вікно / згорнути меню / очистити пошук', keys: 'Esc' },
];

const STARTUP_VIEW_OPTIONS: Array<{
  value: StartupViewOption;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { value: 'hub', label: 'Головна', Icon: Home },
  { value: 'library', label: 'Ігри', Icon: Gamepad2 },
  { value: 'apps', label: 'Програми', Icon: AppWindow },
  { value: 'categories', label: 'Категорії', Icon: FolderKanban },
];

const DIRECT_OVERLAY_PLACEMENT_OPTIONS: Array<{
  value: DirectOverlayPlacement;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { value: 'left', label: 'Зліва', Icon: PanelLeft },
  { value: 'right', label: 'Справа', Icon: PanelRight },
  { value: 'top', label: 'Зверху', Icon: PanelTop },
  { value: 'bottom', label: 'Знизу', Icon: PanelBottom },
  { value: 'center', label: 'По центру', Icon: LayoutGrid },
];

const DIRECT_OVERLAY_SEARCH_POSITIONS: Array<{
  value: DirectOverlaySearchPosition;
  label: string;
}> = [
  { value: 'top-center', label: 'Зверху по центру' },
  { value: 'center', label: 'По центру екрану' },
  { value: 'bottom-center', label: 'Знизу по центру' },
];

const ICON_FRAME_MODE_OPTIONS: Array<{
  value: IconFrameMode;
  label: string;
}> = [
  { value: 'ambient_poster', label: 'З розмитим фоном' },
  { value: 'obsidian_badge', label: 'Чиста іконка в обсидіані' },
  { value: 'borderless', label: 'Без рамки' },
];

const THEME_MODE_OPTIONS: Array<{
  value: AppThemeMode;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { value: 'dark', label: 'Темна', Icon: Moon },
  { value: 'light', label: 'Світла', Icon: Sun },
  { value: 'system', label: 'Системна', Icon: Monitor },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  systemAccentHex = DEFAULT_ACCENT_HEX,
  categories = [],
  items = [],
  updaterState,
  isDemoActionBusy = false,
  onSaveSettings,
  onUpdateOverlaySettings,
  onOpenOverlayPreview,
  onOpenDirectOverlayPreview,
  onCreateCategory,
  onEditCategory,
  onDeleteCategory,
  onUpdateBuiltInCategoryCover,
  onUpdateBuiltInCategoryShortcut,
  onUpdateCustomCategoryCover,
  onUpdateCustomCategoryShortcut,
  onToggleDevMode,
  onSeedDemoProjects,
  onClearDemoProjects,
  onCheckForUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onToast,
}) => {
  const [storageRootDir, setStorageRootDir] = useState(
    settings.defaultStorageRootDir
  );
  const [maxBackups, setMaxBackups] = useState<BackupLimitOption>(
    settings.maxBackupsPerGame
  );
  const [startupView, setStartupView] = useState<StartupViewOption>(
    settings.startupView
  );
  const [startupCategoryId, setStartupCategoryId] = useState<string | null>(
    settings.startupView === 'categories'
      ? (settings.startupCategoryId ?? null)
      : null
  );
  const [hexDraft, setHexDraft] = useState(settings.customAccentHex);
  const [swatchNameDraft, setSwatchNameDraft] = useState('');
  const [hexDraftError, setHexDraftError] = useState<string | null>(null);
  const [isRecordingShortcut, setIsRecordingShortcut] = useState(false);
  const [isRecordingDirectShortcut, setIsRecordingDirectShortcut] =
    useState(false);
  const [recordingBuiltInShortcutTarget, setRecordingBuiltInShortcutTarget] =
    useState<'games' | 'apps' | null>(null);
  const [recordingDirectCategoryShortcutId, setRecordingDirectCategoryShortcutId] =
    useState<string | null>(null);
  const [customListSearch, setCustomListSearch] = useState('');
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const [pathError, setPathError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const categoryCoverInputRef = useRef<HTMLInputElement | null>(null);
  const pendingCoverTargetRef = useRef<
    | { kind: 'builtin'; target: 'games' | 'apps' }
    | { kind: 'custom'; category: CustomCategory }
    | null
  >(null);

  const storageInputId = useId();
  const backupGroupId = useId();
  const startupViewGroupId = useId();
  const accentColorInputId = useId();
  const accentHexInputId = useId();
  const accentNameInputId = useId();

  useEffect(() => {
    setStorageRootDir(settings.defaultStorageRootDir);
    setMaxBackups(settings.maxBackupsPerGame);
    setStartupView(settings.startupView);
    setStartupCategoryId(
      settings.startupView === 'categories'
        ? (settings.startupCategoryId ?? null)
        : null
    );
    setHexDraft(settings.customAccentHex);
    setHexDraftError(null);
  }, [settings]);

  useEffect(() => {
    if (
      startupCategoryId &&
      !categories.some((category) => category.id === startupCategoryId)
    ) {
      setStartupCategoryId(null);
    }
  }, [categories, startupCategoryId]);

  useEffect(() => {
    if (
      !isRecordingShortcut &&
      !isRecordingDirectShortcut &&
      !recordingBuiltInShortcutTarget &&
      !recordingDirectCategoryShortcutId
    ) {
      return;
    }

    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        setIsRecordingShortcut(false);
        setIsRecordingDirectShortcut(false);
        setRecordingBuiltInShortcutTarget(null);
        setRecordingDirectCategoryShortcutId(null);
        return;
      }

      const built = buildOverlayShortcutFromEvent(e);
      if (!built) {
        return;
      }

      if (recordingDirectCategoryShortcutId) {
        const targetId = recordingDirectCategoryShortcutId;
        setRecordingDirectCategoryShortcutId(null);
        if (targetId === BUILTIN_GAMES_CATEGORY_ID) {
          void onUpdateBuiltInCategoryShortcut?.('games', built);
        } else if (targetId === BUILTIN_APPS_CATEGORY_ID) {
          void onUpdateBuiltInCategoryShortcut?.('apps', built);
        } else {
          const cat = categories.find((c) => c.id === targetId);
          if (cat) {
            void onUpdateCustomCategoryShortcut?.(cat, built);
          }
        }
      } else if (recordingBuiltInShortcutTarget) {
        const target = recordingBuiltInShortcutTarget;
        setRecordingBuiltInShortcutTarget(null);
        void onUpdateBuiltInCategoryShortcut?.(target, built);
      } else if (isRecordingDirectShortcut) {
        setIsRecordingDirectShortcut(false);
        void onUpdateOverlaySettings?.({
          directOverlayShortcut: built,
        });
      } else {
        setIsRecordingShortcut(false);
        void onUpdateOverlaySettings?.({
          overlayShortcut: built,
        });
      }
    };

    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, true);
  }, [
    isRecordingShortcut,
    isRecordingDirectShortcut,
    recordingBuiltInShortcutTarget,
    recordingDirectCategoryShortcutId,
    categories,
    onUpdateOverlaySettings,
    onUpdateBuiltInCategoryShortcut,
    onUpdateCustomCategoryShortcut,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () =>
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const overlayCategoryOptions = getOverlayCategoryOptions(categories);
  const isCustomOverlayShortcut = !OVERLAY_SHORTCUT_PRESETS.some(
    (preset) => preset.value === settings.overlayShortcut
  );
  const isCustomDirectOverlayShortcut = !DIRECT_OVERLAY_SHORTCUT_PRESETS.some(
    (preset) => preset.value === settings.directOverlayShortcut
  );
  const hasOverlayShortcutCollision =
    settings.overlayEnabled &&
    settings.directOverlayEnabled &&
    settings.overlayShortcut === settings.directOverlayShortcut;

  const resolvedDirectDockCount = useMemo(
    () =>
      resolveDirectDockItems(
        {
          sourceType: settings.directOverlaySourceType,
          categoryId: settings.directOverlayCategoryId,
          customItemIds: settings.directOverlayCustomItemIds,
        },
        items,
        categories,
        settings.librarySort
      ).length,
    [
      settings.directOverlaySourceType,
      settings.directOverlayCategoryId,
      settings.directOverlayCustomItemIds,
      items,
      categories,
      settings.librarySort,
    ]
  );

  const directDockLayoutPreview = useMemo(
    () =>
      computeDirectDockLayout({
        viewportWidth: viewportSize.width,
        viewportHeight: viewportSize.height,
        placement: settings.directOverlayPlacement,
        requestedColumns: settings.directOverlayColumns,
        requestedRows: settings.directOverlayRows,
        tileSize: settings.directOverlayTileSize,
        tileGap: settings.directOverlayGap,
        itemCount: resolvedDirectDockCount,
        showSearch: settings.directOverlayShowSearch,
        searchPosition: settings.directOverlaySearchPosition,
      }),
    [
      viewportSize.width,
      viewportSize.height,
      settings.directOverlayPlacement,
      settings.directOverlayColumns,
      settings.directOverlayRows,
      settings.directOverlayTileSize,
      settings.directOverlayGap,
      resolvedDirectDockCount,
      settings.directOverlayShowSearch,
      settings.directOverlaySearchPosition,
    ]
  );

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [categories]);

  const filteredCustomPickerItems = useMemo(() => {
    const query = customListSearch.trim().toLocaleLowerCase('uk-UA');
    const selectedOrder = new Map<string, number>();
    settings.directOverlayCustomItemIds.forEach((id, idx) =>
      selectedOrder.set(id, idx)
    );

    const matching = items.filter((item) => {
      if (!query) return true;
      if (item.name.toLocaleLowerCase('uk-UA').includes(query)) return true;
      const baseLabel = item.itemType === 'app' ? 'програми' : 'ігри';
      if (baseLabel.includes(query)) return true;
      const catName = item.categoryId
        ? categoryNameById.get(item.categoryId)?.toLocaleLowerCase('uk-UA')
        : '';
      return Boolean(catName && catName.includes(query));
    });

    return [...matching].sort((a, b) => {
      const aSel = selectedOrder.has(a.id);
      const bSel = selectedOrder.has(b.id);
      if (aSel && bSel) {
        return selectedOrder.get(a.id)! - selectedOrder.get(b.id)!;
      }
      if (aSel) return -1;
      if (bSel) return 1;
      return a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' });
    });
  }, [
    items,
    customListSearch,
    settings.directOverlayCustomItemIds,
    categoryNameById,
  ]);

  const visibleCustomItemIds = useMemo(
    () => filteredCustomPickerItems.map((item) => item.id),
    [filteredCustomPickerItems]
  );

  const areAllVisibleCustomItemsSelected = useMemo(() => {
    if (visibleCustomItemIds.length === 0) return false;
    const selectedSet = new Set(settings.directOverlayCustomItemIds);
    return visibleCustomItemIds.every((id) => selectedSet.has(id));
  }, [visibleCustomItemIds, settings.directOverlayCustomItemIds]);

  const handleToggleAllCustomDockItems = () => {
    if (visibleCustomItemIds.length === 0) return;
    if (areAllVisibleCustomItemsSelected) {
      const visibleSet = new Set(visibleCustomItemIds);
      const nextIds = settings.directOverlayCustomItemIds.filter(
        (id) => !visibleSet.has(id)
      );
      void onUpdateOverlaySettings?.({
        directOverlayCustomItemIds: nextIds,
      });
      return;
    }

    const current = [...settings.directOverlayCustomItemIds];
    const currentSet = new Set(current);
    for (const id of visibleCustomItemIds) {
      if (!currentSet.has(id)) {
        current.push(id);
        currentSet.add(id);
      }
    }
    void onUpdateOverlaySettings?.({
      directOverlayCustomItemIds: current,
    });
  };

  const handleClearCustomDockItems = () => {
    if (settings.directOverlayCustomItemIds.length === 0) return;
    void onUpdateOverlaySettings?.({
      directOverlayCustomItemIds: [],
    });
  };

  const handleToggleCustomDockItem = (itemId: string) => {
    const current = settings.directOverlayCustomItemIds;
    const exists = current.includes(itemId);
    const nextIds = exists
      ? current.filter((id) => id !== itemId)
      : [...current, itemId];
    void onUpdateOverlaySettings?.({
      directOverlayCustomItemIds: nextIds,
    });
  };

  const handleMoveCustomDockItem = (itemId: string, direction: -1 | 1) => {
    const current = [...settings.directOverlayCustomItemIds];
    const index = current.indexOf(itemId);
    const nextIndex = index + direction;
    if (index === -1 || nextIndex < 0 || nextIndex >= current.length) return;
    const [moved] = current.splice(index, 1);
    current.splice(nextIndex, 0, moved);
    void onUpdateOverlaySettings?.({
      directOverlayCustomItemIds: current,
    });
  };

  const handleToggleOverlaySideCategory = (
    side: 'left' | 'right',
    categoryId: string
  ) => {
    const current =
      side === 'left'
        ? settings.overlayLeftCategoryIds
        : settings.overlayRightCategoryIds;
    const exists = current.includes(categoryId);
    const updated = exists
      ? current.filter((id) => id !== categoryId)
      : [...current, categoryId];

    void onUpdateOverlaySettings?.({
      overlayLeftCategoryIds:
        side === 'left' ? updated : settings.overlayLeftCategoryIds,
      overlayRightCategoryIds:
        side === 'right' ? updated : settings.overlayRightCategoryIds,
    });
  };

  const handleBrowseDefaultStorage = async () => {
    const pickedFolder = await dialogAdapter.pickFolder(storageRootDir);
    if (pickedFolder) {
      setStorageRootDir(pickedFolder);
      if (pathError) {
        setPathError(null);
      }
      return;
    }
    if (!dialogAdapter.isNative) {
      onToast?.(
        'Нативний вибір папки доступний у Windows-версії (.exe)',
        'info'
      );
    }
  };

  const MAX_COVER_BYTES = 4 * 1024 * 1024;

  const triggerCategoryCoverUpload = (
    target:
      | { kind: 'builtin'; target: 'games' | 'apps' }
      | { kind: 'custom'; category: CustomCategory }
  ) => {
    pendingCoverTargetRef.current = target;
    categoryCoverInputRef.current?.click();
  };

  const handleCategoryCoverFileSelected = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = pendingCoverTargetRef.current;
    pendingCoverTargetRef.current = null;
    if (!file || !target) return;

    if (!file.type.startsWith('image/')) {
      onToast?.('Оберіть файл зображення (PNG, JPG, WebP)', 'warning');
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      onToast?.('Розмір обкладинки не повинен перевищувати 4 МБ', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      if (target.kind === 'builtin') {
        void onUpdateBuiltInCategoryCover?.(target.target, reader.result);
      } else {
        void onUpdateCustomCategoryCover?.(target.category, reader.result);
      }
    };
    reader.onerror = () => {
      onToast?.('Не вдалося прочитати вибране зображення', 'error');
    };
    reader.readAsDataURL(file);
  };

  const resolvedSystemHex =
    normalizeHexColor(systemAccentHex) ?? DEFAULT_ACCENT_HEX;
  const activeCustomHex =
    normalizeHexColor(settings.customAccentHex) ?? DEFAULT_ACCENT_HEX;

  const handleAccentModeChange = (mode: AccentColorMode) => {
    if (settings.accentColorMode === mode) return;
    void onUpdateOverlaySettings?.({ accentColorMode: mode });
  };

  const handleAccentColorPickerChange = (rawColor: string) => {
    const normalized = normalizeHexColor(rawColor) ?? DEFAULT_ACCENT_HEX;
    setHexDraft(normalized);
    setHexDraftError(null);
    void onUpdateOverlaySettings?.({
      accentColorMode: 'custom',
      customAccentHex: normalized,
    });
  };

  const handleAccentHexInputChange = (rawValue: string) => {
    setHexDraft(rawValue);
    const normalized = normalizeHexColor(rawValue);
    if (normalized) {
      setHexDraftError(null);
      void onUpdateOverlaySettings?.({
        accentColorMode: 'custom',
        customAccentHex: normalized,
      });
    } else if (rawValue.trim().length > 0) {
      setHexDraftError('Введіть коректний HEX-код, наприклад #3B82F6');
    } else {
      setHexDraftError(null);
    }
  };

  const handleSaveAccentSwatch = () => {
    const normalized =
      normalizeHexColor(hexDraft) ??
      normalizeHexColor(settings.customAccentHex);
    if (!normalized) {
      setHexDraftError('Введіть коректний HEX-код, наприклад #3B82F6');
      return;
    }

    const trimmedName = swatchNameDraft.trim();
    const existingIndex = settings.savedAccentSwatches.findIndex(
      (swatch) => swatch.hex === normalized
    );

    if (existingIndex !== -1) {
      if (trimmedName) {
        const nextSwatches = settings.savedAccentSwatches.map((swatch, idx) =>
          idx === existingIndex ? { ...swatch, name: trimmedName } : swatch
        );
        void onUpdateOverlaySettings?.({
          accentColorMode: 'custom',
          customAccentHex: normalized,
          savedAccentSwatches: nextSwatches,
        });
        setSwatchNameDraft('');
        onToast?.('Назву збереженого кольору оновлено', 'success');
      } else {
        onToast?.('Цей колір вже є у збереженій палітрі', 'info');
      }
      return;
    }

    const newSwatch: SavedAccentSwatch = {
      id: `swatch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      hex: normalized,
      ...(trimmedName ? { name: trimmedName } : {}),
    };
    const nextSwatches = [...settings.savedAccentSwatches, newSwatch];
    void onUpdateOverlaySettings?.({
      accentColorMode: 'custom',
      customAccentHex: normalized,
      savedAccentSwatches: nextSwatches,
    });
    setSwatchNameDraft('');
    setHexDraft(normalized);
    setHexDraftError(null);
    onToast?.('Колір збережено в палітрі', 'success');
  };

  const handleDeleteAccentSwatch = (swatchId: string) => {
    const nextSwatches = settings.savedAccentSwatches.filter(
      (swatch) => swatch.id !== swatchId
    );
    void onUpdateOverlaySettings?.({
      savedAccentSwatches: nextSwatches,
    });
  };

  const handleResetDefaultAccent = () => {
    setHexDraft(DEFAULT_ACCENT_HEX);
    setHexDraftError(null);
    void onUpdateOverlaySettings?.({
      accentColorMode: 'custom',
      customAccentHex: DEFAULT_ACCENT_HEX,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const error = validateSettingsPath(storageRootDir);
    if (error) {
      setPathError(error);
      return;
    }

    setIsSaving(true);
    try {
      await onSaveSettings({
        ...settings,
        defaultStorageRootDir: storageRootDir.trim(),
        maxBackupsPerGame: maxBackups,
        librarySort: settings.librarySort,
        startupView,
        startupCategoryId: startupView === 'categories' ? startupCategoryId : null,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const downloadPercent = Math.max(
    0,
    Math.min(100, Math.round(updaterState.progress ?? 0))
  );

  const getUpdaterStatusText = (): string => {
    switch (updaterState.status) {
      case 'unsupported':
        return 'Веб-режим перегляду';
      case 'checking':
        return 'Перевірка нових релізів на GitHub...';
      case 'available':
        return updaterState.availableVersion
          ? `Знайдено нову версію v${updaterState.availableVersion}`
          : 'Доступна нова версія програми';
      case 'not-available':
        return 'У вас встановлена найновіша версія';
      case 'downloading':
        return `Завантаження оновлення (${downloadPercent}%)...`;
      case 'downloaded':
        return updaterState.availableVersion
          ? `Оновлення v${updaterState.availableVersion} готове до встановлення`
          : 'Оновлення завантажено та готове до встановлення';
      case 'error':
        return 'Не вдалося перевірити оновлення';
      case 'idle':
      default:
        return 'Перевірте наявність нових релізів через GitHub Releases';
    }
  };

  const [openSections, setOpenSections] = useState<{
    general: boolean;
    appearance: boolean;
    categories: boolean;
    overlays: boolean;
    system: boolean;
  }>(() => ({
    general: true,
    appearance: true,
    categories: false,
    overlays: true,
    system:
      updaterState.status === 'available' ||
      updaterState.status === 'downloading' ||
      updaterState.status === 'downloaded',
  }));

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllSections = (open: boolean) => {
    setOpenSections({
      general: open,
      appearance: open,
      categories: open,
      overlays: open,
      system: open,
    });
  };

  const renderCollapsibleBlock = (
    key: keyof typeof openSections,
    title: string,
    subtitle: string,
    icon: React.ReactNode,
    badge: string | undefined,
    content: React.ReactNode
  ) => {
    const isOpen = openSections[key];
    return (
      <div className="rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border)] overflow-hidden transition-colors">
        <button
          type="button"
          onClick={() => toggleSection(key)}
          aria-expanded={isOpen}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[var(--siena-hover-overlay)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--siena-accent)]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[rgba(var(--siena-accent-rgb),0.12)] border border-[rgba(var(--siena-accent-rgb),0.28)] flex items-center justify-center shrink-0 text-[var(--siena-accent)]">
              {icon}
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-[var(--siena-text)] truncate">
                {title}
              </div>
              <div className="text-[11.5px] text-[var(--siena-text-muted)] truncate">
                {subtitle}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {badge && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--siena-surface-2)] border border-[var(--siena-border)] text-[11px] font-medium text-[var(--siena-text-secondary)] whitespace-nowrap">
                {badge}
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-[var(--siena-text-muted)] transition-transform duration-200 ${
                isOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </div>
        </button>
        {isOpen && (
          <div className="px-5 pb-5 pt-4 border-t border-[var(--siena-border-subtle)] flex flex-col gap-5">
            {content}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      aria-label="Налаштування"
      className="flex-1 min-h-0 overflow-y-auto bg-[var(--siena-bg)] px-6 lg:px-8 pt-6 pb-24"
    >
      <div className="w-full max-w-[1480px] mx-auto flex flex-col gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-bold tracking-tight text-[var(--siena-text)]">
              Налаштування
            </h1>
            <p className="mt-1 text-[13px] text-[var(--siena-text-muted)]">
              Сховище, зовнішній вигляд, швидкі оверлеї, автозапуск та оновлення.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAllSections(true)}
              className="px-3 py-1.5 rounded-lg bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2)] border border-[var(--siena-border)] text-[12px] font-medium text-[var(--siena-text-secondary)] transition-colors"
            >
              Розгорнути все
            </button>
            <button
              type="button"
              onClick={() => setAllSections(false)}
              className="px-3 py-1.5 rounded-lg bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2)] border border-[var(--siena-border)] text-[12px] font-medium text-[var(--siena-text-secondary)] transition-colors"
            >
              Згорнути все
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
          {/* LEFT COLUMN: General & Storage, Appearance, Categories */}
          <div className="flex flex-col gap-5 min-w-0">
            {renderCollapsibleBlock(
              'general',
              'Загальні та сховище',
              'Папка сейвів, бекапи, стартовий екран і автозапуск Windows',
              <FolderCog className="w-4 h-4" aria-hidden="true" />,
              settings.launchAtStartup ? 'Автозапуск увімк.' : undefined,
              <>
        {/* Main Settings Form */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-5"
        >
          {/* Default Storage Root */}
          <div>
            <label
              htmlFor={storageInputId}
              className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)] mb-1.5"
            >
              <FolderCog className="w-4 h-4 text-[var(--siena-accent)]" aria-hidden="true" />
              <span>Базова папка-сховище за замовчуванням</span>
            </label>
            <p className="text-[12.5px] text-[var(--siena-text-muted)] mb-3">
              Автоматично підставляється у поле сховища під час додавання нової гри.
            </p>
            <div className="flex items-center gap-2.5">
              <input
                id={storageInputId}
                type="text"
                value={storageRootDir}
                onChange={(e) => {
                  setStorageRootDir(e.target.value);
                  if (pathError) {
                    setPathError(null);
                  }
                }}
                placeholder="D:\Games\ProjectSiena"
                className={`flex-1 min-w-0 rounded-xl bg-[var(--siena-surface-inset)] border px-3.5 py-2.5 text-[13px] font-mono text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors ${
                  pathError
                    ? 'border-rose-500/70 focus:border-rose-400'
                    : 'border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)]'
                }`}
              />
              <button
                type="button"
                data-testid="settings-browse-storage-btn"
                onClick={() => void handleBrowseDefaultStorage()}
                className="px-3.5 py-2.5 rounded-xl bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12.5px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
              >
                <FolderOpen
                  className="w-4 h-4 text-[var(--siena-accent)] shrink-0"
                  aria-hidden="true"
                />
                <span>Огляд</span>
              </button>
            </div>
            {pathError && (
              <p className="mt-1.5 text-[12px] text-rose-400 light:text-rose-600">{pathError}</p>
            )}
          </div>

          <div className="h-px bg-[var(--siena-border-subtle)]" aria-hidden="true" />

          {/* Backup Count Segmented Selector */}
          <div>
            <div
              id={backupGroupId}
              className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)] mb-1.5"
            >
              <Shield className="w-4 h-4 text-[var(--siena-accent)]" aria-hidden="true" />
              <span>Кількість страхувальних бекапів на гру</span>
            </div>
            <p className="text-[12.5px] text-[var(--siena-text-muted)] mb-3">
              Максимальна кількість останніх автоматичних копій у папці гри.
            </p>

            <div
              role="radiogroup"
              aria-labelledby={backupGroupId}
              className="inline-flex items-center p-1 rounded-full bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] gap-1"
            >
              {ALLOWED_BACKUP_LIMITS.map((count) => {
                const isSelected = maxBackups === count;
                return (
                  <button
                    key={count}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setMaxBackups(count)}
                    className={`min-w-[58px] px-4 py-1.5 rounded-full text-[13px] font-semibold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                      isSelected
                        ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                        : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)]'
                    }`}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-[var(--siena-border-subtle)]" aria-hidden="true" />

          {/* Startup View Selector */}
          <div>
            <div
              id={startupViewGroupId}
              className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)] mb-1.5"
            >
              <LayoutGrid
                className="w-4 h-4 text-[var(--siena-accent)]"
                aria-hidden="true"
              />
              <span>Стартовий екран при запуску</span>
            </div>
            <p className="text-[12.5px] text-[var(--siena-text-muted)] mb-3">
              Оберіть, яке вікно відкриватиметься автоматично під час запуску
              додатку.
            </p>

            <div
              role="radiogroup"
              aria-labelledby={startupViewGroupId}
              data-testid="startup-view-group"
              className="inline-flex flex-wrap items-center p-1 rounded-full bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] gap-1"
            >
              {STARTUP_VIEW_OPTIONS.map(({ value, label, Icon }) => {
                const isSelected =
                  startupView === value &&
                  !(value === 'categories' && Boolean(startupCategoryId));
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`startup-view-${value}`}
                    onClick={() => {
                      setStartupView(value);
                      setStartupCategoryId(null);
                    }}
                    className={`px-4 py-1.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                      isSelected
                        ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                        : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {categories.length > 0 && (
              <div className="mt-3 pt-3 border-t border-[var(--siena-border-subtle)]">
                <div className="text-[12px] text-[var(--siena-text-muted)] mb-2">
                  Або відкривати одразу у власній категорії:
                </div>
                <div
                  role="radiogroup"
                  aria-label="Стартова власна категорія"
                  data-testid="startup-category-group"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {categories.map((category) => {
                    const isSelected =
                      startupView === 'categories' &&
                      startupCategoryId === category.id;
                    return (
                      <button
                        key={category.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        data-testid={`startup-category-${category.id}`}
                        onClick={() => {
                          setStartupView('categories');
                          setStartupCategoryId(category.id);
                        }}
                        className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 border transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                          isSelected
                            ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                            : 'bg-[var(--siena-surface-inset)] text-[var(--siena-text-subtle)] border-[var(--siena-border)] hover:text-[var(--siena-text)] hover:border-[var(--siena-border-hover)]'
                        }`}
                      >
                        <FolderKanban
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{category.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--siena-border-subtle)] flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-[var(--siena-text)]">
                Запускати додаток при ввімкненні ПК
              </div>
              <div className="text-[11.5px] text-[var(--siena-text-muted)]">
                Автоматичний старт разом із Windows (тихо у системний трей, щоб оверлей працював одразу).
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.launchAtStartup}
              aria-label="Запускати додаток при ввімкненні ПК"
              data-testid="launch-at-startup-toggle"
              onClick={() =>
                void onUpdateOverlaySettings?.({
                  launchAtStartup: !settings.launchAtStartup,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)] ${
                settings.launchAtStartup
                  ? 'bg-[rgba(var(--siena-accent-rgb),0.28)] border-[rgba(var(--siena-accent-rgb),0.6)]'
                  : 'bg-[var(--siena-bg)] border-[var(--siena-border-strong)]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full transition-transform ${
                  settings.launchAtStartup
                    ? 'translate-x-5 bg-[var(--siena-accent)]'
                    : 'translate-x-1 bg-[var(--siena-text-muted)]'
                }`}
              />
            </button>
          </div>

          <div className="pt-1 flex items-center justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-[var(--siena-accent)] to-[var(--siena-accent-dark)] hover:from-[var(--siena-accent-light)] hover:to-[var(--siena-accent)] disabled:opacity-60 text-[var(--siena-accent-contrast)] text-[13px] font-semibold inline-flex items-center gap-2 shadow-[0_6px_20px_rgba(var(--siena-accent-rgb),0.18)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent-light)]"
            >
              <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Зберегти налаштування</span>
            </button>
          </div>
        </form>
              </>
            )}

            {renderCollapsibleBlock(
              'appearance',
              'Зовнішній вигляд',
              'Тема інтерфейсу, акцентний колір і стиль іконок',
              <Palette className="w-4 h-4" aria-hidden="true" />,
              settings.themeMode === 'light'
                ? 'Світла'
                : settings.themeMode === 'system'
                  ? 'Системна'
                  : 'Темна',
              <>
        {/* Theme Mode Customization Card */}
        <div
          data-testid="settings-theme-mode-card"
          className="flex flex-col gap-4"
        >
          <div>
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)]">
              <Sun
                className="w-4 h-4 text-[var(--siena-accent)]"
                aria-hidden="true"
              />
              <span>Тема інтерфейсу</span>
            </div>
            <p className="mt-1 text-[12px] text-[var(--siena-text-muted)]">
              Оберіть темну, світлу або системну тему Windows для головного вікна додатку
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Тема інтерфейсу"
            data-testid="theme-mode-group"
            className="inline-flex flex-wrap items-center self-start p-1 rounded-full bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] gap-1"
          >
            {THEME_MODE_OPTIONS.map(({ value, label, Icon }) => {
              const isSelected = settings.themeMode === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  data-testid={`theme-mode-${value}`}
                  onClick={() =>
                    void onUpdateOverlaySettings?.({ themeMode: value })
                  }
                  className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                    isSelected
                      ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                      : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Accent Color Customization Card */}
        <div
          data-testid="settings-accent-color-card"
          className="rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border)] p-5 flex flex-col gap-4"
        >
          <div>
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)]">
              <Palette
                className="w-4 h-4 text-[var(--siena-accent)]"
                aria-hidden="true"
              />
              <span>Акцентний колір</span>
            </div>
            <p className="mt-1 text-[12px] text-[var(--siena-text-muted)]">
              Змінює акцент кнопок, активних елементів та обох швидких оверлеїв
              у реальному часі
            </p>
          </div>

          {/* Mode Toggle: System (Windows) vs Custom Color */}
          <div
            role="radiogroup"
            aria-label="Режим акцентного кольору"
            data-testid="accent-color-mode-group"
            className="inline-flex flex-wrap items-center self-start p-1 rounded-full bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] gap-1"
          >
            <button
              type="button"
              role="radio"
              aria-checked={settings.accentColorMode === 'system'}
              data-testid="accent-mode-system"
              onClick={() => handleAccentModeChange('system')}
              className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                settings.accentColorMode === 'system'
                  ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                  : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Системний (Windows)</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={settings.accentColorMode === 'custom'}
              data-testid="accent-mode-custom"
              onClick={() => handleAccentModeChange('custom')}
              className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                settings.accentColorMode === 'custom'
                  ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                  : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)]'
              }`}
            >
              <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Власний колір</span>
            </button>
          </div>

          {settings.accentColorMode === 'system' ? (
            <div
              data-testid="accent-system-status"
              className="rounded-xl bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border-subtle)] px-4 py-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-7 h-7 rounded-lg border border-[var(--siena-border-strong)] shadow-inner shrink-0"
                    style={{ backgroundColor: resolvedSystemHex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[var(--siena-text)] truncate">
                      Поточний системний акцент
                    </div>
                    <div className="text-[11.5px] text-[var(--siena-text-muted)]">
                      {themeAdapter.isNative
                        ? 'Оновлюється автоматично при зміні теми Windows'
                        : 'Визначається браузером або базовим відтінком Siena Gold'}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[var(--siena-surface)] border border-[var(--siena-border)] font-mono text-[12px] text-[var(--siena-accent-text)] tabular-nums shrink-0">
                  {resolvedSystemHex}
                </span>
              </div>
              {!themeAdapter.isNative && (
                <div className="flex items-start gap-2 text-[11.5px] text-[var(--siena-text-muted)] pt-1 border-t border-[var(--siena-border-subtle)]">
                  <Info
                    className="w-3.5 h-3.5 text-[var(--siena-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Автосинхронізація з акцентним кольором Windows працює в
                    нативній версії .exe
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* Custom Color Picker + HEX Input + Optional Name + Save + Reset */}
              <div className="flex flex-wrap items-center gap-2.5">
                <label
                  htmlFor={accentColorInputId}
                  title="Обрати акцентний колір"
                  className="relative w-10 h-10 rounded-xl border border-[var(--siena-border-strong)] cursor-pointer overflow-hidden shrink-0 shadow-inner transition-transform hover:scale-[1.03]"
                  style={{ backgroundColor: activeCustomHex }}
                >
                  <input
                    id={accentColorInputId}
                    type="color"
                    value={activeCustomHex}
                    data-testid="accent-color-picker"
                    aria-label="Палітра акцентного кольору"
                    onChange={(e) =>
                      handleAccentColorPickerChange(e.target.value)
                    }
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>

                <input
                  id={accentHexInputId}
                  type="text"
                  value={hexDraft}
                  maxLength={9}
                  spellCheck={false}
                  aria-label="HEX-код акцентного кольору"
                  data-testid="accent-hex-input"
                  placeholder="#E5A93C"
                  onChange={(e) => handleAccentHexInputChange(e.target.value)}
                  className={`w-28 rounded-xl bg-[var(--siena-surface-inset)] border px-3 py-2 text-[13px] font-mono uppercase text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors ${
                    hexDraftError
                      ? 'border-rose-500/70 focus:border-rose-400'
                      : 'border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)]'
                  }`}
                />

                <input
                  id={accentNameInputId}
                  type="text"
                  value={swatchNameDraft}
                  maxLength={28}
                  aria-label="Назва збереженого кольору"
                  data-testid="accent-swatch-name-input"
                  placeholder="Назва кольору..."
                  onChange={(e) => setSwatchNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.code === 'Enter') {
                      e.preventDefault();
                      handleSaveAccentSwatch();
                    }
                  }}
                  className="flex-1 min-w-[140px] rounded-xl bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] focus:border-[rgba(var(--siena-accent-rgb),0.7)] px-3 py-2 text-[12.5px] text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none transition-colors"
                />

                <button
                  type="button"
                  data-testid="accent-save-swatch-btn"
                  onClick={handleSaveAccentSwatch}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-b from-[var(--siena-accent)] to-[var(--siena-accent-dark)] hover:from-[var(--siena-accent-light)] hover:to-[var(--siena-accent)] text-[var(--siena-accent-contrast)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent-light)]"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Зберегти колір</span>
                </button>

                <button
                  type="button"
                  data-testid="accent-reset-default-btn"
                  onClick={handleResetDefaultAccent}
                  disabled={activeCustomHex === DEFAULT_ACCENT_HEX}
                  className="px-3 py-2 rounded-xl bg-[var(--siena-surface-inset)] hover:bg-[var(--siena-surface-2-hover)] disabled:opacity-45 disabled:cursor-not-allowed border border-[var(--siena-border)] text-[12px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                >
                  <RotateCcw
                    className="w-3.5 h-3.5 text-[var(--siena-accent)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Скинути до Siena Gold</span>
                </button>
              </div>

              {hexDraftError && (
                <p className="text-[12px] text-rose-400 light:text-rose-600 -mt-2">
                  {hexDraftError}
                </p>
              )}

              {/* Saved Accent Swatches Palette (Unlimited) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--siena-text-muted)]">
                  <span>Збережені кольори</span>
                  <span className="tabular-nums">
                    {settings.savedAccentSwatches.length}
                  </span>
                </div>

                {settings.savedAccentSwatches.length === 0 ? (
                  <div className="rounded-xl bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border-subtle)] px-3.5 py-2.5 text-[12px] text-[var(--siena-text-muted)]">
                    Збережених кольорів ще немає — оберіть відтінок вище та
                    натисніть «+ Зберегти колір».
                  </div>
                ) : (
                  <div
                    data-testid="accent-saved-swatches"
                    className="flex flex-wrap items-center gap-2"
                  >
                    {settings.savedAccentSwatches.map((swatch) => {
                      const isActive = activeCustomHex === swatch.hex;
                      const swatchContrast = computeAccentPalette(
                        swatch.hex
                      ).contrastText;
                      return (
                        <div
                          key={swatch.id}
                          className={`group relative inline-flex items-center rounded-xl border transition-all ${
                            isActive
                              ? 'bg-[rgba(var(--siena-accent-rgb),0.16)] border-[var(--siena-accent)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.14)]'
                              : 'bg-[var(--siena-surface-inset)] border-[var(--siena-border)] hover:border-[var(--siena-border-hover)]'
                          }`}
                        >
                          <button
                            type="button"
                            aria-pressed={isActive}
                            data-testid={`accent-swatch-${swatch.hex}`}
                            onClick={() => {
                              setHexDraft(swatch.hex);
                              setHexDraftError(null);
                              void onUpdateOverlaySettings?.({
                                accentColorMode: 'custom',
                                customAccentHex: swatch.hex,
                              });
                            }}
                            className="pl-2 pr-2.5 py-1.5 inline-flex items-center gap-2 text-left rounded-l-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                          >
                            <span
                              className="w-4.5 h-4.5 rounded-md border border-[var(--siena-border-strong)] flex items-center justify-center shrink-0"
                              style={{ backgroundColor: swatch.hex }}
                            >
                              {isActive && (
                                <Check
                                  className="w-3 h-3 stroke-[2.5]"
                                  style={{ color: swatchContrast }}
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                            <span className="text-[12px] font-medium text-[var(--siena-text)] whitespace-nowrap">
                              {swatch.name || swatch.hex}
                            </span>
                            {swatch.name && (
                              <span className="text-[11px] font-mono text-[var(--siena-text-muted)] whitespace-nowrap">
                                {swatch.hex}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            data-testid={`accent-delete-swatch-${swatch.hex}`}
                            aria-label={`Видалити колір ${swatch.name || swatch.hex}`}
                            title="Видалити колір"
                            onClick={() => handleDeleteAccentSwatch(swatch.id)}
                            className="pr-2 pl-1 py-1.5 text-[var(--siena-text-muted)] hover:text-rose-300 light:hover:text-rose-600 opacity-70 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity rounded-r-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* App Icon Framing Style Selector */}
        <div
          data-testid="settings-icon-frame-card"
          className="rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border)] p-5 flex flex-col gap-3.5"
        >
          <div>
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)]">
              <AppWindow
                className="w-4 h-4 text-[var(--siena-accent)]"
                aria-hidden="true"
              />
              <span>Стиль іконок</span>
            </div>
            <p className="mt-1 text-[12px] text-[var(--siena-text-muted)]">
              Застосовується до швидкої панелі ярликів та режиму іконок у
              бібліотеці (для ігор, програм і категорій)
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Стиль іконок"
            data-testid="settings-icon-frame-mode-group"
            className="inline-flex flex-wrap items-center self-start p-1 rounded-full bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] gap-1"
          >
            {ICON_FRAME_MODE_OPTIONS.map(({ value, label }) => {
              const isSelected = settings.iconFrameMode === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  data-testid={`settings-icon-frame-mode-${value}`}
                  onClick={() =>
                    void onUpdateOverlaySettings?.({ iconFrameMode: value })
                  }
                  className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                    isSelected
                      ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                      : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="h-px bg-[var(--siena-border-subtle)]" aria-hidden="true" />

          {/* Library Icon Size Control */}
          <div
            data-testid="settings-library-icon-size-control"
            className="flex flex-col gap-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[13.5px] font-medium text-[var(--siena-text)]">
                  Розмір іконок у бібліотеці
                </div>
                <p className="mt-0.5 text-[12px] text-[var(--siena-text-muted)]">
                  Застосовується у режимі «Іконки» для розділів «Ігри»,
                  «Програми» та категорій
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    { label: 'S', size: 72 },
                    { label: 'M', size: 96 },
                    { label: 'L', size: 116 },
                    { label: 'XL', size: 136 },
                  ] as const
                ).map(({ label, size }) => {
                  const active = settings.libraryIconSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      data-testid={`settings-library-icon-size-preset-${size}`}
                      aria-pressed={active}
                      onClick={() =>
                        void onUpdateOverlaySettings?.({
                          libraryIconSize: size,
                        })
                      }
                      className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-medium border transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                        active
                          ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_10px_rgba(var(--siena-accent-rgb),0.12)]'
                          : 'bg-[var(--siena-surface-inset)] text-[var(--siena-text-muted)] border-[var(--siena-border)] hover:text-[var(--siena-text)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
                <span
                  data-testid="settings-library-icon-size-value"
                  className="ml-1 text-[12px] font-mono text-[var(--siena-accent-text)] tabular-nums min-w-[42px] text-right"
                >
                  {settings.libraryIconSize}px
                </span>
              </div>
            </div>

            <input
              type="range"
              min={LIBRARY_ICON_SIZE_MIN}
              max={LIBRARY_ICON_SIZE_MAX}
              step={4}
              value={settings.libraryIconSize}
              aria-label="Розмір іконок у бібліотеці у пікселях"
              data-testid="settings-library-icon-size-slider"
              onChange={(e) =>
                void onUpdateOverlaySettings?.({
                  libraryIconSize: Number(e.target.value),
                })
              }
              className="w-full h-1.5 rounded-full bg-[var(--siena-surface-3)] accent-[var(--siena-accent)] cursor-pointer"
            />
          </div>
        </div>
              </>
            )}

            {renderCollapsibleBlock(
              'categories',
              'Категорії та обкладинки',
              'Обкладинки вбудованих і власних категорій',
              <FolderKanban className="w-4 h-4" aria-hidden="true" />,
              `${categories.length + 2}`,
              <>
        {/* Categories & Cover Art Management */}
        <div
          data-testid="settings-categories-card"
          className="flex flex-col gap-4"
        >
          <input
            ref={categoryCoverInputRef}
            type="file"
            accept="image/*"
            data-testid="settings-category-cover-file-input"
            onChange={handleCategoryCoverFileSelected}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)]">
                <FolderKanban
                  className="w-4 h-4 text-[var(--siena-accent)]"
                  aria-hidden="true"
                />
                <span>Категорії та обкладинки</span>
              </div>
              <p className="mt-1 text-[12px] text-[var(--siena-text-muted)]">
                Створюйте категорії та вручну задавайте картинки-обкладинки для
                основних і власних категорій в оверлеї та на Головній.
              </p>
            </div>

            {onCreateCategory && (
              <button
                type="button"
                data-testid="settings-new-category-btn"
                onClick={onCreateCategory}
                className="px-3.5 py-2 rounded-xl bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[rgba(var(--siena-accent-rgb),0.35)] text-[12.5px] font-medium text-[var(--siena-accent-text)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Нова категорія</span>
              </button>
            )}
          </div>

          {/* Built-in Categories Cover Customization */}
          <div className="divide-y divide-[var(--siena-border-subtle)] rounded-xl bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border-subtle)] px-3.5">
            {(
              [
                {
                  key: 'games' as const,
                  name: 'Ігри',
                  count: items.filter((item) => item.itemType !== 'app').length,
                  coverDataUrl: settings.builtInCategoryCovers?.games ?? null,
                  shortcut: settings.builtInCategoryShortcuts?.games ?? null,
                  Icon: Gamepad2,
                },
                {
                  key: 'apps' as const,
                  name: 'Програми',
                  count: items.filter((item) => item.itemType === 'app').length,
                  coverDataUrl: settings.builtInCategoryCovers?.apps ?? null,
                  shortcut: settings.builtInCategoryShortcuts?.apps ?? null,
                  Icon: AppWindow,
                },
              ] as const
            ).map(({ key, name, count, coverDataUrl, shortcut, Icon }) => (
              <div
                key={key}
                data-testid={`settings-builtin-category-${key}`}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex items-center gap-3">
                  <div className="w-14 h-9 rounded-lg bg-[var(--siena-surface)] border border-[var(--siena-border)] overflow-hidden flex items-center justify-center shrink-0">
                    {coverDataUrl ? (
                      <img
                        src={coverDataUrl}
                        alt={name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Icon
                        className="w-4 h-4 text-[rgba(var(--siena-accent-rgb),0.85)]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[var(--siena-text)] truncate">
                      {name}
                    </div>
                    <div className="text-[11.5px] text-[var(--siena-text-muted)] truncate">
                      {coverDataUrl ? 'Власна обкладинка' : 'Авто-обкладинка'}{' '}
                      • {formatCategoryCountLabel(count)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                  {onUpdateBuiltInCategoryShortcut && (
                    <>
                      <button
                        type="button"
                        data-testid={`settings-builtin-shortcut-${key}`}
                        onClick={() =>
                          setRecordingBuiltInShortcutTarget((prev) =>
                            prev === key ? null : key
                          )
                        }
                        title="Призначити гарячу клавішу для швидкого переходу"
                        className={`px-2.5 py-1.5 rounded-lg border text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                          recordingBuiltInShortcutTarget === key
                            ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] border-[var(--siena-accent)] text-[var(--siena-accent-text)] animate-pulse'
                            : 'bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] border-[var(--siena-border)] text-[var(--siena-text-secondary)]'
                        }`}
                      >
                        <Keyboard
                          className="w-3.5 h-3.5 text-[var(--siena-accent)]"
                          aria-hidden="true"
                        />
                        <span>
                          {recordingBuiltInShortcutTarget === key
                            ? 'Натисніть...'
                            : shortcut
                              ? formatOverlayShortcutLabel(shortcut)
                              : 'Хоткей'}
                        </span>
                      </button>
                      {shortcut && (
                        <button
                          type="button"
                          data-testid={`settings-builtin-shortcut-reset-${key}`}
                          aria-label={`Прибрати гарячу клавішу для ${name}`}
                          onClick={() => void onUpdateBuiltInCategoryShortcut(key, null)}
                          className="p-2 rounded-lg bg-[var(--siena-surface)] hover:bg-rose-500/15 border border-[var(--siena-border)] hover:border-rose-500/35 text-[var(--siena-text-subtle)] hover:text-rose-300 light:hover:text-rose-600 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </>
                  )}
                  {onUpdateBuiltInCategoryCover && (
                    <button
                      type="button"
                      data-testid={`settings-builtin-cover-${key}`}
                      onClick={() =>
                        triggerCategoryCoverUpload({
                          kind: 'builtin',
                          target: key,
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                    >
                      <ImagePlus
                        className="w-3.5 h-3.5 text-[var(--siena-accent)]"
                        aria-hidden="true"
                      />
                      <span>{coverDataUrl ? 'Змінити фото' : 'Обрати фото'}</span>
                    </button>
                  )}
                  {coverDataUrl && onUpdateBuiltInCategoryCover && (
                    <button
                      type="button"
                      data-testid={`settings-builtin-cover-reset-${key}`}
                      aria-label={`Скинути обкладинку для ${name}`}
                      onClick={() => void onUpdateBuiltInCategoryCover(key, null)}
                      className="p-2 rounded-lg bg-[var(--siena-surface)] hover:bg-rose-500/15 border border-[var(--siena-border)] hover:border-rose-500/35 text-[var(--siena-text-subtle)] hover:text-rose-300 light:hover:text-rose-600 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {categories.length === 0 ? (
            <div className="rounded-xl bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border-subtle)] px-4 py-3 text-[12.5px] text-[var(--siena-text-muted)]">
              Власних категорій ще немає — натисніть «Нова категорія», щоб
              створити першу.
            </div>
          ) : (
            <div className="divide-y divide-[var(--siena-border-subtle)]">
              {categories.map((category) => {
                const count = items.filter(
                  (item) => item.categoryId === category.id
                ).length;
                return (
                  <div
                    key={category.id}
                    data-testid={`settings-category-row-${category.id}`}
                    className="py-2.5 first:pt-1 last:pb-0.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <div className="w-14 h-9 rounded-lg bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] overflow-hidden flex items-center justify-center shrink-0">
                        {category.coverDataUrl ? (
                          <img
                            src={category.coverDataUrl}
                            alt={category.name}
                            className="w-full h-full object-cover"
                          />
                        ) : category.defaultItemType === 'app' ? (
                          <AppWindow
                            className="w-4 h-4 text-[rgba(var(--siena-accent-rgb),0.85)]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Gamepad2
                            className="w-4 h-4 text-[rgba(var(--siena-accent-rgb),0.85)]"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[var(--siena-text)] truncate">
                          {category.name}
                        </div>
                        <div className="text-[11.5px] text-[var(--siena-text-muted)] truncate">
                          {category.defaultItemType === 'app'
                            ? 'Програми'
                            : 'Ігри'}{' '}
                          • {formatCategoryCountLabel(count)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onUpdateCustomCategoryCover && (
                        <button
                          type="button"
                          data-testid={`settings-category-cover-${category.id}`}
                          onClick={() =>
                            triggerCategoryCoverUpload({
                              kind: 'custom',
                              category,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--siena-surface-inset)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                        >
                          <ImagePlus
                            className="w-3.5 h-3.5 text-[var(--siena-accent)]"
                            aria-hidden="true"
                          />
                          <span>
                            {category.coverDataUrl
                              ? 'Змінити фото'
                              : 'Обрати фото'}
                          </span>
                        </button>
                      )}
                      {category.coverDataUrl && onUpdateCustomCategoryCover && (
                        <button
                          type="button"
                          data-testid={`settings-category-cover-reset-${category.id}`}
                          aria-label={`Скинути обкладинку категорії ${category.name}`}
                          onClick={() =>
                            void onUpdateCustomCategoryCover(category, null)
                          }
                          className="p-2 rounded-lg bg-[var(--siena-surface-inset)] hover:bg-rose-500/15 border border-[var(--siena-border)] hover:border-rose-500/35 text-[var(--siena-text-subtle)] hover:text-rose-300 light:hover:text-rose-600 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {onEditCategory && (
                        <button
                          type="button"
                          data-testid={`settings-edit-category-${category.id}`}
                          aria-label={`Редагувати категорію ${category.name}`}
                          onClick={() => onEditCategory(category)}
                          className="p-2 rounded-lg bg-[var(--siena-surface-inset)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[var(--siena-text-subtle)] hover:text-[var(--siena-text)] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {onDeleteCategory && (
                        <button
                          type="button"
                          data-testid={`settings-delete-category-${category.id}`}
                          aria-label={`Видалити категорію ${category.name}`}
                          onClick={() => onDeleteCategory(category)}
                          className="p-2 rounded-lg bg-[var(--siena-surface-inset)] hover:bg-rose-500/15 border border-[var(--siena-border)] hover:border-rose-500/35 text-[var(--siena-text-subtle)] hover:text-rose-300 light:hover:text-rose-600 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
              </>
            )}
          </div>

          {/* RIGHT COLUMN: Overlays & System/Updates */}
          <div className="flex flex-col gap-5 min-w-0">
            {renderCollapsibleBlock(
              'overlays',
              'Швидкі оверлеї (HUD)',
              'Вертикальна лінія та швидка панель ярликів поверх робочого столу',
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />,
              settings.directOverlayEnabled || settings.overlayEnabled
                ? 'Активно'
                : 'Вимкнено',
              <>
        {/* Quick HUD Overlay Mode Section */}
        <div
          data-testid="settings-overlay-card"
          className="flex flex-col gap-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)]">
                <Columns2
                  className="w-4 h-4 text-[var(--siena-accent)]"
                  aria-hidden="true"
                />
                <span>Режим швидкого оверлею (HUD)</span>
              </div>
              <p className="mt-1 text-[12px] text-[var(--siena-text-muted)] leading-relaxed">
                Прозора вертикальна лінія по центру екрана для миттєвого
                запуску ігор і програм рухом курсора ліворуч або праворуч.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.overlayEnabled}
              aria-label="Увімкнути режим швидкого оверлею"
              data-testid="overlay-enabled-toggle"
              onClick={() =>
                void onUpdateOverlaySettings?.({
                  overlayEnabled: !settings.overlayEnabled,
                  overlayShortcut: settings.overlayShortcut,
                  overlayLeftCategoryIds: settings.overlayLeftCategoryIds,
                  overlayRightCategoryIds: settings.overlayRightCategoryIds,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)] ${
                settings.overlayEnabled
                  ? 'bg-[rgba(var(--siena-accent-rgb),0.25)] border-[rgba(var(--siena-accent-rgb),0.7)]'
                  : 'bg-[var(--siena-switch-off-bg)] border-[var(--siena-border-strong)]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                  settings.overlayEnabled
                    ? 'translate-x-5.5 bg-[var(--siena-accent)]'
                    : 'translate-x-1 bg-[var(--siena-switch-off-thumb)]'
                }`}
              />
            </button>
          </div>

          <div className="text-[12.5px] font-medium text-[var(--siena-text-secondary)] -mt-2">
            Увімкнути режим швидкого оверлею
          </div>

          <div className="h-px bg-[var(--siena-border-subtle)]" aria-hidden="true" />

          {/* Shortcut Presets + Custom Key Capture */}
          <div>
            <div className="text-[13px] font-medium text-[var(--siena-text)] mb-2">
              Комбінація клавіш виклику
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="radiogroup"
                aria-label="Комбінація клавіш виклику оверлею"
                className="inline-flex flex-wrap items-center p-1 rounded-full bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] gap-1"
              >
                {OVERLAY_SHORTCUT_PRESETS.map((preset) => {
                  const isSelected = settings.overlayShortcut === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      data-testid={`overlay-shortcut-preset-${preset.value}`}
                      onClick={() => {
                        setIsRecordingShortcut(false);
                        void onUpdateOverlaySettings?.({
                          overlayEnabled: settings.overlayEnabled,
                          overlayShortcut: preset.value,
                          overlayLeftCategoryIds:
                            settings.overlayLeftCategoryIds,
                          overlayRightCategoryIds:
                            settings.overlayRightCategoryIds,
                        });
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-mono transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                        isSelected
                          ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                          : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                {isCustomOverlayShortcut && (
                  <span
                    data-testid="overlay-custom-shortcut-pill"
                    className="px-3.5 py-1.5 rounded-full text-[12.5px] font-mono bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] whitespace-nowrap"
                  >
                    {formatOverlayShortcutLabel(settings.overlayShortcut)}
                  </span>
                )}
              </div>

              <button
                type="button"
                data-testid="overlay-record-shortcut-btn"
                onClick={() => {
                  setIsRecordingDirectShortcut(false);
                  setIsRecordingShortcut((prev) => !prev);
                }}
                className={`px-3.5 py-2 rounded-xl border text-[12.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                  isRecordingShortcut
                    ? 'bg-[rgba(var(--siena-accent-rgb),0.15)] border-[var(--siena-accent)] text-[var(--siena-accent-text)]'
                    : 'bg-[var(--siena-surface-inset)] hover:bg-[var(--siena-surface-2-hover)] border-[var(--siena-border)] text-[var(--siena-text-secondary)]'
                }`}
              >
                {isRecordingShortcut
                  ? 'Натисніть комбінацію...'
                  : 'Записати свою'}
              </button>
            </div>
            {isRecordingShortcut && (
              <p className="mt-1.5 text-[11.5px] text-[var(--siena-accent-text)]">
                Натисніть модифікатор + клавішу (наприклад, Alt + Q) або Esc для
                скасування.
              </p>
            )}
          </div>

          {/* Left & Right Side Categories */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-2">
                Зліва від лінії
              </div>
              <div
                data-testid="overlay-left-categories"
                className="flex flex-wrap items-center gap-1.5"
              >
                {overlayCategoryOptions.map((option) => {
                  const active = settings.overlayLeftCategoryIds.includes(
                    option.id
                  );
                  return (
                    <button
                      key={`left-${option.id}`}
                      type="button"
                      aria-pressed={active}
                      data-testid={`overlay-left-cat-${option.id}`}
                      onClick={() =>
                        handleToggleOverlaySideCategory('left', option.id)
                      }
                      className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                        active
                          ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.5)]'
                          : 'bg-[var(--siena-surface-inset)] text-[var(--siena-text-muted)] border-[var(--siena-border)] hover:text-[var(--siena-text)] hover:border-[var(--siena-border-hover)]'
                      }`}
                    >
                      {option.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[12.5px] font-medium text-[var(--siena-text-secondary)] mb-2">
                Справа від лінії
              </div>
              <div
                data-testid="overlay-right-categories"
                className="flex flex-wrap items-center gap-1.5"
              >
                {overlayCategoryOptions.map((option) => {
                  const active = settings.overlayRightCategoryIds.includes(
                    option.id
                  );
                  return (
                    <button
                      key={`right-${option.id}`}
                      type="button"
                      aria-pressed={active}
                      data-testid={`overlay-right-cat-${option.id}`}
                      onClick={() =>
                        handleToggleOverlaySideCategory('right', option.id)
                      }
                      className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                        active
                          ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.5)]'
                          : 'bg-[var(--siena-surface-inset)] text-[var(--siena-text-muted)] border-[var(--siena-border)] hover:text-[var(--siena-text)] hover:border-[var(--siena-border-hover)]'
                      }`}
                    >
                      {option.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {onOpenOverlayPreview && (
            <div className="pt-1 flex items-center justify-end">
              <button
                type="button"
                data-testid="test-overlay-btn"
                onClick={onOpenOverlayPreview}
                className="px-4 py-2 rounded-xl bg-[var(--siena-surface-inset)] hover:bg-[rgba(var(--siena-accent-rgb),0.1)] border border-[rgba(var(--siena-accent-rgb),0.55)] text-[12.5px] font-medium text-[var(--siena-accent-text)] inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)]"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Протестувати оверлей зараз</span>
              </button>
            </div>
          )}

          {/* Mode 2: Direct Dock Transparent Overlay Subsection */}
          <div className="h-px bg-[var(--siena-border)]" aria-hidden="true" />

          <div
            data-testid="settings-direct-overlay-section"
            className="flex flex-col gap-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)]">
                  <LayoutGrid
                    className="w-4 h-4 text-[var(--siena-accent)]"
                    aria-hidden="true"
                  />
                  <span>Режим 2: Швидка панель ярликів (Direct Dock)</span>
                </div>
                <p className="mt-1 text-[12px] text-[var(--siena-text-muted)] leading-relaxed">
                  Прозора панель плаваючих ярликів уздовж обраного краю або по
                  центру екрана з плавним підсвічуванням при наближенні курсора
                  та опціональним пошуком по каталогу.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={settings.directOverlayEnabled}
                aria-label="Увімкнути швидку панель ярликів"
                data-testid="direct-overlay-enabled-toggle"
                onClick={() =>
                  void onUpdateOverlaySettings?.({
                    directOverlayEnabled: !settings.directOverlayEnabled,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)] ${
                  settings.directOverlayEnabled
                    ? 'bg-[rgba(var(--siena-accent-rgb),0.25)] border-[rgba(var(--siena-accent-rgb),0.7)]'
                    : 'bg-[var(--siena-switch-off-bg)] border-[var(--siena-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                    settings.directOverlayEnabled
                      ? 'translate-x-5.5 bg-[var(--siena-accent)]'
                      : 'translate-x-1 bg-[var(--siena-switch-off-thumb)]'
                  }`}
                />
              </button>
            </div>

            <div className="text-[12.5px] font-medium text-[var(--siena-text-secondary)] -mt-2">
              Увімкнути швидку панель ярликів
            </div>

            {/* Direct Dock Shortcut Presets + Custom Key Capture */}
            <div>
              <div className="text-[13px] font-medium text-[var(--siena-text)] mb-2">
                Комбінація клавіш
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label="Комбінація клавіш для швидкої панелі ярликів"
                  className="inline-flex flex-wrap items-center p-1 rounded-full bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] gap-1"
                >
                  {DIRECT_OVERLAY_SHORTCUT_PRESETS.map((preset) => {
                    const isSelected =
                      settings.directOverlayShortcut === preset.value;
                    return (
                      <button
                        key={`direct-${preset.value}`}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        data-testid={`direct-overlay-shortcut-preset-${preset.value}`}
                        onClick={() => {
                          setIsRecordingDirectShortcut(false);
                          void onUpdateOverlaySettings?.({
                            directOverlayShortcut: preset.value,
                          });
                        }}
                        className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-mono transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                          isSelected
                            ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                            : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  {isCustomDirectOverlayShortcut && (
                    <span
                      data-testid="direct-overlay-custom-shortcut-pill"
                      className="px-3.5 py-1.5 rounded-full text-[12.5px] font-mono bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] whitespace-nowrap"
                    >
                      {formatOverlayShortcutLabel(
                        settings.directOverlayShortcut
                      )}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="direct-overlay-record-shortcut-btn"
                  onClick={() => {
                    setIsRecordingShortcut(false);
                    setIsRecordingDirectShortcut((prev) => !prev);
                  }}
                  className={`px-3.5 py-2 rounded-xl border text-[12.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                    isRecordingDirectShortcut
                      ? 'bg-[rgba(var(--siena-accent-rgb),0.15)] border-[var(--siena-accent)] text-[var(--siena-accent-text)]'
                      : 'bg-[var(--siena-surface-inset)] hover:bg-[var(--siena-surface-2-hover)] border-[var(--siena-border)] text-[var(--siena-text-secondary)]'
                  }`}
                >
                  {isRecordingDirectShortcut
                    ? 'Натисніть комбінацію...'
                    : 'Записати свою'}
                </button>
              </div>
              {isRecordingDirectShortcut && (
                <p className="mt-1.5 text-[11.5px] text-[var(--siena-accent-text)]">
                  Натисніть модифікатор + клавішу (наприклад, Alt + Q) або Esc
                  для скасування.
                </p>
              )}
              {hasOverlayShortcutCollision && (
                <div
                  data-testid="direct-overlay-shortcut-collision"
                  className="mt-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 px-3 py-2 flex items-center gap-2 text-[12px] text-amber-200 light:text-amber-800"
                >
                  <AlertTriangle
                    className="w-4 h-4 text-amber-400 light:text-amber-600 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Увага: обидва режими оверлею використовують однакову
                    комбінацію (
                    {formatOverlayShortcutLabel(settings.directOverlayShortcut)}
                    ). Задайте різні клавіші для зручного виклику.
                  </span>
                </div>
              )}
            </div>

            {/* Source Type: Category vs Custom Multi-Category List */}
            <div>
              <div className="text-[13px] font-medium text-[var(--siena-text)] mb-2">
                Джерело ярликів
              </div>
              <div
                role="radiogroup"
                aria-label="Джерело ярликів для швидкої панелі"
                className="inline-flex items-center p-1 rounded-full bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] gap-1"
              >
                {(
                  [
                    {
                      value: 'category' as const,
                      label: 'Категорія',
                      Icon: FolderKanban,
                    },
                    {
                      value: 'custom_list' as const,
                      label: 'Власний список',
                      Icon: ListChecks,
                    },
                  ] as const
                ).map(({ value, label, Icon }) => {
                  const isSelected = settings.directOverlaySourceType === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      data-testid={`direct-overlay-source-${value}`}
                      onClick={() =>
                        void onUpdateOverlaySettings?.({
                          directOverlaySourceType: value,
                        })
                      }
                      className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                        isSelected
                          ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                          : 'text-[var(--siena-text-muted)] border border-transparent hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {settings.directOverlaySourceType === 'category' ? (
                <>
                  <div
                    data-testid="direct-overlay-category-picker"
                    className="mt-3 flex flex-wrap items-center gap-1.5"
                  >
                    {overlayCategoryOptions.map((option) => {
                      const active =
                        settings.directOverlayCategoryId === option.id;
                      return (
                        <button
                          key={`direct-cat-${option.id}`}
                          type="button"
                          aria-pressed={active}
                          data-testid={`direct-overlay-cat-${option.id}`}
                          onClick={() =>
                            void onUpdateOverlaySettings?.({
                              directOverlayCategoryId: option.id,
                            })
                          }
                          className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                            active
                              ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.5)]'
                              : 'bg-[var(--siena-surface-inset)] text-[var(--siena-text-muted)] border-[var(--siena-border)] hover:text-[var(--siena-text)] hover:border-[var(--siena-border-hover)]'
                          }`}
                        >
                          {option.name}
                        </button>
                      );
                    })}
                  </div>

                  {/* Per-category direct dock hotkeys */}
                  <div
                    data-testid="direct-overlay-category-hotkeys"
                    className="mt-3 rounded-xl bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border)] p-3"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[12px] font-medium text-[var(--siena-text-secondary)]">
                        Окремі хоткеї категорій (відкривають швидку панель одразу з цією категорією)
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--siena-border-subtle)]">
                      {overlayCategoryOptions.map((option) => {
                        const isGames = option.id === BUILTIN_GAMES_CATEGORY_ID;
                        const isApps = option.id === BUILTIN_APPS_CATEGORY_ID;
                        const customCat =
                          !isGames && !isApps
                            ? categories.find((c) => c.id === option.id)
                            : undefined;
                        const currentShortcut = isGames
                          ? (settings.builtInCategoryShortcuts?.games ?? null)
                          : isApps
                            ? (settings.builtInCategoryShortcuts?.apps ?? null)
                            : (customCat?.shortcut ?? null);
                        const isRecordingThis =
                          recordingDirectCategoryShortcutId === option.id;

                        return (
                          <div
                            key={`direct-hotkey-row-${option.id}`}
                            className="py-2 flex items-center justify-between gap-3"
                          >
                            <span className="text-[12.5px] text-[var(--siena-text)] truncate">
                              {option.name}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                data-testid={`direct-category-shortcut-btn-${option.id}`}
                                onClick={() =>
                                  setRecordingDirectCategoryShortcutId((prev) =>
                                    prev === option.id ? null : option.id
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg border text-[11.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                                  isRecordingThis
                                    ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] border-[var(--siena-accent)] text-[var(--siena-accent-text)] animate-pulse'
                                    : 'bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] border-[var(--siena-border)] text-[var(--siena-text-secondary)]'
                                }`}
                              >
                                <Keyboard
                                  className="w-3 h-3 text-[var(--siena-accent)]"
                                  aria-hidden="true"
                                />
                                <span>
                                  {isRecordingThis
                                    ? 'Натисніть...'
                                    : currentShortcut
                                      ? formatOverlayShortcutLabel(currentShortcut)
                                      : 'Призначити'}
                                </span>
                              </button>
                              {currentShortcut && (
                                <button
                                  type="button"
                                  data-testid={`direct-category-shortcut-clear-${option.id}`}
                                  aria-label={`Прибрати хоткей для «${option.name}»`}
                                  onClick={() => {
                                    if (isGames) {
                                      void onUpdateBuiltInCategoryShortcut?.('games', null);
                                    } else if (isApps) {
                                      void onUpdateBuiltInCategoryShortcut?.('apps', null);
                                    } else if (customCat) {
                                      void onUpdateCustomCategoryShortcut?.(customCat, null);
                                    }
                                  }}
                                  className="p-1.5 rounded-lg bg-[var(--siena-surface)] hover:bg-rose-500/15 border border-[var(--siena-border)] hover:border-rose-500/35 text-[var(--siena-text-subtle)] hover:text-rose-300 transition-colors"
                                >
                                  <X className="w-3 h-3" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <div
                  data-testid="direct-overlay-custom-list-picker"
                  className="mt-3 rounded-xl bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border)] p-3 flex flex-col gap-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[160px]">
                      <Search
                        className="w-3.5 h-3.5 text-[var(--siena-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={customListSearch}
                        onChange={(e) => setCustomListSearch(e.target.value)}
                        data-testid="direct-overlay-picker-search"
                        placeholder="Фільтр ігор і програм..."
                        className="w-full rounded-lg bg-[var(--siena-surface)] border border-[var(--siena-border)] pl-8 pr-3 py-1.5 text-[12.5px] text-[var(--siena-text)] placeholder:text-[var(--siena-text-placeholder)] focus:outline-none focus:border-[rgba(var(--siena-accent-rgb),0.65)]"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={visibleCustomItemIds.length === 0}
                        aria-pressed={areAllVisibleCustomItemsSelected}
                        data-testid="direct-overlay-select-all-btn"
                        onClick={handleToggleAllCustomDockItems}
                        title={
                          areAllVisibleCustomItemsSelected
                            ? 'Зробити всі неактивними'
                            : 'Додати всі елементи в список'
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[12px] font-medium border inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                          areAllVisibleCustomItemsSelected
                            ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.55)] hover:bg-[rgba(var(--siena-accent-rgb),0.24)]'
                            : 'bg-[var(--siena-surface)] text-[var(--siena-text-secondary)] border-[var(--siena-border)] hover:border-[rgba(var(--siena-accent-rgb),0.5)] hover:text-[var(--siena-accent-text)]'
                        }`}
                      >
                        {areAllVisibleCustomItemsSelected && (
                          <Check className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>Всі</span>
                      </button>

                      {settings.directOverlayCustomItemIds.length > 0 &&
                        !areAllVisibleCustomItemsSelected && (
                          <button
                            type="button"
                            data-testid="direct-overlay-clear-all-btn"
                            onClick={handleClearCustomDockItems}
                            title="Зробити всі неактивними"
                            className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium border bg-[var(--siena-surface)] text-[var(--siena-text-subtle)] border-[var(--siena-border)] hover:text-[var(--siena-text)] hover:border-[var(--siena-border-hover)] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                          >
                            Зняти всі
                          </button>
                        )}

                      <span
                        data-testid="direct-overlay-custom-count"
                        className="pl-1 text-[11.5px] text-[var(--siena-text-muted)] tabular-nums whitespace-nowrap"
                      >
                        Обрано: {settings.directOverlayCustomItemIds.length}
                      </span>
                    </div>
                  </div>

                  {items.length === 0 ? (
                    <div className="py-3 text-center text-[12px] text-[var(--siena-text-muted)]">
                      Спочатку додайте ігри або програми до бібліотеки Project
                      Siena.
                    </div>
                  ) : filteredCustomPickerItems.length === 0 ? (
                    <div className="py-3 text-center text-[12px] text-[var(--siena-text-muted)]">
                      Нічого не знайдено за фільтром.
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto divide-y divide-[var(--siena-border-subtle)] pr-1">
                      {filteredCustomPickerItems.map((item) => {
                        const selectedIndex =
                          settings.directOverlayCustomItemIds.indexOf(item.id);
                        const isSelected = selectedIndex !== -1;
                        const categoryLabel = item.categoryId
                          ? (categoryNameById.get(item.categoryId) ??
                            (item.itemType === 'app' ? 'Програми' : 'Ігри'))
                          : item.itemType === 'app'
                            ? 'Програми'
                            : 'Ігри';

                        return (
                          <div
                            key={item.id}
                            data-testid={`direct-overlay-custom-item-${item.id}`}
                            className="py-2 first:pt-1 last:pb-1 flex items-center justify-between gap-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleCustomDockItem(item.id)}
                              aria-pressed={isSelected}
                              className="flex-1 min-w-0 flex items-center gap-2.5 text-left group focus-visible:outline-none"
                            >
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                                  isSelected
                                    ? 'bg-[var(--siena-accent)] border-[var(--siena-accent)] text-[var(--siena-accent-contrast)]'
                                    : 'bg-[var(--siena-surface)] border-[var(--siena-border-strong)] group-hover:border-[rgba(var(--siena-accent-rgb),0.5)]'
                                }`}
                              >
                                {isSelected && (
                                  <Check
                                    className="w-3 h-3 stroke-[2.5]"
                                    aria-hidden="true"
                                  />
                                )}
                              </span>

                              <div className="w-7 h-7 rounded-md bg-[var(--siena-surface)] border border-[var(--siena-border)] overflow-hidden flex items-center justify-center shrink-0">
                                {item.coverDataUrl ? (
                                  <img
                                    src={item.coverDataUrl}
                                    alt={item.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : item.itemType === 'app' ? (
                                  <AppWindow
                                    className="w-3.5 h-3.5 text-[rgba(var(--siena-accent-rgb),0.8)]"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Gamepad2
                                    className="w-3.5 h-3.5 text-[rgba(var(--siena-accent-rgb),0.8)]"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>

                              <div className="min-w-0">
                                <div className="text-[12.5px] font-medium text-[var(--siena-text)] truncate">
                                  {item.name}
                                </div>
                                <div className="text-[11px] text-[var(--siena-text-muted)] truncate">
                                  {categoryLabel}
                                  {isSelected ? ` · #${selectedIndex + 1}` : ''}
                                </div>
                              </div>
                            </button>

                            {isSelected && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={selectedIndex === 0}
                                  aria-label={`Підняти ${item.name} вище`}
                                  onClick={() =>
                                    handleMoveCustomDockItem(item.id, -1)
                                  }
                                  className="p-1 rounded-md bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] disabled:opacity-35 border border-[var(--siena-border)] text-[var(--siena-text-subtle)] hover:text-[var(--siena-text)] transition-colors"
                                >
                                  <ArrowUp
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    selectedIndex ===
                                    settings.directOverlayCustomItemIds.length -
                                      1
                                  }
                                  aria-label={`Опустити ${item.name} нижче`}
                                  onClick={() =>
                                    handleMoveCustomDockItem(item.id, 1)
                                  }
                                  className="p-1 rounded-md bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] disabled:opacity-35 border border-[var(--siena-border)] text-[var(--siena-text-subtle)] hover:text-[var(--siena-text)] transition-colors"
                                >
                                  <ArrowDown
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 5 Screen Placement Options */}
            <div>
              <div className="text-[13px] font-medium text-[var(--siena-text)] mb-2">
                Розміщення ярликів на екрані
              </div>
              <div
                role="radiogroup"
                aria-label="Розміщення ярликів на екрані"
                data-testid="direct-overlay-placement-group"
                className="flex flex-wrap items-center gap-1.5"
              >
                {DIRECT_OVERLAY_PLACEMENT_OPTIONS.map(
                  ({ value, label, Icon }) => {
                    const isSelected = settings.directOverlayPlacement === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        data-testid={`direct-overlay-placement-${value}`}
                        onClick={() =>
                          void onUpdateOverlaySettings?.({
                            directOverlayPlacement: value,
                          })
                        }
                        className={`px-3 py-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 border whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                          isSelected
                            ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.5)] shadow-[0_0_12px_rgba(var(--siena-accent-rgb),0.12)]'
                            : 'bg-[var(--siena-surface-inset)] text-[var(--siena-text-muted)] border-[var(--siena-border)] hover:text-[var(--siena-text)] hover:border-[var(--siena-border-hover)]'
                        }`}
                      >
                        <Icon
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden={true}
                        />
                        <span>{label}</span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Grid Columns / Rows & Tile Size Controls */}
            <div
              data-testid="direct-overlay-layout-controls"
              className="rounded-xl bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border-subtle)] p-3.5 flex flex-col gap-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Columns (Стовпці / ряди по горизонталі) */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span className="text-[12.5px] font-medium text-[var(--siena-text-secondary)] truncate">
                        Стовпців (по горизонталі)
                      </span>
                      <span
                        data-testid="direct-overlay-max-cols-hint"
                        className="text-[11px] text-[var(--siena-text-muted)] tabular-nums shrink-0"
                      >
                        макс. {directDockLayoutPreview.maxFittingColumns}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="direct-overlay-cols-auto"
                      aria-pressed={settings.directOverlayColumns === 0}
                      onClick={() =>
                        void onUpdateOverlaySettings?.({
                          directOverlayColumns: 0,
                        })
                      }
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors shrink-0 ${
                        settings.directOverlayColumns === 0
                          ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.5)]'
                          : 'bg-[var(--siena-surface)] text-[var(--siena-text-muted)] border-[var(--siena-border)] hover:text-[var(--siena-text)]'
                      }`}
                    >
                      Авто
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="direct-overlay-cols-dec"
                      aria-label="Зменшити кількість стовпців"
                      disabled={settings.directOverlayColumns <= 0}
                      onClick={() =>
                        void onUpdateOverlaySettings?.({
                          directOverlayColumns: Math.max(
                            0,
                            settings.directOverlayColumns - 1
                          ),
                        })
                      }
                      className="w-8 h-8 rounded-lg bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] disabled:opacity-35 border border-[var(--siena-border)] text-[var(--siena-text-secondary)] flex items-center justify-center transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <div
                      data-testid="direct-overlay-cols-value"
                      className="flex-1 h-8 rounded-lg bg-[var(--siena-surface)] border border-[var(--siena-border)] flex items-center justify-center text-[12.5px] font-medium text-[var(--siena-text)] tabular-nums"
                    >
                      {settings.directOverlayColumns === 0
                        ? 'Авто'
                        : directDockLayoutPreview.exceedsReason === 'columns'
                          ? `${settings.directOverlayColumns} (факт: ${directDockLayoutPreview.effectiveColumns})`
                          : settings.directOverlayColumns}
                    </div>
                    <button
                      type="button"
                      data-testid="direct-overlay-cols-inc"
                      aria-label="Збільшити кількість стовпців"
                      disabled={
                        settings.directOverlayColumns >= DIRECT_OVERLAY_GRID_MAX
                      }
                      onClick={() =>
                        void onUpdateOverlaySettings?.({
                          directOverlayColumns: Math.min(
                            DIRECT_OVERLAY_GRID_MAX,
                            settings.directOverlayColumns + 1
                          ),
                        })
                      }
                      className="w-8 h-8 rounded-lg bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] disabled:opacity-35 border border-[var(--siena-border)] text-[var(--siena-text-secondary)] flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Rows (Рядки / стрічки по вертикалі) */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-medium text-[var(--siena-text-secondary)]">
                      Стрічок (рядків по вертикалі)
                    </span>
                    <button
                      type="button"
                      data-testid="direct-overlay-rows-auto"
                      aria-pressed={settings.directOverlayRows === 0}
                      onClick={() =>
                        void onUpdateOverlaySettings?.({
                          directOverlayRows: 0,
                        })
                      }
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                        settings.directOverlayRows === 0
                          ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.5)]'
                          : 'bg-[var(--siena-surface)] text-[var(--siena-text-muted)] border-[var(--siena-border)] hover:text-[var(--siena-text)]'
                      }`}
                    >
                      Авто
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="direct-overlay-rows-dec"
                      aria-label="Зменшити кількість стрічок"
                      disabled={settings.directOverlayRows <= 0}
                      onClick={() =>
                        void onUpdateOverlaySettings?.({
                          directOverlayRows: Math.max(
                            0,
                            settings.directOverlayRows - 1
                          ),
                        })
                      }
                      className="w-8 h-8 rounded-lg bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] disabled:opacity-35 border border-[var(--siena-border)] text-[var(--siena-text-secondary)] flex items-center justify-center transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <div
                      data-testid="direct-overlay-rows-value"
                      className="flex-1 h-8 rounded-lg bg-[var(--siena-surface)] border border-[var(--siena-border)] flex items-center justify-center text-[12.5px] font-medium text-[var(--siena-text)] tabular-nums"
                    >
                      {settings.directOverlayRows === 0
                        ? 'Авто'
                        : settings.directOverlayRows}
                    </div>
                    <button
                      type="button"
                      data-testid="direct-overlay-rows-inc"
                      aria-label="Збільшити кількість стрічок"
                      disabled={
                        settings.directOverlayRows >= DIRECT_OVERLAY_GRID_MAX
                      }
                      onClick={() =>
                        void onUpdateOverlaySettings?.({
                          directOverlayRows: Math.min(
                            DIRECT_OVERLAY_GRID_MAX,
                            settings.directOverlayRows + 1
                          ),
                        })
                      }
                      className="w-8 h-8 rounded-lg bg-[var(--siena-surface)] hover:bg-[var(--siena-surface-2-hover)] disabled:opacity-35 border border-[var(--siena-border)] text-[var(--siena-text-secondary)] flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Tile Size */}
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-[var(--siena-text-secondary)]">
                    Розмір ярликів
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { label: 'S', size: 72 },
                        { label: 'M', size: 96 },
                        { label: 'L', size: 120 },
                        { label: 'XL', size: 140 },
                      ] as const
                    ).map(({ label, size }) => {
                      const active = settings.directOverlayTileSize === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          data-testid={`direct-overlay-size-preset-${size}`}
                          aria-pressed={active}
                          onClick={() =>
                            void onUpdateOverlaySettings?.({
                              directOverlayTileSize: size,
                            })
                          }
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                            active
                              ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.5)]'
                              : 'bg-[var(--siena-surface)] text-[var(--siena-text-muted)] border-[var(--siena-border)] hover:text-[var(--siena-text)]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                    <span
                      data-testid="direct-overlay-tile-size-value"
                      className="ml-1 text-[12px] font-mono text-[var(--siena-accent-text)] tabular-nums min-w-[42px] text-right"
                    >
                      {settings.directOverlayTileSize}px
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={DIRECT_OVERLAY_TILE_SIZE_MIN}
                  max={DIRECT_OVERLAY_TILE_SIZE_MAX}
                  step={4}
                  value={settings.directOverlayTileSize}
                  aria-label="Розмір ярликів у пікселях"
                  data-testid="direct-overlay-tile-size-slider"
                  onChange={(e) =>
                    void onUpdateOverlaySettings?.({
                      directOverlayTileSize: Number(e.target.value),
                    })
                  }
                  className="w-full h-1.5 rounded-full bg-[var(--siena-surface-3)] accent-[var(--siena-accent)] cursor-pointer"
                />
              </div>

              {/* Direct Dock Tile Gap Slider */}
              <div className="pt-3 border-t border-[var(--siena-border-subtle)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-[var(--siena-text-secondary)]">
                    Відступ між ярликами
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { label: 'S', value: 12 },
                        { label: 'M', value: 18 },
                        { label: 'L', value: 26 },
                        { label: 'XL', value: 36 },
                      ] as const
                    ).map((preset) => {
                      const active = settings.directOverlayGap === preset.value;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            void onUpdateOverlaySettings?.({
                              directOverlayGap: preset.value,
                            })
                          }
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                            active
                              ? 'bg-[rgba(var(--siena-accent-rgb),0.2)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.45)]'
                              : 'bg-[var(--siena-bg)] text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] border border-[var(--siena-border)]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                    <span className="ml-1 text-[11.5px] font-mono tabular-nums text-[var(--siena-accent-text)] min-w-[36px] text-right">
                      {settings.directOverlayGap}px
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={8}
                  max={44}
                  step={2}
                  value={settings.directOverlayGap}
                  aria-label="Відступ між ярликами у пікселях"
                  data-testid="direct-overlay-gap-slider"
                  onChange={(e) =>
                    void onUpdateOverlaySettings?.({
                      directOverlayGap: Number(e.target.value),
                    })
                  }
                  className="w-full h-1.5 rounded-full bg-[var(--siena-surface-3)] accent-[var(--siena-accent)] cursor-pointer"
                />
              </div>

              {/* Show / Hide Tile Labels Toggle */}
              <div className="pt-3 border-t border-[var(--siena-border-subtle)] flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-[var(--siena-text-secondary)]">
                    Показувати назви під ярликами
                  </div>
                  <div className="text-[11.5px] text-[var(--siena-text-muted)]">
                    Вимкніть, щоб залишити лише картинки-ярлики
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.directOverlayShowLabels}
                  aria-label="Показувати назви під ярликами"
                  data-testid="direct-overlay-show-labels-toggle"
                  onClick={() =>
                    void onUpdateOverlaySettings?.({
                      directOverlayShowLabels:
                        !settings.directOverlayShowLabels,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)] ${
                    settings.directOverlayShowLabels
                      ? 'bg-[rgba(var(--siena-accent-rgb),0.25)] border-[rgba(var(--siena-accent-rgb),0.7)]'
                      : 'bg-[var(--siena-switch-off-bg)] border-[var(--siena-border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                      settings.directOverlayShowLabels
                        ? 'translate-x-5.5 bg-[var(--siena-accent)]'
                        : 'translate-x-1 bg-[var(--siena-switch-off-thumb)]'
                    }`}
                  />
                </button>
              </div>

              {directDockLayoutPreview.exceedsWidth && (
                <div
                  role="alert"
                  data-testid="direct-overlay-width-warning"
                  className="rounded-lg bg-[rgba(var(--siena-accent-rgb),0.1)] border border-[rgba(var(--siena-accent-rgb),0.4)] px-3 py-2 text-[12px] text-[var(--siena-accent-text)] flex items-start gap-2"
                >
                  <AlertTriangle
                    className="w-4 h-4 shrink-0 mt-0.5 text-[var(--siena-accent)]"
                    aria-hidden="true"
                  />
                  <span>
                    {directDockLayoutPreview.exceedsReason === 'columns'
                      ? `Для розміру ярлика ${settings.directOverlayTileSize}px у фіксовану ширину екрана вміщується максимум ${directDockLayoutPreview.maxFittingColumns} стовпців (задано ${settings.directOverlayColumns}). По факту буде показано ${directDockLayoutPreview.effectiveColumns} — зменште кількість стовпців або розмір ярлика.`
                      : `Для ${resolvedDirectDockCount} ярликів у ${settings.directOverlayRows} стрічок потрібно ${directDockLayoutPreview.neededColumnsForRows} стовпців, але при розмірі ${settings.directOverlayTileSize}px у фіксовану ширину вміщується максимум ${directDockLayoutPreview.maxFittingColumns}. Ширина буде зафіксована на ${directDockLayoutPreview.effectiveColumns} стовпцях з вертикальною прокруткою — зменште розмір ярлика або збільште кількість стрічок.`}
                  </span>
                </div>
              )}
            </div>

            {/* Optional Global Catalog Search */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[var(--siena-text)]">
                    Пошук на оверлеї
                  </div>
                  <div className="text-[12px] text-[var(--siena-text-muted)]">
                    Показувати пошук по каталогу
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.directOverlayShowSearch}
                  aria-label="Показувати пошук по каталогу"
                  data-testid="direct-overlay-show-search-toggle"
                  onClick={() =>
                    void onUpdateOverlaySettings?.({
                      directOverlayShowSearch:
                        !settings.directOverlayShowSearch,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)] ${
                    settings.directOverlayShowSearch
                      ? 'bg-[rgba(var(--siena-accent-rgb),0.25)] border-[rgba(var(--siena-accent-rgb),0.7)]'
                      : 'bg-[var(--siena-switch-off-bg)] border-[var(--siena-border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                      settings.directOverlayShowSearch
                        ? 'translate-x-5.5 bg-[var(--siena-accent)]'
                        : 'translate-x-1 bg-[var(--siena-switch-off-thumb)]'
                    }`}
                  />
                </button>
              </div>

              {settings.directOverlayShowSearch && (
                <div
                  role="radiogroup"
                  aria-label="Позиція пошуку на оверлеї"
                  data-testid="direct-overlay-search-pos-group"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {DIRECT_OVERLAY_SEARCH_POSITIONS.map(({ value, label }) => {
                    const isSelected =
                      settings.directOverlaySearchPosition === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        data-testid={`direct-overlay-search-pos-${value}`}
                        onClick={() =>
                          void onUpdateOverlaySettings?.({
                            directOverlaySearchPosition: value,
                          })
                        }
                        className={`px-3 py-1.5 rounded-full text-[12px] font-medium border whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                          isSelected
                            ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)] border-[rgba(var(--siena-accent-rgb),0.5)]'
                            : 'bg-[var(--siena-surface-inset)] text-[var(--siena-text-muted)] border-[var(--siena-border)] hover:text-[var(--siena-text)] hover:border-[var(--siena-border-hover)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--siena-border-subtle)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[12.5px] font-medium text-[var(--siena-text-secondary)]">
                    Фон під швидким оверлеєм
                  </div>
                  <p className="text-[11px] text-[var(--siena-text-muted)]">
                    Затемнює або розмиває робочий стіл під плитками, щоб іконки краще читались.
                  </p>
                </div>
                <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--siena-bg)] border border-[var(--siena-border)]">
                  {(
                    [
                      { id: 'transparent', label: 'Прозорий' },
                      { id: 'dim', label: 'Затемнення' },
                      { id: 'blur', label: 'Розмиття' },
                    ] as const
                  ).map((opt) => {
                    const active = settings.overlayBackdropMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          void onUpdateOverlaySettings?.({
                            overlayBackdropMode: opt.id,
                          })
                        }
                        className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors ${
                          active
                            ? 'bg-[rgba(var(--siena-accent-rgb),0.2)] text-[var(--siena-accent-text)] border border-[rgba(var(--siena-accent-rgb),0.45)]'
                            : 'text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] border border-transparent'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pre-warmed Overlay Toggle */}
              <div className="pt-3 mt-3 border-t border-[var(--siena-border-subtle)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-[var(--siena-text)]">
                    Миттєвий відгук оверлею (тримати в пам’яті)
                  </div>
                  <p className="text-[11px] text-[var(--siena-text-muted)]">
                    Тримає приховане вікно оверлею прогрітим (~100 МБ ОЗП, 0% CPU у простої) для миттєвого показу. Вимкніть для економії оперативної пам’яті.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.overlayPrewarmEnabled !== false}
                  data-testid="overlay-prewarm-toggle"
                  onClick={() =>
                    void onUpdateOverlaySettings?.({
                      overlayPrewarmEnabled: settings.overlayPrewarmEnabled === false,
                    })
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)] ${
                    settings.overlayPrewarmEnabled !== false
                      ? 'bg-[var(--siena-accent)]'
                      : 'bg-[var(--siena-surface-2)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                      settings.overlayPrewarmEnabled !== false
                        ? 'translate-x-4'
                        : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {onOpenDirectOverlayPreview && (
              <div className="pt-1 flex items-center justify-end">
                <button
                  type="button"
                  data-testid="test-direct-overlay-btn"
                  onClick={onOpenDirectOverlayPreview}
                  className="px-4 py-2 rounded-xl bg-[var(--siena-surface-inset)] hover:bg-[rgba(var(--siena-accent-rgb),0.1)] border border-[rgba(var(--siena-accent-rgb),0.55)] text-[12.5px] font-medium text-[var(--siena-accent-text)] inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)]"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Протестувати панель зараз</span>
                </button>
              </div>
            )}
          </div>
        </div>
              </>
            )}

            {renderCollapsibleBlock(
              'system',
              'Оновлення, клавіші та система',
              'GitHub Releases, шпаргалка гарячих клавіш і режим тестування',
              <RefreshCw className="w-4 h-4" aria-hidden="true" />,
              `${updaterState.currentVersion}v`,
              <>
        {/* Keyboard Shortcuts Reference */}
        <div className="rounded-xl bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] p-4">
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)]">
              <Keyboard className="w-4 h-4 text-[var(--siena-accent)]" aria-hidden="true" />
              <span>Гарячі клавіші</span>
            </div>
            <span className="text-[11.5px] text-[var(--siena-text-muted)]">
              Працюють на EN / UA розкладках
            </span>
          </div>

          <div className="divide-y divide-[var(--siena-border-subtle)] text-[13px]">
            {KEYBOARD_SHORTCUT_ROWS.map((row) => (
              <div
                key={row.keys}
                className="py-2.5 first:pt-1 last:pb-0.5 flex items-center justify-between gap-4"
              >
                <span className="text-[var(--siena-text-subtle)]">{row.label}</span>
                <kbd className="px-2.5 py-1 rounded-lg bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] font-mono text-[11.5px] text-[var(--siena-text-secondary)] whitespace-nowrap shrink-0">
                  {row.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        {/* Auto-Updater Section */}
        <div
          data-testid="updater-card"
          className="rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border)] p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)]">
              <Sparkles className="w-4 h-4 text-[var(--siena-accent)]" aria-hidden="true" />
              <span>Оновлення програми</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] text-[11.5px] font-mono text-[var(--siena-text-secondary)] tabular-nums">
              {updaterState.currentVersion}v
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-[var(--siena-text-secondary)]">
                {getUpdaterStatusText()}
              </p>
              {updaterState.status === 'error' && updaterState.error && (
                <p className="mt-1 text-[12px] text-rose-400 light:text-rose-600">
                  {updaterState.error}
                </p>
              )}
            </div>

            {(updaterState.status === 'idle' ||
              updaterState.status === 'not-available' ||
              updaterState.status === 'error') && (
              <button
                type="button"
                onClick={() => void onCheckForUpdates()}
                className="px-4 py-2 rounded-xl bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12.5px] font-medium text-[var(--siena-text)] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[var(--siena-accent)]" aria-hidden="true" />
                <span>Перевірити оновлення</span>
              </button>
            )}

            {updaterState.status === 'checking' && (
              <button
                type="button"
                disabled
                className="px-4 py-2 rounded-xl bg-[var(--siena-surface-2)] border border-[var(--siena-border)] text-[12.5px] font-medium text-[var(--siena-text-muted)] inline-flex items-center gap-2 opacity-80 cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--siena-accent)]" aria-hidden="true" />
                <span>Перевірка оновлень...</span>
              </button>
            )}

            {updaterState.status === 'available' && (
              <button
                type="button"
                onClick={() => void onDownloadUpdate()}
                className="px-4 py-2 rounded-xl bg-gradient-to-b from-[var(--siena-accent)] to-[var(--siena-accent-dark)] hover:from-[var(--siena-accent-light)] hover:to-[var(--siena-accent)] text-[var(--siena-accent-contrast)] text-[12.5px] font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent-light)]"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {updaterState.availableVersion
                    ? `Завантажити v${updaterState.availableVersion}`
                    : 'Завантажити оновлення'}
                </span>
              </button>
            )}

            {updaterState.status === 'downloaded' && (
              <button
                type="button"
                onClick={() => void onInstallUpdate()}
                className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 light:text-emerald-800 light:border-emerald-600/45 text-[12.5px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 light:text-emerald-700" aria-hidden="true" />
                <span>Встановити та перезапустити</span>
              </button>
            )}
          </div>

          {updaterState.status === 'downloading' && (
            <div className="flex flex-col gap-1.5">
              <div
                role="progressbar"
                aria-valuenow={downloadPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Прогрес завантаження оновлення"
                className="h-2 w-full rounded-full bg-[var(--siena-surface-inset)] border border-[var(--siena-border-subtle)] overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[var(--siena-accent-dark)] to-[var(--siena-accent-light)] transition-all duration-300"
                  style={{ width: `${downloadPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11.5px] text-[var(--siena-text-muted)] font-mono tabular-nums">
                <span>GitHub Releases</span>
                <span className="text-[var(--siena-accent-text)]">{downloadPercent}%</span>
              </div>
            </div>
          )}

          {updaterState.status === 'unsupported' && (
            <div className="rounded-xl bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border-subtle)] px-3.5 py-2.5 flex items-start gap-2.5 text-[12.5px] text-[var(--siena-text-muted)]">
              <Info
                className="w-4 h-4 text-[var(--siena-accent)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Автооновлення через GitHub Releases доступне у встановленій
                Windows-версії (.exe)
              </span>
            </div>
          )}
        </div>

        {/* Testing Mode Card */}
        <div
          data-testid="testing-mode-card"
          className="rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border)] p-5 flex flex-col gap-4"
        >
          <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--siena-text)]">
            <FlaskConical
              className="w-4 h-4 text-[var(--siena-accent)]"
              aria-hidden="true"
            />
            <span>Режим тестування</span>
          </div>

          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-[var(--siena-text-secondary)]">
                Увімкнути тестові функції
              </div>
              <p className="mt-1 text-[12px] text-[var(--siena-text-muted)] leading-relaxed">
                Показує Web-симулятор папки гри та дозволяє завантажити
                демонстраційні проєкти для перевірки
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.devModeEnabled}
              aria-label="Увімкнути тестові функції"
              data-testid="dev-mode-toggle"
              onClick={() => void onToggleDevMode(!settings.devModeEnabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent)] ${
                settings.devModeEnabled
                  ? 'bg-[rgba(var(--siena-accent-rgb),0.25)] border-[rgba(var(--siena-accent-rgb),0.7)]'
                  : 'bg-[var(--siena-switch-off-bg)] border-[var(--siena-border-strong)]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                  settings.devModeEnabled
                    ? 'translate-x-5.5 bg-[var(--siena-accent)]'
                    : 'translate-x-1 bg-[var(--siena-switch-off-thumb)]'
                }`}
              />
            </button>
          </div>

          {settings.devModeEnabled && (
            <div className="pt-3 border-t border-[var(--siena-border-subtle)] flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isDemoActionBusy}
                data-testid="seed-demo-projects-btn"
                onClick={() => void onSeedDemoProjects()}
                className="px-3.5 py-2 rounded-xl bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] disabled:opacity-60 border border-[var(--siena-border)] text-[12.5px] font-medium text-[var(--siena-text)] inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
              >
                {isDemoActionBusy ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin text-[var(--siena-accent)]"
                    aria-hidden="true"
                  />
                ) : (
                  <Database
                    className="w-3.5 h-3.5 text-[var(--siena-accent)]"
                    aria-hidden="true"
                  />
                )}
                <span>Додати тестові проєкти</span>
              </button>

              <button
                type="button"
                disabled={isDemoActionBusy}
                data-testid="clear-demo-projects-btn"
                onClick={() => void onClearDemoProjects()}
                className="px-3.5 py-2 rounded-xl bg-rose-500/[0.09] hover:bg-rose-500/[0.16] disabled:opacity-60 border border-rose-500/25 text-[12.5px] font-medium text-rose-200 light:text-rose-700 inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-300 light:text-rose-600" aria-hidden="true" />
                <span>Очистити тестові проєкти</span>
              </button>
            </div>
          )}
        </div>

        {/* About App Footer */}
        <footer className="px-1 pt-1 flex items-center justify-between text-[12px] text-[var(--siena-text-muted)]">
          <span>Про додаток</span>
          <span className="font-medium text-[var(--siena-text-secondary)] tabular-nums">
            Project Siena • {updaterState.currentVersion}v
          </span>
        </footer>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
