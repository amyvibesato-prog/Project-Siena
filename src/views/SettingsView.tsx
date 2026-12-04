import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  Check,
  CheckCircle2,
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
  Trash2,
} from 'lucide-react';
import { dialogAdapter } from '../storage/DialogAdapter';
import type {
  AppSettings,
  BackupLimitOption,
  CustomCategory,
  DirectOverlayPlacement,
  DirectOverlaySearchPosition,
  GameProject,
  StartupViewOption,
  ToastItem,
} from '../types/bridge';
import type { UpdaterState } from '../types/updater';
import { formatCategoryCountLabel } from '../utils/hub';
import {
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
  validateSettingsPath,
} from '../utils/settings';

export type OverlaySettingsPatch = Partial<
  Pick<
    AppSettings,
    | 'overlayEnabled'
    | 'overlayShortcut'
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
    | 'directOverlayShowLabels'
  >
>;

interface SettingsViewProps {
  settings: AppSettings;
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
  onUpdateCustomCategoryCover?: (
    category: CustomCategory,
    coverDataUrl: string | null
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

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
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
  onUpdateCustomCategoryCover,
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
  const [isRecordingShortcut, setIsRecordingShortcut] = useState(false);
  const [isRecordingDirectShortcut, setIsRecordingDirectShortcut] =
    useState(false);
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

  useEffect(() => {
    setStorageRootDir(settings.defaultStorageRootDir);
    setMaxBackups(settings.maxBackupsPerGame);
    setStartupView(settings.startupView);
    setStartupCategoryId(
      settings.startupView === 'categories'
        ? (settings.startupCategoryId ?? null)
        : null
    );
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
    if (!isRecordingShortcut && !isRecordingDirectShortcut) return;

    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        setIsRecordingShortcut(false);
        setIsRecordingDirectShortcut(false);
        return;
      }

      const built = buildOverlayShortcutFromEvent(e);
      if (!built) {
        return;
      }

      if (isRecordingDirectShortcut) {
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
  }, [isRecordingShortcut, isRecordingDirectShortcut, onUpdateOverlaySettings]);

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

  return (
    <section
      aria-label="Налаштування"
      className="flex-1 min-h-0 overflow-y-auto bg-[#0B0D12] px-8 pt-7 pb-24"
    >
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        <header>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-100">
            Налаштування
          </h1>
          <p className="mt-1.5 text-[13.5px] text-[#8B94A6]">
            Базові параметри сховища профілів, резервного копіювання та оновлень.
          </p>
        </header>

        {/* Main Settings Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-[#131720] border border-white/[0.08] p-6 flex flex-col gap-6"
        >
          {/* Default Storage Root */}
          <div>
            <label
              htmlFor={storageInputId}
              className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100 mb-1.5"
            >
              <FolderCog className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
              <span>Базова папка-сховище за замовчуванням</span>
            </label>
            <p className="text-[12.5px] text-[#8B94A6] mb-3">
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
                className={`flex-1 min-w-0 rounded-xl bg-[#0B0D12] border px-3.5 py-2.5 text-[13px] font-mono text-slate-100 placeholder:text-[#5B6475] focus:outline-none transition-colors ${
                  pathError
                    ? 'border-rose-500/70 focus:border-rose-400'
                    : 'border-white/[0.09] focus:border-[#E5A93C]/70'
                }`}
              />
              <button
                type="button"
                data-testid="settings-browse-storage-btn"
                onClick={() => void handleBrowseDefaultStorage()}
                className="px-3.5 py-2.5 rounded-xl bg-[#181D27] hover:bg-[#1F2633] border border-white/[0.09] text-[12.5px] font-medium text-slate-200 inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
              >
                <FolderOpen
                  className="w-4 h-4 text-[#E5A93C] shrink-0"
                  aria-hidden="true"
                />
                <span>Огляд</span>
              </button>
            </div>
            {pathError && (
              <p className="mt-1.5 text-[12px] text-rose-400">{pathError}</p>
            )}
          </div>

          <div className="h-px bg-white/[0.06]" aria-hidden="true" />

          {/* Backup Count Segmented Selector */}
          <div>
            <div
              id={backupGroupId}
              className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100 mb-1.5"
            >
              <Shield className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
              <span>Кількість страхувальних бекапів на гру</span>
            </div>
            <p className="text-[12.5px] text-[#8B94A6] mb-3">
              Максимальна кількість останніх автоматичних копій у папці гри.
            </p>

            <div
              role="radiogroup"
              aria-labelledby={backupGroupId}
              className="inline-flex items-center p-1 rounded-full bg-[#0B0D12] border border-white/[0.08] gap-1"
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
                    className={`min-w-[58px] px-4 py-1.5 rounded-full text-[13px] font-semibold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                      isSelected
                        ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border border-[#E5A93C]/50 shadow-[0_0_12px_rgba(229,169,60,0.12)]'
                        : 'text-[#8B94A6] border border-transparent hover:text-slate-100 hover:bg-white/[0.05]'
                    }`}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-white/[0.06]" aria-hidden="true" />

          {/* Startup View Selector */}
          <div>
            <div
              id={startupViewGroupId}
              className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100 mb-1.5"
            >
              <LayoutGrid
                className="w-4 h-4 text-[#E5A93C]"
                aria-hidden="true"
              />
              <span>Стартовий екран при запуску</span>
            </div>
            <p className="text-[12.5px] text-[#8B94A6] mb-3">
              Оберіть, яке вікно відкриватиметься автоматично під час запуску
              додатку.
            </p>

            <div
              role="radiogroup"
              aria-labelledby={startupViewGroupId}
              data-testid="startup-view-group"
              className="inline-flex flex-wrap items-center p-1 rounded-full bg-[#0B0D12] border border-white/[0.08] gap-1"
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
                    className={`px-4 py-1.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                      isSelected
                        ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border border-[#E5A93C]/50 shadow-[0_0_12px_rgba(229,169,60,0.12)]'
                        : 'text-[#8B94A6] border border-transparent hover:text-slate-100 hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {categories.length > 0 && (
              <div className="mt-3 pt-3 border-t border-white/[0.06]">
                <div className="text-[12px] text-[#8B94A6] mb-2">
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
                        className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 border transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                          isSelected
                            ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border-[#E5A93C]/50 shadow-[0_0_12px_rgba(229,169,60,0.12)]'
                            : 'bg-[#0B0D12] text-[#9AA3B5] border-white/[0.08] hover:text-slate-100 hover:border-white/[0.16]'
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

          <div className="pt-1 flex items-center justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#EAB34B] to-[#D4932A] hover:from-[#F0BC58] hover:to-[#DC9B32] disabled:opacity-60 text-[#141008] text-[13px] font-semibold inline-flex items-center gap-2 shadow-[0_6px_20px_rgba(229,169,60,0.18)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C264]"
            >
              <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Зберегти налаштування</span>
            </button>
          </div>
        </form>

        {/* Categories & Cover Art Management */}
        <div
          data-testid="settings-categories-card"
          className="rounded-2xl bg-[#131720] border border-white/[0.08] p-5 flex flex-col gap-4"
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
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100">
                <FolderKanban
                  className="w-4 h-4 text-[#E5A93C]"
                  aria-hidden="true"
                />
                <span>Категорії та обкладинки</span>
              </div>
              <p className="mt-1 text-[12px] text-[#8B94A6]">
                Створюйте категорії та вручну задавайте картинки-обкладинки для
                основних і власних категорій в оверлеї та на Головній.
              </p>
            </div>

            {onCreateCategory && (
              <button
                type="button"
                data-testid="settings-new-category-btn"
                onClick={onCreateCategory}
                className="px-3.5 py-2 rounded-xl bg-[#181D27] hover:bg-[#1F2633] border border-[#E5A93C]/35 text-[12.5px] font-medium text-[#F3C264] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Нова категорія</span>
              </button>
            )}
          </div>

          {/* Built-in Categories Cover Customization */}
          <div className="divide-y divide-white/[0.06] rounded-xl bg-[#0B0D12]/65 border border-white/[0.06] px-3.5">
            {(
              [
                {
                  key: 'games' as const,
                  name: 'Ігри',
                  count: items.filter((item) => item.itemType !== 'app').length,
                  coverDataUrl: settings.builtInCategoryCovers?.games ?? null,
                  Icon: Gamepad2,
                },
                {
                  key: 'apps' as const,
                  name: 'Програми',
                  count: items.filter((item) => item.itemType === 'app').length,
                  coverDataUrl: settings.builtInCategoryCovers?.apps ?? null,
                  Icon: AppWindow,
                },
              ] as const
            ).map(({ key, name, count, coverDataUrl, Icon }) => (
              <div
                key={key}
                data-testid={`settings-builtin-category-${key}`}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex items-center gap-3">
                  <div className="w-14 h-9 rounded-lg bg-[#131720] border border-white/[0.08] overflow-hidden flex items-center justify-center shrink-0">
                    {coverDataUrl ? (
                      <img
                        src={coverDataUrl}
                        alt={name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Icon
                        className="w-4 h-4 text-[#E5A93C]/85"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-slate-100 truncate">
                      {name}
                    </div>
                    <div className="text-[11.5px] text-[#8B94A6] truncate">
                      {coverDataUrl ? 'Власна обкладинка' : 'Авто-обкладинка'}{' '}
                      • {formatCategoryCountLabel(count)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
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
                      className="px-2.5 py-1.5 rounded-lg bg-[#131720] hover:bg-[#1B212E] border border-white/[0.08] text-[12px] font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
                    >
                      <ImagePlus
                        className="w-3.5 h-3.5 text-[#E5A93C]"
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
                      className="p-2 rounded-lg bg-[#131720] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/35 text-[#9AA3B5] hover:text-rose-300 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {categories.length === 0 ? (
            <div className="rounded-xl bg-[#0B0D12]/80 border border-white/[0.06] px-4 py-3 text-[12.5px] text-[#8B94A6]">
              Власних категорій ще немає — натисніть «Нова категорія», щоб
              створити першу.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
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
                      <div className="w-14 h-9 rounded-lg bg-[#0B0D12] border border-white/[0.08] overflow-hidden flex items-center justify-center shrink-0">
                        {category.coverDataUrl ? (
                          <img
                            src={category.coverDataUrl}
                            alt={category.name}
                            className="w-full h-full object-cover"
                          />
                        ) : category.defaultItemType === 'app' ? (
                          <AppWindow
                            className="w-4 h-4 text-[#E5A93C]/85"
                            aria-hidden="true"
                          />
                        ) : (
                          <Gamepad2
                            className="w-4 h-4 text-[#E5A93C]/85"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-slate-100 truncate">
                          {category.name}
                        </div>
                        <div className="text-[11.5px] text-[#8B94A6] truncate">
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
                          className="px-2.5 py-1.5 rounded-lg bg-[#0B0D12] hover:bg-[#1B212E] border border-white/[0.08] text-[12px] font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
                        >
                          <ImagePlus
                            className="w-3.5 h-3.5 text-[#E5A93C]"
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
                          className="p-2 rounded-lg bg-[#0B0D12] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/35 text-[#9AA3B5] hover:text-rose-300 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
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
                          className="p-2 rounded-lg bg-[#0B0D12] hover:bg-[#1B212E] border border-white/[0.08] text-[#9AA3B5] hover:text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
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
                          className="p-2 rounded-lg bg-[#0B0D12] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/35 text-[#9AA3B5] hover:text-rose-300 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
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

        {/* Quick HUD Overlay Mode Section */}
        <div
          data-testid="settings-overlay-card"
          className="rounded-2xl bg-[#131720] border border-white/[0.08] p-5 flex flex-col gap-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100">
                <Columns2
                  className="w-4 h-4 text-[#E5A93C]"
                  aria-hidden="true"
                />
                <span>Режим швидкого оверлею (HUD)</span>
              </div>
              <p className="mt-1 text-[12px] text-[#8B94A6] leading-relaxed">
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
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                settings.overlayEnabled
                  ? 'bg-[#E5A93C]/25 border-[#E5A93C]/70'
                  : 'bg-[#0B0D12] border-white/[0.12]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                  settings.overlayEnabled
                    ? 'translate-x-5.5 bg-[#E5A93C]'
                    : 'translate-x-1 bg-[#64748B]'
                }`}
              />
            </button>
          </div>

          <div className="text-[12.5px] font-medium text-slate-200 -mt-2">
            Увімкнути режим швидкого оверлею
          </div>

          <div className="h-px bg-white/[0.06]" aria-hidden="true" />

          {/* Shortcut Presets + Custom Key Capture */}
          <div>
            <div className="text-[13px] font-medium text-slate-100 mb-2">
              Комбінація клавіш виклику
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="radiogroup"
                aria-label="Комбінація клавіш виклику оверлею"
                className="inline-flex flex-wrap items-center p-1 rounded-full bg-[#0B0D12] border border-white/[0.08] gap-1"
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
                      className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-mono transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                        isSelected
                          ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border border-[#E5A93C]/50 shadow-[0_0_12px_rgba(229,169,60,0.12)]'
                          : 'text-[#8B94A6] border border-transparent hover:text-slate-100 hover:bg-white/[0.05]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                {isCustomOverlayShortcut && (
                  <span
                    data-testid="overlay-custom-shortcut-pill"
                    className="px-3.5 py-1.5 rounded-full text-[12.5px] font-mono bg-[#E5A93C]/[0.18] text-[#F3C264] border border-[#E5A93C]/50 whitespace-nowrap"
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
                className={`px-3.5 py-2 rounded-xl border text-[12.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                  isRecordingShortcut
                    ? 'bg-[#E5A93C]/15 border-[#E5A93C] text-[#F3C264]'
                    : 'bg-[#0B0D12] hover:bg-[#181D27] border-white/[0.1] text-slate-200'
                }`}
              >
                {isRecordingShortcut
                  ? 'Натисніть комбінацію...'
                  : 'Записати свою'}
              </button>
            </div>
            {isRecordingShortcut && (
              <p className="mt-1.5 text-[11.5px] text-[#F3C264]">
                Натисніть модифікатор + клавішу (наприклад, Alt + Q) або Esc для
                скасування.
              </p>
            )}
          </div>

          {/* Left & Right Side Categories */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-[12.5px] font-medium text-slate-200 mb-2">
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
                      className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                        active
                          ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border-[#E5A93C]/50'
                          : 'bg-[#0B0D12] text-[#8B94A6] border-white/[0.08] hover:text-slate-100 hover:border-white/[0.18]'
                      }`}
                    >
                      {option.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[12.5px] font-medium text-slate-200 mb-2">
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
                      className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                        active
                          ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border-[#E5A93C]/50'
                          : 'bg-[#0B0D12] text-[#8B94A6] border-white/[0.08] hover:text-slate-100 hover:border-white/[0.18]'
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
                className="px-4 py-2 rounded-xl bg-[#0B0D12] hover:bg-[#E5A93C]/10 border border-[#E5A93C]/55 text-[12.5px] font-medium text-[#F3C264] inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Протестувати оверлей зараз</span>
              </button>
            </div>
          )}

          {/* Mode 2: Direct Dock Transparent Overlay Subsection */}
          <div className="h-px bg-white/[0.1]" aria-hidden="true" />

          <div
            data-testid="settings-direct-overlay-section"
            className="flex flex-col gap-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100">
                  <LayoutGrid
                    className="w-4 h-4 text-[#E5A93C]"
                    aria-hidden="true"
                  />
                  <span>Режим 2: Швидка панель ярликів (Direct Dock)</span>
                </div>
                <p className="mt-1 text-[12px] text-[#8B94A6] leading-relaxed">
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
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                  settings.directOverlayEnabled
                    ? 'bg-[#E5A93C]/25 border-[#E5A93C]/70'
                    : 'bg-[#0B0D12] border-white/[0.12]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                    settings.directOverlayEnabled
                      ? 'translate-x-5.5 bg-[#E5A93C]'
                      : 'translate-x-1 bg-[#64748B]'
                  }`}
                />
              </button>
            </div>

            <div className="text-[12.5px] font-medium text-slate-200 -mt-2">
              Увімкнути швидку панель ярликів
            </div>

            {/* Direct Dock Shortcut Presets + Custom Key Capture */}
            <div>
              <div className="text-[13px] font-medium text-slate-100 mb-2">
                Комбінація клавіш
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label="Комбінація клавіш для швидкої панелі ярликів"
                  className="inline-flex flex-wrap items-center p-1 rounded-full bg-[#0B0D12] border border-white/[0.08] gap-1"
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
                        className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-mono transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                          isSelected
                            ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border border-[#E5A93C]/50 shadow-[0_0_12px_rgba(229,169,60,0.12)]'
                            : 'text-[#8B94A6] border border-transparent hover:text-slate-100 hover:bg-white/[0.05]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  {isCustomDirectOverlayShortcut && (
                    <span
                      data-testid="direct-overlay-custom-shortcut-pill"
                      className="px-3.5 py-1.5 rounded-full text-[12.5px] font-mono bg-[#E5A93C]/[0.18] text-[#F3C264] border border-[#E5A93C]/50 whitespace-nowrap"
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
                  className={`px-3.5 py-2 rounded-xl border text-[12.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                    isRecordingDirectShortcut
                      ? 'bg-[#E5A93C]/15 border-[#E5A93C] text-[#F3C264]'
                      : 'bg-[#0B0D12] hover:bg-[#181D27] border-white/[0.1] text-slate-200'
                  }`}
                >
                  {isRecordingDirectShortcut
                    ? 'Натисніть комбінацію...'
                    : 'Записати свою'}
                </button>
              </div>
              {isRecordingDirectShortcut && (
                <p className="mt-1.5 text-[11.5px] text-[#F3C264]">
                  Натисніть модифікатор + клавішу (наприклад, Alt + Q) або Esc
                  для скасування.
                </p>
              )}
              {hasOverlayShortcutCollision && (
                <div
                  data-testid="direct-overlay-shortcut-collision"
                  className="mt-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 px-3 py-2 flex items-center gap-2 text-[12px] text-amber-200"
                >
                  <AlertTriangle
                    className="w-4 h-4 text-amber-400 shrink-0"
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
              <div className="text-[13px] font-medium text-slate-100 mb-2">
                Джерело ярликів
              </div>
              <div
                role="radiogroup"
                aria-label="Джерело ярликів для швидкої панелі"
                className="inline-flex items-center p-1 rounded-full bg-[#0B0D12] border border-white/[0.08] gap-1"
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
                      className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                        isSelected
                          ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border border-[#E5A93C]/50 shadow-[0_0_12px_rgba(229,169,60,0.12)]'
                          : 'text-[#8B94A6] border border-transparent hover:text-slate-100 hover:bg-white/[0.05]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {settings.directOverlaySourceType === 'category' ? (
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
                        className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                          active
                            ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border-[#E5A93C]/50'
                            : 'bg-[#0B0D12] text-[#8B94A6] border-white/[0.08] hover:text-slate-100 hover:border-white/[0.18]'
                        }`}
                      >
                        {option.name}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  data-testid="direct-overlay-custom-list-picker"
                  className="mt-3 rounded-xl bg-[#0B0D12]/80 border border-white/[0.08] p-3 flex flex-col gap-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[160px]">
                      <Search
                        className="w-3.5 h-3.5 text-[#8B94A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={customListSearch}
                        onChange={(e) => setCustomListSearch(e.target.value)}
                        data-testid="direct-overlay-picker-search"
                        placeholder="Фільтр ігор і програм..."
                        className="w-full rounded-lg bg-[#131720] border border-white/[0.08] pl-8 pr-3 py-1.5 text-[12.5px] text-slate-100 placeholder:text-[#5B6475] focus:outline-none focus:border-[#E5A93C]/65"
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
                        className={`px-2.5 py-1.5 rounded-lg text-[12px] font-medium border inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                          areAllVisibleCustomItemsSelected
                            ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border-[#E5A93C]/55 hover:bg-[#E5A93C]/[0.24]'
                            : 'bg-[#131720] text-slate-200 border-white/[0.1] hover:border-[#E5A93C]/50 hover:text-[#F3C264]'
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
                            className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium border bg-[#131720] text-[#9AA3B5] border-white/[0.08] hover:text-slate-100 hover:border-white/[0.2] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
                          >
                            Зняти всі
                          </button>
                        )}

                      <span
                        data-testid="direct-overlay-custom-count"
                        className="pl-1 text-[11.5px] text-[#8B94A6] tabular-nums whitespace-nowrap"
                      >
                        Обрано: {settings.directOverlayCustomItemIds.length}
                      </span>
                    </div>
                  </div>

                  {items.length === 0 ? (
                    <div className="py-3 text-center text-[12px] text-[#8B94A6]">
                      Спочатку додайте ігри або програми до бібліотеки Project
                      Siena.
                    </div>
                  ) : filteredCustomPickerItems.length === 0 ? (
                    <div className="py-3 text-center text-[12px] text-[#8B94A6]">
                      Нічого не знайдено за фільтром.
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto divide-y divide-white/[0.05] pr-1">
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
                                    ? 'bg-[#E5A93C] border-[#E5A93C] text-[#141008]'
                                    : 'bg-[#131720] border-white/[0.16] group-hover:border-[#E5A93C]/50'
                                }`}
                              >
                                {isSelected && (
                                  <Check
                                    className="w-3 h-3 stroke-[2.5]"
                                    aria-hidden="true"
                                  />
                                )}
                              </span>

                              <div className="w-7 h-7 rounded-md bg-[#131720] border border-white/[0.08] overflow-hidden flex items-center justify-center shrink-0">
                                {item.coverDataUrl ? (
                                  <img
                                    src={item.coverDataUrl}
                                    alt={item.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : item.itemType === 'app' ? (
                                  <AppWindow
                                    className="w-3.5 h-3.5 text-[#E5A93C]/80"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Gamepad2
                                    className="w-3.5 h-3.5 text-[#E5A93C]/80"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>

                              <div className="min-w-0">
                                <div className="text-[12.5px] font-medium text-slate-100 truncate">
                                  {item.name}
                                </div>
                                <div className="text-[11px] text-[#8B94A6] truncate">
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
                                  className="p-1 rounded-md bg-[#131720] hover:bg-[#1E2534] disabled:opacity-35 border border-white/[0.08] text-[#9AA3B5] hover:text-slate-100 transition-colors"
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
                                  className="p-1 rounded-md bg-[#131720] hover:bg-[#1E2534] disabled:opacity-35 border border-white/[0.08] text-[#9AA3B5] hover:text-slate-100 transition-colors"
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
              <div className="text-[13px] font-medium text-slate-100 mb-2">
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
                        className={`px-3 py-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 border whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                          isSelected
                            ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border-[#E5A93C]/50 shadow-[0_0_12px_rgba(229,169,60,0.12)]'
                            : 'bg-[#0B0D12] text-[#8B94A6] border-white/[0.08] hover:text-slate-100 hover:border-white/[0.18]'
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
              className="rounded-xl bg-[#0B0D12]/65 border border-white/[0.07] p-3.5 flex flex-col gap-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Columns (Стовпці / ряди по горизонталі) */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span className="text-[12.5px] font-medium text-slate-200 truncate">
                        Стовпців (по горизонталі)
                      </span>
                      <span
                        data-testid="direct-overlay-max-cols-hint"
                        className="text-[11px] text-[#8B94A6] tabular-nums shrink-0"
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
                          ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border-[#E5A93C]/50'
                          : 'bg-[#131720] text-[#8B94A6] border-white/[0.08] hover:text-slate-100'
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
                      className="w-8 h-8 rounded-lg bg-[#131720] hover:bg-[#1C2332] disabled:opacity-35 border border-white/[0.08] text-slate-200 flex items-center justify-center transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <div
                      data-testid="direct-overlay-cols-value"
                      className="flex-1 h-8 rounded-lg bg-[#131720] border border-white/[0.08] flex items-center justify-center text-[12.5px] font-medium text-slate-100 tabular-nums"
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
                      className="w-8 h-8 rounded-lg bg-[#131720] hover:bg-[#1C2332] disabled:opacity-35 border border-white/[0.08] text-slate-200 flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Rows (Рядки / стрічки по вертикалі) */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-medium text-slate-200">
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
                          ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border-[#E5A93C]/50'
                          : 'bg-[#131720] text-[#8B94A6] border-white/[0.08] hover:text-slate-100'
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
                      className="w-8 h-8 rounded-lg bg-[#131720] hover:bg-[#1C2332] disabled:opacity-35 border border-white/[0.08] text-slate-200 flex items-center justify-center transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <div
                      data-testid="direct-overlay-rows-value"
                      className="flex-1 h-8 rounded-lg bg-[#131720] border border-white/[0.08] flex items-center justify-center text-[12.5px] font-medium text-slate-100 tabular-nums"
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
                      className="w-8 h-8 rounded-lg bg-[#131720] hover:bg-[#1C2332] disabled:opacity-35 border border-white/[0.08] text-slate-200 flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Tile Size */}
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-slate-200">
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
                              ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border-[#E5A93C]/50'
                              : 'bg-[#131720] text-[#8B94A6] border-white/[0.08] hover:text-slate-100'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                    <span
                      data-testid="direct-overlay-tile-size-value"
                      className="ml-1 text-[12px] font-mono text-[#F3C264] tabular-nums min-w-[42px] text-right"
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
                  className="w-full h-1.5 rounded-full bg-[#1C2333] accent-[#E5A93C] cursor-pointer"
                />
              </div>

              {/* Show / Hide Tile Labels Toggle */}
              <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-slate-200">
                    Показувати назви під ярликами
                  </div>
                  <div className="text-[11.5px] text-[#8B94A6]">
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
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                    settings.directOverlayShowLabels
                      ? 'bg-[#E5A93C]/25 border-[#E5A93C]/70'
                      : 'bg-[#131720] border-white/[0.12]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                      settings.directOverlayShowLabels
                        ? 'translate-x-5.5 bg-[#E5A93C]'
                        : 'translate-x-1 bg-[#64748B]'
                    }`}
                  />
                </button>
              </div>

              {directDockLayoutPreview.exceedsWidth && (
                <div
                  role="alert"
                  data-testid="direct-overlay-width-warning"
                  className="rounded-lg bg-[#E5A93C]/10 border border-[#E5A93C]/40 px-3 py-2 text-[12px] text-[#F3C264] flex items-start gap-2"
                >
                  <AlertTriangle
                    className="w-4 h-4 shrink-0 mt-0.5 text-[#E5A93C]"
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
                  <div className="text-[13px] font-medium text-slate-100">
                    Пошук на оверлеї
                  </div>
                  <div className="text-[12px] text-[#8B94A6]">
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
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                    settings.directOverlayShowSearch
                      ? 'bg-[#E5A93C]/25 border-[#E5A93C]/70'
                      : 'bg-[#0B0D12] border-white/[0.12]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                      settings.directOverlayShowSearch
                        ? 'translate-x-5.5 bg-[#E5A93C]'
                        : 'translate-x-1 bg-[#64748B]'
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
                        className={`px-3 py-1.5 rounded-full text-[12px] font-medium border whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                          isSelected
                            ? 'bg-[#E5A93C]/[0.18] text-[#F3C264] border-[#E5A93C]/50'
                            : 'bg-[#0B0D12] text-[#8B94A6] border-white/[0.08] hover:text-slate-100 hover:border-white/[0.18]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {onOpenDirectOverlayPreview && (
              <div className="pt-1 flex items-center justify-end">
                <button
                  type="button"
                  data-testid="test-direct-overlay-btn"
                  onClick={onOpenDirectOverlayPreview}
                  className="px-4 py-2 rounded-xl bg-[#0B0D12] hover:bg-[#E5A93C]/10 border border-[#E5A93C]/55 text-[12.5px] font-medium text-[#F3C264] inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Протестувати панель зараз</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Keyboard Shortcuts Reference */}
        <div className="rounded-2xl bg-[#131720] border border-white/[0.08] p-5">
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100">
              <Keyboard className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
              <span>Гарячі клавіші</span>
            </div>
            <span className="text-[11.5px] text-[#8B94A6]">
              Працюють на EN / UA розкладках
            </span>
          </div>

          <div className="divide-y divide-white/[0.06] text-[13px]">
            {KEYBOARD_SHORTCUT_ROWS.map((row) => (
              <div
                key={row.keys}
                className="py-2.5 first:pt-1 last:pb-0.5 flex items-center justify-between gap-4"
              >
                <span className="text-[#9AA3B5]">{row.label}</span>
                <kbd className="px-2.5 py-1 rounded-lg bg-[#0B0D12] border border-white/[0.1] font-mono text-[11.5px] text-slate-200 whitespace-nowrap shrink-0">
                  {row.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        {/* Auto-Updater Section */}
        <div
          data-testid="updater-card"
          className="rounded-2xl bg-[#131720] border border-white/[0.08] p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100">
              <Sparkles className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
              <span>Оновлення програми</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#0B0D12] border border-white/[0.08] text-[11.5px] font-mono text-[#CBD5E1] tabular-nums">
              {updaterState.currentVersion}v
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-slate-200">
                {getUpdaterStatusText()}
              </p>
              {updaterState.status === 'error' && updaterState.error && (
                <p className="mt-1 text-[12px] text-rose-400">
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
                className="px-4 py-2 rounded-xl bg-[#181D27] hover:bg-[#1F2633] border border-white/[0.1] text-[12.5px] font-medium text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#E5A93C]" aria-hidden="true" />
                <span>Перевірити оновлення</span>
              </button>
            )}

            {updaterState.status === 'checking' && (
              <button
                type="button"
                disabled
                className="px-4 py-2 rounded-xl bg-[#181D27] border border-white/[0.08] text-[12.5px] font-medium text-[#8B94A6] inline-flex items-center gap-2 opacity-80 cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5A93C]" aria-hidden="true" />
                <span>Перевірка оновлень...</span>
              </button>
            )}

            {updaterState.status === 'available' && (
              <button
                type="button"
                onClick={() => void onDownloadUpdate()}
                className="px-4 py-2 rounded-xl bg-gradient-to-b from-[#EAB34B] to-[#D4932A] hover:from-[#F0BC58] hover:to-[#DC9B32] text-[#141008] text-[12.5px] font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C264]"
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
                className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-[12.5px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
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
                className="h-2 w-full rounded-full bg-[#0B0D12] border border-white/[0.06] overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D4932A] to-[#F3C264] transition-all duration-300"
                  style={{ width: `${downloadPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11.5px] text-[#8B94A6] font-mono tabular-nums">
                <span>GitHub Releases</span>
                <span className="text-[#F3C264]">{downloadPercent}%</span>
              </div>
            </div>
          )}

          {updaterState.status === 'unsupported' && (
            <div className="rounded-xl bg-[#0B0D12]/80 border border-white/[0.06] px-3.5 py-2.5 flex items-start gap-2.5 text-[12.5px] text-[#8B94A6]">
              <Info
                className="w-4 h-4 text-[#E5A93C] shrink-0 mt-0.5"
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
          className="rounded-2xl bg-[#131720] border border-white/[0.08] p-5 flex flex-col gap-4"
        >
          <div className="flex items-center gap-2 text-[13.5px] font-medium text-slate-100">
            <FlaskConical
              className="w-4 h-4 text-[#E5A93C]"
              aria-hidden="true"
            />
            <span>Режим тестування</span>
          </div>

          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-slate-200">
                Увімкнути тестові функції
              </div>
              <p className="mt-1 text-[12px] text-[#8B94A6] leading-relaxed">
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
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                settings.devModeEnabled
                  ? 'bg-[#E5A93C]/25 border-[#E5A93C]/70'
                  : 'bg-[#0B0D12] border-white/[0.12]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
                  settings.devModeEnabled
                    ? 'translate-x-5.5 bg-[#E5A93C]'
                    : 'translate-x-1 bg-[#64748B]'
                }`}
              />
            </button>
          </div>

          {settings.devModeEnabled && (
            <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isDemoActionBusy}
                data-testid="seed-demo-projects-btn"
                onClick={() => void onSeedDemoProjects()}
                className="px-3.5 py-2 rounded-xl bg-[#181D27] hover:bg-[#1F2633] disabled:opacity-60 border border-white/[0.1] text-[12.5px] font-medium text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
              >
                {isDemoActionBusy ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin text-[#E5A93C]"
                    aria-hidden="true"
                  />
                ) : (
                  <Database
                    className="w-3.5 h-3.5 text-[#E5A93C]"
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
                className="px-3.5 py-2 rounded-xl bg-rose-500/[0.09] hover:bg-rose-500/[0.16] disabled:opacity-60 border border-rose-500/25 text-[12.5px] font-medium text-rose-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
                <span>Очистити тестові проєкти</span>
              </button>
            </div>
          )}
        </div>

        {/* About App Footer */}
        <footer className="px-1 flex items-center justify-between text-[12px] text-[#8B94A6]">
          <span>Про додаток</span>
          <span className="font-medium text-slate-300 tabular-nums">
            Project Siena • {updaterState.currentVersion}v
          </span>
        </footer>
      </div>
    </section>
  );
};
