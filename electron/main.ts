import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  protocol,
  screen,
  systemPreferences,
  Tray,
} from 'electron';
import { autoUpdater } from 'electron-updater';
import fs from 'fs';
import path from 'path';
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
import type { CoverCandidate } from '../src/types/covers';
import type { UpdaterState } from '../src/types/updater';
import { NativeFsStore } from './nativeStore';
import {
  extractNativeAppIcon,
  resolveSteamCoverDataUrl,
  searchSteamCovers,
  searchWebIcons,
} from './steamCovers';
import { loadWindowState, saveWindowState } from './windowState';

const PROTOCOL_SCHEME = 'siena';
const PROTOCOL_HOST = 'app';

protocol.registerSchemesAsPrivileged([
  {
    scheme: PROTOCOL_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

let mainWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let store: NativeFsStore;

let registeredOverlayAccelerator: string | null = null;
let registeredDirectOverlayAccelerator: string | null = null;
let currentOverlayVariant: OverlayModeVariant = 'vertical_line';
let currentOverlayCategoryId: string | null = null;
let isOverlayVisible = false;
let isOverlayReady = false;
let currentOverlayBackdropSnapshot: string | null = null;

let updaterState: UpdaterState = {
  status: 'idle',
  currentVersion: app.getVersion(),
};

function getAppRootDir(): string {
  return app.isPackaged ? app.getAppPath() : path.resolve(__dirname, '..');
}

function getDistDir(): string {
  return path.join(getAppRootDir(), 'dist');
}

function getIconPath(ext: 'ico' | 'png' = 'ico'): string {
  return path.join(getAppRootDir(), 'build', `icon.${ext}`);
}

function getPreloadPath(): string {
  return path.join(__dirname, 'preload.cjs');
}

function getRendererUrl(query: string = ''): string {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    return `${devUrl.replace(/\/$/, '')}/${query}`;
  }
  return `${PROTOCOL_SCHEME}://${PROTOCOL_HOST}/index.html${query}`;
}

function broadcastUpdaterState(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:state', updaterState);
  }
}

function setUpdaterState(next: Partial<UpdaterState>): UpdaterState {
  updaterState = {
    ...updaterState,
    ...next,
    currentVersion: app.getVersion(),
  };
  broadcastUpdaterState();
  return updaterState;
}

/**
 * Converts a stored e.code combo (e.g. 'Alt+Space', 'Ctrl+Shift+KeyQ')
 * into an Electron globalShortcut accelerator ('Alt+Space', 'CommandOrControl+Shift+Q').
 */
function toElectronAccelerator(codeCombo: string): string | null {
  const raw = (codeCombo || '').trim();
  if (!raw) return null;
  const parts = raw.split('+').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return null;

  const mapped = parts.map((part) => {
    const lower = part.toLowerCase();
    if (lower === 'ctrl' || lower === 'control') return 'CommandOrControl';
    if (lower === 'alt') return 'Alt';
    if (lower === 'shift') return 'Shift';
    if (lower === 'meta' || lower === 'super') return 'Super';
    if (part === 'Space') return 'Space';
    if (part === 'Tab') return 'Tab';
    if (part === 'Backquote') return '`';
    if (/^Key([A-Z])$/.test(part)) return part.slice(3);
    if (/^Digit([0-9])$/.test(part)) return part.slice(5);
    if (/^F([1-9]|1[0-2])$/.test(part)) return part;
    return part;
  });

  return mapped.join('+');
}

function shouldKeepOverlayPrewarmed(): boolean {
  if (isQuitting) return false;
  const settings = store.getSettings();
  if (settings.overlayPrewarmEnabled === false) return false;
  if (settings.overlayEnabled || settings.directOverlayEnabled) return true;
  if (
    settings.builtInCategoryShortcuts?.games ||
    settings.builtInCategoryShortcuts?.apps
  ) {
    return true;
  }
  return store.listCategories().some((c) => Boolean(c.shortcut));
}

function closeOverlayWindow(forceDestroy: boolean = false): void {
  if (!forceDestroy && shouldKeepOverlayPrewarmed() && overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.hide();
    isOverlayVisible = false;
    currentOverlayBackdropSnapshot = null;
    return;
  }
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.close();
  }
  overlayWindow = null;
  isOverlayVisible = false;
  isOverlayReady = false;
  currentOverlayCategoryId = null;
  currentOverlayBackdropSnapshot = null;
}

