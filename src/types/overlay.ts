import type { OverlayModeVariant } from './bridge';

export interface OverlayActivatePayload {
  variant: OverlayModeVariant;
  categoryId: string | null;
}

export interface OverlayBridge {
  isOverlayWindow: boolean;
  overlayVariant?: OverlayModeVariant;
  closeOverlay: () => void;
  updateOverlayShortcut: (shortcut: string, enabled: boolean) => Promise<void>;
  updateDirectOverlayShortcut?: (
    shortcut: string,
    enabled: boolean
  ) => Promise<void>;
  onActivateOverlay?: (
    listener: (payload: OverlayActivatePayload) => void
  ) => () => void;
  notifyFrameReady?: () => void;
  onNavigateCategory?: (listener: (targetId: string) => void) => () => void;
}
