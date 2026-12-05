import type { UpdaterBridge, UpdaterState } from '../types/updater';

export type { UpdaterBridge, UpdaterState };

export const APP_VERSION = '1.0.3';

export const WEB_UNSUPPORTED_UPDATER_STATE: UpdaterState = {
  status: 'unsupported',
  currentVersion: APP_VERSION,
};

function createWebFallbackUpdater(): UpdaterBridge {
  return {
    async getUpdaterState(): Promise<UpdaterState> {
      return { ...WEB_UNSUPPORTED_UPDATER_STATE };
    },
    async checkForUpdates(): Promise<UpdaterState> {
      return { ...WEB_UNSUPPORTED_UPDATER_STATE };
    },
    async downloadUpdate(): Promise<void> {
      return Promise.resolve();
    },
    async installUpdate(): Promise<void> {
      return Promise.resolve();
    },
    onUpdaterStateChanged(): () => void {
      return () => undefined;
    },
  };
}

function resolveNativeUpdater(): UpdaterBridge | null {
  if (typeof window !== 'undefined' && window.sienaDesktop?.updater) {
    return window.sienaDesktop.updater;
  }
  return null;
}

export function createUpdaterAdapter(
  explicitBridge?: UpdaterBridge | null
): UpdaterBridge {
  const fallback = createWebFallbackUpdater();

  const getTarget = (): UpdaterBridge =>
    explicitBridge ?? resolveNativeUpdater() ?? fallback;

  return {
    getUpdaterState() {
      return getTarget().getUpdaterState();
    },
    checkForUpdates() {
      return getTarget().checkForUpdates();
    },
    downloadUpdate() {
      return getTarget().downloadUpdate();
    },
    installUpdate() {
      return getTarget().installUpdate();
    },
    onUpdaterStateChanged(listener) {
      return getTarget().onUpdaterStateChanged(listener);
    },
  };
}

export const updaterAdapter: UpdaterBridge = createUpdaterAdapter();
