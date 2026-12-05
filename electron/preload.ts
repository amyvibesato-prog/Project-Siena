import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { BridgeAdapter } from '../src/storage/BridgeAdapter';
import type {
  AppSettings,
  BridgeLogEntry,
  CustomCategory,
  DeleteGameOptions,
  GameProject,
  OverlayModeVariant,
  SaveBackup,
  SaveProfile,
  VirtualSaveFile,
} from '../src/types/bridge';
import type { CoverCandidate, CoverLookupBridge } from '../src/types/covers';
import type { DesktopDialogBridge } from '../src/types/dialogs';
import type { OverlayActivatePayload, OverlayBridge } from '../src/types/overlay';
import type { DesktopThemeBridge } from '../src/types/theme';
import type {
  SienaDesktopBridge,
  UpdaterBridge,
  UpdaterState,
} from '../src/types/updater';

function parseOverlayParams(): {
  isOverlayWindow: boolean;
  overlayVariant?: OverlayModeVariant;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'overlay') {
      const variant = params.get('variant');
      return {
        isOverlayWindow: true,
        overlayVariant: variant === 'direct' ? 'direct_dock' : 'vertical_line',
      };
    }
  } catch {
    // Ignore
  }
  return { isOverlayWindow: false };
}

const nativeBridge: BridgeAdapter = {
  isNative: true,
  listGames: () => ipcRenderer.invoke('bridge:listGames'),
  getGame: (id: string) => ipcRenderer.invoke('bridge:getGame', id),
  saveGame: (game: GameProject) => ipcRenderer.invoke('bridge:saveGame', game),
  deleteGame: (id: string, options?: DeleteGameOptions) =>
    ipcRenderer.invoke('bridge:deleteGame', id, options),
  listCategories: () => ipcRenderer.invoke('bridge:listCategories'),
  saveCategory: (category: CustomCategory) =>
    ipcRenderer.invoke('bridge:saveCategory', category),
  deleteCategory: (categoryId: string) =>
    ipcRenderer.invoke('bridge:deleteCategory', categoryId),
  listProfiles: (gameId: string) =>
    ipcRenderer.invoke('bridge:listProfiles', gameId),
  saveProfile: (profile: SaveProfile) =>
    ipcRenderer.invoke('bridge:saveProfile', profile),
  deleteProfile: (id: string) => ipcRenderer.invoke('bridge:deleteProfile', id),
  seedDemoDataIfEmpty: async () => ({ seeded: false, games: [], profiles: [] }),
  seedDemoProjects: async () => 0,
  clearDemoProjects: async () => 0,
  getSettings: () => ipcRenderer.invoke('bridge:getSettings'),
  saveSettings: (settings: AppSettings) =>
    ipcRenderer.invoke('bridge:saveSettings', settings),
  inspectGameFolder: (gameId: string) =>
    ipcRenderer.invoke('bridge:inspectGameFolder', gameId),
  writeGameFolderFile: (gameId: string, file: VirtualSaveFile | null) =>
    ipcRenderer.invoke('bridge:writeGameFolderFile', gameId, file),
  simulateGameSaveUpdate: async () => {
    throw new Error('Симуляція недоступна у нативному режимі.');
  },
  simulateExternalUnknownFile: async () => {
    throw new Error('Симуляція недоступна у нативному режимі.');
  },
  listBackups: (gameId?: string) =>
    ipcRenderer.invoke('bridge:listBackups', gameId),
  createBackup: (backup: SaveBackup) =>
    ipcRenderer.invoke('bridge:createBackup', backup),
  deleteBackup: (id: string) => ipcRenderer.invoke('bridge:deleteBackup', id),
  restoreBackup: (backupId: string) =>
    ipcRenderer.invoke('bridge:restoreBackup', backupId),
  listLogs: (gameId?: string) => ipcRenderer.invoke('bridge:listLogs', gameId),
  addLog: (entry: BridgeLogEntry) => ipcRenderer.invoke('bridge:addLog', entry),
  clearLogs: () => ipcRenderer.invoke('bridge:clearLogs'),
  launchGame: (game: GameProject) =>
    ipcRenderer.invoke('bridge:launchGame', game),
  openSaveFolder: (game: GameProject) =>
    ipcRenderer.invoke('bridge:openSaveFolder', game),
  checkGameAvailability: (game: GameProject) =>
    ipcRenderer.invoke('bridge:checkGameAvailability', game),
  setSimulatedGameMissing: async () => undefined,
};

