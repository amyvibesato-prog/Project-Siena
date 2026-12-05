import type { AppThemeMode, SavedAccentSwatch } from '../types/bridge';

export const DEFAULT_ACCENT_HEX = '#E5A93C';

export const DEFAULT_SAVED_ACCENT_SWATCHES: readonly SavedAccentSwatch[] = [
  { id: 'siena-gold', hex: '#E5A93C', name: 'Siena Gold' },
  { id: 'emerald', hex: '#34D399', name: 'Смарагд' },
  { id: 'cobalt', hex: '#3B82F6', name: 'Кобальт' },
  { id: 'crimson', hex: '#F43F5E', name: 'Кармін' },
  { id: 'amethyst', hex: '#A78BFA', name: 'Аметист' },
  { id: 'cyan', hex: '#22D3EE', name: 'Бірюза' },
] as const;

export type ResolvedTheme = 'dark' | 'light';

export interface AccentPalette {
  hex: string;
  rgb: string;
  lightHex: string;
  darkHex: string;
  textOnLightHex: string;
  contrastText: '#141008' | '#FFFFFF';
}

function toHexByte(value: number): string {
  return Math.min(255, Math.max(0, Math.round(value)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

function formatRgbHex(r: number, g: number, b: number): string {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

/**
 * Normalizes `#RGB`, `#RRGGBB`, or 8-char Windows `RRGGBBAA` hex color strings
 * into `#RRGGBB` uppercase format. Returns `null` when invalid.
 */
export function normalizeHexColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{8}$/.test(cleaned)) {
    return `#${cleaned.slice(0, 6).toUpperCase()}`;
  }
  return null;
}

/**
 * Parses either a hex string or CSS `rgb(...)` / `rgba(...)` string into `#RRGGBB`.
 */
export function parseCssColorToHex(raw: unknown): string | null {
  const asHex = normalizeHexColor(raw);
  if (asHex) return asHex;
  if (typeof raw !== 'string') return null;
  const match = raw
    .trim()
    .match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i);
  if (!match) return null;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  if (
    !Number.isFinite(r) ||
    !Number.isFinite(g) ||
    !Number.isFinite(b) ||
    r > 255 ||
    g > 255 ||
    b > 255
  ) {
    return null;
  }
  return formatRgbHex(r, g, b);
}

function srgbChannelToLinear(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function relativeLuminance(r: number, g: number, b: number): number {
  return (
    0.2126 * srgbChannelToLinear(r) +
    0.7152 * srgbChannelToLinear(g) +
    0.0722 * srgbChannelToLinear(b)
  );
}

function darkenForLightSurface(r: number, g: number, b: number): string {
  const targetMaxLuminance = 0.16;
  if (relativeLuminance(r, g, b) <= targetMaxLuminance) {
    return formatRgbHex(r, g, b);
  }
  let low = 0.15;
  let high = 1.0;
  for (let i = 0; i < 16; i += 1) {
    const mid = (low + high) / 2;
    const lum = relativeLuminance(r * mid, g * mid, b * mid);
    if (lum > targetMaxLuminance) {
      high = mid;
    } else {
      low = mid;
    }
  }
  return formatRgbHex(r * low, g * low, b * low);
}

/**
 * Computes derived CSS palette values (`hex`, `rgb`, `lightHex`, `darkHex`,
 * `textOnLightHex`, and WCAG-readable `contrastText`) from any accent hex color.
 */
export function computeAccentPalette(rawHex: string): AccentPalette {
  const hex = normalizeHexColor(rawHex) ?? DEFAULT_ACCENT_HEX;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);

  const lightHex = formatRgbHex(
    r + (255 - r) * 0.28,
    g + (255 - g) * 0.28,
    b + (255 - b) * 0.28
  );
  const darkHex = formatRgbHex(r * 0.82, g * 0.82, b * 0.82);
  const textOnLightHex = darkenForLightSurface(r, g, b);

  const luminance = relativeLuminance(r, g, b);

  const contrastText: '#141008' | '#FFFFFF' =
    luminance > 0.34 ? '#141008' : '#FFFFFF';

  return {
    hex,
    rgb: `${r}, ${g}, ${b}`,
    lightHex,
    darkHex,
    textOnLightHex,
    contrastText,
  };
}

/**
 * Resolves `system | dark | light` into concrete `'dark' | 'light'`.
 */
export function resolveEffectiveTheme(
  mode: AppThemeMode,
  systemPrefersLight?: boolean
): ResolvedTheme {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  if (typeof systemPrefersLight === 'boolean') {
    return systemPrefersLight ? 'light' : 'dark';
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    return window.matchMedia('(prefers-color-scheme: light)').matches
      ? 'light'
      : 'dark';
  }
  return 'dark';
}

/**
 * Applies `data-theme` and `color-scheme` to `document.documentElement`.
 */
export function applyThemeToDocument(
  mode: AppThemeMode,
  systemPrefersLight?: boolean
): ResolvedTheme {
  const resolved = resolveEffectiveTheme(mode, systemPrefersLight);
  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.style.colorScheme = resolved;
  }
  return resolved;
}

/**
 * Applies computed `--siena-accent*` CSS custom properties onto `document.documentElement`.
 */
export function applyAccentColorToDocument(
  rawHex: string,
  resolvedTheme?: ResolvedTheme
): AccentPalette {
  const palette = computeAccentPalette(rawHex);
  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement;
    const effectiveTheme: ResolvedTheme =
      resolvedTheme ??
      (root.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
    const rootStyle = root.style;
    rootStyle.setProperty('--siena-accent', palette.hex);
    rootStyle.setProperty('--siena-accent-rgb', palette.rgb);
    rootStyle.setProperty('--siena-accent-light', palette.lightHex);
    rootStyle.setProperty('--siena-accent-dark', palette.darkHex);
    rootStyle.setProperty(
      '--siena-accent-text',
      effectiveTheme === 'light' ? palette.textOnLightHex : palette.lightHex
    );
    rootStyle.setProperty('--siena-accent-contrast', palette.contrastText);
  }
  return palette;
}
