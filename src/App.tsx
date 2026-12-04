import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { bridgeAdapter } from './storage/IndexedDBBridgeAdapter';
import {
  updaterAdapter,
  WEB_UNSUPPORTED_UPDATER_STATE,
} from './storage/UpdaterAdapter';
import type {
  AppSettings,
  AppView,
  BridgeLogEntry,
  DeleteGameOptions,
  GameFormValues,
  GameProject,
  LibraryItemType,
  LibrarySortOrder,
  SaveBackup,
  SaveMode,
  SaveProfile,
  ToastItem,
  VirtualSaveFile,
} from './types/bridge';
import type { UpdaterState } from './types/updater';
import {
  type ConflictResolutionAction,
  executeManualSyncBack,
  executeSwapAndLaunch,
  formatBridgeError,
  formatFileCount,
  shortHash,
} from './utils/bridgeEngine';
import { DEFAULT_APP_SETTINGS, sortGames } from './utils/settings';
import {
  isEditableElement,
  resolveKeyboardShortcut,
} from './utils/shortcuts';
import { toSafeSlug } from './utils/slug';
import { BackupsView } from './views/BackupsView';
import { LogsView } from './views/LogsView';
import { SettingsView } from './views/SettingsView';
import { StartHubView } from './views/StartHubView';

