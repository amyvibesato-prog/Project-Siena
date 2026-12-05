import type { CoverCandidate, CoverLookupBridge } from '../types/covers';
import {
  composeSimpleIconPosterSvgDataUrl,
  extractAppSearchTerms,
  type ItunesSoftwareResult,
  matchKnownAppIcon,
  pickBestItunesAppMatches,
} from '../utils/appIcons';
import {
  type InspectedShortcutFile,
  inspectShortcutOrExecutableFile,
  renderDibIconPayloadToPngDataUrl,
} from '../utils/fileIconExtractor';
import { resolveDesktopFilePath } from '../utils/launchTarget';

export interface ExtractedFileInspectionResult {
  resolvedLaunchTarget: string;
  iconLocationHint: string | null;
  suggestedName: string | null;
  posterDataUrl: string | null;
}

export interface AppIconLookupAdapter {
  readonly isNative: boolean;
  searchAppIcons: (
    appName: string,
    launchTarget?: string
  ) => Promise<CoverCandidate[]>;
  resolveAppIconDataUrl: (candidate: CoverCandidate) => Promise<string | null>;
  autoResolveAppIcon: (
    launchTarget: string,
    appName?: string
  ) => Promise<string | null>;
  extractFromFile: (file: File) => Promise<ExtractedFileInspectionResult>;
  registerExtractedFileIcon: (
    launchTarget: string,
    posterDataUrl: string
  ) => void;
}

const REQUEST_TIMEOUT_MS = 4500;
const MIN_RASTER_BYTES = 500;
const MIN_ICON_DIMENSION = 32;

function resolveNativeCoversBridge(): CoverLookupBridge | null {
  if (typeof window !== 'undefined' && window.sienaDesktop?.covers) {
    return window.sienaDesktop.covers;
  }
  return null;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number = REQUEST_TIMEOUT_MS
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return response;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Composes a fetched raster icon (PNG/JPG/WebP/ICO data URL) onto a cohesive
 * 600x900 obsidian poster centered at (300, 450) so both 2:3 library cards and
 * 1:1 overlay tiles frame the app icon cleanly with high-DPI sharpness.
 */
async function composeRasterIconPosterDataUrl(
  rawDataUrl: string,
  accentHex: string = '#E5A93C',
  minDimension: number = MIN_ICON_DIMENSION
): Promise<string | null> {
  if (typeof document === 'undefined') {
    return rawDataUrl;
  }

  const img = await loadImageElement(rawDataUrl);
  if (
    !img ||
    img.naturalWidth < minDimension ||
    img.naturalHeight < minDimension
  ) {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 900;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return rawDataUrl;
  }

  // Dark obsidian base gradient
  const bg = ctx.createLinearGradient(0, 0, 600, 900);
  bg.addColorStop(0, '#171E2C');
  bg.addColorStop(0.55, '#10141E');
  bg.addColorStop(1, '#080A0F');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 600, 900);

  // Subtle ambient glow from the icon itself
  ctx.save();
  try {
    if ('filter' in ctx) {
      ctx.filter = 'blur(63px)';
    }
    ctx.globalAlpha = 0.24;
    ctx.drawImage(img, 30, 180, 540, 540);
  } catch {
    // Ignore filter fallback
  }
  ctx.restore();

  // Accent radial highlight around center badge
  const radial = ctx.createRadialGradient(300, 450, 30, 300, 450, 323);
  radial.addColorStop(0, `${accentHex}38`);
  radial.addColorStop(0.65, `${accentHex}10`);
  radial.addColorStop(1, 'rgba(8, 10, 15, 0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, 600, 900);

  // Frosted glass center tile (dead-center at 300, 450 -> preserves 224/400 = 336/600 = 0.56 ratio)
  const badgeX = 132;
  const badgeY = 282;
  const badgeSize = 336;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  drawRoundedRectPath(ctx, badgeX, badgeY, badgeSize, badgeSize, 72);
  ctx.fillStyle = 'rgba(18, 23, 35, 0.88)';
  ctx.fill();
  ctx.restore();

  drawRoundedRectPath(ctx, badgeX, badgeY, badgeSize, badgeSize, 72);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2.25;
  ctx.stroke();

  // Draw crisp icon inside padded rounded clip
  const innerPad = 36;
  const iconSize = badgeSize - innerPad * 2;
  const iconX = badgeX + innerPad;
  const iconY = badgeY + innerPad;

  ctx.save();
  drawRoundedRectPath(ctx, iconX, iconY, iconSize, iconSize, 48);
  ctx.clip();
  ctx.drawImage(img, iconX, iconY, iconSize, iconSize);
  ctx.restore();

  const webp = canvas.toDataURL('image/webp', 0.92);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/png');
}

async function fetchRasterUrlAsPosterDataUrl(
  url: string,
  accentHex: string = '#E5A93C'
): Promise<string | null> {
  const res = await fetchWithTimeout(url);
  if (!res || !res.ok) {
    return null;
  }
  const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
  if (contentType && !contentType.startsWith('image/')) {
    return null;
  }
  const blob = await res.blob();
  if (blob.size < MIN_RASTER_BYTES) {
    return null;
  }
  const rawDataUrl = await blobToDataUrl(blob);
  if (!rawDataUrl) {
    return null;
  }
  return composeRasterIconPosterDataUrl(rawDataUrl, accentHex);
}

async function fetchSimpleIconCandidate(
  slug: string,
  title: string,
  accentHex: string
): Promise<CoverCandidate | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!/^[a-z0-9.-]+$/.test(cleanSlug)) {
    return null;
  }
  const res = await fetchWithTimeout(
    `https://cdn.simpleicons.org/${encodeURIComponent(cleanSlug)}`
  );
  if (!res || !res.ok) {
    return null;
  }
  const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
  if (contentType && !contentType.includes('svg')) {
    return null;
  }
  const svgText = await res.text();
  const dataUrl = composeSimpleIconPosterSvgDataUrl(svgText, accentHex);
  if (!dataUrl) {
    return null;
  }
  return {
    id: `simpleicon-${cleanSlug}`,
    title: `${title} (значок)`,
    thumbnailDataUrl: dataUrl,
  };
}

