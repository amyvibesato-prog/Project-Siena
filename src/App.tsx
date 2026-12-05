import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CategoryFormModal,
  type CategoryFormValues,
} from './components/CategoryFormModal';
import { ConfirmModal } from './components/ConfirmModal';
import { ConflictResolutionModal } from './components/ConflictResolutionModal';
import { DeleteGameModal } from './components/DeleteGameModal';
import { DynamicIslandMenu } from './components/DynamicIslandMenu';
import { GameDetailPanel } from './components/GameDetailPanel';
import {
  GameFormModal,
  type GameFormPrefillDraft,
} from './components/GameFormModal';
import {
  type DroppedShortcutPayload,
  GameLibrary,
} from './components/GameLibrary';
import {
  ProfileFormModal,
  type ProfileFormSubmitPayload,
} from './components/ProfileFormModal';
import { TitleBar } from './components/TitleBar';
import { ToastContainer } from './components/ToastContainer';
import { appIconLookupAdapter } from './storage/AppIconLookupAdapter';
import { coverLookupAdapter } from './storage/CoverLookupAdapter';
import { dialogAdapter } from './storage/DialogAdapter';
import { bridgeAdapter } from './storage/IndexedDBBridgeAdapter';
import { themeAdapter } from './storage/ThemeAdapter';
import {
  updaterAdapter,
  WEB_UNSUPPORTED_UPDATER_STATE,
} from './storage/UpdaterAdapter';
import type {
  AppSettings,
  AppView,
  BridgeLogEntry,
  CategoryDisplayMode,
  CustomCategory,
  DeleteGameOptions,
  GameFormValues,
  GameProject,
  LibraryItemType,
  LibrarySortOrder,
  OverlayModeVariant,
  SaveBackup,
  SaveMode,
  SaveProfile,
  ToastItem,
  VirtualSaveFile,
} from './types/bridge';
import type { UpdaterState } from './types/updater';
import {
  applyAccentColorToDocument,
  applyThemeToDocument,
  DEFAULT_ACCENT_HEX,
  normalizeHexColor,
} from './utils/accentTheme';
import {
  type ConflictResolutionAction,
  executeManualSyncBack,
  executeSwapAndLaunch,
  formatBridgeError,
  formatFileCount,
  shortHash,
} from './utils/bridgeEngine';
import {
  BUILTIN_APPS_CATEGORY_ID,
  BUILTIN_GAMES_CATEGORY_ID,
  matchesOverlayShortcut,
  resolveCategoryShortcutTarget,
} from './utils/overlay';
import { relocateCategoryLaunchTargets } from './utils/launchTarget';
import { DEFAULT_APP_SETTINGS, sortGames } from './utils/settings';
import {
  isEditableElement,
  resolveKeyboardShortcut,
} from './utils/shortcuts';
import { toSafeSlug } from './utils/slug';
import { BackupsView } from './views/BackupsView';
import { CategoriesView } from './views/CategoriesView';
import { DirectDockOverlayView } from './views/DirectDockOverlayView';
import { LogsView } from './views/LogsView';
import { QuickOverlayView } from './views/QuickOverlayView';
import {
  type OverlaySettingsPatch,
  SettingsView,
} from './views/SettingsView';
import { StartHubView } from './views/StartHubView';

function detectStandaloneOverlayVariant(): OverlayModeVariant | null {
  if (typeof window === 'undefined') return null;
  const bridge = window.sienaDesktop?.overlay;
  const params = new URLSearchParams(window.location.search);
  const variantParam = params.get('variant');

  if (bridge?.isOverlayWindow) {
    if (bridge.overlayVariant === 'direct_dock' || variantParam === 'direct') {
      return 'direct_dock';
    }
    return 'vertical_line';
  }
  if (params.get('mode') === 'overlay') {
    return variantParam === 'direct' ? 'direct_dock' : 'vertical_line';
  }
  return null;
}

const LIBRARY_DISPLAY_STORAGE_KEY = 'siena_library_display_modes_v1';

interface ViewDisplayPreference {
  mode: CategoryDisplayMode;
  showLabels: boolean;
}

