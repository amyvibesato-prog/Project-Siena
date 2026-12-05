import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ACCENT_HEX,
  computeAccentPalette,
  normalizeHexColor,
  parseCssColorToHex,
  resolveEffectiveTheme,
} from './accentTheme';

test('normalizeHexColor normalizes #RGB, #RRGGBB, and Windows 8-char RRGGBBAA hex strings', () => {
  assert.equal(normalizeHexColor('#e5a93c'), '#E5A93C');
  assert.equal(normalizeHexColor('  3b82f6  '), '#3B82F6');
  assert.equal(normalizeHexColor('#abc'), '#AABBCC');
  assert.equal(normalizeHexColor('1e90ffff'), '#1E90FF');
  assert.equal(normalizeHexColor('#0078D7FF'), '#0078D7');
  assert.equal(normalizeHexColor('not-a-color'), null);
  assert.equal(normalizeHexColor('#12345'), null);
});

test('parseCssColorToHex converts CSS rgb()/rgba() values cleanly', () => {
  assert.equal(parseCssColorToHex('rgb(229, 169, 60)'), '#E5A93C');
  assert.equal(parseCssColorToHex('rgba(59, 130, 246, 0.85)'), '#3B82F6');
  assert.equal(parseCssColorToHex('#22d3ee'), '#22D3EE');
  assert.equal(parseCssColorToHex('rgb(300, 0, 0)'), null);
});

test('computeAccentPalette returns readable WCAG contrastText for bright and deep accents', () => {
  const gold = computeAccentPalette('#E5A93C');
  assert.equal(gold.hex, '#E5A93C');
  assert.equal(gold.rgb, '229, 169, 60');
  assert.equal(gold.contrastText, '#141008');

  const cyan = computeAccentPalette('#22D3EE');
  assert.equal(cyan.contrastText, '#141008');

  const lime = computeAccentPalette('#84CC16');
  assert.equal(lime.contrastText, '#141008');

  const cobalt = computeAccentPalette('#3B82F6');
  assert.equal(cobalt.rgb, '59, 130, 246');
  assert.equal(cobalt.contrastText, '#FFFFFF');

  const crimson = computeAccentPalette('#F43F5E');
  assert.equal(crimson.contrastText, '#FFFFFF');

  const violet = computeAccentPalette('#7C3AED');
  assert.equal(violet.contrastText, '#FFFFFF');
  // Deep accents already have low luminance and do not need darkening on light surfaces
  assert.equal(violet.textOnLightHex, '#7C3AED');

  const fallback = computeAccentPalette('invalid');
  assert.equal(fallback.hex, DEFAULT_ACCENT_HEX);
});

test('computeAccentPalette computes darker readable textOnLightHex for bright accents', () => {
  const relativeLuminance = (hex: string): number => {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const lin = (c: number) =>
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };

  for (const hex of ['#E5A93C', '#22D3EE', '#34D399', '#A78BFA']) {
    const palette = computeAccentPalette(hex);
    assert.notEqual(palette.textOnLightHex, hex);
    assert.ok(
      relativeLuminance(palette.textOnLightHex) <= 0.165,
      `Expected ${palette.textOnLightHex} for ${hex} to have low luminance for light surfaces`
    );
  }
});

test('resolveEffectiveTheme resolves dark, light, and system modes cleanly', () => {
  assert.equal(resolveEffectiveTheme('dark', true), 'dark');
  assert.equal(resolveEffectiveTheme('light', false), 'light');
  assert.equal(resolveEffectiveTheme('system', true), 'light');
  assert.equal(resolveEffectiveTheme('system', false), 'dark');
});
