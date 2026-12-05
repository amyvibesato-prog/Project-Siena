import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractGameNameFromLaunchTarget,
  isSupportedShortcutFile,
  relocateCategoryLaunchTargets,
  resolveDesktopFilePath,
  splitFilePath,
} from './launchTarget';

test('extractGameNameFromLaunchTarget cleans Windows and POSIX shortcut paths', () => {
  assert.equal(
    extractGameNameFromLaunchTarget('D:\\Games\\Dark Souls III - Shortcut.lnk'),
    'Dark Souls III'
  );
  assert.equal(
    extractGameNameFromLaunchTarget('"C:\\Users\\User\\Desktop\\Hollow Knight — ярлик.lnk"'),
    'Hollow Knight'
  );
  assert.equal(
    extractGameNameFromLaunchTarget('C:\\Desktop\\Elden Ring - Ярлик (2).lnk'),
    'Elden Ring'
  );
  assert.equal(
    extractGameNameFromLaunchTarget('/mnt/games/Hades_II/Hades_II.exe'),
    'Hades II'
  );
  assert.equal(
    extractGameNameFromLaunchTarget('C:\\Users\\User\\Desktop\\Cyberpunk 2077 (1).url'),
    'Cyberpunk 2077'
  );
  assert.equal(
    extractGameNameFromLaunchTarget('D:\\Games\\Witcher 3 - ярлик.lnk'),
    'Witcher 3'
  );
});

test('extractGameNameFromLaunchTarget returns null for steam URLs and generic executables', () => {
  assert.equal(extractGameNameFromLaunchTarget('steam://rungameid/374320'), null);
  assert.equal(extractGameNameFromLaunchTarget('D:\\Games\\DS3\\launcher.exe'), null);
  assert.equal(extractGameNameFromLaunchTarget('D:\\Games\\Game\\Start.exe'), null);
  assert.equal(extractGameNameFromLaunchTarget('C:\\Games\\Foo\\Game.exe'), null);
  assert.equal(extractGameNameFromLaunchTarget('C:\\Games\\Foo\\setup.exe'), null);
  assert.equal(extractGameNameFromLaunchTarget('C:\\Games\\Foo\\unins000.exe'), null);
  assert.equal(extractGameNameFromLaunchTarget('C:\\Games\\Foo\\play.exe'), null);
  assert.equal(extractGameNameFromLaunchTarget('C:\\Games\\Foo\\client.exe'), null);
  assert.equal(extractGameNameFromLaunchTarget('C:\\Games\\Foo\\shipping.exe'), null);
  assert.equal(extractGameNameFromLaunchTarget('   '), null);
  assert.equal(extractGameNameFromLaunchTarget('D:\\Games\\SomeFolder'), null);
});

test('isSupportedShortcutFile accepts .lnk, .exe, .url and rejects other files', () => {
  assert.equal(isSupportedShortcutFile('Sekiro - Shortcut.lnk'), true);
  assert.equal(isSupportedShortcutFile('D:\\Games\\Hades\\Hades.EXE'), true);
  assert.equal(isSupportedShortcutFile('Cyberpunk.url'), true);
  assert.equal(isSupportedShortcutFile('readme.txt'), false);
  assert.equal(isSupportedShortcutFile('cover.png'), false);
  assert.equal(isSupportedShortcutFile(''), false);
});

test('splitFilePath splits Windows and POSIX file paths cleanly into dir and fileName', () => {
  assert.deepEqual(
    splitFilePath('C:\\Users\\User\\AppData\\Roaming\\DarkSoulsIII\\01100001\\DS30000.co2'),
    {
      dir: 'C:\\Users\\User\\AppData\\Roaming\\DarkSoulsIII\\01100001',
      fileName: 'DS30000.co2',
    }
  );
  assert.deepEqual(splitFilePath('"C:\\DS30000.co2"'), {
    dir: 'C:\\',
    fileName: 'DS30000.co2',
  });
  assert.deepEqual(splitFilePath('/home/user/.local/share/ER0000.sl2'), {
    dir: '/home/user/.local/share',
    fileName: 'ER0000.sl2',
  });
  assert.deepEqual(splitFilePath('/save.dat'), {
    dir: '/',
    fileName: 'save.dat',
  });
  assert.deepEqual(splitFilePath('DS30000.co2'), {
    dir: '',
    fileName: 'DS30000.co2',
  });
  assert.deepEqual(splitFilePath('   '), {
    dir: '',
    fileName: '',
  });
});

test('resolveDesktopFilePath prefers window.sienaDesktop.getPathForFile over file.name and legacy path', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  const mockFile = { name: 'OrderPulse.lnk' } as File;

  try {
    // 1. Electron 32+ getPathForFile bridge takes top priority
    (globalThis as { window?: unknown }).window = {
      sienaDesktop: {
        getPathForFile: (file: File) =>
          file === mockFile ? '  C:\\Users\\User\\Desktop\\OrderPulse.lnk  ' : '',
      },
    };
    assert.equal(
      resolveDesktopFilePath(mockFile),
      'C:\\Users\\User\\Desktop\\OrderPulse.lnk'
    );

    // 2. Falls back to legacy file.path when bridge returns empty, then file.name
    const legacyMockFile = {
      name: 'OrderPulse.lnk',
      path: '  D:\\Shortcuts\\OrderPulse.lnk  ',
    } as File & { path: string };
    (globalThis as { window?: unknown }).window = {
      sienaDesktop: {
        getPathForFile: () => '   ',
      },
    };
    assert.equal(
      resolveDesktopFilePath(legacyMockFile),
      'D:\\Shortcuts\\OrderPulse.lnk'
    );
    assert.equal(resolveDesktopFilePath(mockFile), 'OrderPulse.lnk');
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }
});

test('relocateCategoryLaunchTargets matches by filename and title while skipping protocols', () => {
  const items = [
    {
      id: '1',
      name: 'Obsidian',
      launchTarget: 'C:\\Users\\Kondr\\Desktop\\Obsidian.lnk',
      isMissing: true,
    },
    {
      id: '2',
      name: 'Aragami',
      launchTarget: 'C:\\Users\\Kondr\\Desktop\\Aragami_old.url',
      isMissing: true,
    },
    {
      id: '3',
      name: 'Steam Game',
      launchTarget: 'steam://rungameid/12345',
      isMissing: false,
    },
    {
      id: '4',
      name: 'Missing App',
      launchTarget: 'C:\\Users\\Kondr\\Desktop\\Nope.lnk',
      isMissing: true,
    },
  ];

  const result = relocateCategoryLaunchTargets(items, [
    'D:\\Icons\\Obsidian.lnk',
    'D:\\Icons\\Aragami.url',
  ]);

  assert.equal(result.updatedItems.length, 2);
  assert.equal(result.updatedItems[0].item.id, '1');
  assert.equal(result.updatedItems[0].nextLaunchTarget, 'D:\\Icons\\Obsidian.lnk');
  assert.equal(result.updatedItems[1].item.id, '2');
  assert.equal(result.updatedItems[1].nextLaunchTarget, 'D:\\Icons\\Aragami.url');
  assert.equal(result.skippedProtocolCount, 1);
  assert.equal(result.unmatchedCount, 1);
});


