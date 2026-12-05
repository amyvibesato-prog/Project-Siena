import type { GameProject, IconFrameMode } from '../types/bridge';
import { extractGameNameFromLaunchTarget } from './launchTarget';

export interface KnownAppDescriptor {
  id: string;
  title: string;
  aliases: readonly string[];
  domain: string;
  simpleIconSlug?: string;
  accentHex: string;
}

export interface AppIconMatch {
  entry: KnownAppDescriptor;
  score: number;
}

export interface ItunesSoftwareResult {
  trackId?: number;
  trackName?: string;
  artworkUrl512?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  kind?: string;
}

export const APP_ICON_CATALOG: readonly KnownAppDescriptor[] = [
  {
    id: 'obs-studio',
    title: 'OBS Studio',
    aliases: ['obs studio', 'obs64', 'obs32', 'obs-studio', 'obs'],
    domain: 'obsproject.com',
    simpleIconSlug: 'obsstudio',
    accentHex: '#38BDF8',
  },
  {
    id: 'discord',
    title: 'Discord',
    aliases: ['discord', 'discordptb', 'discordcanary'],
    domain: 'discord.com',
    simpleIconSlug: 'discord',
    accentHex: '#818CF8',
  },
  {
    id: 'telegram',
    title: 'Telegram',
    aliases: ['telegram', 'telegram desktop', 'unigram'],
    domain: 'telegram.org',
    simpleIconSlug: 'telegram',
    accentHex: '#38BDF8',
  },
  {
    id: 'spotify',
    title: 'Spotify',
    aliases: ['spotify'],
    domain: 'spotify.com',
    simpleIconSlug: 'spotify',
    accentHex: '#1ED760',
  },
  {
    id: 'vscode',
    title: 'Visual Studio Code',
    aliases: ['visual studio code', 'vscode', 'vs code', 'code'],
    domain: 'code.visualstudio.com',
    accentHex: '#38BDF8',
  },
  {
    id: 'cursor',
    title: 'Cursor',
    aliases: ['cursor'],
    domain: 'cursor.com',
    simpleIconSlug: 'cursor',
    accentHex: '#E2E8F0',
  },
  {
    id: 'chrome',
    title: 'Google Chrome',
    aliases: ['google chrome', 'chrome'],
    domain: 'google.com',
    simpleIconSlug: 'googlechrome',
    accentHex: '#60A5FA',
  },
  {
    id: 'firefox',
    title: 'Mozilla Firefox',
    aliases: ['mozilla firefox', 'firefox'],
    domain: 'firefox.com',
    simpleIconSlug: 'firefoxbrowser',
    accentHex: '#FB923C',
  },
  {
    id: 'brave',
    title: 'Brave',
    aliases: ['brave', 'brave browser'],
    domain: 'brave.com',
    simpleIconSlug: 'brave',
    accentHex: '#F97316',
  },
  {
    id: 'opera',
    title: 'Opera',
    aliases: ['opera', 'opera gx', 'operagx'],
    domain: 'opera.com',
    simpleIconSlug: 'opera',
    accentHex: '#F43F5E',
  },
  {
    id: 'edge',
    title: 'Microsoft Edge',
    aliases: ['microsoft edge', 'msedge', 'edge'],
    domain: 'microsoft.com',
    accentHex: '#38BDF8',
  },
  {
    id: 'vivaldi',
    title: 'Vivaldi',
    aliases: ['vivaldi'],
    domain: 'vivaldi.com',
    simpleIconSlug: 'vivaldi',
    accentHex: '#EF4444',
  },
  {
    id: 'steam',
    title: 'Steam',
    aliases: ['steam', 'steamwebhelper'],
    domain: 'steampowered.com',
    simpleIconSlug: 'steam',
    accentHex: '#60A5FA',
  },
  {
    id: 'epic-games',
    title: 'Epic Games Launcher',
    aliases: ['epic games', 'epic games launcher', 'epicgameslauncher'],
    domain: 'epicgames.com',
    simpleIconSlug: 'epicgames',
    accentHex: '#CBD5E1',
  },
  {
    id: 'gog-galaxy',
    title: 'GOG Galaxy',
    aliases: ['gog galaxy', 'galaxyclient', 'gog'],
    domain: 'gog.com',
    simpleIconSlug: 'goggalaxy',
    accentHex: '#A855F7',
  },
  {
    id: 'ea-app',
    title: 'EA App',
    aliases: ['ea app', 'eadesktop', 'ea desktop', 'origin'],
    domain: 'ea.com',
    simpleIconSlug: 'ea',
    accentHex: '#F87171',
  },
  {
    id: 'ubisoft-connect',
    title: 'Ubisoft Connect',
    aliases: ['ubisoft connect', 'ubisoftconnect', 'upc', 'uplay'],
    domain: 'ubisoft.com',
    simpleIconSlug: 'ubisoft',
    accentHex: '#60A5FA',
  },
  {
    id: 'battlenet',
    title: 'Battle.net',
    aliases: ['battle.net', 'battlenet', 'battle net'],
    domain: 'battle.net',
    simpleIconSlug: 'battledotnet',
    accentHex: '#38BDF8',
  },
  {
    id: 'vlc',
    title: 'VLC Media Player',
    aliases: ['vlc', 'vlc media player'],
    domain: 'videolan.org',
    simpleIconSlug: 'vlcmediaplayer',
    accentHex: '#FB923C',
  },
  {
    id: 'blender',
    title: 'Blender',
    aliases: ['blender'],
    domain: 'blender.org',
    simpleIconSlug: 'blender',
    accentHex: '#F97316',
  },
  {
    id: 'figma',
    title: 'Figma',
    aliases: ['figma'],
    domain: 'figma.com',
    simpleIconSlug: 'figma',
    accentHex: '#A78BFA',
  },
  {
    id: 'notion',
    title: 'Notion',
    aliases: ['notion'],
    domain: 'notion.so',
    simpleIconSlug: 'notion',
    accentHex: '#E2E8F0',
  },
  {
    id: 'obsidian',
    title: 'Obsidian',
    aliases: ['obsidian'],
    domain: 'obsidian.md',
    simpleIconSlug: 'obsidian',
    accentHex: '#A78BFA',
  },
  {
    id: 'slack',
    title: 'Slack',
    aliases: ['slack'],
    domain: 'slack.com',
    simpleIconSlug: 'slack',
    accentHex: '#E879F9',
  },
  {
    id: 'zoom',
    title: 'Zoom',
    aliases: ['zoom', 'zoom workplace'],
    domain: 'zoom.us',
    simpleIconSlug: 'zoom',
    accentHex: '#3B82F6',
  },
  {
    id: 'whatsapp',
    title: 'WhatsApp',
    aliases: ['whatsapp'],
    domain: 'whatsapp.com',
    simpleIconSlug: 'whatsapp',
    accentHex: '#25D366',
  },
  {
    id: 'qbittorrent',
    title: 'qBittorrent',
    aliases: ['qbittorrent'],
    domain: 'qbittorrent.org',
    simpleIconSlug: 'qbittorrent',
    accentHex: '#60A5FA',
  },
  {
    id: 'notepadpp',
    title: 'Notepad++',
    aliases: ['notepad++', 'notepadplusplus'],
    domain: 'notepad-plus-plus.org',
    simpleIconSlug: 'notepadplusplus',
    accentHex: '#4ADE80',
  },
  {
    id: 'sublime-text',
    title: 'Sublime Text',
    aliases: ['sublime text', 'sublime_text', 'sublimetext'],
    domain: 'sublimetext.com',
    simpleIconSlug: 'sublimetext',
    accentHex: '#FB923C',
  },
  {
    id: '7zip',
    title: '7-Zip',
    aliases: ['7-zip', '7zip', '7zfm', '7z'],
    domain: '7-zip.org',
    simpleIconSlug: '7zip',
    accentHex: '#E2E8F0',
  },
  {
    id: 'winrar',
    title: 'WinRAR',
    aliases: ['winrar'],
    domain: 'win-rar.com',
    accentHex: '#A78BFA',
  },
  {
    id: 'gimp',
    title: 'GIMP',
    aliases: ['gimp', 'gimp-2.10', 'gimp-3.0'],
    domain: 'gimp.org',
    simpleIconSlug: 'gimp',
    accentHex: '#E5A93C',
  },
  {
    id: 'krita',
    title: 'Krita',
    aliases: ['krita'],
    domain: 'krita.org',
    simpleIconSlug: 'krita',
    accentHex: '#F472B6',
  },
  {
    id: 'audacity',
    title: 'Audacity',
    aliases: ['audacity'],
    domain: 'audacityteam.org',
    simpleIconSlug: 'audacity',
    accentHex: '#60A5FA',
  },
  {
    id: 'davinci-resolve',
    title: 'DaVinci Resolve',
    aliases: ['davinci resolve', 'resolve', 'davinci'],
    domain: 'blackmagicdesign.com',
    simpleIconSlug: 'davinciresolve',
    accentHex: '#38BDF8',
  },
  {
    id: 'fl-studio',
    title: 'FL Studio',
    aliases: ['fl studio', 'fl64', 'fl32', 'fruity loops'],
    domain: 'image-line.com',
    accentHex: '#FB923C',
  },
  {
    id: 'docker',
    title: 'Docker Desktop',
    aliases: ['docker desktop', 'docker'],
    domain: 'docker.com',
    simpleIconSlug: 'docker',
    accentHex: '#38BDF8',
  },
  {
    id: 'postman',
    title: 'Postman',
    aliases: ['postman'],
    domain: 'postman.com',
    simpleIconSlug: 'postman',
    accentHex: '#FB923C',
  },
  {
    id: 'jetbrains-idea',
    title: 'IntelliJ IDEA',
    aliases: ['intellij idea', 'idea64', 'idea'],
    domain: 'jetbrains.com',
    simpleIconSlug: 'intellijidea',
    accentHex: '#F472B6',
  },
  {
    id: 'jetbrains-pycharm',
    title: 'PyCharm',
    aliases: ['pycharm', 'pycharm64'],
    domain: 'jetbrains.com',
    simpleIconSlug: 'pycharm',
    accentHex: '#34D399',
  },
  {
    id: 'jetbrains-webstorm',
    title: 'WebStorm',
    aliases: ['webstorm', 'webstorm64'],
    domain: 'jetbrains.com',
    simpleIconSlug: 'webstorm',
    accentHex: '#38BDF8',
  },
  {
    id: 'jetbrains-rider',
    title: 'JetBrains Rider',
    aliases: ['rider', 'rider64', 'jetbrains rider'],
    domain: 'jetbrains.com',
    simpleIconSlug: 'rider',
    accentHex: '#F43F5E',
  },
  {
    id: 'bitwarden',
    title: 'Bitwarden',
    aliases: ['bitwarden'],
    domain: 'bitwarden.com',
    simpleIconSlug: 'bitwarden',
    accentHex: '#60A5FA',
  },
  {
    id: '1password',
    title: '1Password',
    aliases: ['1password'],
    domain: '1password.com',
    simpleIconSlug: '1password',
    accentHex: '#38BDF8',
  },
  {
    id: 'thunderbird',
    title: 'Thunderbird',
    aliases: ['thunderbird'],
    domain: 'thunderbird.net',
    simpleIconSlug: 'thunderbird',
    accentHex: '#60A5FA',
  },
  {
    id: 'libreoffice',
    title: 'LibreOffice',
    aliases: ['libreoffice', 'soffice'],
    domain: 'libreoffice.org',
    simpleIconSlug: 'libreoffice',
    accentHex: '#34D399',
  },
  {
    id: 'nvidia',
    title: 'NVIDIA App',
    aliases: ['nvidia app', 'nvidia geforce experience', 'nvidia', 'geforce experience'],
    domain: 'nvidia.com',
    simpleIconSlug: 'nvidia',
    accentHex: '#76B900',
  },
  {
    id: 'amd-adrenalin',
    title: 'AMD Software',
    aliases: ['amd software', 'radeonsoftware', 'amd'],
    domain: 'amd.com',
    simpleIconSlug: 'amd',
    accentHex: '#EF4444',
  },
  {
    id: 'msi-afterburner',
    title: 'MSI Afterburner',
    aliases: ['msi afterburner', 'msiafterburner', 'afterburner'],
    domain: 'msi.com',
    simpleIconSlug: 'msi',
    accentHex: '#EF4444',
  },
  {
    id: 'sharex',
    title: 'ShareX',
    aliases: ['sharex'],
    domain: 'getsharex.com',
    simpleIconSlug: 'sharex',
    accentHex: '#60A5FA',
  },
  {
    id: 'parsec',
    title: 'Parsec',
    aliases: ['parsec', 'parsecd'],
    domain: 'parsec.app',
    accentHex: '#60A5FA',
  },
  {
    id: 'moonlight',
    title: 'Moonlight',
    aliases: ['moonlight', 'moonlight qt'],
    domain: 'moonlight-stream.org',
    accentHex: '#A78BFA',
  },
  {
    id: 'anydesk',
    title: 'AnyDesk',
    aliases: ['anydesk'],
    domain: 'anydesk.com',
    simpleIconSlug: 'anydesk',
    accentHex: '#F43F5E',
  },
  {
    id: 'teamviewer',
    title: 'TeamViewer',
    aliases: ['teamviewer'],
    domain: 'teamviewer.com',
    simpleIconSlug: 'teamviewer',
    accentHex: '#3B82F6',
  },
  {
    id: 'filezilla',
    title: 'FileZilla',
    aliases: ['filezilla'],
    domain: 'filezilla-project.org',
    simpleIconSlug: 'filezilla',
    accentHex: '#EF4444',
  },
  {
    id: 'virtualbox',
    title: 'VirtualBox',
    aliases: ['virtualbox', 'oracle virtualbox'],
    domain: 'virtualbox.org',
    simpleIconSlug: 'virtualbox',
    accentHex: '#60A5FA',
  },
  {
    id: 'prismlauncher',
    title: 'Prism Launcher',
    aliases: ['prism launcher', 'prismlauncher'],
    domain: 'prismlauncher.org',
    simpleIconSlug: 'prismlauncher',
    accentHex: '#34D399',
  },
  {
    id: 'curseforge',
    title: 'CurseForge',
    aliases: ['curseforge'],
    domain: 'curseforge.com',
    simpleIconSlug: 'curseforge',
    accentHex: '#FB923C',
  },
  {
    id: 'streamlabs',
    title: 'Streamlabs',
    aliases: ['streamlabs', 'streamlabs desktop'],
    domain: 'streamlabs.com',
    simpleIconSlug: 'streamlabs',
    accentHex: '#34D399',
  },
  {
    id: 'foobar2000',
    title: 'foobar2000',
    aliases: ['foobar2000', 'foobar'],
    domain: 'foobar2000.org',
    simpleIconSlug: 'foobar2000',
    accentHex: '#E2E8F0',
  },
  {
    id: 'handbrake',
    title: 'HandBrake',
    aliases: ['handbrake'],
    domain: 'handbrake.fr',
    accentHex: '#60A5FA',
  },
  {
    id: 'windows-terminal',
    title: 'Windows Terminal',
    aliases: ['windows terminal', 'windowsterminal', 'wt'],
    domain: 'microsoft.com',
    simpleIconSlug: 'windowsterminal',
    accentHex: '#60A5FA',
  },
  {
    id: 'git',
    title: 'Git Bash',
    aliases: ['git bash', 'git-bash', 'git'],
    domain: 'git-scm.com',
    simpleIconSlug: 'git',
    accentHex: '#F97316',
  },
  {
    id: 'rufus',
    title: 'Rufus',
    aliases: ['rufus'],
    domain: 'rufus.ie',
    accentHex: '#38BDF8',
  },
];

