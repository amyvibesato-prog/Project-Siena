import { app, nativeImage, shell } from 'electron';
import fs from 'fs';
import path from 'path';
import type { CoverCandidate } from '../src/types/covers';
import { parseUrlShortcutText } from '../src/utils/fileIconExtractor';
import { extractBestPeIconDataUrlFromDisk } from './peIconReader';

interface SteamSearchItem {
  id: number;
  name: string;
  tiny_image?: string;
}

interface SteamSearchResponse {
  items?: SteamSearchItem[];
}

async function fetchBufferWithTimeout(
  url: string,
  timeoutMs: number = 6000
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'ProjectSiena/1.0 (+https://github.com/amyvibesato-prog/Project-Siena)',
      },
    });
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength < 500) return null;
    const contentType =
      res.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  const fetched = await fetchBufferWithTimeout(url);
  if (!fetched) return null;
  return `data:${fetched.contentType};base64,${fetched.buffer.toString('base64')}`;
}

export async function searchSteamCovers(query: string): Promise<CoverCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const searchUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
    trimmed
  )}&l=english&cc=US`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  let items: SteamSearchItem[] = [];
  try {
    const res = await fetch(searchUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ProjectSiena/1.0',
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as SteamSearchResponse;
    items = (data.items ?? []).slice(0, 5);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }

  const candidates = await Promise.all(
    items.map(async (item): Promise<CoverCandidate | null> => {
      const appId = item.id;
      const posterUrls = [
        `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900_2x.jpg`,
        `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`,
        `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`,
        item.tiny_image ?? '',
      ].filter(Boolean);

      for (const candidateUrl of posterUrls) {
        const dataUrl = await fetchImageAsDataUrl(candidateUrl);
        if (dataUrl) {
          return {
            id: `steam-${appId}`,
            title: item.name,
            thumbnailDataUrl: dataUrl,
            fullCoverUrl: candidateUrl,
          };
        }
      }
      return null;
    })
  );

  return candidates.filter((c): c is CoverCandidate => c !== null);
}

export async function resolveSteamCoverDataUrl(
  candidate: CoverCandidate
): Promise<string | null> {
  if (candidate.thumbnailDataUrl?.startsWith('data:image/')) {
    return candidate.thumbnailDataUrl;
  }
  if (candidate.fullCoverUrl) {
    return fetchImageAsDataUrl(candidate.fullCoverUrl);
  }
  return null;
}

/**
 * Extracts the largest PNG/image layer (up to 256x256) from a Windows .ico file.
 */
function extractBestIcoDataUrl(icoPath: string): string | null {
  try {
    const buf = fs.readFileSync(icoPath);
    if (buf.length < 22) return null;
    const reserved = buf.readUInt16LE(0);
    const type = buf.readUInt16LE(2);
    const count = buf.readUInt16LE(4);
    if (reserved !== 0 || type !== 1 || count === 0) return null;

    let bestPng: { size: number; data: Buffer } | null = null;
    for (let i = 0; i < count; i += 1) {
      const offset = 6 + i * 16;
      if (offset + 16 > buf.length) break;
      const rawW = buf.readUInt8(offset);
      const rawH = buf.readUInt8(offset + 1);
      const width = rawW === 0 ? 256 : rawW;
      const height = rawH === 0 ? 256 : rawH;
      const bytesInRes = buf.readUInt32LE(offset + 8);
      const imageOffset = buf.readUInt32LE(offset + 12);
      if (imageOffset + bytesInRes > buf.length || bytesInRes < 8) continue;

      const slice = buf.subarray(imageOffset, imageOffset + bytesInRes);
      const isPng =
        slice[0] === 0x89 &&
        slice[1] === 0x50 &&
        slice[2] === 0x4e &&
        slice[3] === 0x47;
      const score = Math.max(width, height);
      if (isPng && (!bestPng || score > bestPng.size)) {
        bestPng = { size: score, data: slice };
      }
    }

    if (bestPng) {
      return `data:image/png;base64,${bestPng.data.toString('base64')}`;
    }

    // Fallback: let Electron nativeImage decode the .ico directly
    const img = nativeImage.createFromPath(icoPath);
    if (!img.isEmpty()) {
      return img.toDataURL();
    }
  } catch {
    // Ignore malformed .ico
  }
  return null;
}

/**
 * Extracts crisp up-to-256x256 PNG icon from a Windows PE executable (.exe / .dll)
 * by reading ONLY the PE header + .rsrc section directly from disk (works on 200MB+ Electron EXEs).
 */
function extractBestPeIconDataUrl(
  pePath: string,
  iconIndex: number = 0
): string | null {
  return extractBestPeIconDataUrlFromDisk(pePath, iconIndex);
}

function expandWindowsEnvVars(rawPath: string): string {
  return rawPath.replace(/%([^%]+)%/g, (_m, name: string) => {
    return process.env[name] ?? process.env[name.toUpperCase()] ?? `%${name}%`;
  });
}

export async function extractNativeAppIcon(
  launchTarget: string
): Promise<string | null> {
  const cleaned = expandWindowsEnvVars(
    launchTarget.trim().replace(/^["']|["']$/g, '')
  );
  if (!cleaned || /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(cleaned)) {
    return null;
  }

  const candidatePaths: Array<{ filePath: string; iconIndex: number }> = [];
  const ext = path.extname(cleaned).toLowerCase();

  // 1. Resolve .lnk shortcut -> prioritize explicit IconLocation over target exe
  if (process.platform === 'win32' && ext === '.lnk' && fs.existsSync(cleaned)) {
    try {
      const link = shell.readShortcutLink(cleaned);
      if (link.icon) {
        const iconPath = expandWindowsEnvVars(link.icon.trim());
        if (iconPath && fs.existsSync(iconPath)) {
          candidatePaths.push({
            filePath: iconPath,
            iconIndex: typeof link.iconIndex === 'number' ? link.iconIndex : 0,
          });
        }
      }
      if (link.target) {
        const targetPath = expandWindowsEnvVars(link.target.trim());
        if (targetPath && fs.existsSync(targetPath)) {
          candidatePaths.push({ filePath: targetPath, iconIndex: 0 });
        }
      }
    } catch {
      // Fallback to .lnk itself
    }
  } else if (ext === '.url' && fs.existsSync(cleaned)) {
    try {
      const text = fs.readFileSync(cleaned, 'utf8');
      const parsed = parseUrlShortcutText(text);
      if (parsed.iconFile) {
        const iconPath = expandWindowsEnvVars(parsed.iconFile.trim());
        if (iconPath && fs.existsSync(iconPath)) {
          candidatePaths.push({ filePath: iconPath, iconIndex: 0 });
        }
      }
    } catch {
      // Ignore
    }
  }

  if (fs.existsSync(cleaned)) {
    candidatePaths.push({ filePath: cleaned, iconIndex: 0 });
  }

  // 2. Try high-res 256x256 extraction directly from .ico / .png / .exe / .dll
  for (const { filePath: candidate, iconIndex } of candidatePaths) {
    const cExt = path.extname(candidate).toLowerCase();
    if (cExt === '.ico') {
      const icoUrl = extractBestIcoDataUrl(candidate);
      if (icoUrl) return icoUrl;
    } else if (cExt === '.png' || cExt === '.jpg' || cExt === '.jpeg' || cExt === '.webp') {
      const img = nativeImage.createFromPath(candidate);
      if (!img.isEmpty()) return img.toDataURL();
    } else if (cExt === '.exe' || cExt === '.dll') {
      const peUrl = extractBestPeIconDataUrl(candidate, iconIndex);
      if (peUrl) return peUrl;
    }
  }

  // 3. Final fallback: OS file icon via Electron
  for (const { filePath: candidate } of candidatePaths) {
    try {
      const icon = await app.getFileIcon(candidate, { size: 'large' });
      if (!icon.isEmpty()) {
        return icon.toDataURL();
      }
    } catch {
      // Try next
    }
  }

  return null;
}

export async function searchWebIcons(query: string): Promise<CoverCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const searchUrl = `https://www.bing.com/images/async?q=${encodeURIComponent(
    trimmed
  )}&first=0&count=15&qft=+filterui:aspect-square`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  let html = '';
  try {
    const res = await fetch(searchUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return [];
    html = await res.text();
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }

  const urls: string[] = [];
  const seen = new Set<string>();
  const murlRegex = /murl&quot;:&quot;(https?:\/\/[^&"]+)&quot;/gi;
  let match: RegExpExecArray | null;
  while ((match = murlRegex.exec(html)) !== null && urls.length < 10) {
    const rawUrl = match[1].replace(/\\u002f/gi, '/');
    if (!seen.has(rawUrl) && /\.(png|jpg|jpeg|webp|ico)(\?|$)/i.test(rawUrl)) {
      seen.add(rawUrl);
      urls.push(rawUrl);
    }
  }
  if (urls.length === 0) {
    const plainRegex = /"murl":"(https?:\/\/[^"]+)"/gi;
    while ((match = plainRegex.exec(html)) !== null && urls.length < 10) {
      const rawUrl = match[1].replace(/\\u002f/gi, '/');
      if (!seen.has(rawUrl)) {
        seen.add(rawUrl);
        urls.push(rawUrl);
      }
    }
  }

  const settled = await Promise.all(
    urls.slice(0, 8).map(async (url, idx) => {
      const dataUrl = await fetchImageAsDataUrl(url);
      if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
      return {
        id: `web-icon-${idx}-${Date.now()}`,
        title: trimmed,
        thumbnailDataUrl: dataUrl,
        fullCoverUrl: url,
      } as CoverCandidate;
    })
  );

  return settled.filter((item): item is CoverCandidate => item !== null).slice(0, 6);
}
