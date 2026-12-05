import type { BridgeAdapter } from '../storage/BridgeAdapter';
import type { CoverLookupBridge } from './covers';
import type { DesktopDialogBridge } from './dialogs';
import type { OverlayBridge } from './overlay';
import type { DesktopThemeBridge } from './theme';

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'unsupported';

export interface UpdaterState {
  status: UpdaterStatus;
  currentVersion: string;
  availableVersion?: string;
  progress?: number;
  error?: string;
}

export interface UpdaterBridge {
  getUpdaterState(): Promise<UpdaterState>;
  checkForUpdates(): Promise<UpdaterState>;
  downloadUpdate(): Promise<void>;
  installUpdate(): Promise<void>;
  onUpdaterStateChanged(listener: (state: UpdaterState) => void): () => void;
}

export interface SienaDesktopBridge {
  nativeBridge?: BridgeAdapter;
  updater?: UpdaterBridge;
  covers?: CoverLookupBridge;
  dialogs?: DesktopDialogBridge;
  overlay?: OverlayBridge;
  theme?: DesktopThemeBridge;
  getPathForFile?: (file: File) => string;
  onOpenSettings?: (listener: () => void) => () => void;
  windowControls?: {
    minimize: () => void;
    maximize: () => void;
    close: () => void;
  };
}

declare global {
  interface Window {
    sienaDesktop?: SienaDesktopBridge;
  }
}