type ConfirmDialogState =
  | { type: 'delete_profile'; game: GameProject; profile: SaveProfile }
  | { type: 'restore_backup'; backup: SaveBackup }
  | { type: 'delete_backup'; backup: SaveBackup }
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
  const [selectedProfileByGame, setSelectedProfileByGame] = useState<
    Record<string, string>
  >({});
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
  const [isDemoActionBusy, setIsDemoActionBusy] = useState(false);

  const [activeView, setActiveView] = useState<AppView>('hub');
  const [islandExpanded, setIslandExpanded] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [updaterState, setUpdaterState] = useState<UpdaterState>(
    WEB_UNSUPPORTED_UPDATER_STATE
  );

  const [formModalMode, setFormModalMode] = useState<'create' | 'edit' | null>(
    null
  );
  const [formItemType, setFormItemType] = useState<LibraryItemType>('game');
  const [formPrefillDraft, setFormPrefillDraft] =
    useState<GameFormPrefillDraft | null>(null);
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

  const loadAllLibraryData = useCallback(async (activeSettings: AppSettings) => {
    const [loadedGames, loadedBackups, loadedLogs] = await Promise.all([
      bridgeAdapter.listGames(),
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

        // Automatically remove leftover demo items when Testing Mode is disabled
        if (!loadedSettings.devModeEnabled) {
          await bridgeAdapter.clearDemoProjects();
          if (!active) return;
        }

        const snapshot = await loadAllLibraryData(loadedSettings);
        if (!active) return;

        applyLibrarySnapshot(snapshot);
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
  }, [applyLibrarySnapshot, loadAllLibraryData, pushToast]);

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

  const selectedGame = useMemo(
    () => gamesOnly.find((g) => g.id === selectedGameId) ?? null,
    [gamesOnly, selectedGameId]
  );

  const selectedApp = useMemo(
    () => appsOnly.find((a) => a.id === selectedAppId) ?? null,
    [appsOnly, selectedAppId]
  );

  const activeSelectedItem = activeView === 'apps' ? selectedApp : selectedGame;
  const formEditingItem = formItemType === 'app' ? selectedApp : selectedGame;

  const handleSelectView = useCallback((view: AppView) => {
    setIslandExpanded(false);
    setActiveView((prev) => {
      if (prev !== view) {
        setSearchQuery('');
      }
      return view;
    });
  }, []);

  const selectedGameProfiles = useMemo(
    () => (selectedGame ? profilesByGameId[selectedGame.id] ?? [] : []),
    [selectedGame, profilesByGameId]
  );

  const selectedGameFolderFile = useMemo(
    () =>
      selectedGame ? gameFolderFilesByGameId[selectedGame.id] ?? null : null,
    [selectedGame, gameFolderFilesByGameId]
  );

  const selectedProfileId = useMemo(() => {
    if (!selectedGame) return null;
    return (
      selectedProfileByGame[selectedGame.id] ??
      selectedGame.activeProfileId ??
      selectedGameProfiles[0]?.id ??
      null
    );
  }, [selectedGame, selectedProfileByGame, selectedGameProfiles]);

  const handleSelectProfile = (profileId: string) => {
    if (!selectedGame) return;
    setSelectedProfileByGame((prev) => ({
      ...prev,
      [selectedGame.id]: profileId,
    }));
  };

  // --- Game / App CRUD ---
  const handleSaveGame = async (values: GameFormValues) => {
    const nowIso = new Date().toISOString();
    const resolvedItemType: LibraryItemType =
      values.itemType === 'app' ? 'app' : 'game';
    const isApp = resolvedItemType === 'app';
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
        name: values.name,
        slug: toSafeSlug(values.name, formEditingItem.slug),
        coverDataUrl: values.coverDataUrl,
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

      await bridgeAdapter.saveGame(updatedItem);
      setGames((prev) =>
        prev.map((item) => (item.id === updatedItem.id ? updatedItem : item))
      );
      setFormModalMode(null);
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
      coverDataUrl: values.coverDataUrl,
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
    setFormModalMode(null);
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
    if (!selectedGame) return;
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
        [selectedGame.id]: (prev[selectedGame.id] ?? []).map((p) =>
          p.id === renamedProfile.id ? renamedProfile : p
        ),
      }));
      setProfileModalState(null);
      pushToast(`Профіль «${renamedProfile.name}» оновлено`, 'success');
      return;
    }

    const newProfileId = `prof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const isFolderMode = selectedGame.saveMode === 'folder';
    let fileSizeBytes = 0;
    let fileHash: string | null = null;
    let mtime: number | null = null;
    let fileCount: number | undefined = isFolderMode ? 0 : undefined;
    let sourceDesc = 'порожній слот';

    if (payload.sourceMode === 'import_game_folder' && selectedGameFolderFile) {
      fileSizeBytes = selectedGameFolderFile.fileSizeBytes;
      fileHash = selectedGameFolderFile.fileHash;
      mtime = selectedGameFolderFile.mtime;
      fileCount =
        typeof selectedGameFolderFile.fileCount === 'number'
          ? selectedGameFolderFile.fileCount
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
      gameId: selectedGame.id,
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
    let updatedGame = selectedGame;
    if (
      payload.sourceMode === 'import_game_folder' &&
      selectedGameFolderFile &&
      !selectedGame.activeProfileId
    ) {
      updatedGame = {
        ...selectedGame,
        activeProfileId: createdProfile.id,
        lastSyncedMtime: selectedGameFolderFile.mtime,
        lastSyncedHash: selectedGameFolderFile.fileHash,
        updatedAt: nowIso,
      };
      await bridgeAdapter.saveGame(updatedGame);
      if (selectedGameFolderFile.isExternalUnknown) {
        const cleanFile: VirtualSaveFile = {
          ...selectedGameFolderFile,
          isExternalUnknown: false,
        };
        await bridgeAdapter.writeGameFolderFile(selectedGame.id, cleanFile);
        setGameFolderFilesByGameId((prev) => ({
          ...prev,
          [selectedGame.id]: cleanFile,
        }));
      }
      setGames((prev) =>
        prev.map((g) => (g.id === updatedGame.id ? updatedGame : g))
      );
    }

    await bridgeAdapter.addLog({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      gameId: selectedGame.id,
      gameName: selectedGame.name,
      type: 'profile_created',
      message: `Створено профіль «${createdProfile.name}» (${sourceDesc})`,
      timestamp: Date.now(),
    });

    setProfilesByGameId((prev) => ({
      ...prev,
      [selectedGame.id]: [createdProfile, ...(prev[selectedGame.id] ?? [])],
    }));
    setSelectedProfileByGame((prev) => ({
      ...prev,
      [selectedGame.id]: createdProfile.id,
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
    const remainingInCategory = sortGames(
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
      setSelectedAppId(remainingInCategory[0]?.id ?? null);
    } else {
      setSelectedGameId(remainingInCategory[0]?.id ?? null);
    }
    setDeleteGameTarget(null);
    setFormModalMode(null);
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

    if (confirmDialog.type === 'clear_logs') {
      await bridgeAdapter.clearLogs();
      setLogs([]);
      setConfirmDialog(null);
      pushToast('Журнал операцій очищено', 'info');
    }
  };

  // --- Save Bridge Engine Handlers ---
  const handleManualSyncNow = async () => {
    if (!selectedGame || isSyncing) return;
    setIsSyncing(true);
    try {
      const res = await executeManualSyncBack({
        adapter: bridgeAdapter,
        game: selectedGame,
        profiles: selectedGameProfiles,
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
    (item: GameProject) => {
      const isApp = item.itemType === 'app';
      if (isApp) {
        setSelectedAppId(item.id);
      } else {
        setSelectedGameId(item.id);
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
        void runDirectLauncherLaunch(item);
        return;
      }
      const gameProfiles = profilesByGameId[item.id] ?? [];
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
      void runSwapAndLaunch(item, targetProfile);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      isLaunching,
      profilesByGameId,
      selectedProfileByGame,
      settings,
      runDirectLauncherLaunch,
      pushToast,
    ]
  );

  const handleDropShortcut = useCallback(
    (payload: DroppedShortcutPayload, itemType: LibraryItemType) => {
      setIslandExpanded(false);
      setFormItemType(itemType);
      setFormPrefillDraft({
        launchTarget: payload.launchTarget,
        name: payload.suggestedName,
        saveBridgeEnabled: false,
        autoLookupCover: itemType === 'game',
      });
      setFormModalMode('create');
    },
    []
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
      formModalMode !== null;

    const isDirectLaunchItem =
      activeSelectedItem?.itemType === 'app' ||
      activeSelectedItem?.saveBridgeEnabled === false;
    const selectedTargetProfile =
      activeView !== 'library' || isDirectLaunchItem
        ? null
        : selectedGameProfiles.find((p) => p.id === selectedProfileId) ?? null;

    const handleKeyDown = (e: KeyboardEvent) => {
      const command = resolveKeyboardShortcut(e, {
        activeView,
        hasOpenModal,
        isIslandExpanded: islandExpanded,
        hasSearchQuery: searchQuery.trim().length > 0,
        hasSelectedGameAndProfile: Boolean(
          activeSelectedItem &&
            !activeSelectedItem.isMissing &&
            (isDirectLaunchItem || selectedTargetProfile)
        ),
        profileCount:
          activeView !== 'library' || isDirectLaunchItem
            ? 0
            : selectedGameProfiles.length,
        isEditableTarget:
          isEditableElement(document.activeElement) ||
          isEditableElement(e.target),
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
          if (activeView !== 'library' && activeView !== 'apps') {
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
          setFormItemType(activeView === 'apps' ? 'app' : 'game');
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
          if (activeView !== 'library' || isDirectLaunchItem) break;
          const target = selectedGameProfiles[command.index];
          if (selectedGame && target) {
            setSelectedProfileByGame((prev) => ({
              ...prev,
              [selectedGame.id]: target.id,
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
          } else if (formModalMode !== null) {
            setFormModalMode(null);
            setFormPrefillDraft(null);
          } else if (islandExpanded) {
            setIslandExpanded(false);
          } else if (searchQuery.length > 0) {
            setSearchQuery('');
          }
          break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeView,
    deleteGameTarget,
    confirmDialog,
    pendingConflict,
    profileModalState,
    formModalMode,
    islandExpanded,
    searchQuery,
    activeSelectedItem,
    selectedGame,
    selectedGameProfiles,
    selectedProfileId,
    isLaunching,
    handleLaunchClick,
    handleSelectView,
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
    if (!selectedGame) return;
    const updatedFile = await bridgeAdapter.simulateGameSaveUpdate(
      selectedGame.id
    );
    // Ensure lastLaunchAt is present so analyzeGameFolderState recognizes expected game session
    if (!selectedGame.lastLaunchAt) {
      const updatedGame: GameProject = {
        ...selectedGame,
        lastLaunchAt: new Date().toISOString(),
      };
      await bridgeAdapter.saveGame(updatedGame);
      setGames((prev) =>
        prev.map((g) => (g.id === updatedGame.id ? updatedGame : g))
      );
    }
    setGameFolderFilesByGameId((prev) => ({
      ...prev,
      [selectedGame.id]: updatedFile,
    }));
    pushToast(
      `Зімітовано збереження гри (${shortHash(updatedFile.fileHash)})`,
      'info'
    );
  };

  const handleSimulateExternalUnknown = async () => {
    if (!selectedGame) return;
    const foreignFile = await bridgeAdapter.simulateExternalUnknownFile(
      selectedGame.id
    );
    setGameFolderFilesByGameId((prev) => ({
      ...prev,
      [selectedGame.id]: foreignFile,
    }));
    pushToast(
      selectedGame.saveMode === 'folder'
        ? `У папку гри підкладено чужі файли (${formatFileCount(foreignFile.fileCount ?? 1)}, ${shortHash(foreignFile.fileHash)})`
        : `У папку гри підкладено чужий файл (${shortHash(foreignFile.fileHash)})`,
      'warning'
    );
  };

  // --- Window & Settings Handlers ---
  const handleWindowAction = () => {
    pushToast(
      'Керування вікном доступне у десктопній версії (Electron)',
      'info'
    );
  };

  const handleSaveSettings = async (nextSettings: AppSettings) => {
    const saved = await bridgeAdapter.saveSettings(nextSettings);
    setSettings(saved);
    pushToast('Налаштування збережено', 'success');
  };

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
    return {
      title: 'Очистити журнал операцій?',
      description:
        'Усі записи про синхронізації, підміни, бекапи та запуски будуть видалені з журналу.',
      confirmLabel: 'Очистити',
      tone: 'danger',
    };
  }, [confirmDialog]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0B0D12] text-[#F1F5F9] select-none">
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
              onSelectCategory={handleSelectView}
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
              searchQuery={searchQuery}
              sortOrder={settings.librarySort}
              searchInputRef={searchInputRef}
              isLoading={isLoading}
              onSearchChange={setSearchQuery}
              onSortChange={(nextSort) => void handleChangeLibrarySort(nextSort)}
              onResetSearch={() => setSearchQuery('')}
              onSelectGame={setSelectedGameId}
              onDoubleClickGame={handleDoubleClickGame}
              onOpenAddGame={() => {
                setIslandExpanded(false);
                setFormItemType('game');
                setFormPrefillDraft(null);
                setFormModalMode('create');
              }}
              onDropShortcut={(payload) => handleDropShortcut(payload, 'game')}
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
              searchQuery={searchQuery}
              sortOrder={settings.librarySort}
              searchInputRef={searchInputRef}
              isLoading={isLoading}
              onSearchChange={setSearchQuery}
              onSortChange={(nextSort) => void handleChangeLibrarySort(nextSort)}
              onResetSearch={() => setSearchQuery('')}
              onSelectGame={setSelectedAppId}
              onDoubleClickGame={handleDoubleClickGame}
              onOpenAddGame={() => {
                setIslandExpanded(false);
                setFormItemType('app');
                setFormPrefillDraft(null);
                setFormModalMode('create');
              }}
              onDropShortcut={(payload) => handleDropShortcut(payload, 'app')}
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
              updaterState={updaterState}
              isDemoActionBusy={isDemoActionBusy}
              onSaveSettings={handleSaveSettings}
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

        {(activeView === 'library' || activeView === 'apps') && (
          <GameDetailPanel
            itemType={activeView === 'apps' ? 'app' : 'game'}
            game={activeView === 'apps' ? selectedApp : selectedGame}
            profiles={activeView === 'apps' ? [] : selectedGameProfiles}
            gameFolderFile={activeView === 'apps' ? null : selectedGameFolderFile}
            selectedProfileId={activeView === 'apps' ? null : selectedProfileId}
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
              if (!selectedGame) return;
              setIslandExpanded(false);
              setConfirmDialog({
                type: 'delete_profile',
                game: selectedGame,
                profile,
              });
            }}
            onSyncNow={() => void handleManualSyncNow()}
            onOpenSaveFolder={(game) => void handleOpenSaveFolder(game)}
            onOpenSettings={() => {
              setIslandExpanded(false);
              setFormItemType(activeView === 'apps' ? 'app' : 'game');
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
        defaultStorageRootDir={settings.defaultStorageRootDir}
        onClose={() => {
          setFormModalMode(null);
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

      <ProfileFormModal
        isOpen={profileModalState !== null}
        mode={profileModalState?.mode ?? 'create'}
        game={selectedGame}
        existingProfiles={selectedGameProfiles}
        editingProfile={profileModalState?.profile ?? null}
        gameFolderFile={selectedGameFolderFile}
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

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
