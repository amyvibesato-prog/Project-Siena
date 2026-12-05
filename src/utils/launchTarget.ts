const SUPPORTED_EXTENSIONS_REGEX = /\.(lnk|exe|url)$/i;
const TRAILING_COPY_INDEX_REGEX = /\s*\(\d+\)\s*$/;
const SHORTCUT_SUFFIX_REGEX = /\s*[-–—]\s*(shortcut|ярлик)\s*$/iu;

const GENERIC_NON_TITLE_NAMES = new Set([
  'launcher',
  'start',
  'game',
  'setup',
  'unins000',
  'play',
  'client',
  'shipping',
]);

export function isSupportedShortcutFile(fileNameOrPath: string): boolean {
  const cleaned = fileNameOrPath.trim().replace(/^["']|["']$/g, '');
  if (!cleaned) {
    return false;
  }
  const segments = cleaned.split(/[\\/]/);
  const base = segments[segments.length - 1]?.trim() ?? '';
  return SUPPORTED_EXTENSIONS_REGEX.test(base);
}

/**
 * Extracts a clean human-readable game title from a Windows/POSIX shortcut
 * or executable path (`.lnk`, `.exe`, `.url`).
 * Returns `null` for `steam://` URLs, non-executable paths, or generic launcher binaries.
 */
export function extractGameNameFromLaunchTarget(
  rawTarget: string
): string | null {
  let trimmed = rawTarget.trim();
  if (!trimmed) {
    return null;
  }

  // Strip surrounding matching quotes (common when using "Copy as path" on Windows)
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }

  if (!trimmed) {
    return null;
  }

  // Reject steam:// and other URI schemes
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    return null;
  }

  // Extract file basename across Windows and POSIX separators
  const segments = trimmed.split(/[\\/]/);
  const fileName = segments[segments.length - 1]?.trim() ?? '';
  if (!fileName || !SUPPORTED_EXTENSIONS_REGEX.test(fileName)) {
    return null;
  }

  let candidate = fileName.replace(SUPPORTED_EXTENSIONS_REGEX, '');

  // Strip shortcut suffixes and copy counters in any order (e.g., "Game - Shortcut (1)")
  let previous = '';
  while (candidate !== previous) {
    previous = candidate;
    candidate = candidate
      .replace(TRAILING_COPY_INDEX_REGEX, '')
      .replace(SHORTCUT_SUFFIX_REGEX, '')
      .trim();
  }

  candidate = candidate.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();

  if (!candidate) {
    return null;
  }

  if (GENERIC_NON_TITLE_NAMES.has(candidate.toLowerCase())) {
    return null;
  }

  return candidate;
}

/**
 * Splits a Windows or POSIX file path into its parent directory and file name.
 * Preserves drive roots (`C:\`) and POSIX root (`/`), and returns `dir: ''` for bare filenames.
 */
export function splitFilePath(fullPath: string): {
  dir: string;
  fileName: string;
} {
  let cleaned = fullPath.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  if (!cleaned) {
    return { dir: '', fileName: '' };
  }

  // Strip trailing separators except when the whole path is a root ("/" or "C:\")
  const normalized = cleaned.replace(/[\\/]+$/, (match, offset) => {
    if (offset === 0) return match[0];
    if (offset === 2 && cleaned[1] === ':') return match[0];
    return '';
  });

  const lastBackslash = normalized.lastIndexOf('\\');
  const lastSlash = normalized.lastIndexOf('/');
  const splitIndex = Math.max(lastBackslash, lastSlash);

  if (splitIndex === -1) {
    return { dir: '', fileName: normalized };
  }

  const fileName = normalized.slice(splitIndex + 1);
  let dir = normalized.slice(0, splitIndex);

  // Preserve root slash/backslash for "/" or "C:\"
  if (dir === '' && splitIndex === 0) {
    dir = normalized[0];
  } else if (/^[a-zA-Z]:$/.test(dir)) {
    dir = `${dir}${normalized[splitIndex]}`;
  }

  return { dir, fileName };
}

export function resolveDesktopFilePath(file: File): string {
  try {
    const fromBridge =
      typeof window !== 'undefined'
        ? window.sienaDesktop?.getPathForFile?.(file)
        : '';
    if (fromBridge && fromBridge.trim()) {
      return fromBridge.trim();
    }
  } catch {
    // Fall back below
  }
  const legacyPath = (file as File & { path?: string }).path;
  return (legacyPath || file.name || '').trim();
}

export interface RelocateTargetItem {
  id: string;
  name: string;
  launchTarget: string;
  isMissing?: boolean;
}

export interface RelocateMatch<T extends RelocateTargetItem> {
  item: T;
  nextLaunchTarget: string;
}

export interface RelocateSummary<T extends RelocateTargetItem> {
  updatedItems: RelocateMatch<T>[];
  skippedProtocolCount: number;
  unmatchedCount: number;
}

/**
 * Matches file-based launch targets (`.lnk`, `.url`, `.exe`) in a category
 * against shortcut files discovered in a new folder, preserving `steam://` and
 * other URI protocol targets untouched.
 */
export function relocateCategoryLaunchTargets<T extends RelocateTargetItem>(
  items: T[],
  candidateFilePaths: string[]
): RelocateSummary<T> {
  const byFileName = new Map<string, string>();
  const byTitle = new Map<string, string>();

  for (const filePath of candidateFilePaths) {
    const { fileName } = splitFilePath(filePath);
    if (!fileName || !isSupportedShortcutFile(fileName)) {
      continue;
    }
    const lowerName = fileName.toLowerCase();
    if (!byFileName.has(lowerName)) {
      byFileName.set(lowerName, filePath);
    }
    const extracted = extractGameNameFromLaunchTarget(filePath);
    if (extracted) {
      const lowerTitle = extracted.toLowerCase();
      if (!byTitle.has(lowerTitle)) {
        byTitle.set(lowerTitle, filePath);
      }
    }
  }

  const updatedItems: RelocateMatch<T>[] = [];
  let skippedProtocolCount = 0;
  let unmatchedCount = 0;

  for (const item of items) {
    const rawTarget = item.launchTarget.trim().replace(/^["']|["']$/g, '');
    if (!rawTarget || /^[a-z][a-z0-9+.-]*:\/\//i.test(rawTarget)) {
      skippedProtocolCount += 1;
      continue;
    }

    const { fileName } = splitFilePath(rawTarget);
    const matchedPath =
      (fileName ? byFileName.get(fileName.toLowerCase()) : undefined) ??
      byTitle.get(item.name.trim().toLowerCase());

    if (!matchedPath) {
      unmatchedCount += 1;
      continue;
    }

    if (matchedPath !== item.launchTarget || item.isMissing) {
      updatedItems.push({ item, nextLaunchTarget: matchedPath });
    }
  }

  return {
    updatedItems,
    skippedProtocolCount,
    unmatchedCount,
  };
}

