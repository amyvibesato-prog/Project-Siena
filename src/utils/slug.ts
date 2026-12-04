import type { SaveMode } from '../types/bridge';

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'h',
  ґ: 'g',
  д: 'd',
  е: 'e',
  є: 'ye',
  ж: 'zh',
  з: 'z',
  и: 'y',
  і: 'i',
  ї: 'yi',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ь: '',
  ю: 'yu',
  я: 'ya',
  ы: 'y',
  э: 'e',
  ё: 'yo',
  ъ: '',
};

/**
 * Converts a game or profile display name (including Ukrainian/Cyrillic)
 * into a Windows-safe, lowercase kebab-case folder slug.
 */
export function toSafeSlug(input: string, fallback = 'item'): string {
  const normalized = input.trim().toLowerCase();
  if (!normalized) {
    return fallback;
  }

  let transliterated = '';
  for (const char of normalized) {
    if (Object.prototype.hasOwnProperty.call(CYRILLIC_TO_LATIN, char)) {
      transliterated += CYRILLIC_TO_LATIN[char];
    } else {
      transliterated += char;
    }
  }

  const slug = transliterated
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  return slug || fallback;
}

/**
 * Builds the live preview path for where a game's profile folders will live
 * on Windows:
 * - file mode: `<storageRoot>\<gameSlug>\profiles\`
 * - folder mode: `<storageRoot>\<gameSlug>\profiles\<profile>\*`
 */
export function buildProfileStoragePreview(
  storageRootDir: string,
  gameName: string,
  saveMode: SaveMode = 'file'
): string {
  const cleanRoot =
    storageRootDir.trim().replace(/[\\/]+$/, '') || 'D:\\Games\\ProjectSiena';
  const gameSlug = toSafeSlug(gameName, 'new-game');
  if (saveMode === 'folder') {
    return `${cleanRoot}\\${gameSlug}\\profiles\\<profile>\\*`;
  }
  return `${cleanRoot}\\${gameSlug}\\profiles\\`;
}