function createOverlayBrowserWindow(
  bounds: { x: number; y: number; width: number; height: number },
  query: string,
  showOnReady: boolean
): BrowserWindow {
  isOverlayReady = false;
  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: Math.max(200, bounds.height - 1),
    title: '',
    type: 'toolbar',
    frame: false,
    thickFrame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.setMenu(null);
  win.removeMenu();
  win.setAlwaysOnTop(true, 'screen-saver');
  void win.loadURL(getRendererUrl(query));

  win.once('ready-to-show', () => {
    isOverlayReady = true;
    if (showOnReady && overlayWindow === win && !win.isDestroyed()) {
      win.show();
      win.focus();
      isOverlayVisible = true;
    }
  });

  win.on('closed', () => {
    if (overlayWindow === win) {
      overlayWindow = null;
      isOverlayVisible = false;
      isOverlayReady = false;
      currentOverlayCategoryId = null;
      currentOverlayBackdropSnapshot = null;
    }
  });

  return win;
}

function ensurePrewarmedOverlayWindow(): void {
  if (!shouldKeepOverlayPrewarmed()) return;
  if (overlayWindow && !overlayWindow.isDestroyed()) return;
  const cursorPoint = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursorPoint);
  overlayWindow = createOverlayBrowserWindow(
    display.bounds,
    '?mode=overlay&variant=vertical',
    false
  );
}

function syncOverlayPrewarmState(): void {
  if (shouldKeepOverlayPrewarmed()) {
    ensurePrewarmedOverlayWindow();
  } else if (overlayWindow && !overlayWindow.isDestroyed() && !isOverlayVisible) {
    closeOverlayWindow(true);
  }
}

async function captureDisplayBackdrop(
  displayId: number,
  width: number,
  height: number
): Promise<string | null> {
  try {
    const thumbW = Math.min(1280, Math.max(640, Math.round(width / 2)));
    const thumbH = Math.min(720, Math.max(360, Math.round(height / 2)));
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: thumbW, height: thumbH },
    });
    const matched =
      sources.find((s) => String(s.display_id) === String(displayId)) ??
      sources[0];
    if (!matched || matched.thumbnail.isEmpty()) return null;
    return matched.thumbnail.toDataURL();
  } catch {
    return null;
  }
}

async function toggleOverlayWindow(
  variant: OverlayModeVariant,
  categoryIdOverride: string | null = null
): Promise<void> {
  if (overlayWindow && !overlayWindow.isDestroyed() && isOverlayVisible) {
    if (
      currentOverlayVariant === variant &&
      currentOverlayCategoryId === categoryIdOverride
    ) {
      closeOverlayWindow();
      return;
    }
  }

  currentOverlayVariant = variant;
  currentOverlayCategoryId = categoryIdOverride;
  const cursorPoint = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursorPoint);
  const { x, y, width, height } = display.bounds;

  const settings = store.getSettings();
  currentOverlayBackdropSnapshot =
    settings.overlayBackdropMode === 'blur'
      ? await captureDisplayBackdrop(display.id, width, height)
      : null;

  if (overlayWindow && !overlayWindow.isDestroyed() && isOverlayReady) {
    overlayWindow.setBounds({
      x,
      y,
      width,
      height: Math.max(200, height - 1),
    });
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    overlayWindow.webContents.send('overlay:activate', {
      variant,
      categoryId: categoryIdOverride,
    });
    overlayWindow.show();
    overlayWindow.focus();
    isOverlayVisible = true;
    return;
  }

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    closeOverlayWindow(true);
  }

  const query =
    variant === 'direct_dock'
      ? categoryIdOverride
        ? `?mode=overlay&variant=direct&categoryId=${encodeURIComponent(categoryIdOverride)}`
        : '?mode=overlay&variant=direct'
      : '?mode=overlay&variant=vertical';
  overlayWindow = createOverlayBrowserWindow({ x, y, width, height }, query, true);
}

function registerOverlayShortcut(
  kind: 'vertical' | 'direct',
  shortcut: string,
  enabled: boolean
): void {
  if (kind === 'vertical' && registeredOverlayAccelerator) {
    try {
      globalShortcut.unregister(registeredOverlayAccelerator);
    } catch {
      // Ignore
    }
    registeredOverlayAccelerator = null;
  }
  if (kind === 'direct' && registeredDirectOverlayAccelerator) {
    try {
      globalShortcut.unregister(registeredDirectOverlayAccelerator);
    } catch {
      // Ignore
    }
    registeredDirectOverlayAccelerator = null;
  }

  if (!enabled) return;
  const accel = toElectronAccelerator(shortcut);
  if (!accel) return;

  try {
    const ok = globalShortcut.register(accel, () => {
      toggleOverlayWindow(kind === 'direct' ? 'direct_dock' : 'vertical_line');
    });
    if (ok) {
      if (kind === 'vertical') {
        registeredOverlayAccelerator = accel;
      } else {
        registeredDirectOverlayAccelerator = accel;
      }
    }
  } catch {
    // Shortcut might already be bound by another app
  }
}