function readViewDisplayPrefs(): Record<'library' | 'apps', ViewDisplayPreference> {
  const defaults: Record<'library' | 'apps', ViewDisplayPreference> = {
    library: { mode: 'cards', showLabels: true },
    apps: { mode: 'cards', showLabels: true },
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(LIBRARY_DISPLAY_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<
      Record<'library' | 'apps', Partial<ViewDisplayPreference>>
    >;
    return {
      library: {
        mode: parsed.library?.mode === 'icons' ? 'icons' : 'cards',
        showLabels:
          typeof parsed.library?.showLabels === 'boolean'
            ? parsed.library.showLabels
            : true,
      },
      apps: {
        mode: parsed.apps?.mode === 'icons' ? 'icons' : 'cards',
        showLabels:
          typeof parsed.apps?.showLabels === 'boolean'
            ? parsed.apps.showLabels
            : true,
      },
    };
  } catch {
    return defaults;
  }
}

type ConfirmDialogState =
  | { type: 'delete_profile'; game: GameProject; profile: SaveProfile }
  | { type: 'restore_backup'; backup: SaveBackup }
  | { type: 'delete_backup'; backup: SaveBackup }
  | { type: 'delete_category'; category: CustomCategory }
  | { type: 'batch_delete_games'; ids: string[] }
  | { type: 'clear_logs' }
  | null;

interface PendingConflictState {
  game: GameProject;
  targetProfile: SaveProfile;
  gameFolderFile: VirtualSaveFile;
  activeProfile: SaveProfile | null;
}

export default function App() {
  const [games, setGames] = useState<GameProject[]>([]);
  const [categories, setCategories] = useState<CustomCategory[]>([]);
  const [profilesByGameId, setProfilesByGameId] = useState<
    Record<string, SaveProfile[]>
  >({});
  const [gameFolderFilesByGameId, setGameFolderFilesByGameId] = useState<
    Record<string, VirtualSaveFile | null>
  >({});
  const [backups, setBackups] = useState<SaveBackup[]>([]);
  const [logs, setLogs] = useState<BridgeLogEntry[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [selectedCategoryItemId, setSelectedCategoryItemId] = useState<
    string | null
  >(null);
  const [selectedProfileByGame, setSelectedProfileByGame] = useState<
    Record<string, string>
  >({});
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
  const [isRelocatingShortcuts, setIsRelocatingShortcuts] = useState(false);
  const [multiSelectedIds, setMultiSelectedIds] = useState<string[]>([]);
  const [isDemoActionBusy, setIsDemoActionBusy] = useState(false);

  const [activeView, setActiveView] = useState<AppView>('hub');
  const [islandExpanded, setIslandExpanded] = useState(false);
  const [standaloneOverlayVariant, setStandaloneOverlayVariant] =
    useState<OverlayModeVariant | null>(detectStandaloneOverlayVariant);
  const [standaloneDirectCategoryId, setStandaloneDirectCategoryId] = useState<
    string | null
  >(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('categoryId');
    return raw && raw.trim() ? raw.trim() : null;
  });
  const isStandaloneOverlay = standaloneOverlayVariant !== null;
  const [activeOverlayMode, setActiveOverlayMode] =
    useState<OverlayModeVariant | null>(null);
  const [
    activeDirectOverlayCategoryOverride,
    setActiveDirectOverlayCategoryOverride,
  ] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [systemAccentHex, setSystemAccentHex] = useState<string>(DEFAULT_ACCENT_HEX);
  const [systemPrefersLight, setSystemPrefersLight] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: light)').matches
      : false
  );
  const [libraryDisplayPrefs, setLibraryDisplayPrefs] = useState<
    Record<'library' | 'apps', ViewDisplayPreference>
  >(readViewDisplayPrefs);
  const [updaterState, setUpdaterState] = useState<UpdaterState>(
    WEB_UNSUPPORTED_UPDATER_STATE
  );

  const [formModalMode, setFormModalMode] = useState<'create' | 'edit' | null>(
    null
  );
  const [formItemType, setFormItemType] = useState<LibraryItemType>('game');
  const [formEditingItemId, setFormEditingItemId] = useState<string | null>(
    null
  );
  const [formPrefillDraft, setFormPrefillDraft] =
    useState<GameFormPrefillDraft | null>(null);
  const [categoryModalState, setCategoryModalState] = useState<{
    mode: 'create' | 'edit';
    category: CustomCategory | null;
  } | null>(null);
  const [profileModalState, setProfileModalState] = useState<{
    mode: 'create' | 'rename';
    profile: SaveProfile | null;
  } | null>(null);
  const [pendingConflict, setPendingConflict] =
    useState<PendingConflictState | null>(null);
  const [deleteGameTarget, setDeleteGameTarget] = useState<GameProject | null>(
    null
  );
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const latestGamesRef = useRef<GameProject[]>(games);
  latestGamesRef.current = games;
  const attemptedAutoIconKeysRef = useRef<Set<string>>(new Set());
  const suppressedAutoIconIdsRef = useRef<Set<string>>(new Set());
  const isAppMountedRef = useRef(true);

  useEffect(() => {
    isAppMountedRef.current = true;
    return () => {
      isAppMountedRef.current = false;
    };
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3800);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshBackupsAndLogs = useCallback(async () => {
    const [nextBackups, nextLogs] = await Promise.all([
      bridgeAdapter.listBackups(),
      bridgeAdapter.listLogs(),
    ]);
    setBackups(nextBackups);
    setLogs(nextLogs);
  }, []);

  const loadOverlayLibraryData = useCallback(async (activeSettings: AppSettings) => {
    const [loadedGames, loadedCategories] = await Promise.all([
      bridgeAdapter.listGames(),
      bridgeAdapter.listCategories(),
    ]);
    const sortedGames = sortGames(
      loadedGames.filter((item) => item.itemType !== 'app'),
      activeSettings.librarySort
    );
    const sortedApps = sortGames(
      loadedGames.filter((item) => item.itemType === 'app'),
      activeSettings.librarySort
    );
    setGames(
      sortGames([...sortedGames, ...sortedApps], activeSettings.librarySort)
    );
    setCategories(loadedCategories);
  }, []);

  const loadAllLibraryData = useCallback(async (activeSettings: AppSettings) => {
    const [loadedGames, loadedCategories, loadedBackups, loadedLogs] =
      await Promise.all([
        bridgeAdapter.listGames(),
        bridgeAdapter.listCategories(),
        bridgeAdapter.listBackups(),
        bridgeAdapter.listLogs(),
      ]);

    const groupedProfiles: Record<string, SaveProfile[]> = {};
    const folderFiles: Record<string, VirtualSaveFile | null> = {};

    const checkedGames = await Promise.all(
      loadedGames.map(async (game) => {
        const [gameProfiles, folderFile, isAvailable] = await Promise.all([
          bridgeAdapter.listProfiles(game.id),
          bridgeAdapter.inspectGameFolder(game.id),
          bridgeAdapter.checkGameAvailability(game),
        ]);
        groupedProfiles[game.id] = gameProfiles;
        folderFiles[game.id] = folderFile;

        const nextMissing = !isAvailable;
        if ((game.isMissing ?? false) !== nextMissing) {
          const syncedGame: GameProject = {
            ...game,
            isMissing: nextMissing,
          };
          await bridgeAdapter.saveGame(syncedGame);
          return syncedGame;
        }
        return { ...game, isMissing: nextMissing };
      })
    );

    const sortedGames = sortGames(
      checkedGames.filter((item) => item.itemType !== 'app'),
      activeSettings.librarySort
    );
    const sortedApps = sortGames(
      checkedGames.filter((item) => item.itemType === 'app'),
      activeSettings.librarySort
    );

    return {
      checkedGames,
      loadedCategories,
      groupedProfiles,
      folderFiles,
      loadedBackups,
      loadedLogs,
      sortedGames,
      sortedApps,
    };
  }, []);

  const applyLibrarySnapshot = useCallback(
    (snapshot: Awaited<ReturnType<typeof loadAllLibraryData>>) => {
      setGames(snapshot.checkedGames);
      setCategories(snapshot.loadedCategories);
      setProfilesByGameId(snapshot.groupedProfiles);
      setGameFolderFilesByGameId(snapshot.folderFiles);
      setBackups(snapshot.loadedBackups);
      setLogs(snapshot.loadedLogs);
      setSelectedGameId((prev) =>
        prev && snapshot.sortedGames.some((item) => item.id === prev)
          ? prev
          : (snapshot.sortedGames[0]?.id ?? null)
      );
      setSelectedAppId((prev) =>
        prev && snapshot.sortedApps.some((item) => item.id === prev)
          ? prev
          : (snapshot.sortedApps[0]?.id ?? null)
      );
      setActiveCategoryId((prev) =>
        prev && snapshot.loadedCategories.some((cat) => cat.id === prev)
          ? prev
          : null
      );
    },
    []
  );

  // Load initial library, virtual folders, backups, logs, and settings cleanly (no auto-seeding)
  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const loadedSettings = await bridgeAdapter.getSettings();
        if (!active) return;

        setSettings(loadedSettings);
        setActiveView(loadedSettings.startupView);

        if (isStandaloneOverlay) {
          await loadOverlayLibraryData(loadedSettings);
          return;
        }

        // Automatically remove leftover demo items when Testing Mode is disabled
        if (!loadedSettings.devModeEnabled) {
          await bridgeAdapter.clearDemoProjects();
          if (!active) return;
        }

        const snapshot = await loadAllLibraryData(loadedSettings);
        if (!active) return;

        applyLibrarySnapshot(snapshot);

        if (
          loadedSettings.startupView === 'categories' &&
          loadedSettings.startupCategoryId &&
          snapshot.loadedCategories.some(
            (cat) => cat.id === loadedSettings.startupCategoryId
          )
        ) {
          const initialCategoryItems = sortGames(
            snapshot.checkedGames.filter(
              (item) => item.categoryId === loadedSettings.startupCategoryId
            ),
            loadedSettings.librarySort
          );
          setActiveCategoryId(loadedSettings.startupCategoryId);
          setSelectedCategoryItemId(initialCategoryItems[0]?.id ?? null);
        }

        void window.sienaDesktop?.overlay?.updateOverlayShortcut?.(
          loadedSettings.overlayShortcut,
          loadedSettings.overlayEnabled
        );
        void window.sienaDesktop?.overlay?.updateDirectOverlayShortcut?.(
          loadedSettings.directOverlayShortcut,
          loadedSettings.directOverlayEnabled
        );
      } catch (err) {
        if (active) {
          pushToast(formatBridgeError(err), 'error');
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    hydrate();
    return () => {
      active = false;
    };
  }, [
    isStandaloneOverlay,
    applyLibrarySnapshot,
    loadOverlayLibraryData,
    loadAllLibraryData,
    pushToast,
  ]);

  // Pre-warmed standalone overlay activation listener
  useEffect(() => {
    if (!isStandaloneOverlay) return;
    const unsubscribe = window.sienaDesktop?.overlay?.onActivateOverlay?.(
      (payload) => {
        setStandaloneOverlayVariant(payload.variant);
        setStandaloneDirectCategoryId(payload.categoryId ?? null);
        setIsLoading(false);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            window.sienaDesktop?.overlay?.notifyFrameReady?.();
          });
        });
        void (async () => {
          try {
            const freshSettings = await bridgeAdapter.getSettings();
            setSettings(freshSettings);
            await loadOverlayLibraryData(freshSettings);
          } catch {
            // Keep cached items if refresh fails
          }
        })();
      }
    );
    return () => {
      unsubscribe?.();
    };
  }, [isStandaloneOverlay, loadOverlayLibraryData]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isStandaloneOverlay) {
      document.documentElement.classList.add('siena-transparent-overlay');
    } else {
      document.documentElement.classList.remove('siena-transparent-overlay');
    }
    return () => {
      document.documentElement.classList.remove('siena-transparent-overlay');
    };
  }, [isStandaloneOverlay]);

  useEffect(() => {
    let active = true;
    void themeAdapter.getSystemAccentColor().then((resolved) => {
      if (!active || !resolved) return;
      setSystemAccentHex(normalizeHexColor(resolved) ?? DEFAULT_ACCENT_HEX);
    });

    const unsubscribe = themeAdapter.onSystemAccentColorChanged((hex) => {
      if (!active) return;
      setSystemAccentHex(normalizeHexColor(hex) ?? DEFAULT_ACCENT_HEX);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-color-scheme: light)');
    setSystemPrefersLight(mediaQuery.matches);
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersLight(event.matches);
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const resolvedTheme = applyThemeToDocument(
      settings.themeMode,
      systemPrefersLight
    );
    const targetHex =
      settings.accentColorMode === 'system'
        ? systemAccentHex
        : settings.customAccentHex;
    applyAccentColorToDocument(targetHex, resolvedTheme);
  }, [
    settings.themeMode,
    systemPrefersLight,
    settings.accentColorMode,
    settings.customAccentHex,
    systemAccentHex,
  ]);

  // Automatically fetch icons for added programs that do not yet have a cover
  useEffect(() => {
    if (isLoading || isStandaloneOverlay) {
      return;
    }

    const pendingApps = games.filter((item) => {
      if (item.itemType !== 'app' || item.coverDataUrl) {
        return false;
      }
      if (suppressedAutoIconIdsRef.current.has(item.id)) {
        return false;
      }
      const key = `${item.id}|${item.launchTarget.trim()}|${item.name.trim()}`;
      return !attemptedAutoIconKeysRef.current.has(key);
    });

    if (pendingApps.length === 0) {
      return;
    }

    for (const app of pendingApps) {
      const key = `${app.id}|${app.launchTarget.trim()}|${app.name.trim()}`;
      attemptedAutoIconKeysRef.current.add(key);
    }

    const queue = [...pendingApps];
    const workerCount = Math.min(2, queue.length);

    const runWorker = async () => {
      while (isAppMountedRef.current && queue.length > 0) {
        const nextApp = queue.shift();
        if (!nextApp) break;
        try {
          const iconDataUrl = await appIconLookupAdapter.autoResolveAppIcon(
            nextApp.launchTarget,
            nextApp.name
          );
          if (!isAppMountedRef.current || !iconDataUrl) continue;

          const latest = latestGamesRef.current.find(
            (entry) => entry.id === nextApp.id
          );
          if (
            !latest ||
            latest.coverDataUrl ||
            suppressedAutoIconIdsRef.current.has(latest.id)
          ) {
            continue;
          }

          const updated: GameProject = {
            ...latest,
            coverDataUrl: iconDataUrl,
            updatedAt: new Date().toISOString(),
          };
          await bridgeAdapter.saveGame(updated);
          if (!isAppMountedRef.current) continue;

          setGames((prev) =>
            prev.map((entry) =>
              entry.id === updated.id && !entry.coverDataUrl ? updated : entry
            )
          );
        } catch {
          // Ignore silent background icon fetch errors
        }
      }
    };

    void Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  }, [games, isLoading, isStandaloneOverlay]);

  // Hydrate & subscribe to desktop auto-updater bridge (Electron IPC or Web fallback)
  useEffect(() => {
    let active = true;
    updaterAdapter
      .getUpdaterState()
      .then((state) => {
        if (active) {
          setUpdaterState(state);
        }
      })
      .catch(() => {
        if (active) {
          setUpdaterState(WEB_UNSUPPORTED_UPDATER_STATE);
        }
      });

    const unsubscribe = updaterAdapter.onUpdaterStateChanged((nextState) => {
      if (active) {
        setUpdaterState(nextState);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const gamesOnly = useMemo(
    () => games.filter((item) => item.itemType !== 'app'),
    [games]
  );

  const appsOnly = useMemo(
    () => games.filter((item) => item.itemType === 'app'),
    [games]
  );

  const filteredGames = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matched = query
      ? gamesOnly.filter((game) => game.name.toLowerCase().includes(query))
      : gamesOnly;
    return sortGames(matched, settings.librarySort);
  }, [gamesOnly, searchQuery, settings.librarySort]);

  const filteredApps = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matched = query
      ? appsOnly.filter((app) => app.name.toLowerCase().includes(query))
      : appsOnly;
    return sortGames(matched, settings.librarySort);
  }, [appsOnly, searchQuery, settings.librarySort]);

  const activeCategory = useMemo(
    () =>
      activeCategoryId
        ? categories.find((cat) => cat.id === activeCategoryId) ?? null
        : null,
    [categories, activeCategoryId]
  );

  const isInsideCategoryView =
    activeView === 'categories' && activeCategory !== null;

  const categoryItems = useMemo(
    () =>
      activeCategory
        ? games.filter((item) => item.categoryId === activeCategory.id)
        : [],
    [games, activeCategory]
  );

  const filteredCategoryItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matched = query
      ? categoryItems.filter((item) => item.name.toLowerCase().includes(query))
      : categoryItems;
    return sortGames(matched, settings.librarySort);
  }, [categoryItems, searchQuery, settings.librarySort]);

  const selectedGame = useMemo(
    () => gamesOnly.find((g) => g.id === selectedGameId) ?? null,
    [gamesOnly, selectedGameId]
  );

  const selectedApp = useMemo(
    () => appsOnly.find((a) => a.id === selectedAppId) ?? null,
    [appsOnly, selectedAppId]
  );

  const selectedCategoryItem = useMemo(() => {
    if (!activeCategory) return null;
    if (selectedCategoryItemId) {
      const explicit = categoryItems.find(
        (item) => item.id === selectedCategoryItemId
      );
      if (explicit) return explicit;
    }
    return filteredCategoryItems[0] ?? categoryItems[0] ?? null;
  }, [
    activeCategory,
    categoryItems,
    filteredCategoryItems,
    selectedCategoryItemId,
  ]);

  const activeSelectedItem =
    activeView === 'apps'
      ? selectedApp
      : activeView === 'categories'
        ? selectedCategoryItem
        : selectedGame;

  const activeDetailGame =
    activeSelectedItem && activeSelectedItem.itemType !== 'app'
      ? activeSelectedItem
      : null;

  const formEditingItem = useMemo(() => {
    if (formModalMode !== 'edit') return null;
    if (formEditingItemId) {
      return games.find((item) => item.id === formEditingItemId) ?? null;
    }
    return formItemType === 'app' ? selectedApp : selectedGame;
  }, [formModalMode, formEditingItemId, games, formItemType, selectedApp, selectedGame]);

  const handleSelectView = useCallback((view: AppView) => {
    setIslandExpanded(false);
    if (view === 'categories') {
      setActiveCategoryId(null);
      setSelectedCategoryItemId(null);
      setSearchQuery('');
    }
    setActiveView((prev) => {
      if (prev !== view) {
        setSearchQuery('');
      }
      return view;
    });
  }, []);

  const handleOpenCategory = useCallback(
    (categoryId: string) => {
      setIslandExpanded(false);
      setSearchQuery('');
      setActiveCategoryId(categoryId);
      const matching = sortGames(
        games.filter((item) => item.categoryId === categoryId),
        settings.librarySort
      );
      setSelectedCategoryItemId(matching[0]?.id ?? null);
    },
    [games, settings.librarySort]
  );

  const handleBackToCategories = useCallback(() => {
    setActiveCategoryId(null);
    setSelectedCategoryItemId(null);
    setSearchQuery('');
  }, []);

  const activeDetailProfiles = useMemo(
    () =>
      activeDetailGame ? profilesByGameId[activeDetailGame.id] ?? [] : [],
    [activeDetailGame, profilesByGameId]
  );

  const activeDetailFolderFile = useMemo(
    () =>
      activeDetailGame
        ? gameFolderFilesByGameId[activeDetailGame.id] ?? null
        : null,
    [activeDetailGame, gameFolderFilesByGameId]
  );

  const selectedProfileId = useMemo(() => {
    if (!activeDetailGame) return null;
    return (
      selectedProfileByGame[activeDetailGame.id] ??
      activeDetailGame.activeProfileId ??
      activeDetailProfiles[0]?.id ??
      null
    );
  }, [activeDetailGame, selectedProfileByGame, activeDetailProfiles]);

  const handleSelectProfile = (profileId: string) => {
    if (!activeDetailGame) return;
    setSelectedProfileByGame((prev) => ({
      ...prev,
      [activeDetailGame.id]: profileId,
    }));
  };

  // --- Custom Categories CRUD ---
  const handleSaveCategory = async (values: CategoryFormValues) => {
    const now = Date.now();
    if (categoryModalState?.mode === 'edit' && categoryModalState.category) {
      const updatedCategory: CustomCategory = {
        ...categoryModalState.category,
        name: values.name,
        slug: toSafeSlug(values.name, categoryModalState.category.slug),
        defaultItemType: values.defaultItemType,
        coverDataUrl: values.coverDataUrl,
        shortcut: values.shortcut,
        updatedAt: now,
      };
      const saved = await bridgeAdapter.saveCategory(updatedCategory);
      setCategories((prev) =>
        prev.map((cat) => (cat.id === saved.id ? saved : cat))
      );
      setCategoryModalState(null);
      pushToast(`Категорію «${saved.name}» оновлено`, 'success');
      return;
    }

    const newCategory: CustomCategory = {
      id: `cat-${now}-${Math.random().toString(36).slice(2, 6)}`,
      slug: toSafeSlug(values.name, 'category'),
      name: values.name,
      defaultItemType: values.defaultItemType,
      coverDataUrl: values.coverDataUrl,
      shortcut: values.shortcut,
      createdAt: now,
      updatedAt: now,
    };
    const saved = await bridgeAdapter.saveCategory(newCategory);
    setCategories((prev) => [...prev, saved]);
    setCategoryModalState(null);
    pushToast(`Категорію «${saved.name}» створено`, 'success');
  };

  // --- Game / App CRUD ---
  const handleSaveGame = async (values: GameFormValues) => {
    const nowIso = new Date().toISOString();
    const resolvedItemType: LibraryItemType =
      values.itemType === 'app' ? 'app' : 'game';
    const isApp = resolvedItemType === 'app';
    const resolvedCategoryId = values.categoryId ?? null;
    const resolvedSaveBridgeEnabled = isApp ? false : values.saveBridgeEnabled;
    const resolvedSaveMode: SaveMode = resolvedSaveBridgeEnabled
      ? values.saveMode === 'folder'
        ? 'folder'
        : 'file'
      : 'file';

    if (formModalMode === 'edit' && formEditingItem) {
      const wasMissing = formEditingItem.isMissing === true;
      const launchTargetChanged =
        values.launchTarget.trim() !== formEditingItem.launchTarget.trim();

      if (launchTargetChanged) {
        await bridgeAdapter.setSimulatedGameMissing(formEditingItem.id, false);
      }

      const candidateItem: GameProject = {
        ...formEditingItem,
        itemType: resolvedItemType,
        categoryId: resolvedCategoryId,
        name: values.name,
        slug: toSafeSlug(values.name, formEditingItem.slug),
        coverDataUrl: values.coverDataUrl,
        iconDataUrl: values.iconDataUrl ?? null,
        gameSaveDir: isApp ? '' : values.gameSaveDir,
        saveFileName:
          isApp || resolvedSaveMode === 'folder' ? '' : values.saveFileName,
        storageRootDir: isApp ? '' : values.storageRootDir,
        launchTarget: values.launchTarget,
        saveBridgeEnabled: resolvedSaveBridgeEnabled,
        saveMode: resolvedSaveMode,
        updatedAt: nowIso,
      };

      const isAvailable =
        await bridgeAdapter.checkGameAvailability(candidateItem);
      const updatedItem: GameProject = {
        ...candidateItem,
        isMissing: !isAvailable,
      };

      if (isApp && formEditingItem.coverDataUrl && !values.coverDataUrl) {
        suppressedAutoIconIdsRef.current.add(updatedItem.id);
      } else if (values.coverDataUrl) {
        suppressedAutoIconIdsRef.current.delete(updatedItem.id);
      }

      await bridgeAdapter.saveGame(updatedItem);
      setGames((prev) =>
        prev.map((item) => (item.id === updatedItem.id ? updatedItem : item))
      );
      setFormModalMode(null);
      setFormEditingItemId(null);
      setFormPrefillDraft(null);
      if (wasMissing && !updatedItem.isMissing) {
        pushToast(
          isApp ? 'Програму знайдено та відновлено' : 'Гру знайдено та відновлено',
          'success'
        );
      } else {
        pushToast(
          isApp
            ? `Налаштування програми «${updatedItem.name}» збережено`
            : `Налаштування гри «${updatedItem.name}» збережено`,
          'success'
        );
      }
      return;
    }

    const newId = `${isApp ? 'app' : 'game'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: GameProject = {
      id: newId,
      slug: toSafeSlug(values.name, isApp ? 'app' : 'game'),
      name: values.name,
      itemType: resolvedItemType,
      categoryId: resolvedCategoryId,
      coverDataUrl: values.coverDataUrl,
      iconDataUrl: values.iconDataUrl ?? null,
      gameSaveDir: isApp ? '' : values.gameSaveDir,
      saveFileName:
        isApp || resolvedSaveMode === 'folder' ? '' : values.saveFileName,
      storageRootDir: isApp ? '' : values.storageRootDir,
      launchTarget: values.launchTarget,
      saveBridgeEnabled: resolvedSaveBridgeEnabled,
      saveMode: resolvedSaveMode,
      isMissing: false,
      activeProfileId: null,
      lastLaunchAt: null,
      lastSyncedMtime: null,
      lastSyncedHash: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await bridgeAdapter.saveGame(newItem);
    if (newItem.saveBridgeEnabled) {
      await bridgeAdapter.writeGameFolderFile(newItem.id, null);
    }
    setGames((prev) => [...prev, newItem]);
    setProfilesByGameId((prev) => ({ ...prev, [newItem.id]: [] }));
    setGameFolderFilesByGameId((prev) => ({ ...prev, [newItem.id]: null }));
    if (isApp) {
      setSelectedAppId(newItem.id);
    } else {
      setSelectedGameId(newItem.id);
    }
    if (activeCategoryId && newItem.categoryId === activeCategoryId) {
      setSelectedCategoryItemId(newItem.id);
    }
    setFormModalMode(null);
    setFormEditingItemId(null);
    setFormPrefillDraft(null);
    pushToast(
      isApp
        ? `Програму «${newItem.name}» додано до бібліотеки`
        : `Гру «${newItem.name}» додано до бібліотеки`,
      'success'
    );
  };

  // --- Profile CRUD ---
  const handleProfileFormSubmit = async (payload: ProfileFormSubmitPayload) => {
    if (!activeDetailGame) return;
    const nowIso = new Date().toISOString();

    if (
      profileModalState?.mode === 'rename' &&
      profileModalState.profile
    ) {
      const renamedProfile: SaveProfile = {
        ...profileModalState.profile,
        name: payload.name,
        slug: toSafeSlug(payload.name, profileModalState.profile.slug),
        note: payload.note,
        updatedAt: nowIso,
      };
      await bridgeAdapter.saveProfile(renamedProfile);
      setProfilesByGameId((prev) => ({
        ...prev,
        [activeDetailGame.id]: (prev[activeDetailGame.id] ?? []).map((p) =>
          p.id === renamedProfile.id ? renamedProfile : p
        ),
      }));
      setProfileModalState(null);
      pushToast(`Профіль «${renamedProfile.name}» оновлено`, 'success');
      return;
    }

    const newProfileId = `prof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const isFolderMode = activeDetailGame.saveMode === 'folder';
    let fileSizeBytes = 0;
    let fileHash: string | null = null;
    let mtime: number | null = null;
    let fileCount: number | undefined = isFolderMode ? 0 : undefined;
    let sourceDesc = 'порожній слот';

    if (payload.sourceMode === 'import_game_folder' && activeDetailFolderFile) {
      fileSizeBytes = activeDetailFolderFile.fileSizeBytes;
      fileHash = activeDetailFolderFile.fileHash;
      mtime = activeDetailFolderFile.mtime;
      fileCount =
        typeof activeDetailFolderFile.fileCount === 'number'
          ? activeDetailFolderFile.fileCount
          : isFolderMode
            ? 1
            : undefined;
      sourceDesc = isFolderMode
        ? `імпорт папки (${formatFileCount(fileCount ?? 1)}, ${shortHash(fileHash)})`
        : `імпорт із папки гри (${shortHash(fileHash)})`;
    } else if (payload.sourceMode === 'upload_pc_file' && payload.uploadedFile) {
      fileSizeBytes = payload.uploadedFile.fileSizeBytes;
      fileHash = payload.uploadedFile.fileHash;
      mtime = payload.uploadedFile.mtime;
      fileCount =
        typeof payload.uploadedFile.fileCount === 'number'
          ? payload.uploadedFile.fileCount
          : isFolderMode
            ? 1
            : undefined;
      sourceDesc = isFolderMode
        ? `файли із ПК (${formatFileCount(fileCount ?? 1)}, ${shortHash(fileHash)})`
        : `файл із ПК (${shortHash(fileHash)})`;
    }

    const createdProfile: SaveProfile = {
      id: newProfileId,
      gameId: activeDetailGame.id,
      slug: toSafeSlug(payload.name, 'profile'),
      name: payload.name,
      note: payload.note,
      updatedAt: nowIso,
      lastLaunchAt: null,
      fileSizeBytes,
      fileHash,
      mtime,
      ...(typeof fileCount === 'number' ? { fileCount } : {}),
    };

    await bridgeAdapter.saveProfile(createdProfile);

    // If this was imported directly from game folder and the game had no active profile yet,
    // link it cleanly as active & synced.
    let updatedGame = activeDetailGame;
    if (
      payload.sourceMode === 'import_game_folder' &&
      activeDetailFolderFile &&
      !activeDetailGame.activeProfileId
    ) {
      updatedGame = {
        ...activeDetailGame,
        activeProfileId: createdProfile.id,
        lastSyncedMtime: activeDetailFolderFile.mtime,
        lastSyncedHash: activeDetailFolderFile.fileHash,
        updatedAt: nowIso,
      };
      await bridgeAdapter.saveGame(updatedGame);
      if (activeDetailFolderFile.isExternalUnknown) {
        const cleanFile: VirtualSaveFile = {
          ...activeDetailFolderFile,
          isExternalUnknown: false,
        };
        await bridgeAdapter.writeGameFolderFile(activeDetailGame.id, cleanFile);
        setGameFolderFilesByGameId((prev) => ({
          ...prev,
          [activeDetailGame.id]: cleanFile,
        }));
      }
      setGames((prev) =>
        prev.map((g) => (g.id === updatedGame.id ? updatedGame : g))
      );
    }

    await bridgeAdapter.addLog({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      gameId: activeDetailGame.id,
      gameName: activeDetailGame.name,
      type: 'profile_created',
      message: `Створено профіль «${createdProfile.name}» (${sourceDesc})`,
      timestamp: Date.now(),
    });

    setProfilesByGameId((prev) => ({
      ...prev,
      [activeDetailGame.id]: [
        createdProfile,
        ...(prev[activeDetailGame.id] ?? []),
      ],
    }));
    setSelectedProfileByGame((prev) => ({
      ...prev,
      [activeDetailGame.id]: createdProfile.id,
    }));
    await refreshBackupsAndLogs();
    setProfileModalState(null);
    pushToast(`Профіль «${createdProfile.name}» створено`, 'success');
  };

  // --- Smart Delete Game / App Executor ---
  const handleConfirmSmartDelete = async (options: DeleteGameOptions) => {
    if (!deleteGameTarget) return;
    const targetItem = deleteGameTarget;
    const isApp = targetItem.itemType === 'app';

    await bridgeAdapter.deleteGame(targetItem.id, options);
    const remainingItems = games.filter((g) => g.id !== targetItem.id);
    const remainingInLibrary = sortGames(
      remainingItems.filter((item) =>
        isApp ? item.itemType === 'app' : item.itemType !== 'app'
      ),
      settings.librarySort
    );

    setGames(remainingItems);
    setProfilesByGameId((prev) => {
      const next = { ...prev };
      delete next[targetItem.id];
      return next;
    });
    setGameFolderFilesByGameId((prev) => {
      const next = { ...prev };
      delete next[targetItem.id];
      return next;
    });
    setSelectedProfileByGame((prev) => {
      const next = { ...prev };
      delete next[targetItem.id];
      return next;
    });
    if (isApp) {
      setSelectedAppId(remainingInLibrary[0]?.id ?? null);
    } else {
      setSelectedGameId(remainingInLibrary[0]?.id ?? null);
    }
    if (selectedCategoryItemId === targetItem.id) {
      const nextCategoryItem = activeCategoryId
        ? sortGames(
            remainingItems.filter((item) => item.categoryId === activeCategoryId),
            settings.librarySort
          )[0]
        : null;
      setSelectedCategoryItemId(nextCategoryItem?.id ?? null);
    }
    if (settings.directOverlayCustomItemIds.includes(targetItem.id)) {
      const cleanedSettings: AppSettings = {
        ...settings,
        directOverlayCustomItemIds: settings.directOverlayCustomItemIds.filter(
          (id) => id !== targetItem.id
        ),
      };
      const saved = await bridgeAdapter.saveSettings(cleanedSettings);
      setSettings(saved);
    }
    setDeleteGameTarget(null);
    setFormModalMode(null);
    setFormEditingItemId(null);
    setFormPrefillDraft(null);
    await refreshBackupsAndLogs();

    pushToast(
      isApp
        ? `Програму «${targetItem.name}» видалено з Project Siena`
        : options.deleteFilesAndBackups
          ? `Гру «${targetItem.name}» та всі її дані й бекапи видалено`
          : `Гру «${targetItem.name}» видалено з Project Siena (дані та бекапи збережено)`,
      'info'
    );
  };

  // --- ConfirmModal Executor (Delete Profile / Restore & Delete Backup / Clear Logs) ---
  const handleConfirmDialogAction = async () => {
    if (!confirmDialog) return;

    if (confirmDialog.type === 'delete_profile') {
      const { game, profile } = confirmDialog;
      await bridgeAdapter.deleteProfile(profile.id);

      const remainingProfiles = (profilesByGameId[game.id] ?? []).filter(
        (p) => p.id !== profile.id
      );

      if (game.activeProfileId === profile.id) {
        const updatedGame: GameProject = {
          ...game,
          activeProfileId: null,
          lastSyncedMtime: null,
          lastSyncedHash: null,
          updatedAt: new Date().toISOString(),
        };
        await bridgeAdapter.saveGame(updatedGame);
        setGames((prev) =>
          prev.map((g) => (g.id === updatedGame.id ? updatedGame : g))
        );
      }

      await bridgeAdapter.addLog({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        gameId: game.id,
        gameName: game.name,
        type: 'profile_deleted',
        message: `Видалено профіль «${profile.name}»`,
        timestamp: Date.now(),
      });

      setProfilesByGameId((prev) => ({
        ...prev,
        [game.id]: remainingProfiles,
      }));
      setSelectedProfileByGame((prev) => {
        const next = { ...prev };
        if (next[game.id] === profile.id) {
          if (remainingProfiles[0]) {
            next[game.id] = remainingProfiles[0].id;
          } else {
            delete next[game.id];
          }
        }
        return next;
      });
      await refreshBackupsAndLogs();
      setConfirmDialog(null);
      pushToast(`Профіль «${profile.name}» видалено`, 'info');
      return;
    }

    if (confirmDialog.type === 'restore_backup') {
      const { backup } = confirmDialog;
      setIsRestoringBackup(true);
      try {
        const res = await bridgeAdapter.restoreBackup(backup.id);
        setGames((prev) =>
          prev.map((g) => (g.id === res.game.id ? res.game : g))
        );
        setProfilesByGameId((prev) => ({
          ...prev,
          [res.game.id]: res.profiles,
        }));
        setGameFolderFilesByGameId((prev) => ({
          ...prev,
          [res.game.id]: res.gameFolderFile,
        }));
        if (res.restoredProfile) {
          setSelectedProfileByGame((prev) => ({
            ...prev,
            [res.game.id]: res.restoredProfile!.id,
          }));
        }
        await refreshBackupsAndLogs();
        setConfirmDialog(null);
        pushToast(
          res.restoredProfile
            ? `Бекап відновлено для «${res.game.name}»`
            : `Бекап відновлено для «${res.game.name}» (вихідний профіль відсутній)`,
          'success'
        );
      } catch (err) {
        pushToast(formatBridgeError(err), 'error');
      } finally {
        setIsRestoringBackup(false);
      }
      return;
    }

    if (confirmDialog.type === 'delete_backup') {
      const { backup } = confirmDialog;
      await bridgeAdapter.deleteBackup(backup.id);
      await refreshBackupsAndLogs();
      setConfirmDialog(null);
      pushToast(`Бекап для «${backup.gameName}» видалено`, 'info');
      return;
    }

    if (confirmDialog.type === 'delete_category') {
      const { category } = confirmDialog;
      await bridgeAdapter.deleteCategory(category.id);
      setCategories((prev) => prev.filter((c) => c.id !== category.id));
      setGames((prev) =>
        prev.map((item) =>
          item.categoryId === category.id ? { ...item, categoryId: null } : item
        )
      );
      const needsSettingsCleanup =
        settings.startupCategoryId === category.id ||
        settings.overlayLeftCategoryIds.includes(category.id) ||
        settings.overlayRightCategoryIds.includes(category.id) ||
        settings.directOverlayCategoryId === category.id;
      if (needsSettingsCleanup) {
        const cleanedSettings: AppSettings = {
          ...settings,
          startupCategoryId:
            settings.startupCategoryId === category.id
              ? null
              : settings.startupCategoryId,
          overlayLeftCategoryIds: settings.overlayLeftCategoryIds.filter(
            (id) => id !== category.id
          ),
          overlayRightCategoryIds: settings.overlayRightCategoryIds.filter(
            (id) => id !== category.id
          ),
          directOverlayCategoryId:
            settings.directOverlayCategoryId === category.id
              ? BUILTIN_GAMES_CATEGORY_ID
              : settings.directOverlayCategoryId,
        };
        const saved = await bridgeAdapter.saveSettings(cleanedSettings);
        setSettings(saved);
      }
      if (activeCategoryId === category.id) {
        setActiveCategoryId(null);
        setSelectedCategoryItemId(null);
        setSearchQuery('');
      }
      setConfirmDialog(null);
      pushToast(
        `Категорію «${category.name}» видалено (ігри та програми збережено)`,
        'info'
      );
      return;
    }

    if (confirmDialog.type === 'clear_logs') {
      await bridgeAdapter.clearLogs();
      setLogs([]);
      setConfirmDialog(null);
      pushToast('Журнал операцій очищено', 'info');
      return;
    }

    if (confirmDialog.type === 'batch_delete_games') {
      const idSet = new Set(confirmDialog.ids);
      for (const id of confirmDialog.ids) {
        await bridgeAdapter.deleteGame(id, { deleteFilesAndBackups: false });
      }
      setGames((prev) => prev.filter((g) => !idSet.has(g.id)));
      setMultiSelectedIds([]);
      setConfirmDialog(null);
      pushToast(`Видалено елементів: ${confirmDialog.ids.length}`, 'info');
    }
  };

  // --- Save Bridge Engine Handlers ---
  const handleManualSyncNow = async () => {
    if (!activeDetailGame || isSyncing) return;
    setIsSyncing(true);
    try {
      const res = await executeManualSyncBack({
        adapter: bridgeAdapter,
        game: activeDetailGame,
        profiles: activeDetailProfiles,
      });
      setGames((prev) =>
        prev.map((g) => (g.id === res.game.id ? res.game : g))
      );
      setProfilesByGameId((prev) => ({
        ...prev,
        [res.game.id]: res.profiles,
      }));
      setGameFolderFilesByGameId((prev) => ({
        ...prev,
        [res.game.id]: res.gameFolderFile,
      }));
      await refreshBackupsAndLogs();
      pushToast(
        `Прогрес синхронізовано у «${res.syncedProfile.name}»`,
        'success'
      );
    } catch (err) {
      pushToast(formatBridgeError(err), 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const runSwapAndLaunch = async (
    game: GameProject,
    targetProfile: SaveProfile,
    conflictResolution?: ConflictResolutionAction
  ) => {
    setIsLaunching(true);
    try {
      const result = await executeSwapAndLaunch({
        adapter: bridgeAdapter,
        game,
        profiles: profilesByGameId[game.id] ?? [],
        targetProfile,
        settings,
        conflictResolution,
      });

      if (result.status === 'conflict_required') {
        setPendingConflict({
          game,
          targetProfile,
          gameFolderFile: result.gameFolderFile,
          activeProfile: result.activeProfile,
        });
        return;
      }

      setGames((prev) =>
        prev.map((g) => (g.id === result.game.id ? result.game : g))
      );
      setProfilesByGameId((prev) => ({
        ...prev,
        [result.game.id]: result.profiles,
      }));
      setGameFolderFilesByGameId((prev) => ({
        ...prev,
        [result.game.id]: result.gameFolderFile,
      }));
      setSelectedProfileByGame((prev) => ({
        ...prev,
        [result.game.id]: targetProfile.id,
      }));
      setPendingConflict(null);
      await refreshBackupsAndLogs();

      pushToast(
        `Запуск ${result.game.name} • Профіль «${targetProfile.name}»`,
        'success'
      );
    } catch (err) {
      pushToast(formatBridgeError(err), 'error');
    } finally {
      setIsLaunching(false);
    }
  };

  const runDirectLauncherLaunch = useCallback(
    async (item: GameProject) => {
      setIsLaunching(true);
      try {
        const nowIso = new Date().toISOString();
        const isApp = item.itemType === 'app';
        const updatedItem: GameProject = {
          ...item,
          lastLaunchAt: nowIso,
          updatedAt: nowIso,
        };
        await bridgeAdapter.saveGame(updatedItem);
        await bridgeAdapter.launchGame(updatedItem);
        await bridgeAdapter.addLog({
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          gameId: updatedItem.id,
          gameName: updatedItem.name,
          type: 'launch',
          message: isApp
            ? `Запуск програми «${updatedItem.name}»`
            : `Прямий запуск ${updatedItem.name} (режим лаунчера)`,
          timestamp: Date.now(),
        });
        setGames((prev) =>
          prev.map((g) => (g.id === updatedItem.id ? updatedItem : g))
        );
        await refreshBackupsAndLogs();
        pushToast(`Запуск ${updatedItem.name}`, 'success');
      } catch (err) {
        pushToast(formatBridgeError(err), 'error');
      } finally {
        setIsLaunching(false);
      }
    },
    [pushToast, refreshBackupsAndLogs]
  );

  const handleLaunchClick = useCallback(
    (_willSwap: boolean, targetProfile: SaveProfile | null) => {
      if (!activeSelectedItem) return;
      const isApp = activeSelectedItem.itemType === 'app';
      if (activeSelectedItem.isMissing) {
        pushToast(
          isApp
            ? 'Програма відсутня на диску. Вкажіть новий шлях або видаліть запис.'
            : 'Гра відсутня на диску. Вкажіть новий шлях або відновіть її.',
          'warning'
        );
        return;
      }
      if (isApp || activeSelectedItem.saveBridgeEnabled === false) {
        void runDirectLauncherLaunch(activeSelectedItem);
        return;
      }
      if (!targetProfile) {
        pushToast('Спочатку створіть профіль збереження для цієї гри', 'warning');
        return;
      }
      void runSwapAndLaunch(activeSelectedItem, targetProfile);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeSelectedItem, profilesByGameId, settings, runDirectLauncherLaunch]
  );

  const handleDoubleClickGame = useCallback(
    async (item: GameProject): Promise<void> => {
      const isApp = item.itemType === 'app';
      if (isApp) {
        setSelectedAppId(item.id);
      } else {
        setSelectedGameId(item.id);
      }
      if (isInsideCategoryView) {
        setSelectedCategoryItemId(item.id);
      }
      if (item.isMissing) {
        pushToast(
          isApp
            ? 'Програма відсутня на диску. Вкажіть новий шлях або видаліть запис.'
            : 'Гра відсутня на диску. Вкажіть новий шлях або відновіть її.',
          'warning'
        );
        return;
      }
      if (isLaunching) {
        return;
      }
      if (isApp || item.saveBridgeEnabled === false) {
        await runDirectLauncherLaunch(item);
        return;
      }
      let gameProfiles = profilesByGameId[item.id];
      if (!gameProfiles) {
        gameProfiles = await bridgeAdapter.listProfiles(item.id);
        setProfilesByGameId((prev) => ({ ...prev, [item.id]: gameProfiles! }));
      }
      const preferredId =
        selectedProfileByGame[item.id] ??
        item.activeProfileId ??
        gameProfiles[0]?.id ??
        null;
      const targetProfile =
        gameProfiles.find((p) => p.id === preferredId) ?? null;
      if (!targetProfile) {
        pushToast('Спочатку створіть профіль збереження для цієї гри', 'warning');
        return;
      }
      await runSwapAndLaunch(item, targetProfile);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      isInsideCategoryView,
      isLaunching,
      profilesByGameId,
      selectedProfileByGame,
      settings,
      runDirectLauncherLaunch,
      pushToast,
    ]
  );

  const handleDropShortcut = useCallback(
    async (
      payload: DroppedShortcutPayload,
      itemType: LibraryItemType,
      categoryId: string | null = null
    ) => {
      setIslandExpanded(false);
      if (categoryId) {
        const key = payload.launchTarget.trim().toLowerCase();
        const existing = key
          ? games.find((g) => g.launchTarget.trim().toLowerCase() === key)
          : undefined;
        if (existing) {
          if (existing.categoryId === categoryId) {
            pushToast(
              `«${existing.name}» уже є в цій категорії.`,
              'info'
            );
            return;
          }
          const updated = await bridgeAdapter.saveGame({
            ...existing,
            categoryId,
            updatedAt: new Date().toISOString(),
          });
          setGames((prev) =>
            prev.map((entry) => (entry.id === updated.id ? updated : entry))
          );
          setSelectedCategoryItemId(updated.id);
          pushToast(`Додано «${updated.name}» до категорії`, 'success');
          return;
        }
      }

      setFormEditingItemId(null);
      setFormItemType(itemType);
      setFormPrefillDraft({
        launchTarget: payload.launchTarget,
        name: payload.suggestedName,
        saveBridgeEnabled: false,
        autoLookupCover: true,
        categoryId,
        extractedIconDataUrl: payload.extractedIconDataUrl ?? null,
      });
      setFormModalMode('create');
    },
    [games, pushToast]
  );

  const handleDropShortcutsBatch = useCallback(
    async (
      payloads: DroppedShortcutPayload[],
      itemType: LibraryItemType,
      categoryId: string | null = null
    ) => {
      setIslandExpanded(false);
      if (payloads.length === 0) return;

      const existingByTarget = new Map<string, GameProject>();
      for (const g of games) {
        const key = g.launchTarget.trim().toLowerCase();
        if (key && !existingByTarget.has(key)) {
          existingByTarget.set(key, g);
        }
      }

      const uniquePayloads: DroppedShortcutPayload[] = [];
      const reassignedItems: GameProject[] = [];
      const seenBatchKeys = new Set<string>();
      let skippedCount = 0;

      for (const payload of payloads) {
        const key = payload.launchTarget.trim().toLowerCase();
        if (!key || seenBatchKeys.has(key)) {
          skippedCount += 1;
          continue;
        }
        seenBatchKeys.add(key);

        const existing = existingByTarget.get(key);
        if (existing) {
          if (categoryId && existing.categoryId !== categoryId) {
            reassignedItems.push(existing);
          } else {
            skippedCount += 1;
          }
          continue;
        }

        uniquePayloads.push(payload);
      }

      if (uniquePayloads.length === 0 && reassignedItems.length === 0) {
        pushToast(
          categoryId
            ? 'Усі перетягнуті елементи вже є в цій категорії.'
            : 'Усі перетягнуті елементи вже є в бібліотеці.',
          'info'
        );
        return;
      }

      const savedReassigned: GameProject[] = [];
      if (reassignedItems.length > 0) {
        const nowIso = new Date().toISOString();
        for (const existing of reassignedItems) {
          const saved = await bridgeAdapter.saveGame({
            ...existing,
            categoryId,
            updatedAt: nowIso,
          });
          savedReassigned.push(saved);
        }
      }

      if (uniquePayloads.length >= 3) {
        pushToast(
          `Додавання ${uniquePayloads.length} ${itemType === 'app' ? 'програм' : 'ігор'}...`,
          'info'
        );
      }

      const createdItems: GameProject[] = [];
      for (let i = 0; i < uniquePayloads.length; i += 1) {
        const payload = uniquePayloads[i];
        const baseFileName = payload.launchTarget
          .replace(/^["']|["']$/g, '')
          .split(/[\\/]/)
          .pop()
          ?.replace(/\.(lnk|exe|url|bat|cmd)$/i, '')
          .trim();
        const name = (payload.suggestedName || baseFileName || 'Новий елемент').trim();

        let coverDataUrl: string | null = payload.extractedIconDataUrl ?? null;
        if (!coverDataUrl) {
          try {
            if (itemType === 'app') {
              coverDataUrl = await appIconLookupAdapter.autoResolveAppIcon(
                payload.launchTarget,
                name
              );
            } else {
              const candidates = await coverLookupAdapter.searchCovers(name);
              if (candidates.length > 0) {
                coverDataUrl = await coverLookupAdapter.resolveCoverDataUrl(
                  candidates[0]
                );
              }
            }
          } catch {
            // Keep null fallback cover
          }
        }

        let extractedRawIcon: string | null = payload.extractedIconDataUrl ?? null;
        if (!extractedRawIcon && payload.launchTarget.trim() && window.sienaDesktop?.covers?.extractAppIcon) {
          try {
            extractedRawIcon = await window.sienaDesktop.covers.extractAppIcon(payload.launchTarget.trim());
          } catch {
            // Ignore
          }
        }

        const nowIso = new Date().toISOString();
        const id = `${itemType}-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
        const newItem: GameProject = {
          id,
          slug: toSafeSlug(name, itemType),
          name,
          itemType,
          categoryId,
          coverDataUrl,
          iconDataUrl: extractedRawIcon,
          gameSaveDir: '',
          saveFileName: '',
          storageRootDir: settings.defaultStorageRootDir,
          launchTarget: payload.launchTarget,
          saveBridgeEnabled: false,
          saveMode: 'file',
          isMissing: false,
          activeProfileId: null,
          lastLaunchAt: null,
          lastSyncedMtime: null,
          lastSyncedHash: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const saved = await bridgeAdapter.saveGame(newItem);
        createdItems.push(saved);
      }

      if (savedReassigned.length > 0 || createdItems.length > 0) {
        const reassignedById = new Map(
          savedReassigned.map((entry) => [entry.id, entry])
        );
        setGames((prev) => [
          ...prev.map((entry) => reassignedById.get(entry.id) ?? entry),
          ...createdItems,
        ]);
        const lastItem =
          createdItems[createdItems.length - 1] ??
          savedReassigned[savedReassigned.length - 1];
        if (lastItem) {
          if (categoryId) {
            setSelectedCategoryItemId(lastItem.id);
          } else if (itemType === 'app') {
            setSelectedAppId(lastItem.id);
          } else {
            setSelectedGameId(lastItem.id);
          }
        }
      }

      const noun = itemType === 'app' ? 'програм' : 'ігор';
      const parts: string[] = [];
      if (createdItems.length > 0) {
        parts.push(`Додано ${noun}: ${createdItems.length}`);
      }
      if (savedReassigned.length > 0) {
        parts.push(`Прив'язано до категорії: ${savedReassigned.length}`);
      }
      if (skippedCount > 0) {
        parts.push(`пропущено дублікатів: ${skippedCount}`);
      }
      pushToast(parts.join(' • '), 'success');
    },
    [games, pushToast, settings.defaultStorageRootDir]
  );

  const handleOpenSaveFolder = useCallback(
    async (game: GameProject) => {
      await bridgeAdapter.openSaveFolder(game);
      if (!bridgeAdapter.isNative) {
        pushToast(
          `Папка сейвів: ${game.gameSaveDir} (у .exe відкриється у Провіднику)`,
          'info'
        );
      }
    },
    [pushToast]
  );

  const handleRecheckAvailability = useCallback(
    async (item: GameProject) => {
      setIsCheckingAvailability(true);
      const isApp = item.itemType === 'app';
      try {
        const isAvailable = await bridgeAdapter.checkGameAvailability(item);
        const updatedItem: GameProject = {
          ...item,
          isMissing: !isAvailable,
        };
        await bridgeAdapter.saveGame(updatedItem);
        setGames((prev) =>
          prev.map((entry) =>
            entry.id === updatedItem.id ? updatedItem : entry
          )
        );
        if (isAvailable) {
          pushToast(
            isApp
              ? 'Програму знайдено та відновлено'
              : 'Гру знайдено та відновлено',
            'success'
          );
        } else {
          pushToast(
            isApp
              ? 'Програму досі не знайдено за вказаним шляхом'
              : 'Гру досі не знайдено за вказаним шляхом',
            'warning'
          );
        }
      } finally {
        setIsCheckingAvailability(false);
      }
    },
    [pushToast]
  );

  const handleBatchRelocateShortcuts = useCallback(
    async (targetItems: GameProject[]) => {
      if (isRelocatingShortcuts || targetItems.length === 0) return;
      const folderPath = await dialogAdapter.pickFolder();
      if (!folderPath) return;

      setIsRelocatingShortcuts(true);
      try {
        const filesInFolder =
          (await dialogAdapter.listShortcutFilesInFolder?.(folderPath)) ?? [];
        if (filesInFolder.length === 0) {
          pushToast(
            'У вибраній папці не знайдено ярликів або файлів запуску (.lnk, .url, .exe)',
            'warning'
          );
          return;
        }

        const { updatedItems, unmatchedCount } = relocateCategoryLaunchTargets(
          targetItems,
          filesInFolder
        );

        if (updatedItems.length === 0) {
          pushToast(
            'У вибраній папці не знайдено відповідних ярликів для цієї категорії',
            'info'
          );
          return;
        }

        const savedById = new Map<string, GameProject>();
        let restoredCount = 0;

        for (const { item, nextLaunchTarget } of updatedItems) {
          await bridgeAdapter.setSimulatedGameMissing(item.id, false);
          const candidate: GameProject = {
            ...item,
            launchTarget: nextLaunchTarget,
          };
          const isAvailable =
            await bridgeAdapter.checkGameAvailability(candidate);
          const saved = await bridgeAdapter.saveGame({
            ...candidate,
            isMissing: !isAvailable,
          });
          savedById.set(saved.id, saved);
          if (isAvailable) {
            restoredCount += 1;
          }
        }

        setGames((prev) =>
          prev.map((entry) => savedById.get(entry.id) ?? entry)
        );

        const summary =
          unmatchedCount > 0
            ? `Переприв'язано: ${restoredCount} • Не знайдено: ${unmatchedCount}`
            : `Успішно переприв'язано ярликів: ${restoredCount}`;
        pushToast(summary, restoredCount > 0 ? 'success' : 'warning');
      } finally {
        setIsRelocatingShortcuts(false);
      }
    },
    [isRelocatingShortcuts, pushToast]
  );

  const handleBatchAssignCategory = useCallback(
    async (ids: string[], categoryId: string | null) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const targets = games.filter((g) => idSet.has(g.id));
      const updatedMap = new Map<string, GameProject>();
      const nowIso = new Date().toISOString();
      for (const item of targets) {
        const saved = await bridgeAdapter.saveGame({
          ...item,
          categoryId,
          updatedAt: nowIso,
        });
        updatedMap.set(saved.id, saved);
      }
      setGames((prev) => prev.map((g) => updatedMap.get(g.id) ?? g));
      setMultiSelectedIds([]);
      const catName = categoryId
        ? categories.find((c) => c.id === categoryId)?.name ?? 'категорії'
        : 'Без категорії';
      pushToast(
        categoryId
          ? `Переміщено ${updatedMap.size} ел. до «${catName}»`
          : `Знято категорію для ${updatedMap.size} ел.`,
        'success'
      );
    },
    [categories, games, pushToast]
  );

  const handleBatchExtractIcons = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const targets = games.filter((g) => idSet.has(g.id));
      pushToast(`Підтягування іконок (${targets.length})...`, 'info');
      const updatedMap = new Map<string, GameProject>();
      const nowIso = new Date().toISOString();
      for (const item of targets) {
        const rawNative =
          item.launchTarget.trim() &&
          window.sienaDesktop?.covers?.extractAppIcon
            ? await window.sienaDesktop.covers.extractAppIcon(
                item.launchTarget.trim()
              )
            : null;
        const resolved =
          rawNative ||
          (await appIconLookupAdapter.autoResolveAppIcon(
            item.launchTarget,
            item.name
          ));
        if (resolved) {
          const saved = await bridgeAdapter.saveGame({
            ...item,
            iconDataUrl: resolved,
            updatedAt: nowIso,
          });
          updatedMap.set(saved.id, saved);
        }
      }
      if (updatedMap.size > 0) {
        setGames((prev) => prev.map((g) => updatedMap.get(g.id) ?? g));
      }
      setMultiSelectedIds([]);
      pushToast(
        updatedMap.size > 0
          ? `Підтягнуто іконок: ${updatedMap.size} з ${targets.length}`
          : 'Не вдалося витягти іконки для вибраних ярликів',
        updatedMap.size > 0 ? 'success' : 'warning'
      );
    },
    [games, pushToast]
  );

  const handleToggleSimulatedMissing = useCallback(
    async (item: GameProject) => {
      const nextMissing = !item.isMissing;
      const isApp = item.itemType === 'app';
      await bridgeAdapter.setSimulatedGameMissing(item.id, nextMissing);
      setGames((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, isMissing: nextMissing } : entry
        )
      );
      pushToast(
        nextMissing
          ? `Зімітовано відсутність «${item.name}» на диску`
          : isApp
            ? `Програму «${item.name}» повернуто на диск`
            : `Гру «${item.name}» повернуто на диск`,
        nextMissing ? 'warning' : 'success'
      );
    },
    [pushToast]
  );

  // Global desktop keyboard shortcuts (strictly layout-independent via e.code)
  useEffect(() => {
    const hasOpenModal =
      deleteGameTarget !== null ||
      confirmDialog !== null ||
      pendingConflict !== null ||
      profileModalState !== null ||
      categoryModalState !== null ||
      formModalMode !== null;

    const isDirectLaunchItem =
      activeSelectedItem?.itemType === 'app' ||
      activeSelectedItem?.saveBridgeEnabled === false;
    const isGameDetailView = activeView === 'library' || isInsideCategoryView;
    const selectedTargetProfile =
      !isGameDetailView || isDirectLaunchItem || !activeDetailGame
        ? null
        : activeDetailProfiles.find((p) => p.id === selectedProfileId) ?? null;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isStandaloneOverlay) {
        return;
      }

      const isTyping =
        isEditableElement(document.activeElement) || isEditableElement(e.target);

      if (
        settings.overlayEnabled &&
        !isTyping &&
        !hasOpenModal &&
        matchesOverlayShortcut(e, settings.overlayShortcut)
      ) {
        e.preventDefault();
        setIslandExpanded(false);
        setActiveOverlayMode((prev) =>
          prev === 'vertical_line' ? null : 'vertical_line'
        );
        return;
      }

      if (
        settings.directOverlayEnabled &&
        !isTyping &&
        !hasOpenModal &&
        matchesOverlayShortcut(e, settings.directOverlayShortcut)
      ) {
        e.preventDefault();
        setIslandExpanded(false);
        setActiveDirectOverlayCategoryOverride(null);
        setActiveOverlayMode((prev) =>
          prev === 'direct_dock' && activeDirectOverlayCategoryOverride === null
            ? null
            : 'direct_dock'
        );
        return;
      }

      if (!isTyping && !hasOpenModal) {
        const categoryTarget = resolveCategoryShortcutTarget(
          e,
          categories,
          settings.builtInCategoryShortcuts
        );
        if (categoryTarget) {
          e.preventDefault();
          const targetCatId =
            categoryTarget.kind === 'games'
              ? BUILTIN_GAMES_CATEGORY_ID
              : categoryTarget.kind === 'apps'
                ? BUILTIN_APPS_CATEGORY_ID
                : categoryTarget.categoryId;
          setIslandExpanded(false);
          if (
            activeOverlayMode === 'direct_dock' &&
            activeDirectOverlayCategoryOverride === targetCatId
          ) {
            setActiveOverlayMode(null);
            setActiveDirectOverlayCategoryOverride(null);
          } else {
            setActiveDirectOverlayCategoryOverride(targetCatId);
            setActiveOverlayMode('direct_dock');
          }
          return;
        }
      }

      if (activeOverlayMode !== null) {
        return;
      }

      const command = resolveKeyboardShortcut(e, {
        activeView,
        hasOpenModal,
        isIslandExpanded: islandExpanded,
        hasSearchQuery: searchQuery.trim().length > 0,
        hasActiveCategory: isInsideCategoryView,
        hasSelectedGameAndProfile: Boolean(
          activeSelectedItem &&
            !activeSelectedItem.isMissing &&
            (isDirectLaunchItem || selectedTargetProfile)
        ),
        profileCount:
          !isGameDetailView || isDirectLaunchItem || !activeDetailGame
            ? 0
            : activeDetailProfiles.length,
        isEditableTarget: isTyping,
      });

      if (!command) {
        return;
      }

      e.preventDefault();

      switch (command.type) {
        case 'hub_open_view': {
          handleSelectView(command.view);
          break;
        }
        case 'focus_search': {
          if (
            activeView !== 'library' &&
            activeView !== 'apps' &&
            !isInsideCategoryView
          ) {
            handleSelectView('library');
            window.setTimeout(() => {
              searchInputRef.current?.focus();
              searchInputRef.current?.select();
            }, 0);
          } else {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          }
          break;
        }
        case 'open_add_game': {
          setIslandExpanded(false);
          if (activeView === 'categories' && !activeCategory) {
            setCategoryModalState({ mode: 'create', category: null });
            break;
          }
          setFormEditingItemId(null);
          setFormItemType(
            isInsideCategoryView && activeCategory
              ? activeCategory.defaultItemType
              : activeView === 'apps'
                ? 'app'
                : 'game'
          );
          setFormPrefillDraft(null);
          setFormModalMode('create');
          break;
        }
        case 'launch_game': {
          if (activeSelectedItem && !activeSelectedItem.isMissing && !isLaunching) {
            if (isDirectLaunchItem) {
              handleLaunchClick(false, null);
            } else if (selectedTargetProfile) {
              handleLaunchClick(
                selectedTargetProfile.id !== activeSelectedItem.activeProfileId,
                selectedTargetProfile
              );
            }
          }
          break;
        }
        case 'select_profile': {
          if (!isGameDetailView || isDirectLaunchItem) break;
          const target = activeDetailProfiles[command.index];
          if (activeDetailGame && target) {
            setSelectedProfileByGame((prev) => ({
              ...prev,
              [activeDetailGame.id]: target.id,
            }));
          }
          break;
        }
        case 'escape': {
          if (deleteGameTarget !== null) {
            setDeleteGameTarget(null);
          } else if (confirmDialog !== null) {
            setConfirmDialog(null);
          } else if (pendingConflict !== null) {
            setPendingConflict(null);
          } else if (profileModalState !== null) {
            setProfileModalState(null);
          } else if (categoryModalState !== null) {
            setCategoryModalState(null);
          } else if (formModalMode !== null) {
            setFormModalMode(null);
            setFormEditingItemId(null);
            setFormPrefillDraft(null);
          } else if (islandExpanded) {
            setIslandExpanded(false);
          } else if (searchQuery.length > 0) {
            setSearchQuery('');
          } else if (isInsideCategoryView) {
            handleBackToCategories();
          }
          break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeView,
    activeCategory,
    isInsideCategoryView,
    isStandaloneOverlay,
    activeOverlayMode,
    settings.overlayEnabled,
    settings.overlayShortcut,
    settings.directOverlayEnabled,
    settings.directOverlayShortcut,
    settings.builtInCategoryShortcuts,
    activeDirectOverlayCategoryOverride,
    categories,
    deleteGameTarget,
    confirmDialog,
    pendingConflict,
    profileModalState,
    categoryModalState,
    formModalMode,
    islandExpanded,
    searchQuery,
    activeSelectedItem,
    activeDetailGame,
    activeDetailProfiles,
    selectedProfileId,
    isLaunching,
    handleLaunchClick,
    handleSelectView,
    handleBackToCategories,
  ]);

  const handleResolveConflict = async (
    resolution: ConflictResolutionAction
  ) => {
    if (!pendingConflict) return;
    await runSwapAndLaunch(
      pendingConflict.game,
      pendingConflict.targetProfile,
      resolution
    );
  };

  // --- Web-Sandbox Simulator Handlers ---
  const handleSimulateGameSave = async () => {
    if (!activeDetailGame) return;
    const updatedFile = await bridgeAdapter.simulateGameSaveUpdate(
      activeDetailGame.id
    );
    // Ensure lastLaunchAt is present so analyzeGameFolderState recognizes expected game session
    if (!activeDetailGame.lastLaunchAt) {
      const updatedGame: GameProject = {
        ...activeDetailGame,
        lastLaunchAt: new Date().toISOString(),
      };
      await bridgeAdapter.saveGame(updatedGame);
      setGames((prev) =>
        prev.map((g) => (g.id === updatedGame.id ? updatedGame : g))
      );
    }
    setGameFolderFilesByGameId((prev) => ({
      ...prev,
      [activeDetailGame.id]: updatedFile,
    }));
    pushToast(
      `Зімітовано збереження гри (${shortHash(updatedFile.fileHash)})`,
      'info'
    );
  };

  const handleSimulateExternalUnknown = async () => {
    if (!activeDetailGame) return;
    const foreignFile = await bridgeAdapter.simulateExternalUnknownFile(
      activeDetailGame.id
    );
    setGameFolderFilesByGameId((prev) => ({
      ...prev,
      [activeDetailGame.id]: foreignFile,
    }));
    pushToast(
      activeDetailGame.saveMode === 'folder'
        ? `У папку гри підкладено чужі файли (${formatFileCount(foreignFile.fileCount ?? 1)}, ${shortHash(foreignFile.fileHash)})`
        : `У папку гри підкладено чужий файл (${shortHash(foreignFile.fileHash)})`,
      'warning'
    );
  };

  // --- Window & Settings Handlers ---
  const handleWindowAction = (action: 'minimize' | 'maximize' | 'close') => {
    const controls = window.sienaDesktop?.windowControls;
    if (controls) {
      controls[action]();
      return;
    }
    pushToast(
      'Керування вікном доступне у десктопній версії (Electron)',
      'info'
    );
  };

  const handleSaveSettings = async (nextSettings: AppSettings) => {
    const saved = await bridgeAdapter.saveSettings(nextSettings);
    setSettings(saved);
    void window.sienaDesktop?.overlay?.updateOverlayShortcut?.(
      saved.overlayShortcut,
      saved.overlayEnabled
    );
    void window.sienaDesktop?.overlay?.updateDirectOverlayShortcut?.(
      saved.directOverlayShortcut,
      saved.directOverlayEnabled
    );
    pushToast('Налаштування збережено', 'success');
  };

  const handleUpdateOverlaySettings = useCallback(
    async (patch: OverlaySettingsPatch) => {
      const nextSettings: AppSettings = {
        ...settings,
        ...patch,
      };
      const saved = await bridgeAdapter.saveSettings(nextSettings);
      setSettings(saved);
      void window.sienaDesktop?.overlay?.updateOverlayShortcut?.(
        saved.overlayShortcut,
        saved.overlayEnabled
      );
      void window.sienaDesktop?.overlay?.updateDirectOverlayShortcut?.(
        saved.directOverlayShortcut,
        saved.directOverlayEnabled
      );
    },
    [settings]
  );

  const handleUpdateCustomCategoryShortcut = useCallback(
    async (category: CustomCategory, shortcut: string | null) => {
      const updated: CustomCategory = {
        ...category,
        shortcut,
        updatedAt: Date.now(),
      };
      const saved = await bridgeAdapter.saveCategory(updated);
      setCategories((prev) =>
        prev.map((item) => (item.id === saved.id ? saved : item))
      );
      pushToast(
        shortcut
          ? `Гарячу клавішу для «${saved.name}» оновлено`
          : `Гарячу клавішу для «${saved.name}» прибрано`,
        shortcut ? 'success' : 'info'
      );
    },
    [pushToast]
  );

  const handleUpdateBuiltInCategoryShortcut = useCallback(
    async (kind: 'games' | 'apps', shortcut: string | null) => {
      const nextSettings: AppSettings = {
        ...settings,
        builtInCategoryShortcuts: {
          games: settings.builtInCategoryShortcuts?.games ?? null,
          apps: settings.builtInCategoryShortcuts?.apps ?? null,
          [kind]: shortcut,
        },
      };
      const saved = await bridgeAdapter.saveSettings(nextSettings);
      setSettings(saved);
      const label = kind === 'games' ? 'Ігри' : 'Програми';
      pushToast(
        shortcut
          ? `Гарячу клавішу для «${label}» оновлено`
          : `Гарячу клавішу для «${label}» прибрано`,
        shortcut ? 'success' : 'info'
      );
    },
    [settings, pushToast]
  );

  const handleUpdateBuiltInCategoryCover = useCallback(
    async (kind: 'games' | 'apps', coverDataUrl: string | null) => {
      const nextSettings: AppSettings = {
        ...settings,
        builtInCategoryCovers: {
          games: settings.builtInCategoryCovers?.games ?? null,
          apps: settings.builtInCategoryCovers?.apps ?? null,
          [kind]: coverDataUrl,
        },
      };
      const saved = await bridgeAdapter.saveSettings(nextSettings);
      setSettings(saved);
      const label = kind === 'games' ? 'Ігри' : 'Програми';
      pushToast(
        coverDataUrl
          ? `Обкладинку для категорії «${label}» оновлено`
          : `Обкладинку для категорії «${label}» скинуто до автоматичної`,
        coverDataUrl ? 'success' : 'info'
      );
    },
    [settings, pushToast]
  );

  const handleUpdateCustomCategoryCover = useCallback(
    async (category: CustomCategory, coverDataUrl: string | null) => {
      const updated: CustomCategory = {
        ...category,
        coverDataUrl,
        updatedAt: Date.now(),
      };
      await bridgeAdapter.saveCategory(updated);
      setCategories((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      pushToast(
        coverDataUrl
          ? `Обкладинку для категорії «${category.name}» оновлено`
          : `Обкладинку для категорії «${category.name}» скинуто до автоматичної`,
        coverDataUrl ? 'success' : 'info'
      );
    },
    [pushToast]
  );

  useEffect(() => {
    const unsubscribe = window.sienaDesktop?.onOpenSettings?.(() => {
      setActiveView('settings');
    });
    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  const handleOpenEditGame = useCallback((item: GameProject) => {
    setIslandExpanded(false);
    setFormEditingItemId(item.id);
    setFormItemType(item.itemType === 'app' ? 'app' : 'game');
    setFormPrefillDraft(null);
    setFormModalMode('edit');
  }, []);

  const handleCloseOverlay = useCallback(() => {
    if (isStandaloneOverlay) {
      if (window.sienaDesktop?.overlay?.closeOverlay) {
        window.sienaDesktop.overlay.closeOverlay();
      } else {
        const url = new URL(window.location.href);
        url.searchParams.delete('mode');
        url.searchParams.delete('variant');
        window.history.replaceState({}, '', url.toString());
        setStandaloneOverlayVariant(null);
      }
      return;
    }
    setActiveOverlayMode(null);
    setActiveDirectOverlayCategoryOverride(null);
  }, [isStandaloneOverlay]);

  const handleToggleDevMode = async (enabled: boolean) => {
    const nextSettings: AppSettings = {
      ...settings,
      devModeEnabled: enabled,
    };
    const saved = await bridgeAdapter.saveSettings(nextSettings);
    setSettings(saved);
    pushToast(
      enabled ? 'Режим тестування увімкнено' : 'Режим тестування вимкнено',
      'info'
    );
  };

  const handleSeedDemoProjects = async () => {
    if (isDemoActionBusy) return;
    setIsDemoActionBusy(true);
    try {
      const addedCount = await bridgeAdapter.seedDemoProjects();
      const snapshot = await loadAllLibraryData(settings);
      applyLibrarySnapshot(snapshot);
      pushToast(
        addedCount > 0
          ? 'Тестові проєкти додано'
          : 'Тестові проєкти вже додано',
        addedCount > 0 ? 'success' : 'info'
      );
    } catch (err) {
      pushToast(formatBridgeError(err), 'error');
    } finally {
      setIsDemoActionBusy(false);
    }
  };

  const handleClearDemoProjects = async () => {
    if (isDemoActionBusy) return;
    setIsDemoActionBusy(true);
    try {
      const removedCount = await bridgeAdapter.clearDemoProjects();
      const snapshot = await loadAllLibraryData(settings);
      applyLibrarySnapshot(snapshot);
      pushToast(
        removedCount > 0
          ? 'Тестові проєкти видалено'
          : 'Тестових проєктів не знайдено',
        'info'
      );
    } catch (err) {
      pushToast(formatBridgeError(err), 'error');
    } finally {
      setIsDemoActionBusy(false);
    }
  };

  const handleChangeLibrarySort = useCallback(
    async (nextSort: LibrarySortOrder) => {
      const nextSettings: AppSettings = {
        ...settings,
        librarySort: nextSort,
      };
      setSettings(nextSettings);
      try {
        const saved = await bridgeAdapter.saveSettings(nextSettings);
        setSettings(saved);
      } catch (err) {
        pushToast(formatBridgeError(err), 'error');
      }
    },
    [settings, pushToast]
  );

  const handleChangeCategoryDisplayMode = useCallback(
    async (nextMode: CategoryDisplayMode) => {
      const nextSettings: AppSettings = {
        ...settings,
        categoryDisplayMode: nextMode,
      };
      setSettings(nextSettings);
      try {
        const saved = await bridgeAdapter.saveSettings(nextSettings);
        setSettings(saved);
      } catch (err) {
        pushToast(formatBridgeError(err), 'error');
      }
    },
    [settings, pushToast]
  );

  const handleChangeCategoryIconLabels = useCallback(
    async (showLabels: boolean) => {
      const nextSettings: AppSettings = {
        ...settings,
        categoryIconsShowLabels: showLabels,
      };
      setSettings(nextSettings);
      try {
        const saved = await bridgeAdapter.saveSettings(nextSettings);
        setSettings(saved);
      } catch (err) {
        pushToast(formatBridgeError(err), 'error');
      }
    },
    [settings, pushToast]
  );

  const updateViewDisplayPref = useCallback(
    (tab: 'library' | 'apps', patch: Partial<ViewDisplayPreference>) => {
      setLibraryDisplayPrefs((prev) => {
        const next: Record<'library' | 'apps', ViewDisplayPreference> = {
          ...prev,
          [tab]: {
            ...prev[tab],
            ...patch,
          },
        };
        try {
          window.localStorage.setItem(
            LIBRARY_DISPLAY_STORAGE_KEY,
            JSON.stringify(next)
          );
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    []
  );

  // --- Auto-Updater Handlers ---
  const handleCheckForUpdates = async () => {
    try {
      const nextState = await updaterAdapter.checkForUpdates();
      setUpdaterState(nextState);
    } catch {
      pushToast('Не вдалося перевірити оновлення', 'error');
    }
  };

  const handleDownloadUpdate = async () => {
    try {
      await updaterAdapter.downloadUpdate();
    } catch {
      pushToast('Не вдалося завантажити оновлення', 'error');
    }
  };

  const handleInstallUpdate = async () => {
    try {
      await updaterAdapter.installUpdate();
    } catch {
      pushToast('Не вдалося запустити встановлення оновлення', 'error');
    }
  };

  const handleTitleBarUpdateBadgeClick = () => {
    if (updaterState.status === 'downloaded') {
      void handleInstallUpdate();
      return;
    }
    setIslandExpanded(false);
    setActiveView('settings');
  };

  const handleCollapseIsland = useCallback(() => {
    setIslandExpanded(false);
  }, []);

  const handleToggleIsland = useCallback(() => {
    setIslandExpanded((prev) => !prev);
  }, []);

  const confirmDialogProps = useMemo<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'danger' | 'accent';
  }>(() => {
    if (!confirmDialog) {
      return {
        title: '',
        description: '',
        confirmLabel: 'Підтвердити',
        tone: 'danger',
      };
    }
    if (confirmDialog.type === 'delete_profile') {
      return {
        title: 'Видалити профіль збереження?',
        description: `Профіль «${confirmDialog.profile.name}» буде видалено зі списку гри «${confirmDialog.game.name}».${
          confirmDialog.game.activeProfileId === confirmDialog.profile.id
            ? ' Цей профіль зараз є активним, тому прив’язку активного профілю буде скинуто.'
            : ''
        }`,
        confirmLabel: 'Так, видалити',
        tone: 'danger',
      };
    }
    if (confirmDialog.type === 'restore_backup') {
      const { backup } = confirmDialog;
      const isFolderBackup = typeof backup.fileCount === 'number';
      return {
        title: 'Відновити бекап збереження?',
        description: isFolderBackup
          ? `Знімок папки (${formatFileCount(backup.fileCount!)}, ${shortHash(backup.fileHash)}) буде відновлено у папку гри «${backup.gameName}» для профілю «${backup.profileName}». Поточний вміст папки попередньо збережеться у страхувальний бекап.`
          : `Файл ${backup.fileName} (${shortHash(backup.fileHash)}) буде відновлено у папку гри «${backup.gameName}» для профілю «${backup.profileName}». Поточний файл у папці гри попередньо збережеться у страхувальний бекап.`,
        confirmLabel: 'Так, відновити',
        tone: 'accent',
      };
    }
    if (confirmDialog.type === 'delete_backup') {
      const { backup } = confirmDialog;
      const isFolderBackup = typeof backup.fileCount === 'number';
      return {
        title: 'Видалити цей бекап?',
        description: isFolderBackup
          ? `Страхувальна копія папки (${formatFileCount(backup.fileCount!)}, ${shortHash(backup.fileHash)}) для «${backup.gameName}» буде видалена назавжди.`
          : `Страхувальна копія ${backup.fileName} (${shortHash(backup.fileHash)}) для «${backup.gameName}» буде видалена назавжди.`,
        confirmLabel: 'Так, видалити',
        tone: 'danger',
      };
    }
    if (confirmDialog.type === 'delete_category') {
      return {
        title: 'Видалити категорію?',
        description: `Категорію «${confirmDialog.category.name}» буде видалено. Ігри та програми, які в ній містилися, НЕ будуть видалені — вони залишаться у розділах «Ігри» та «Програми» без прив’язки до категорії.`,
        confirmLabel: 'Так, видалити',
        tone: 'danger',
      };
    }
    if (confirmDialog.type === 'batch_delete_games') {
      return {
        title: `Видалити вибрані елементи (${confirmDialog.ids.length})?`,
        description:
          'Вибрані ігри/програми буде видалено з бібліотеки Project Siena (локальні файли програм і сейвів на диску не видаляються).',
        confirmLabel: 'Так, видалити',
        tone: 'danger',
      };
    }
    return {
      title: 'Очистити журнал операцій?',
      description:
        'Усі записи про синхронізації, підміни, бекапи та запуски будуть видалені з журналу.',
      confirmLabel: 'Очистити',
      tone: 'danger',
    };
  }, [confirmDialog]);

  if (standaloneOverlayVariant === 'direct_dock') {
    return (
      <DirectDockOverlayView
        key={`standalone-direct-${standaloneDirectCategoryId ?? settings.directOverlayCategoryId}`}
        items={games}
        customCategories={categories}
        sourceType={
          standaloneDirectCategoryId
            ? 'category'
            : settings.directOverlaySourceType
        }
        categoryId={
          standaloneDirectCategoryId ?? settings.directOverlayCategoryId
        }
        customItemIds={settings.directOverlayCustomItemIds}
        placement={settings.directOverlayPlacement}
        showSearch={settings.directOverlayShowSearch}
        searchPosition={settings.directOverlaySearchPosition}
        columns={settings.directOverlayColumns}
        rows={settings.directOverlayRows}
        tileSize={settings.directOverlayTileSize}
        tileGap={settings.directOverlayGap}
        showLabels={settings.directOverlayShowLabels}
        iconFrameMode={settings.iconFrameMode}
        sortOrder={settings.librarySort}
        backdropMode={settings.overlayBackdropMode}
        isStandaloneOverlay={true}
        isLoading={isLoading}
        onLaunchItem={handleDoubleClickGame}
        onClose={handleCloseOverlay}
      />
    );
  }

  if (standaloneOverlayVariant === 'vertical_line') {
    return (
      <QuickOverlayView
        items={games}
        customCategories={categories}
        leftCategoryIds={settings.overlayLeftCategoryIds}
        rightCategoryIds={settings.overlayRightCategoryIds}
        builtInCategoryCovers={settings.builtInCategoryCovers}
        iconFrameMode={settings.iconFrameMode}
        sortOrder={settings.librarySort}
        backdropMode={settings.overlayBackdropMode}
        isStandaloneOverlay={true}
        isLoading={isLoading}
        onLaunchItem={handleDoubleClickGame}
        onClose={handleCloseOverlay}
      />
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[var(--siena-bg)] text-[var(--siena-text)] select-none">
      <TitleBar
        onWindowAction={handleWindowAction}
        updaterState={updaterState}
        onUpdateBadgeClick={handleTitleBarUpdateBadgeClick}
      />

      <main className="flex-1 min-h-0 flex overflow-hidden">
        <div className="relative flex-1 min-w-0 flex flex-col overflow-hidden">
          {activeView === 'hub' && (
            <StartHubView
              items={games}
              isLoading={isLoading}
              builtInCategoryCovers={settings.builtInCategoryCovers}
              onSelectCategory={handleSelectView}
              onOpenSettings={() => handleSelectView('settings')}
            />
          )}

          {activeView === 'library' && (
            <GameLibrary
              itemType="game"
              games={filteredGames}
              totalGamesCount={gamesOnly.length}
              profilesByGameId={profilesByGameId}
              gameFolderFilesByGameId={gameFolderFilesByGameId}
              selectedGameId={selectedGameId}
              selectedGameIds={multiSelectedIds}
              categories={categories}
              searchQuery={searchQuery}
              sortOrder={settings.librarySort}
              displayMode={libraryDisplayPrefs.library.mode}
              showIconLabels={libraryDisplayPrefs.library.showLabels}
              iconFrameMode={settings.iconFrameMode}
              iconSize={settings.libraryIconSize}
              searchInputRef={searchInputRef}
              isLoading={isLoading}
              onSearchChange={setSearchQuery}
              onSortChange={(nextSort) => void handleChangeLibrarySort(nextSort)}
              onDisplayModeChange={(mode) =>
                updateViewDisplayPref('library', { mode })
              }
              onShowIconLabelsChange={(showLabels) =>
                updateViewDisplayPref('library', { showLabels })
              }
              onResetSearch={() => setSearchQuery('')}
              onSelectGame={setSelectedGameId}
              onMultiSelectChange={setMultiSelectedIds}
              onBatchAssignCategory={(ids, catId) =>
                void handleBatchAssignCategory(ids, catId)
              }
              onBatchExtractIcons={(ids) => void handleBatchExtractIcons(ids)}
              onBatchDeleteGames={(ids) =>
                setConfirmDialog({ type: 'batch_delete_games', ids })
              }
              onDoubleClickGame={handleDoubleClickGame}
              onEditGame={handleOpenEditGame}
              onOpenAddGame={() => {
                setIslandExpanded(false);
                setFormEditingItemId(null);
                setFormItemType('game');
                setFormPrefillDraft(null);
                setFormModalMode('create');
              }}
              onBatchRelocateShortcuts={() =>
                void handleBatchRelocateShortcuts(gamesOnly)
              }
              isRelocatingShortcuts={isRelocatingShortcuts}
              onDropShortcut={(payload) => handleDropShortcut(payload, 'game')}
              onDropShortcutsBatch={(payloads) =>
                void handleDropShortcutsBatch(payloads, 'game')
              }
              onUnsupportedShortcutDrop={() =>
                pushToast(
                  'Підтримуються лише файли запуску та ярлики (.lnk, .exe, .url)',
                  'warning'
                )
              }
            />
          )}

          {activeView === 'apps' && (
            <GameLibrary
              itemType="app"
              games={filteredApps}
              totalGamesCount={appsOnly.length}
              profilesByGameId={profilesByGameId}
              gameFolderFilesByGameId={gameFolderFilesByGameId}
              selectedGameId={selectedAppId}
              selectedGameIds={multiSelectedIds}
              categories={categories}
              searchQuery={searchQuery}
              sortOrder={settings.librarySort}
              displayMode={libraryDisplayPrefs.apps.mode}
              showIconLabels={libraryDisplayPrefs.apps.showLabels}
              iconFrameMode={settings.iconFrameMode}
              iconSize={settings.libraryIconSize}
              searchInputRef={searchInputRef}
              isLoading={isLoading}
              onSearchChange={setSearchQuery}
              onSortChange={(nextSort) => void handleChangeLibrarySort(nextSort)}
              onDisplayModeChange={(mode) =>
                updateViewDisplayPref('apps', { mode })
              }
              onShowIconLabelsChange={(showLabels) =>
                updateViewDisplayPref('apps', { showLabels })
              }
              onResetSearch={() => setSearchQuery('')}
              onSelectGame={setSelectedAppId}
              onMultiSelectChange={setMultiSelectedIds}
              onBatchAssignCategory={(ids, catId) =>
                void handleBatchAssignCategory(ids, catId)
              }
              onBatchExtractIcons={(ids) => void handleBatchExtractIcons(ids)}
              onBatchDeleteGames={(ids) =>
                setConfirmDialog({ type: 'batch_delete_games', ids })
              }
              onDoubleClickGame={handleDoubleClickGame}
              onEditGame={handleOpenEditGame}
              onOpenAddGame={() => {
                setIslandExpanded(false);
                setFormEditingItemId(null);
                setFormItemType('app');
                setFormPrefillDraft(null);
                setFormModalMode('create');
              }}
              onBatchRelocateShortcuts={() =>
                void handleBatchRelocateShortcuts(appsOnly)
              }
              isRelocatingShortcuts={isRelocatingShortcuts}
              onDropShortcut={(payload) => handleDropShortcut(payload, 'app')}
              onDropShortcutsBatch={(payloads) =>
                void handleDropShortcutsBatch(payloads, 'app')
              }
              onUnsupportedShortcutDrop={() =>
                pushToast(
                  'Підтримуються лише файли запуску та ярлики (.lnk, .exe, .url)',
                  'warning'
                )
              }
            />
          )}

          {activeView === 'categories' && !activeCategory && (
            <CategoriesView
              categories={categories}
              items={games}
              isLoading={isLoading}
              displayMode={settings.categoryDisplayMode}
              showIconLabels={settings.categoryIconsShowLabels}
              onDisplayModeChange={(mode) =>
                void handleChangeCategoryDisplayMode(mode)
              }
              onShowIconLabelsChange={(showLabels) =>
                void handleChangeCategoryIconLabels(showLabels)
              }
              onOpenCategory={handleOpenCategory}
              onCreateCategory={() =>
                setCategoryModalState({ mode: 'create', category: null })
              }
              onEditCategory={(category) =>
                setCategoryModalState({ mode: 'edit', category })
              }
              onDeleteCategory={(category) =>
                setConfirmDialog({ type: 'delete_category', category })
              }
            />
          )}

          {activeView === 'categories' && activeCategory && (
            <GameLibrary
              itemType={activeCategory.defaultItemType}
              categoryHeader={{
                category: activeCategory,
                onBack: handleBackToCategories,
                onEditCategory: () =>
                  setCategoryModalState({
                    mode: 'edit',
                    category: activeCategory,
                  }),
              }}
              games={filteredCategoryItems}
              totalGamesCount={categoryItems.length}
              profilesByGameId={profilesByGameId}
              gameFolderFilesByGameId={gameFolderFilesByGameId}
              selectedGameId={selectedCategoryItem?.id ?? null}
              selectedGameIds={multiSelectedIds}
              categories={categories}
              searchQuery={searchQuery}
              sortOrder={settings.librarySort}
              displayMode={settings.categoryDisplayMode}
              showIconLabels={settings.categoryIconsShowLabels}
              iconFrameMode={settings.iconFrameMode}
              iconSize={settings.libraryIconSize}
              searchInputRef={searchInputRef}
              isLoading={isLoading}
              onSearchChange={setSearchQuery}
              onSortChange={(nextSort) => void handleChangeLibrarySort(nextSort)}
              onDisplayModeChange={(mode) =>
                void handleChangeCategoryDisplayMode(mode)
              }
              onShowIconLabelsChange={(showLabels) =>
                void handleChangeCategoryIconLabels(showLabels)
              }
              onResetSearch={() => setSearchQuery('')}
              onSelectGame={setSelectedCategoryItemId}
              onMultiSelectChange={setMultiSelectedIds}
              onBatchAssignCategory={(ids, catId) =>
                void handleBatchAssignCategory(ids, catId)
              }
              onBatchExtractIcons={(ids) => void handleBatchExtractIcons(ids)}
              onBatchDeleteGames={(ids) =>
                setConfirmDialog({ type: 'batch_delete_games', ids })
              }
              onDoubleClickGame={handleDoubleClickGame}
              onEditGame={handleOpenEditGame}
              onOpenAddGame={() => {
                setIslandExpanded(false);
                setFormEditingItemId(null);
                setFormItemType(activeCategory.defaultItemType);
                setFormPrefillDraft(null);
                setFormModalMode('create');
              }}
              onBatchRelocateShortcuts={() =>
                void handleBatchRelocateShortcuts(categoryItems)
              }
              isRelocatingShortcuts={isRelocatingShortcuts}
              onDropShortcut={(payload) =>
                handleDropShortcut(
                  payload,
                  activeCategory.defaultItemType,
                  activeCategory.id
                )
              }
              onDropShortcutsBatch={(payloads) =>
                void handleDropShortcutsBatch(
                  payloads,
                  activeCategory.defaultItemType,
                  activeCategory.id
                )
              }
              onUnsupportedShortcutDrop={() =>
                pushToast(
                  'Підтримуються лише файли запуску та ярлики (.lnk, .exe, .url)',
                  'warning'
                )
              }
            />
          )}

          {activeView === 'backups' && (
            <BackupsView
              backups={backups}
              games={gamesOnly}
              maxBackupsPerGame={settings.maxBackupsPerGame}
              isRestoring={isRestoringBackup}
              onRequestRestoreBackup={(backup) =>
                setConfirmDialog({ type: 'restore_backup', backup })
              }
              onRequestDeleteBackup={(backup) =>
                setConfirmDialog({ type: 'delete_backup', backup })
              }
            />
          )}

          {activeView === 'logs' && (
            <LogsView
              logs={logs}
              games={games}
              onRequestClearLogs={() =>
                setConfirmDialog({ type: 'clear_logs' })
              }
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={settings}
              systemAccentHex={systemAccentHex}
              categories={categories}
              items={games}
              updaterState={updaterState}
              isDemoActionBusy={isDemoActionBusy}
              onSaveSettings={handleSaveSettings}
              onUpdateOverlaySettings={handleUpdateOverlaySettings}
              onOpenOverlayPreview={() => {
                setIslandExpanded(false);
                setActiveOverlayMode('vertical_line');
              }}
              onOpenDirectOverlayPreview={() => {
                setIslandExpanded(false);
                setActiveOverlayMode('direct_dock');
              }}
              onCreateCategory={() =>
                setCategoryModalState({ mode: 'create', category: null })
              }
              onEditCategory={(category) =>
                setCategoryModalState({ mode: 'edit', category })
              }
              onDeleteCategory={(category) =>
                setConfirmDialog({ type: 'delete_category', category })
              }
              onUpdateBuiltInCategoryCover={handleUpdateBuiltInCategoryCover}
              onUpdateBuiltInCategoryShortcut={handleUpdateBuiltInCategoryShortcut}
              onUpdateCustomCategoryCover={handleUpdateCustomCategoryCover}
              onUpdateCustomCategoryShortcut={handleUpdateCustomCategoryShortcut}
              onToggleDevMode={handleToggleDevMode}
              onSeedDemoProjects={handleSeedDemoProjects}
              onClearDemoProjects={handleClearDemoProjects}
              onCheckForUpdates={handleCheckForUpdates}
              onDownloadUpdate={handleDownloadUpdate}
              onInstallUpdate={handleInstallUpdate}
              onToast={pushToast}
            />
          )}

          {activeView !== 'hub' && (
            <DynamicIslandMenu
              activeView={activeView}
              isExpanded={islandExpanded}
              onToggleExpand={handleToggleIsland}
              onCollapse={handleCollapseIsland}
              onSelectView={handleSelectView}
            />
          )}
        </div>

        {(activeView === 'library' ||
          activeView === 'apps' ||
          isInsideCategoryView) && (
          <GameDetailPanel
            itemType={
              activeSelectedItem?.itemType ??
              (activeView === 'apps'
                ? 'app'
                : activeCategory?.defaultItemType ?? 'game')
            }
            game={activeSelectedItem}
            profiles={
              activeSelectedItem?.itemType === 'app' ? [] : activeDetailProfiles
            }
            gameFolderFile={
              activeSelectedItem?.itemType === 'app'
                ? null
                : activeDetailFolderFile
            }
            selectedProfileId={
              activeSelectedItem?.itemType === 'app' ? null : selectedProfileId
            }
            isNative={bridgeAdapter.isNative}
            devModeEnabled={settings.devModeEnabled}
            isSyncing={isSyncing}
            isLaunching={isLaunching}
            isCheckingAvailability={isCheckingAvailability}
            onSelectProfile={handleSelectProfile}
            onNewSaveClick={() => {
              setIslandExpanded(false);
              setProfileModalState({ mode: 'create', profile: null });
            }}
            onRenameProfile={(profile) => {
              setIslandExpanded(false);
              setProfileModalState({ mode: 'rename', profile });
            }}
            onDeleteProfile={(profile) => {
              if (!activeDetailGame) return;
              setIslandExpanded(false);
              setConfirmDialog({
                type: 'delete_profile',
                game: activeDetailGame,
                profile,
              });
            }}
            onSyncNow={() => void handleManualSyncNow()}
            onOpenSaveFolder={(game) => void handleOpenSaveFolder(game)}
            onOpenSettings={() => {
              if (!activeSelectedItem) return;
              setIslandExpanded(false);
              setFormEditingItemId(activeSelectedItem.id);
              setFormItemType(activeSelectedItem.itemType);
              setFormPrefillDraft(null);
              setFormModalMode('edit');
            }}
            onRecheckAvailability={(item) =>
              void handleRecheckAvailability(item)
            }
            onRequestDeleteGame={(item) => {
              setIslandExpanded(false);
              setDeleteGameTarget(item);
            }}
            onLaunchClick={handleLaunchClick}
            onSimulateGameSave={() => void handleSimulateGameSave()}
            onSimulateExternalUnknown={() =>
              void handleSimulateExternalUnknown()
            }
            onToggleSimulatedMissing={(item) =>
              void handleToggleSimulatedMissing(item)
            }
          />
        )}
      </main>

      <GameFormModal
        isOpen={formModalMode !== null}
        mode={formModalMode === 'edit' ? 'edit' : 'create'}
        itemType={formItemType}
        initialGame={formModalMode === 'edit' ? formEditingItem : null}
        prefillDraft={formPrefillDraft}
        categories={categories}
        existingProjects={games}
        defaultCategoryId={
          isInsideCategoryView && activeCategory ? activeCategory.id : null
        }
        defaultStorageRootDir={settings.defaultStorageRootDir}
        onClose={() => {
          setFormModalMode(null);
          setFormEditingItemId(null);
          setFormPrefillDraft(null);
        }}
        onSubmit={handleSaveGame}
        onToast={pushToast}
        onRequestDelete={() => {
          if (formEditingItem) {
            setDeleteGameTarget(formEditingItem);
          }
        }}
      />

      <CategoryFormModal
        isOpen={categoryModalState !== null}
        mode={categoryModalState?.mode ?? 'create'}
        initialCategory={categoryModalState?.category ?? null}
        existingCategories={categories}
        onClose={() => setCategoryModalState(null)}
        onSubmit={handleSaveCategory}
        onToast={pushToast}
      />

      <ProfileFormModal
        isOpen={profileModalState !== null}
        mode={profileModalState?.mode ?? 'create'}
        game={activeDetailGame}
        existingProfiles={activeDetailProfiles}
        editingProfile={profileModalState?.profile ?? null}
        gameFolderFile={activeDetailFolderFile}
        onClose={() => setProfileModalState(null)}
        onSubmit={handleProfileFormSubmit}
      />

      <ConflictResolutionModal
        isOpen={pendingConflict !== null}
        game={pendingConflict?.game ?? null}
        gameFolderFile={pendingConflict?.gameFolderFile ?? null}
        activeProfile={pendingConflict?.activeProfile ?? null}
        targetProfile={pendingConflict?.targetProfile ?? null}
        existingProfiles={
          pendingConflict
            ? profilesByGameId[pendingConflict.game.id] ?? []
            : []
        }
        onResolve={handleResolveConflict}
        onCancel={() => setPendingConflict(null)}
      />

      <DeleteGameModal
        isOpen={deleteGameTarget !== null}
        game={deleteGameTarget}
        profileCount={
          deleteGameTarget
            ? (profilesByGameId[deleteGameTarget.id] ?? []).length
            : 0
        }
        backupCount={
          deleteGameTarget
            ? backups.filter((b) => b.gameId === deleteGameTarget.id).length
            : 0
        }
        onConfirm={handleConfirmSmartDelete}
        onCancel={() => setDeleteGameTarget(null)}
      />

      <ConfirmModal
        isOpen={confirmDialog !== null}
        title={confirmDialogProps.title}
        description={confirmDialogProps.description}
        confirmLabel={confirmDialogProps.confirmLabel}
        cancelLabel="Скасувати"
        tone={confirmDialogProps.tone}
        onConfirm={() => void handleConfirmDialogAction()}
        onCancel={() => setConfirmDialog(null)}
      />

      {activeOverlayMode === 'vertical_line' && (
        <QuickOverlayView
          items={games}
          customCategories={categories}
          leftCategoryIds={settings.overlayLeftCategoryIds}
          rightCategoryIds={settings.overlayRightCategoryIds}
          builtInCategoryCovers={settings.builtInCategoryCovers}
          iconFrameMode={settings.iconFrameMode}
          sortOrder={settings.librarySort}
          backdropMode={settings.overlayBackdropMode}
          isStandaloneOverlay={false}
          onLaunchItem={handleDoubleClickGame}
          onClose={handleCloseOverlay}
        />
      )}

      {activeOverlayMode === 'direct_dock' && (
        <DirectDockOverlayView
          items={games}
          customCategories={categories}
          sourceType={
            activeDirectOverlayCategoryOverride
              ? 'category'
              : settings.directOverlaySourceType
          }
          categoryId={
            activeDirectOverlayCategoryOverride ??
            settings.directOverlayCategoryId
          }
          customItemIds={settings.directOverlayCustomItemIds}
          placement={settings.directOverlayPlacement}
          showSearch={settings.directOverlayShowSearch}
          searchPosition={settings.directOverlaySearchPosition}
          columns={settings.directOverlayColumns}
          rows={settings.directOverlayRows}
          tileSize={settings.directOverlayTileSize}
          tileGap={settings.directOverlayGap}
          showLabels={settings.directOverlayShowLabels}
          iconFrameMode={settings.iconFrameMode}
          sortOrder={settings.librarySort}
          backdropMode={settings.overlayBackdropMode}
          isStandaloneOverlay={false}
          onLaunchItem={handleDoubleClickGame}
          onClose={handleCloseOverlay}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