const GENERIC_DIR_SEGMENTS = new Set([
  'program files',
  'program files (x86)',
  'programdata',
  'users',
  'user',
  'appdata',
  'local',
  'roaming',
  'locallow',
  'programs',
  'bin',
  'bin64',
  'bin32',
  '64bit',
  '32bit',
  'x64',
  'x86',
  'win64',
  'win32',
  'app',
  'apps',
  'current',
  'resources',
  'windows',
  'system32',
  'syswow64',
  'desktop',
  'downloads',
  'shortcuts',
  'applications',
]);

const GENERIC_EXE_BASES = new Set([
  'update',
  'updater',
  'launcher',
  'start',
  'setup',
  'install',
  'unins000',
  'uninstall',
  'helper',
  'bootstrap',
  'app',
  'client',
  'main',
  'run',
]);

function normalizeTokenText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripVersionSuffix(raw: string): string {
  return raw
    .replace(/(?:^|\s|[-_])(x64|x86|64|32|64bit|32bit)$/i, '')
    .replace(/\bv?\d+(?:\.\d+)*$/i, '')
    .trim();
}

/**
 * Extracts clean candidate search terms for a program from its user-provided name
 * and Windows/POSIX launch target path (checking both executable name and meaningful
 * parent folder names like `.../Discord/Update.exe` -> `"Discord"`).
 */
