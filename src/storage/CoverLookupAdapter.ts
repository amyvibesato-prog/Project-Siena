import type { CoverCandidate, CoverLookupBridge } from '../types/covers';

export type { CoverCandidate, CoverLookupBridge };

function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function splitTitleLines(raw: string): [string, string] {
  const clean = (raw.trim() || 'Нова гра').slice(0, 34);
  const words = clean.split(/\s+/);
  if (clean.length <= 13 || words.length <= 1) {
    return [clean, ''];
  }
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
}

interface PosterTheme {
  id: string;
  label: string;
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  accent: string;
  secondary: string;
  motif: 'eclipse' | 'crest' | 'arch';
}

const LOCAL_POSTER_THEMES: PosterTheme[] = [
  {
    id: 'ember',
    label: 'Жарина',
    bgTop: '#241811',
    bgMid: '#151216',
    bgBottom: '#0A0B0E',
    accent: '#E5A93C',
    secondary: '#C2591F',
    motif: 'eclipse',
  },
  {
    id: 'verdant',
    label: 'Смарагд',
    bgTop: '#10221F',
    bgMid: '#0F181C',
    bgBottom: '#080B0F',
    accent: '#34D399',
    secondary: '#E5A93C',
    motif: 'crest',
  },
  {
    id: 'astral',
    label: 'Астрал',
    bgTop: '#1C1833',
    bgMid: '#121626',
    bgBottom: '#090B12',
    accent: '#A78BFA',
    secondary: '#60A5FA',
    motif: 'arch',
  },
];

function buildLocalPosterSvg(title: string, theme: PosterTheme): string {
  const [line1, line2] = splitTitleLines(title);
  const motifMarkup =
    theme.motif === 'eclipse'
      ? `
        <circle cx="200" cy="215" r="82" fill="none" stroke="${theme.accent}" stroke-opacity="0.42" stroke-width="2.2"/>
        <circle cx="200" cy="215" r="68" fill="#0B0B0D" fill-opacity="0.62"/>
        <path d="M142 320 L258 170" stroke="${theme.accent}" stroke-width="3.2" stroke-linecap="round" stroke-opacity="0.72"/>
      `
      : theme.motif === 'crest'
        ? `
        <polygon points="200,136 266,190 242,276 158,276 134,190" fill="#0C1314" fill-opacity="0.58" stroke="${theme.accent}" stroke-opacity="0.62" stroke-width="2.2"/>
        <circle cx="200" cy="212" r="34" fill="none" stroke="${theme.secondary}" stroke-opacity="0.6" stroke-width="2"/>
        <line x1="200" y1="120" x2="200" y2="302" stroke="${theme.accent}" stroke-opacity="0.35" stroke-width="1.6"/>
      `
        : `
        <path d="M116 320 L116 212 A84 84 0 0 1 284 212 L284 320" fill="#0A0C16" fill-opacity="0.52" stroke="${theme.accent}" stroke-opacity="0.58" stroke-width="2.2"/>
        <polygon points="200,162 240,214 200,266 160,214" fill="${theme.accent}" fill-opacity="0.18" stroke="${theme.secondary}" stroke-opacity="0.7" stroke-width="1.8"/>
      `;

  return toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="bg_${theme.id}" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="${theme.bgTop}"/>
      <stop offset="52%" stop-color="${theme.bgMid}"/>
      <stop offset="100%" stop-color="${theme.bgBottom}"/>
    </linearGradient>
    <radialGradient id="glow_${theme.id}" cx="50%" cy="36%" r="52%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.44"/>
      <stop offset="55%" stop-color="${theme.secondary}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="${theme.bgBottom}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#bg_${theme.id})"/>
  <rect width="400" height="600" fill="url(#glow_${theme.id})"/>
  <rect x="20" y="20" width="360" height="560" rx="16" fill="none" stroke="${theme.accent}" stroke-opacity="0.2" stroke-width="1.4"/>
  ${motifMarkup}
  <line x1="72" y1="364" x2="328" y2="364" stroke="${theme.accent}" stroke-opacity="0.32" stroke-width="1"/>
  <text x="200" y="420" text-anchor="middle" fill="#F8FAFC" font-family="Georgia, Segoe UI, serif" font-size="25" font-weight="700" letter-spacing="1">${escapeXml(line1)}</text>
  ${line2 ? `<text x="200" y="454" text-anchor="middle" fill="#CBD5E1" font-family="Georgia, Segoe UI, serif" font-size="22" font-weight="600">${escapeXml(line2)}</text>` : ''}
</svg>
`);
}

function createWebFallbackCoverLookup(): CoverLookupBridge {
  return {
    isNative: false,
    async searchCovers(query: string): Promise<CoverCandidate[]> {
      const trimmed = query.trim();
      if (!trimmed) {
        return [];
      }
      return LOCAL_POSTER_THEMES.map((theme) => ({
        id: `local-${theme.id}-${trimmed.toLowerCase().replace(/\s+/g, '-')}`,
        title: `${trimmed} • ${theme.label}`,
        thumbnailDataUrl: buildLocalPosterSvg(trimmed, theme),
      }));
    },
    async resolveCoverDataUrl(candidate: CoverCandidate): Promise<string | null> {
      return candidate.thumbnailDataUrl || null;
    },
  };
}

function resolveNativeCoverLookup(): CoverLookupBridge | null {
  if (typeof window !== 'undefined' && window.sienaDesktop?.covers) {
    return window.sienaDesktop.covers;
  }
  return null;
}

export function createCoverLookupAdapter(
  explicitBridge?: CoverLookupBridge | null
): CoverLookupBridge {
  const fallback = createWebFallbackCoverLookup();
  const getTarget = (): CoverLookupBridge =>
    explicitBridge ?? resolveNativeCoverLookup() ?? fallback;

  return {
    get isNative(): boolean {
      return getTarget().isNative;
    },
    searchCovers(query: string) {
      return getTarget().searchCovers(query);
    },
    resolveCoverDataUrl(candidate: CoverCandidate) {
      return getTarget().resolveCoverDataUrl(candidate);
    },
  };
}

export const coverLookupAdapter: CoverLookupBridge = createCoverLookupAdapter();