const dialogs: DesktopDialogBridge = {
  isNative: true,
  pickLaunchTarget: () => ipcRenderer.invoke('dialogs:pickLaunchTarget'),
  pickSaveFile: () => ipcRenderer.invoke('dialogs:pickSaveFile'),
  pickFolder: (initialPath?: string) =>
    ipcRenderer.invoke('dialogs:pickFolder', initialPath),
  listShortcutFilesInFolder: (folderPath: string) =>
    ipcRenderer.invoke('dialogs:listShortcutFilesInFolder', folderPath),
};

const covers: CoverLookupBridge = {
  isNative: true,
  searchCovers: (query: string) => ipcRenderer.invoke('covers:search', query),
  resolveCoverDataUrl: (candidate: CoverCandidate) =>
    ipcRenderer.invoke('covers:resolve', candidate),
  extractAppIcon: (launchTarget: string) =>
    ipcRenderer.invoke('covers:extractAppIcon', launchTarget),
  searchWebIcons: (query: string) =>
    ipcRenderer.invoke('covers:searchIcons', query),
};

const overlayMeta = parseOverlayParams();
const overlay: OverlayBridge = {
  isOverlayWindow: overlayMeta.isOverlayWindow,
  overlayVariant: overlayMeta.overlayVariant,
  closeOverlay: () => {
    void ipcRenderer.invoke('overlay:close');
  },
  getBackdropSnapshot: () => ipcRenderer.invoke('overlay:getBackdropSnapshot'),
  updateOverlayShortcut: (shortcut: string, enabled: boolean) =>
    ipcRenderer.invoke('overlay:updateShortcut', shortcut, enabled),
  updateDirectOverlayShortcut: (shortcut: string, enabled: boolean) =>
    ipcRenderer.invoke('overlay:updateDirectShortcut', shortcut, enabled),
  onActivateOverlay: (listener: (payload: OverlayActivatePayload) => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: OverlayActivatePayload
    ) => {
      listener(payload);
    };
    ipcRenderer.on('overlay:activate', handler);
    return () => {
      ipcRenderer.removeListener('overlay:activate', handler);
    };
  },
  onNavigateCategory: (listener: (targetId: string) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, targetId: string) => {
      listener(targetId);
    };
    ipcRenderer.on('siena:navigate-category', handler);
    return () => {
      ipcRenderer.removeListener('siena:navigate-category', handler);
    };
  },
};

const updater: UpdaterBridge = {
  getUpdaterState: () => ipcRenderer.invoke('updater:get-state'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdaterStateChanged: (listener: (state: UpdaterState) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: UpdaterState) => {
      listener(state);
    };
    ipcRenderer.on('updater:state', handler);
    return () => {
      ipcRenderer.removeListener('updater:state', handler);
    };
  },
};

const theme: DesktopThemeBridge = {
  isNative: true,
  getSystemAccentColor: () => ipcRenderer.invoke('theme:get-accent-color'),
  onSystemAccentColorChanged: (listener: (hex: string) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, hex: string) => {
      listener(hex);
    };
    ipcRenderer.on('theme:accent-changed', handler);
    return () => {
      ipcRenderer.removeListener('theme:accent-changed', handler);
    };
  },
};

const windowControls = {
  minimize: () => {
    void ipcRenderer.invoke('window:minimize');
  },
  maximize: () => {
    void ipcRenderer.invoke('window:maximize');
  },
  close: () => {
    void ipcRenderer.invoke('window:close');
  },
};

const desktopBridge: SienaDesktopBridge = {
  nativeBridge,
  updater,
  covers,
  dialogs,
  overlay,
  theme,
  getPathForFile: (file: File) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  onOpenSettings: (listener: () => void) => {
    const wrapped = () => listener();
    ipcRenderer.on('app:open-settings', wrapped);
    return () => ipcRenderer.removeListener('app:open-settings', wrapped);
  },
  windowControls,
};

contextBridge.exposeInMainWorld('sienaDesktop', desktopBridge);