let registeredCategoryAccelerators: string[] = [];

function syncCategoryShortcuts(): void {
  for (const accel of registeredCategoryAccelerators) {
    try {
      globalShortcut.unregister(accel);
    } catch {
      // Ignore
    }
  }
  registeredCategoryAccelerators = [];

  const reserved = new Set<string>(
    [registeredOverlayAccelerator, registeredDirectOverlayAccelerator].filter(
      (x): x is string => Boolean(x)
    )
  );

  const settings = store.getSettings();
  const categories = store.listCategories();
  const entries: Array<{ shortcut: string | null | undefined; targetId: string }> = [
    { shortcut: settings.builtInCategoryShortcuts?.games, targetId: '__games__' },
    { shortcut: settings.builtInCategoryShortcuts?.apps, targetId: '__apps__' },
    ...categories.map((cat) => ({ shortcut: cat.shortcut, targetId: cat.id })),
  ];

  for (const entry of entries) {
    if (!entry.shortcut) continue;
    const accel = toElectronAccelerator(entry.shortcut);
    if (!accel || reserved.has(accel)) continue;
    reserved.add(accel);
    try {
      const ok = globalShortcut.register(accel, () => {
        void toggleOverlayWindow('direct_dock', entry.targetId);
      });
      if (ok) {
        registeredCategoryAccelerators.push(accel);
      }
    } catch {
      // Ignore if bound by another app
    }
  }
}

function syncAllOverlayShortcutsFromSettings(): void {
  const settings = store.getSettings();
  registerOverlayShortcut('vertical', settings.overlayShortcut, settings.overlayEnabled);
  registerOverlayShortcut(
    'direct',
    settings.directOverlayShortcut,
    settings.directOverlayEnabled
  );
  syncCategoryShortcuts();
}

function syncLaunchAtStartupSetting(): void {
  if (!app.isPackaged || process.platform !== 'win32') return;
  const settings = store.getSettings();
  try {
    app.setLoginItemSettings({
      openAtLogin: settings.launchAtStartup === true,
      path: process.execPath,
      args: ['--autostart'],
    });
  } catch {
    // Non-fatal if OS policy restricts login items
  }
}