export function extractAppSearchTerms(
  launchTarget: string,
  appName?: string
): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];

  const pushTerm = (value: string | null | undefined) => {
    if (!value) return;
    const cleaned = value.replace(/^["']|["']$/g, '').trim();
    if (!cleaned || cleaned.length < 2) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    terms.push(cleaned);
  };

  if (appName) {
    pushTerm(appName);
  }

  const trimmedTarget = launchTarget.trim().replace(/^["']|["']$/g, '');
  if (!trimmedTarget) {
    return terms;
  }

  // Extract name from .exe / .lnk / .url filename (ignoring generic wrappers like Update.exe)
  const extractedExeName = extractGameNameFromLaunchTarget(trimmedTarget);
  if (
    extractedExeName &&
    !GENERIC_EXE_BASES.has(extractedExeName.toLowerCase())
  ) {
    pushTerm(extractedExeName);
    const stripped = stripVersionSuffix(extractedExeName);
    if (stripped && stripped.toLowerCase() !== extractedExeName.toLowerCase()) {
      pushTerm(stripped);
    }
  }

  // Also inspect path segments (walking backwards from parent folder) to handle generic Update.exe / bin/64bit
  const segments = trimmedTarget
    .split(/[\\/]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length > 0) {
    const fileSeg = segments[segments.length - 1];
    const bareFile = fileSeg.replace(/\.(exe|lnk|url)$/i, '').trim();
    if (bareFile && !GENERIC_EXE_BASES.has(bareFile.toLowerCase())) {
      pushTerm(bareFile.replace(/[_-]+/g, ' '));
    }

    for (let i = segments.length - 2; i >= 0; i -= 1) {
      const dirSeg = segments[i];
      if (!dirSeg || /^[a-z]:$/i.test(dirSeg)) continue;
      const lower = dirSeg.toLowerCase();
      if (GENERIC_DIR_SEGMENTS.has(lower)) continue;
      if (/^app-\d/i.test(lower)) continue; // e.g. Discord\app-1.0.9001\Discord.exe
      const cleanDir = dirSeg.replace(/[_-]+/g, ' ').trim();
      pushTerm(cleanDir);
      break;
    }
  }

  return terms;
}

/**
 * Matches an app against the curated desktop catalog by exact alias, normalized
 * executable/folder name, or clean token match.
 */
export function matchKnownAppIcon(
  launchTarget: string,
  appName?: string
): AppIconMatch | null {
  const terms = extractAppSearchTerms(launchTarget, appName);
  if (terms.length === 0) {
    return null;
  }

  let best: AppIconMatch | null = null;

  for (let termIdx = 0; termIdx < terms.length; termIdx += 1) {
    const rawTerm = terms[termIdx];
    const normTerm = normalizeTokenText(rawTerm);
    const strippedTerm = normalizeTokenText(stripVersionSuffix(rawTerm));
    const compactTerm = normTerm.replace(/[^a-z0-9+]/g, '');
    const termPriorityBoost = termIdx === 0 ? 0.05 : 0;

    for (const entry of APP_ICON_CATALOG) {
      for (const alias of entry.aliases) {
        const normAlias = normalizeTokenText(alias);
        const compactAlias = normAlias.replace(/[^a-z0-9+]/g, '');
        let score = 0;

        if (
          normTerm === normAlias ||
          (strippedTerm && strippedTerm === normAlias) ||
          (compactTerm && compactAlias && compactTerm === compactAlias)
        ) {
          score = 1.0 + termPriorityBoost;
        } else if (
          normTerm.length >= 4 &&
          normAlias.length >= 4 &&
          (normTerm.startsWith(`${normAlias} `) ||
            normTerm.endsWith(` ${normAlias}`) ||
            normAlias.startsWith(`${normTerm} `))
        ) {
          score = 0.86 + termPriorityBoost;
        } else if (
          compactTerm.length >= 5 &&
          compactAlias.length >= 5 &&
          (compactTerm.includes(compactAlias) ||
            compactAlias.includes(compactTerm))
        ) {
          score = 0.78 + termPriorityBoost;
        }

        if (score > (best?.score ?? 0)) {
          best = { entry, score };
        }
      }
    }
  }

  return best;
}

/**
 * Computes similarity [0..1] between an external software result title (e.g. from iTunes)
 * and a clean local app query string.
 */
export function scoreAppTitleMatch(
  candidateTitle: string,
  query: string
): number {
  const normCandidate = normalizeTokenText(
    candidateTitle.split(/[:\-–—(]/)[0] ?? candidateTitle
  );
  const normQuery = normalizeTokenText(query);
  if (!normCandidate || !normQuery) return 0;

  if (normCandidate === normQuery) return 1;
  if (normCandidate.startsWith(`${normQuery} `)) return 0.92;

  const queryTokens = normQuery.split(' ').filter((t) => t.length >= 2);
  const candTokens = normCandidate.split(' ').filter((t) => t.length >= 2);
  if (queryTokens.length === 0 || candTokens.length === 0) return 0;

  let matched = 0;
  for (const qt of queryTokens) {
    if (candTokens.some((ct) => ct === qt || (qt.length >= 4 && ct.startsWith(qt)))) {
      matched += 1;
    }
  }
  const recall = matched / queryTokens.length;
  const precision = matched / candTokens.length;
  return recall * 0.65 + precision * 0.35;
}

export function pickBestItunesAppMatches(
  results: readonly ItunesSoftwareResult[],
  queryTerms: readonly string[],
  minScore = 0.62
): Array<{ title: string; artworkUrl: string; score: number }> {
  const primaryQuery = queryTerms[0] ?? '';
  if (!primaryQuery) return [];

  const ranked: Array<{ title: string; artworkUrl: string; score: number }> = [];
  const seenUrls = new Set<string>();

  for (const item of results) {
    const title = item.trackName?.trim();
    const rawArt =
      item.artworkUrl512 || item.artworkUrl100 || item.artworkUrl60;
    if (!title || !rawArt) continue;
    const artworkUrl = rawArt.replace(/\/100x100bb\./i, '/512x512bb.');
    if (seenUrls.has(artworkUrl)) continue;

    let bestScore = 0;
    for (const term of queryTerms) {
      bestScore = Math.max(bestScore, scoreAppTitleMatch(title, term));
    }

    if (bestScore >= minScore) {
      seenUrls.add(artworkUrl);
      ranked.push({
        title,
        artworkUrl,
        score: bestScore + (item.kind === 'mac-software' ? 0.04 : 0),
      });
    }
  }

  return ranked.sort((a, b) => b.score - a.score);
}

/**
 * Ensures monochrome brand SVGs remain crisp and readable on dark obsidian cards.
 */
function brightenHexIfTooDark(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return '#E5A93C';
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (luminance >= 0.42) {
    return `#${clean}`;
  }
  return '#F1F5F9';
}

/**
 * Wraps a clean 24x24 SimpleIcons SVG path payload into a cohesive 400x600 dark obsidian
 * poster whose icon sits dead-center at (200, 300) so both 2:3 cards and 1:1 dock tiles
 * frame the icon cleanly without cropping.
 */
export function composeSimpleIconPosterSvgDataUrl(
  rawSvg: string,
  accentHex: string = '#E5A93C'
): string | null {
  const pathMatch = rawSvg.match(/<path[^>]*d="([^"]+)"[^>]*\/?>/i);
  if (!pathMatch || !pathMatch[1]) {
    return null;
  }
  const pathData = pathMatch[1];
  const safeAccent = brightenHexIfTooDark(accentHex);

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="appBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#171E2C"/>
      <stop offset="55%" stop-color="#10141E"/>
      <stop offset="100%" stop-color="#080A0F"/>
    </linearGradient>
    <radialGradient id="appGlow" cx="50%" cy="50%" r="48%">
      <stop offset="0%" stop-color="${safeAccent}" stop-opacity="0.34"/>
      <stop offset="65%" stop-color="${safeAccent}" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#080A0F" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#appBg)"/>
  <rect width="400" height="600" fill="url(#appGlow)"/>
  <rect x="88" y="188" width="224" height="224" rx="48" fill="#131824" fill-opacity="0.92" stroke="${safeAccent}" stroke-opacity="0.38" stroke-width="2"/>
  <rect x="94" y="194" width="212" height="212" rx="43" fill="none" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1"/>
  <g transform="translate(132 232) scale(5.6667)">
    <path d="${pathData}" fill="${safeAccent}"/>
  </g>
</svg>`.trim();

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface AppIconFramePresentation {
  isObsidianBadge: boolean;
  isBorderless: boolean;
  useZoomCrop: boolean;
}

/**
 * Computes square (1:1) icon-tile framing presentation for any library item
 * (both games and apps) in icon-grid and quick-overlay views.
 */
export function getAppIconFramePresentation(
  item: Pick<GameProject, 'itemType' | 'coverDataUrl'>,
  iconFrameMode: IconFrameMode = 'ambient_poster'
): AppIconFramePresentation {
  const isObsidianBadge = iconFrameMode === 'obsidian_badge';
  const isBorderless = iconFrameMode === 'borderless';
  const hasCover = Boolean(item.coverDataUrl && item.coverDataUrl.trim());
  return {
    isObsidianBadge,
    isBorderless,
    useZoomCrop: isObsidianBadge && hasCover,
  };
}

/**
 * Detects whether a loaded image is a Sienna-composed 2:3 icon poster (400x600 SVG
 * or 600x900 webp/png) whose inner icon sits centered at ~56% width.
 */
export function isWrappedIconPoster(
  img: Pick<HTMLImageElement, 'naturalWidth' | 'naturalHeight'>,
  src: string
): boolean {
  if (src.startsWith('data:image/svg+xml')) {
    return true;
  }
  if (img.naturalWidth === 400 && img.naturalHeight === 600) {
    return true;
  }
  if (
    img.naturalWidth === 600 &&
    img.naturalHeight === 900 &&
    (src.startsWith('data:image/webp') || src.startsWith('data:image/png'))
  ) {
    return true;
  }
  return false;
}

