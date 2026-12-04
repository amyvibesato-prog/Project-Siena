import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractGameNameFromLaunchTarget,
  isSupportedShortcutFile,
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

