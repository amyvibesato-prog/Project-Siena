import test from 'node:test';
import assert from 'node:assert/strict';
import {
  composeSimpleIconPosterSvgDataUrl,
  extractAppSearchTerms,
  getAppIconFramePresentation,
  matchKnownAppIcon,
  pickBestItunesAppMatches,
  scoreAppTitleMatch,
} from './appIcons';

test('extractAppSearchTerms extracts clean executable and meaningful parent folder names while skipping generic wrappers', () => {
  const obsTerms = extractAppSearchTerms(
    'C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe'
  );
  assert.ok(obsTerms.includes('obs64'));
  assert.ok(obsTerms.includes('obs studio'));

  const discordTerms = extractAppSearchTerms(
    'C:\\Users\\User\\AppData\\Local\\Discord\\Update.exe'
  );
  // Generic Update.exe should be skipped in favor of meaningful parent folder "Discord"
  assert.deepEqual(discordTerms, ['Discord']);

  const namedTerms = extractAppSearchTerms(
    'D:\\Apps\\Telegram Desktop\\Telegram.exe',
    'Telegram'
  );
  assert.equal(namedTerms[0], 'Telegram');
});

test('matchKnownAppIcon resolves desktop programs from exe names, folder names, and shortcuts', () => {
  const obsMatch = matchKnownAppIcon(
    'C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe'
  );
  assert.equal(obsMatch?.entry.id, 'obs-studio');
  assert.equal(obsMatch?.entry.domain, 'obsproject.com');

  const discordMatch = matchKnownAppIcon(
    'C:\\Users\\User\\AppData\\Local\\Discord\\Update.exe'
  );
  assert.equal(discordMatch?.entry.id, 'discord');

  const codeMatch = matchKnownAppIcon(
    'C:\\Users\\Dev\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe'
  );
  assert.equal(codeMatch?.entry.id, 'vscode');

  const lnkMatch = matchKnownAppIcon(
    'C:\\Users\\User\\Desktop\\qBittorrent - Shortcut.lnk'
  );
  assert.equal(lnkMatch?.entry.id, 'qbittorrent');

  const unknownMatch = matchKnownAppIcon(
    'C:\\Custom\\MyPrivateInternalTool_v2.exe',
    'MyPrivateInternalTool'
  );
  assert.equal(unknownMatch, null);
});

test('pickBestItunesAppMatches ranks relevant software titles and rejects unrelated clones', () => {
  assert.equal(scoreAppTitleMatch('Spotify: Music and Podcasts', 'Spotify'), 1);
  assert.ok(scoreAppTitleMatch('Telegram Messenger', 'Telegram') >= 0.8);
  assert.ok(scoreAppTitleMatch('Random Photo Filter', 'Spotify') < 0.3);

  const picked = pickBestItunesAppMatches(
    [
      {
        trackId: 1,
        trackName: 'Random Sound Equalizer',
        artworkUrl512: 'https://example.com/noise.png',
        kind: 'software',
      },
      {
        trackId: 2,
        trackName: 'Spotify: Music and Podcasts',
        artworkUrl100: 'https://example.com/spotify/100x100bb.jpg',
        kind: 'mac-software',
      },
    ],
    ['Spotify']
  );

  assert.equal(picked.length, 1);
  assert.equal(picked[0].title, 'Spotify: Music and Podcasts');
  assert.equal(picked[0].artworkUrl, 'https://example.com/spotify/512x512bb.jpg');
});

test('composeSimpleIconPosterSvgDataUrl builds a centered 400x600 obsidian SVG data URL and rejects invalid input', () => {
  const sampleSvg =
    '<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12 2L2 22h20z"/></svg>';
  const dataUrl = composeSimpleIconPosterSvgDataUrl(sampleSvg, '#5865F2');
  assert.ok(dataUrl?.startsWith('data:image/svg+xml;utf8,'));

  const decoded = decodeURIComponent(dataUrl!.slice('data:image/svg+xml;utf8,'.length));
  assert.ok(decoded.includes('viewBox="0 0 400 600"'));
  assert.ok(decoded.includes('M12 2L2 22h20z'));

  // Very dark color should fall back to crisp high-contrast light tint (#F1F5F9)
  const brightDataUrl = composeSimpleIconPosterSvgDataUrl(sampleSvg, '#000000');
  const brightDecoded = decodeURIComponent(
    brightDataUrl!.slice('data:image/svg+xml;utf8,'.length)
  );
  assert.ok(brightDecoded.includes('#F1F5F9'));

  assert.equal(composeSimpleIconPosterSvgDataUrl('<svg></svg>', '#E5A93C'), null);
});

test('getAppIconFramePresentation applies obsidian_badge and borderless to both app and game tiles', () => {
  assert.deepEqual(
    getAppIconFramePresentation(
      { itemType: 'app', coverDataUrl: 'data:image/png;base64,AAA' },
      'obsidian_badge'
    ),
    { isObsidianBadge: true, isBorderless: false, useZoomCrop: true }
  );

  // Items without custom cover still use clean obsidian backdrop styling without zoom
  assert.deepEqual(
    getAppIconFramePresentation(
      { itemType: 'app', coverDataUrl: null },
      'obsidian_badge'
    ),
    { isObsidianBadge: true, isBorderless: false, useZoomCrop: false }
  );

  // Games also use obsidian_badge framing in square icon/overlay tiles
  assert.deepEqual(
    getAppIconFramePresentation(
      { itemType: 'game', coverDataUrl: 'data:image/jpeg;base64,GAME' },
      'obsidian_badge'
    ),
    { isObsidianBadge: true, isBorderless: false, useZoomCrop: true }
  );

  // Borderless mode removes framing and zoom crop
  assert.deepEqual(
    getAppIconFramePresentation(
      { itemType: 'game', coverDataUrl: 'data:image/png;base64,GAME' },
      'borderless'
    ),
    { isObsidianBadge: false, isBorderless: true, useZoomCrop: false }
  );

  // Ambient poster keeps original 3-layer poster uncropped
  assert.deepEqual(
    getAppIconFramePresentation(
      { itemType: 'app', coverDataUrl: 'data:image/png;base64,AAA' },
      'ambient_poster'
    ),
    { isObsidianBadge: false, isBorderless: false, useZoomCrop: false }
  );
});