export function createAppIconLookupAdapter(): AppIconLookupAdapter {
  const searchCache = new Map<string, CoverCandidate[]>();
  const inflightSearches = new Map<string, Promise<CoverCandidate[]>>();
  const registeredFileIcons = new Map<string, string>();

  const buildCacheKey = (appName: string, launchTarget: string): string =>
    `${launchTarget.trim().toLowerCase()}||${appName.trim().toLowerCase()}`;

  const normalizeTargetKey = (launchTarget: string): string =>
    launchTarget.trim().replace(/^["']|["']$/g, '').toLowerCase();

  const registerIconInternal = (launchTarget: string, posterDataUrl: string) => {
    const key = normalizeTargetKey(launchTarget);
    if (!key || !posterDataUrl) return;
    registeredFileIcons.set(key, posterDataUrl);
    // Invalidate cached searches for this target so the file icon takes #1 priority
    for (const cachedKey of Array.from(searchCache.keys())) {
      if (cachedKey.startsWith(`${key}||`)) {
        searchCache.delete(cachedKey);
      }
    }
  };

  const composeEmbeddedIcon = async (
    inspected: InspectedShortcutFile
  ): Promise<string | null> => {
    const embedded = inspected.embeddedIcon;
    if (!embedded) return null;

    let poster = await composeRasterIconPosterDataUrl(
      embedded.dataUrl,
      '#E5A93C',
      16
    );
    if (!poster && embedded.dibBytes) {
      const dibPng = renderDibIconPayloadToPngDataUrl(embedded.dibBytes);
      if (dibPng) {
        poster = await composeRasterIconPosterDataUrl(dibPng, '#E5A93C', 16);
      }
    }
    return poster;
  };

  const performSearch = async (
    appName: string,
    launchTarget: string
  ): Promise<CoverCandidate[]> => {
    const candidates: CoverCandidate[] = [];
    const seenDataUrls = new Set<string>();

    const pushCandidate = (candidate: CoverCandidate | null) => {
      if (!candidate || !candidate.thumbnailDataUrl) return;
      if (seenDataUrls.has(candidate.thumbnailDataUrl)) return;
      seenDataUrls.add(candidate.thumbnailDataUrl);
      candidates.push(candidate);
    };

    const registeredPoster = registeredFileIcons.get(
      normalizeTargetKey(launchTarget)
    );
    if (registeredPoster) {
      pushCandidate({
        id: 'file-embedded-icon',
        title: 'Іконка з файлу',
        thumbnailDataUrl: registeredPoster,
      });
    }

    const nativeBridge = resolveNativeCoversBridge();

    // 1. Native desktop .exe / .lnk icon extraction when running inside Windows .exe
    if (nativeBridge?.extractAppIcon && launchTarget.trim()) {
      try {
        const nativeRaw = await nativeBridge.extractAppIcon(launchTarget.trim());
        if (nativeRaw) {
          const composed = await composeRasterIconPosterDataUrl(
            nativeRaw,
            '#E5A93C',
            16
          );
          if (composed) {
            pushCandidate({
              id: 'native-exe-icon',
              title: 'Іконка з файлу (.exe / .lnk)',
              thumbnailDataUrl: composed,
            });
          }
        }
      } catch {
        // Continue to web/catalog fallbacks
      }
    }

    if (nativeBridge?.searchAppIcons) {
      try {
        const nativeResults = await nativeBridge.searchAppIcons(
          appName,
          launchTarget
        );
        for (const entry of nativeResults.slice(0, 3)) {
          pushCandidate(entry);
        }
      } catch {
        // Continue to web/catalog fallbacks
      }
    }

    const terms = extractAppSearchTerms(launchTarget, appName);
    const catalogMatch = matchKnownAppIcon(launchTarget, appName);

    // 2. Curated desktop catalog match (official domain PNG + official brand SVG)
    const tasks: Array<Promise<void>> = [];

    if (catalogMatch) {
      const { entry } = catalogMatch;
      tasks.push(
        (async () => {
          const domainPoster = await fetchRasterUrlAsPosterDataUrl(
            `https://icon.horse/icon/${encodeURIComponent(entry.domain)}`,
            entry.accentHex
          );
          if (domainPoster) {
            pushCandidate({
              id: `domain-${entry.id}`,
              title: entry.title,
              thumbnailDataUrl: domainPoster,
            });
          }
        })()
      );

      if (entry.simpleIconSlug) {
        const slug = entry.simpleIconSlug;
        tasks.push(
          (async () => {
            const svgCand = await fetchSimpleIconCandidate(
              slug,
              entry.title,
              entry.accentHex
            );
            pushCandidate(svgCand);
          })()
        );
      }
    }

    // 3. Real online App Store / Mac Software icon lookup via iTunes Search API (CORS-enabled, zero API key)
    const primaryQuery = catalogMatch?.entry.title ?? terms[0] ?? appName.trim();
    if (primaryQuery.length >= 2) {
      tasks.push(
        (async () => {
          const itunesRes = await fetchWithTimeout(
            `https://itunes.apple.com/search?term=${encodeURIComponent(primaryQuery)}&entity=macSoftware,software&limit=6`
          );
          if (!itunesRes || !itunesRes.ok) return;
          try {
            const payload = (await itunesRes.json()) as {
              results?: ItunesSoftwareResult[];
            };
            const matched = pickBestItunesAppMatches(
              payload.results ?? [],
              catalogMatch ? [catalogMatch.entry.title, ...terms] : terms,
              catalogMatch ? 0.72 : 0.62
            );
            const topHits = matched.slice(0, 2);
            const resolved = await Promise.all(
              topHits.map(async (hit, idx) => {
                const poster = await fetchRasterUrlAsPosterDataUrl(
                  hit.artworkUrl,
                  catalogMatch?.entry.accentHex ?? '#E5A93C'
                );
                if (!poster) return null;
                return {
                  id: `itunes-${idx}-${hit.title.toLowerCase().replace(/\s+/g, '-')}`,
                  title: hit.title,
                  thumbnailDataUrl: poster,
                } satisfies CoverCandidate;
              })
            );
            for (const cand of resolved) {
              pushCandidate(cand);
            }
          } catch {
            // Ignore malformed JSON
          }
        })()
      );
    }

    await Promise.all(tasks);

    // 4. Fallback slug probe against SimpleIcons if catalog + iTunes didn't find anything yet
    if (candidates.length === 0 && terms.length > 0) {
      const asciiSlug = terms[0]
        .toLowerCase()
        .replace(/\+/g, 'plus')
        .replace(/[^a-z0-9]/g, '');
      if (asciiSlug.length >= 3) {
        const slugCandidate = await fetchSimpleIconCandidate(
          asciiSlug,
          terms[0],
          '#E5A93C'
        );
        pushCandidate(slugCandidate);
      }
    }

    // Order preference: embedded file icon > native > official domain PNG > iTunes official art > brand SVG
    const priorityScore = (id: string): number => {
      if (id === 'file-embedded-icon') return -1;
      if (id.startsWith('native-')) return 0;
      if (id.startsWith('domain-')) return 1;
      if (id.startsWith('itunes-')) return 2;
      if (id.startsWith('simpleicon-')) return 3;
      return 4;
    };

    return candidates
      .sort((a, b) => priorityScore(a.id) - priorityScore(b.id))
      .slice(0, 4);
  };

  return {
    get isNative(): boolean {
      return Boolean(resolveNativeCoversBridge()?.extractAppIcon);
    },

    registerExtractedFileIcon(launchTarget: string, posterDataUrl: string) {
      registerIconInternal(launchTarget, posterDataUrl);
    },

    async extractFromFile(file: File): Promise<ExtractedFileInspectionResult> {
      const inspected = await inspectShortcutOrExecutableFile(file);
      let posterDataUrl: string | null = null;

      // 1. Native Electron bridge when real path on disk is available
      const nativeBridge = resolveNativeCoversBridge();
      const resolvedFilePath = resolveDesktopFilePath(file);
      const hasFullPath =
        resolvedFilePath.length > 0 && resolvedFilePath !== file.name.trim();
      const nativeCandidatePath =
        (hasFullPath ? resolvedFilePath : '') ||
        inspected.iconLocationHint ||
        inspected.resolvedLaunchTarget;
      if (nativeBridge?.extractAppIcon && nativeCandidatePath) {
        try {
          const nativeRaw = await nativeBridge.extractAppIcon(
            nativeCandidatePath
          );
          if (nativeRaw) {
            posterDataUrl = await composeRasterIconPosterDataUrl(
              nativeRaw,
              '#E5A93C',
              16
            );
          }
        } catch {
          // Fall through to binary PE extraction
        }
      }

      // 2. Direct binary PE (.exe) RT_GROUP_ICON / RT_ICON extraction from File bytes
      if (!posterDataUrl && inspected.embeddedIcon) {
        posterDataUrl = await composeEmbeddedIcon(inspected);
      }

      // 3. Direct .url shortcut IconFile / favicon URL
      if (!posterDataUrl && inspected.urlShortcut) {
        const iconFile = inspected.urlShortcut.iconFile;
        if (iconFile && /^https?:\/\//i.test(iconFile)) {
          posterDataUrl = await fetchRasterUrlAsPosterDataUrl(
            iconFile,
            '#E5A93C'
          );
        }
        if (!posterDataUrl && inspected.urlShortcut.url) {
          try {
            const parsedUrl = new URL(inspected.urlShortcut.url);
            if (parsedUrl.hostname) {
              posterDataUrl = await fetchRasterUrlAsPosterDataUrl(
                `https://icon.horse/icon/${encodeURIComponent(parsedUrl.hostname)}`,
                '#E5A93C'
              );
            }
          } catch {
            // Ignore invalid URL
          }
        }
      }

      if (posterDataUrl) {
        registerIconInternal(inspected.resolvedLaunchTarget, posterDataUrl);
        if (inspected.originalFileName) {
          registerIconInternal(inspected.originalFileName, posterDataUrl);
        }
      }

      return {
        resolvedLaunchTarget: inspected.resolvedLaunchTarget,
        iconLocationHint: inspected.iconLocationHint,
        suggestedName: inspected.suggestedName,
        posterDataUrl,
      };
    },

    async searchAppIcons(
      appName: string,
      launchTarget: string = ''
    ): Promise<CoverCandidate[]> {
      const key = buildCacheKey(appName, launchTarget);
      if (key === '||') {
        return [];
      }
      const cached = searchCache.get(key);
      if (cached) {
        return cached;
      }
      const inflight = inflightSearches.get(key);
      if (inflight) {
        return inflight;
      }

      const promise = performSearch(appName, launchTarget)
        .then((results) => {
          if (results.length > 0) {
            searchCache.set(key, results);
          }
          return results;
        })
        .finally(() => {
          inflightSearches.delete(key);
        });

      inflightSearches.set(key, promise);
      return promise;
    },

    async resolveAppIconDataUrl(
      candidate: CoverCandidate
    ): Promise<string | null> {
      if (candidate.thumbnailDataUrl) {
        return candidate.thumbnailDataUrl;
      }
      if (candidate.fullCoverUrl) {
        return fetchRasterUrlAsPosterDataUrl(candidate.fullCoverUrl);
      }
      return null;
    },

    async autoResolveAppIcon(
      launchTarget: string,
      appName: string = ''
    ): Promise<string | null> {
      const results = await this.searchAppIcons(appName, launchTarget);
      if (results.length === 0) {
        return null;
      }
      return this.resolveAppIconDataUrl(results[0]);
    },
  };
}

export const appIconLookupAdapter: AppIconLookupAdapter =
  createAppIconLookupAdapter();
