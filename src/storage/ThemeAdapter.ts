import type { DesktopThemeBridge } from '../types/theme';
import {
  DEFAULT_ACCENT_HEX,
  normalizeHexColor,
  parseCssColorToHex,
} from '../utils/accentTheme';

function probeBrowserCssAccentColor(): string | null {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !document.body
  ) {
    return null;
  }

  try {
    if (
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      !CSS.supports('color', 'AccentColor')
    ) {
      return null;
    }

    const probe = document.createElement('span');
    probe.style.position = 'fixed';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    probe.style.color = 'AccentColor';
    document.body.appendChild(probe);

    const computed = window.getComputedStyle(probe).color;
    probe.remove();

    return parseCssColorToHex(computed);
  } catch {
    return null;
  }
}

class ThemeAdapter implements DesktopThemeBridge {
  private get nativeBridge(): DesktopThemeBridge | undefined {
    if (typeof window === 'undefined') return undefined;
    return window.sienaDesktop?.theme;
  }

  get isNative(): boolean {
    return Boolean(this.nativeBridge?.isNative);
  }

  async getSystemAccentColor(): Promise<string | null> {
    if (this.nativeBridge?.getSystemAccentColor) {
      try {
        const nativeColor = await this.nativeBridge.getSystemAccentColor();
        const normalized = normalizeHexColor(nativeColor);
        if (normalized) return normalized;
      } catch {
        // Fall back to web CSS probe / default below
      }
    }

    return probeBrowserCssAccentColor() ?? DEFAULT_ACCENT_HEX;
  }

  onSystemAccentColorChanged(listener: (hex: string) => void): () => void {
    if (!this.nativeBridge?.onSystemAccentColorChanged) {
      return () => {};
    }

    return this.nativeBridge.onSystemAccentColorChanged((rawHex) => {
      const normalized = normalizeHexColor(rawHex);
      if (normalized) {
        listener(normalized);
      }
    });
  }
}

export const themeAdapter = new ThemeAdapter();
