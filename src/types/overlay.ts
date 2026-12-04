import type { OverlayModeVariant } from './bridge';

export interface OverlayBridge {
  isOverlayWindow: boolean;
  overlayVariant?: OverlayModeVariant;
  closeOverlay: () => void;
  updateOverlayShortcut: (shortcut: string, enabled: boolean) => Promise<void>;
  updateDirectOverlayShortcut?: (
    shortcut: string,
    enabled: boolean
  ) => Promise<void>;
}