function setupTray(): void {
  const iconFile = getIconPath('png');
  if (!fs.existsSync(iconFile)) return;
  const trayIcon = nativeImage.createFromPath(iconFile).resize({ width: 16, height: 16 });
  tray = new Tray(trayIcon);
  tray.setToolTip('Project Siena');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Відкрити Project Siena',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Швидкий оверлей',
      click: () => toggleOverlayWindow('vertical_line'),
    },
    {
      label: 'Налаштування',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
          mainWindow.webContents.send('app:open-settings');
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Вийти',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createMainWindow(): void {
  const userDataDir = app.getPath('userData');
  const winState = loadWindowState(userDataDir);
  const iconFile = getIconPath('ico');

  mainWindow = new BrowserWindow({
    x: winState.x,
    y: winState.y,
    width: winState.width,
    height: winState.height,
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    backgroundColor: '#0B0D12',
    icon: fs.existsSync(iconFile) ? iconFile : undefined,
    show: false,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (winState.isMaximized) {
    mainWindow.maximize();
  }

  const isAutostartLaunch = process.argv.includes('--autostart');

  void mainWindow.loadURL(getRendererUrl());

  mainWindow.once('ready-to-show', () => {
    if (!isAutostartLaunch) {
      mainWindow?.show();
    }
  });

  const persistGeometry = () => {
    if (mainWindow) {
      saveWindowState(userDataDir, mainWindow);
    }
  };
  mainWindow.on('resize', persistGeometry);
  mainWindow.on('move', persistGeometry);
  mainWindow.on('close', (event) => {
    persistGeometry();
    const settings = store.getSettings();
    const keepInTray =
      !isQuitting && (settings.overlayEnabled || settings.directOverlayEnabled);
    if (keepInTray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupProtocol(): void {
  const distDir = getDistDir();
  protocol.handle(PROTOCOL_SCHEME, (request) => {
    const url = new URL(request.url);
    let relPath = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (!relPath || relPath.endsWith('/')) {
      relPath = 'index.html';
    }
    let targetPath = path.join(distDir, relPath);
    if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
      targetPath = path.join(distDir, 'index.html');
    }
    const ext = path.extname(targetPath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const data = fs.readFileSync(targetPath);
    return new Response(data, {
      status: 200,
      headers: { 'Content-Type': mime },
    });
  });
}

function setupAutoUpdater(): void {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    setUpdaterState({ status: 'checking', error: undefined });
  });

  autoUpdater.on('update-available', (info) => {
    setUpdaterState({
      status: 'available',
      availableVersion: info.version,
      progress: 0,
      error: undefined,
    });
  });

  autoUpdater.on('update-not-available', () => {
    setUpdaterState({
      status: 'not-available',
      availableVersion: undefined,
      progress: undefined,
      error: undefined,
    });
  });

  autoUpdater.on('download-progress', (progressObj) => {
    setUpdaterState({
      status: 'downloading',
      progress: Math.round(progressObj.percent),
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    setUpdaterState({
      status: 'downloaded',
      availableVersion: info.version,
      progress: 100,
      error: undefined,
    });
  });

  autoUpdater.on('error', (err) => {
    setUpdaterState({
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  });

  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {
        // Silently ignore network/offline errors on startup
      });
    }, 4500);
  }
}

function registerIpcHandlers(): void {
  // Window controls
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });
  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });

  // Native Bridge (FS + JSON store)
  ipcMain.handle('bridge:listGames', () => store.listGames());
  ipcMain.handle('bridge:getGame', (_e, id: string) => store.getGame(id));
  ipcMain.handle('bridge:saveGame', (_e, game: GameProject) => store.saveGame(game));
  ipcMain.handle(
    'bridge:deleteGame',
    (_e, id: string, options?: DeleteGameOptions) => store.deleteGame(id, options)
  );
  ipcMain.handle('bridge:listCategories', () => store.listCategories());
  ipcMain.handle('bridge:saveCategory', (_e, category: CustomCategory) => {
    const saved = store.saveCategory(category);
    syncCategoryShortcuts();
    syncOverlayPrewarmState();
    return saved;
  });
  ipcMain.handle('bridge:deleteCategory', (_e, categoryId: string) => {
    store.deleteCategory(categoryId);
    syncCategoryShortcuts();
    syncOverlayPrewarmState();
  });
  ipcMain.handle('bridge:listProfiles', (_e, gameId: string) =>
    store.listProfiles(gameId)
  );
  ipcMain.handle('bridge:saveProfile', (_e, profile: SaveProfile) =>
    store.saveProfile(profile)
  );
  ipcMain.handle('bridge:deleteProfile', (_e, id: string) =>
    store.deleteProfile(id)
  );
  ipcMain.handle('bridge:getSettings', () => store.getSettings());
  ipcMain.handle('bridge:saveSettings', (_e, settings: AppSettings) => {
    const saved = store.saveSettings(settings);
    syncAllOverlayShortcutsFromSettings();
    syncOverlayPrewarmState();
    syncLaunchAtStartupSetting();
    return saved;
  });
  ipcMain.handle('bridge:inspectGameFolder', (_e, gameId: string) =>
    store.inspectGameFolder(gameId)
  );
  ipcMain.handle(
    'bridge:writeGameFolderFile',
    (_e, gameId: string, file: VirtualSaveFile | null) =>
      store.writeGameFolderFile(gameId, file)
  );
  ipcMain.handle('bridge:listBackups', (_e, gameId?: string) =>
    store.listBackups(gameId)
  );
  ipcMain.handle('bridge:createBackup', (_e, backup: SaveBackup) =>
    store.createBackup(backup)
  );
  ipcMain.handle('bridge:deleteBackup', (_e, id: string) =>
    store.deleteBackup(id)
  );
  ipcMain.handle('bridge:restoreBackup', (_e, backupId: string) =>
    store.restoreBackup(backupId)
  );
  ipcMain.handle('bridge:listLogs', (_e, gameId?: string) =>
    store.listLogs(gameId)
  );
  ipcMain.handle('bridge:addLog', (_e, entry: BridgeLogEntry) =>
    store.addLog(entry)
  );
  ipcMain.handle('bridge:clearLogs', () => store.clearLogs());
  ipcMain.handle('bridge:launchGame', (_e, game: GameProject) =>
    store.launchGame(game)
  );
  ipcMain.handle('bridge:openSaveFolder', (_e, game: GameProject) =>
    store.openSaveFolder(game)
  );
  ipcMain.handle('bridge:checkGameAvailability', (_e, game: GameProject) =>
    store.checkGameAvailability(game)
  );

  // Native Dialogs
  ipcMain.handle('dialogs:pickLaunchTarget', async () => {
    const parent = mainWindow ?? undefined;
    const result = await dialog.showOpenDialog(parent as BrowserWindow, {
      title: 'Оберіть ярлик або виконуваний файл',
      properties: ['openFile'],
      filters: [
        { name: 'Ярлики та програми', extensions: ['lnk', 'exe', 'url', 'bat', 'cmd'] },
        { name: 'Усі файли', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('dialogs:pickSaveFile', async () => {
    const parent = mainWindow ?? undefined;
    const result = await dialog.showOpenDialog(parent as BrowserWindow, {
      title: 'Оберіть файл збереження',
      properties: ['openFile'],
      filters: [{ name: 'Усі файли збережень', extensions: ['*'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const fullPath = result.filePaths[0];
    return {
      fullPath,
      dir: path.dirname(fullPath),
      fileName: path.basename(fullPath),
    };
  });

  ipcMain.handle('dialogs:pickFolder', async (_e, initialPath?: string) => {
    const parent = mainWindow ?? undefined;
    const result = await dialog.showOpenDialog(parent as BrowserWindow, {
      title: 'Оберіть папку',
      defaultPath:
        initialPath && fs.existsSync(initialPath) ? initialPath : undefined,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle(
    'dialogs:listShortcutFilesInFolder',
    async (_e, folderPath: string) => {
      if (!folderPath || !fs.existsSync(folderPath)) return [];
      try {
        const entries = fs.readdirSync(folderPath, { withFileTypes: true });
        return entries
          .filter(
            (entry) =>
              entry.isFile() && /\.(lnk|url|exe)$/i.test(entry.name)
          )
          .map((entry) => path.join(folderPath, entry.name));
      } catch {
        return [];
      }
    }
  );

  // Steam Covers & Native App Icon Extraction
  ipcMain.handle('covers:search', (_e, query: string) =>
    searchSteamCovers(query)
  );
  ipcMain.handle('covers:resolve', (_e, candidate: CoverCandidate) =>
    resolveSteamCoverDataUrl(candidate)
  );
  ipcMain.handle('covers:extractAppIcon', (_e, launchTarget: string) =>
    extractNativeAppIcon(launchTarget)
  );
  ipcMain.handle('covers:searchIcons', (_e, query: string) =>
    searchWebIcons(query)
  );

  // Overlay IPC
  ipcMain.handle('overlay:close', () => {
    closeOverlayWindow();
  });
  ipcMain.handle('overlay:getBackdropSnapshot', () => currentOverlayBackdropSnapshot);
  ipcMain.handle(
    'overlay:updateShortcut',
    (_e, shortcut: string, enabled: boolean) => {
      registerOverlayShortcut('vertical', shortcut, enabled);
    }
  );
  ipcMain.handle(
    'overlay:updateDirectShortcut',
    (_e, shortcut: string, enabled: boolean) => {
      registerOverlayShortcut('direct', shortcut, enabled);
    }
  );

  // Windows System Accent Color IPC
  const readWindowsAccentHex = (): string | null => {
    try {
      const raw = systemPreferences.getAccentColor();
      if (raw && raw.length >= 6) {
        return `#${raw.slice(0, 6).toUpperCase()}`;
      }
    } catch {
      // Unsupported platform
    }
    return null;
  };

  ipcMain.handle('theme:get-accent-color', () => readWindowsAccentHex());

  if (process.platform === 'win32') {
    systemPreferences.on('accent-color-changed', (_event, newColor) => {
      const hex =
        newColor && newColor.length >= 6
          ? `#${newColor.slice(0, 6).toUpperCase()}`
          : readWindowsAccentHex();
      if (!hex) return;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('theme:accent-changed', hex);
      }
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.webContents.send('theme:accent-changed', hex);
      }
    });
  }

  // Auto-Updater IPC
  ipcMain.handle('updater:get-state', () => updaterState);
  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      return setUpdaterState({ status: 'unsupported' });
    }
    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      setUpdaterState({
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return updaterState;
  });
  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged) return;
    await autoUpdater.downloadUpdate();
  });
  ipcMain.handle('updater:install', () => {
    if (!app.isPackaged) return;
    isQuitting = true;
    closeOverlayWindow(true);
    globalShortcut.unregisterAll();
    autoUpdater.quitAndInstall(false, true);
  });
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    store = new NativeFsStore(app.getPath('userData'));
    setupProtocol();
    registerIpcHandlers();
    createMainWindow();
    setupTray();
    syncAllOverlayShortcutsFromSettings();
    setTimeout(() => {
      ensurePrewarmedOverlayWindow();
    }, 1500);
    syncLaunchAtStartupSetting();
    setupAutoUpdater();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    closeOverlayWindow(true);
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
