import type { OverlayModeVariant } from './bridge';

export interface OverlayBridge {
  isOverlayWindow: boolean;
  overlayVariant?: OverlayModeVariant;
  closeOverlay: () => void;
  getBackdropSnapshot?: () => Promise<string | null>;
  updateOverlayShortcut: (shortcut: string, enabled: boolean) => Promise<void>;
  updateDirectOverlayShortcut?: (
    shortcut: string,
    enabled: boolean
  ) => Promise<void>;
  onNavigateCategory?: (listener: (targetId: string) => void) => () => void;
}
