import test from 'node:test';
import assert from 'node:assert/strict';
import { IndexedDBBridgeAdapter } from '../storage/IndexedDBBridgeAdapter';
import type {
  AppSettings,
  GameProject,
  SaveBackup,
  SaveProfile,
  VirtualSaveFile,
} from '../types/bridge';
import {
  analyzeGameFolderState,
  buildProfileFilePreview,
  computeFolderManifestHash,
  executeManualSyncBack,
  executeSwapAndLaunch,
  FOLDER_MODE_LABEL,
  formatBridgeError,
  formatFileCount,
  selectBackupsToPrune,
} from './bridgeEngine';
import { DEFAULT_APP_SETTINGS } from './settings';

const sampleGame: GameProject = {
  id: 'game-ds3',
  slug: 'dark-souls-iii',
  name: 'Dark Souls III',
  itemType: 'game',
  coverDataUrl: null,
  gameSaveDir: 'C:\\Saves\\DS3',
  saveFileName: 'DS30000.co2',
  storageRootDir: 'D:\\Games\\ProjectSiena',
  launchTarget: 'steam://rungameid/374320',
  saveBridgeEnabled: true,
  saveMode: 'file',
  activeProfileId: 'prof-1',
  lastLaunchAt: '2026-12-04T10:00:00.000Z',
  lastSyncedMtime: 1_700_000_000_000,
  lastSyncedHash: 'aaaa1111bbbb2222cccc3333dddd4444',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-04T10:00:00.000Z',
};

const profile1: SaveProfile = {
  id: 'prof-1',
  gameId: 'game-ds3',
  slug: 'co-op',
  name: 'Co-op з другом',
  updatedAt: '2026-12-04T10:00:00.000Z',
  lastLaunchAt: '2026-12-04T10:00:00.000Z',
  fileSizeBytes: 8_000_000,
  fileHash: 'aaaa1111bbbb2222cccc3333dddd4444',
  mtime: 1_700_000_000_000,
};

const profile2: SaveProfile = {
  id: 'prof-2',
  gameId: 'game-ds3',
  slug: 'solo',
  name: 'Соло проходження',
  updatedAt: '2026-12-03T10:00:00.000Z',
  lastLaunchAt: null,
  fileSizeBytes: 6_000_000,
  fileHash: '99998888777766665555444433332222',
  mtime: 1_699_000_000_000,
};

const folderMatchingProfile1: VirtualSaveFile = {
  fileName: 'DS30000.co2',
  mtime: 1_700_000_000_000,
  fileHash: 'aaaa1111bbbb2222cccc3333dddd4444',
  fileSizeBytes: 8_000_000,
  isExternalUnknown: false,
};

test('analyzeGameFolderState classifies no_profiles, synced, modified_by_game, and unknown_conflict', () => {
  assert.equal(
    analyzeGameFolderState(sampleGame, [], folderMatchingProfile1),
    'no_profiles'
  );

  assert.equal(
    analyzeGameFolderState(sampleGame, [profile1, profile2], folderMatchingProfile1),
    'synced'
  );

  // Newer mtime & changed hash after launch -> modified_by_game
  assert.equal(
    analyzeGameFolderState(sampleGame, [profile1, profile2], {
      ...folderMatchingProfile1,
      mtime: 1_700_000_500_000,
      fileHash: 'ffff0000eeee1111dddd2222cccc3333',
    }),
    'modified_by_game'
  );

  // Flagged external unknown file -> unknown_conflict
  assert.equal(
    analyzeGameFolderState(sampleGame, [profile1, profile2], {
      ...folderMatchingProfile1,
      mtime: 1_700_000_500_000,
      fileHash: '1234567890abcdef1234567890abcdef',
      isExternalUnknown: true,
    }),
    'unknown_conflict'
  );

  // Missing activeProfileId while a file exists in folder -> unknown_conflict
  assert.equal(
    analyzeGameFolderState(
      { ...sampleGame, activeProfileId: null },
      [profile1],
      folderMatchingProfile1
    ),
    'unknown_conflict'
  );

  // Hash mismatch without a recorded launch -> unknown_conflict
  assert.equal(
    analyzeGameFolderState(
      { ...sampleGame, lastLaunchAt: null },
      [profile1],
      {
        ...folderMatchingProfile1,
        fileHash: '00001111222233334444555566667777',
      }
    ),
    'unknown_conflict'
  );
});

test('selectBackupsToPrune enforces maxBackupsPerGame keeping newest items', () => {
  const backups: SaveBackup[] = [100, 300, 200, 500, 400].map((ts, idx) => ({
    id: `bak-${idx}`,
    gameId: 'game-ds3',
    gameName: 'Dark Souls III',
    profileId: 'prof-1',
    profileName: 'Co-op',
    fileName: 'DS30000.co2',
    createdAt: ts,
    fileSizeBytes: 1000,
    fileHash: `hash-${ts}`,
    reason: 'pre_swap',
  }));

  const toPrune = selectBackupsToPrune(backups, 3);
  assert.equal(toPrune.length, 2);
  assert.deepEqual(
    toPrune.map((b) => b.createdAt).sort((a, b) => a - b),
    [100, 200]
  );
  assert.deepEqual(selectBackupsToPrune(backups, 5), []);
});

test('buildProfileFilePreview builds Windows profile file path with Cyrillic transliteration', () => {
  assert.equal(
    buildProfileFilePreview(
      'E:\\SienaVault\\',
      'dark-souls-iii',
      'Новий білд',
      'DS30000.co2'
    ),
    'E:\\SienaVault\\dark-souls-iii\\profiles\\novyy-bild\\DS30000.co2'
  );
  assert.equal(
    buildProfileFilePreview(
      'D:\\Games\\ProjectSiena',
      'skyrim-se',
      'Норд-воїн',
      '',
      'folder'
    ),
    'D:\\Games\\ProjectSiena\\skyrim-se\\profiles\\nord-voyin\\*'
  );
});

test('executeSwapAndLaunch runs automatic sync-back, backup rotation, swap, and logs', async () => {
  const adapter = new IndexedDBBridgeAdapter();
  await adapter.saveGame(sampleGame);
  await adapter.saveProfile(profile1);
  await adapter.saveProfile(profile2);

  // Pre-populate 3 old backups to test rotation with maxBackupsPerGame = 3
  for (let i = 1; i <= 3; i += 1) {
    await adapter.createBackup({
      id: `old-bak-${i}`,
      gameId: sampleGame.id,
      gameName: sampleGame.name,
      profileId: profile1.id,
      profileName: profile1.name,
      fileName: sampleGame.saveFileName,
      createdAt: i * 1000,
      fileSizeBytes: 5000,
      fileHash: `oldhash-${i}`,
      reason: 'pre_swap',
    });
  }

  // Simulate game updating save file in folder
  const modifiedFile = await adapter.simulateGameSaveUpdate(sampleGame.id);
  const settings: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    maxBackupsPerGame: 3,
  };

  const result = await executeSwapAndLaunch({
    adapter,
    game: sampleGame,
    profiles: [profile1, profile2],
    targetProfile: profile2,
    settings,
  });

  assert.equal(result.status, 'completed');
  if (result.status !== 'completed') return;

  assert.equal(result.didSyncBack, true);
  assert.equal(result.didBackup, true);
  assert.equal(result.didSwap, true);
  assert.equal(result.game.activeProfileId, profile2.id);

  // Active profile1 received the synced-back hash
  const syncedP1 = result.profiles.find((p) => p.id === profile1.id);
  assert.equal(syncedP1?.fileHash, modifiedFile.fileHash);

  // Game folder now holds profile2's hash
  const folderAfter = await adapter.inspectGameFolder(sampleGame.id);
  assert.equal(folderAfter?.fileHash, profile2.fileHash);

  // Backup rotation capped total backups at 3 and dropped oldest (old-bak-1)
  const backupsAfter = await adapter.listBackups(sampleGame.id);
  assert.equal(backupsAfter.length, 3);
  assert.ok(!backupsAfter.some((b) => b.id === 'old-bak-1'));

  // Logs recorded sync_back, backup, swap, launch
  const logs = await adapter.listLogs(sampleGame.id);
  const types = new Set(logs.map((l) => l.type));
  assert.ok(types.has('sync_back'));
  assert.ok(types.has('backup'));
  assert.ok(types.has('swap'));
  assert.ok(types.has('launch'));
});

test('executeSwapAndLaunch pauses on unknown_conflict and resolves all 3 actions cleanly', async () => {
  const settings: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
  };

  // Path 1: save_as_new
  {
    const adapter = new IndexedDBBridgeAdapter();
    await adapter.saveGame(sampleGame);
    await adapter.saveProfile(profile1);
    await adapter.saveProfile(profile2);
    const foreign = await adapter.simulateExternalUnknownFile(sampleGame.id);

    const paused = await executeSwapAndLaunch({
      adapter,
      game: sampleGame,
      profiles: [profile1, profile2],
      targetProfile: profile2,
      settings,
    });
    assert.equal(paused.status, 'conflict_required');

    const resolved = await executeSwapAndLaunch({
      adapter,
      game: sampleGame,
      profiles: [profile1, profile2],
      targetProfile: profile2,
      settings,
      conflictResolution: { action: 'save_as_new', newProfileName: 'Знайдений сейв' },
    });
    assert.equal(resolved.status, 'completed');
    if (resolved.status !== 'completed') return;
    assert.equal(resolved.profiles.length, 3);
    const savedConflict = resolved.profiles.find((p) => p.name === 'Знайдений сейв');
    assert.equal(savedConflict?.fileHash, foreign.fileHash);
    assert.equal(resolved.game.activeProfileId, profile2.id);
  }

  // Path 2: update_active
  {
    const adapter = new IndexedDBBridgeAdapter();
    await adapter.saveGame(sampleGame);
    await adapter.saveProfile(profile1);
    const foreign = await adapter.simulateExternalUnknownFile(sampleGame.id);

    const resolved = await executeSwapAndLaunch({
      adapter,
      game: sampleGame,
      profiles: [profile1],
      targetProfile: profile1,
      settings,
      conflictResolution: { action: 'update_active' },
    });
    assert.equal(resolved.status, 'completed');
    if (resolved.status !== 'completed') return;
    assert.equal(resolved.profiles[0].fileHash, foreign.fileHash);
    assert.equal(resolved.game.lastSyncedHash, foreign.fileHash);
  }

  // Path 3: backup_and_override
  {
    const adapter = new IndexedDBBridgeAdapter();
    await adapter.saveGame(sampleGame);
    await adapter.saveProfile(profile1);
    const foreign = await adapter.simulateExternalUnknownFile(sampleGame.id);

    const resolved = await executeSwapAndLaunch({
      adapter,
      game: sampleGame,
      profiles: [profile1],
      targetProfile: profile1,
      settings,
      conflictResolution: { action: 'backup_and_override' },
    });
    assert.equal(resolved.status, 'completed');
    if (resolved.status !== 'completed') return;
    const backups = await adapter.listBackups(sampleGame.id);
    assert.equal(backups.length, 1);
    assert.equal(backups[0].reason, 'conflict_override');
    assert.equal(backups[0].fileHash, foreign.fileHash);
    const folder = await adapter.inspectGameFolder(sampleGame.id);
    assert.equal(folder?.fileHash, profile1.fileHash);
  }
});

test('executeManualSyncBack updates active profile and logs sync_back without launching', async () => {
  const adapter = new IndexedDBBridgeAdapter();
  await adapter.saveGame(sampleGame);
  await adapter.saveProfile(profile1);
  const modified = await adapter.simulateGameSaveUpdate(sampleGame.id);

  const res = await executeManualSyncBack({
    adapter,
    game: sampleGame,
    profiles: [profile1],
  });

  assert.equal(res.syncedProfile.fileHash, modified.fileHash);
  assert.equal(res.game.lastSyncedHash, modified.fileHash);
  const logs = await adapter.listLogs(sampleGame.id);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].type, 'sync_back');
});

test('restoreBackup creates rotated pre_restore safety backup, updates folder and active profile, and logs backup_restored', async () => {
  const adapter = new IndexedDBBridgeAdapter();
  await adapter.saveSettings({
    ...DEFAULT_APP_SETTINGS,
    maxBackupsPerGame: 3,
  });
  await adapter.saveGame(sampleGame);
  await adapter.saveProfile(profile1);
  await adapter.saveProfile(profile2);

  // Current folder has profile2's hash (different from backup)
  await adapter.writeGameFolderFile(sampleGame.id, {
    fileName: sampleGame.saveFileName,
    mtime: 1_700_005_000_000,
    fileHash: profile2.fileHash!,
    fileSizeBytes: profile2.fileSizeBytes,
    isExternalUnknown: false,
  });

  // Seed 3 backups so creating a pre_restore backup triggers rotation (limit = 3)
  const oldestBackup: SaveBackup = {
    id: 'bak-oldest',
    gameId: sampleGame.id,
    gameName: sampleGame.name,
    profileId: profile1.id,
    profileName: profile1.name,
    fileName: sampleGame.saveFileName,
    createdAt: 1000,
    fileSizeBytes: 5_000_000,
    fileHash: '11110000111100001111000011110000',
    reason: 'pre_swap',
  };
  const targetBackup: SaveBackup = {
    id: 'bak-target',
    gameId: sampleGame.id,
    gameName: sampleGame.name,
    profileId: profile1.id,
    profileName: profile1.name,
    fileName: sampleGame.saveFileName,
    createdAt: 3000,
    fileSizeBytes: 7_500_000,
    fileHash: '77776666555544443333222211110000',
    reason: 'pre_swap',
  };
  const middleBackup: SaveBackup = {
    id: 'bak-middle',
    gameId: sampleGame.id,
    gameName: sampleGame.name,
    profileId: profile1.id,
    profileName: profile1.name,
    fileName: sampleGame.saveFileName,
    createdAt: 2000,
    fileSizeBytes: 6_000_000,
    fileHash: '22220000222200002222000022220000',
    reason: 'pre_swap',
  };
  await adapter.createBackup(oldestBackup);
  await adapter.createBackup(middleBackup);
  await adapter.createBackup(targetBackup);

  const result = await adapter.restoreBackup(targetBackup.id);

  assert.equal(result.safetyBackupCreated, true);
  assert.equal(result.game.activeProfileId, profile1.id);
  assert.equal(result.game.lastSyncedHash, targetBackup.fileHash);
  assert.equal(result.restoredProfile?.id, profile1.id);
  assert.equal(result.restoredProfile?.fileHash, targetBackup.fileHash);
  assert.equal(result.gameFolderFile.fileHash, targetBackup.fileHash);

  const folderAfter = await adapter.inspectGameFolder(sampleGame.id);
  assert.equal(folderAfter?.fileHash, targetBackup.fileHash);

  // Backups rotated to maxBackupsPerGame = 3, with new pre_restore backup present and oldest dropped
  const backupsAfter = await adapter.listBackups(sampleGame.id);
  assert.equal(backupsAfter.length, 3);
  assert.ok(backupsAfter.some((b) => b.reason === 'pre_restore'));
  assert.ok(!backupsAfter.some((b) => b.id === 'bak-oldest'));

  // Operation logs contain both safety backup and backup_restored
  const logs = await adapter.listLogs(sampleGame.id);
  const logTypes = new Set(logs.map((l) => l.type));
  assert.ok(logTypes.has('backup'));
  assert.ok(logTypes.has('backup_restored'));
});

test('restoreBackup restores file cleanly even if original profile was deleted', async () => {
  const adapter = new IndexedDBBridgeAdapter();
  await adapter.saveGame({ ...sampleGame, activeProfileId: profile2.id });
  await adapter.saveProfile(profile2);
  await adapter.writeGameFolderFile(sampleGame.id, {
    fileName: sampleGame.saveFileName,
    mtime: 1_700_000_000_000,
    fileHash: profile2.fileHash!,
    fileSizeBytes: profile2.fileSizeBytes,
    isExternalUnknown: false,
  });

  const orphanBackup: SaveBackup = {
    id: 'bak-orphan',
    gameId: sampleGame.id,
    gameName: sampleGame.name,
    profileId: 'deleted-profile-id',
    profileName: 'Видалений слот',
    fileName: sampleGame.saveFileName,
    createdAt: 5000,
    fileSizeBytes: 4_200_000,
    fileHash: 'deadbeefdeadbeefdeadbeefdeadbeef',
    reason: 'conflict_override',
  };
  await adapter.createBackup(orphanBackup);

  const result = await adapter.restoreBackup(orphanBackup.id);

  assert.equal(result.restoredProfile, null);
  assert.equal(result.gameFolderFile.fileHash, orphanBackup.fileHash);
  assert.equal(result.game.lastSyncedHash, orphanBackup.fileHash);
  const logs = await adapter.listLogs(sampleGame.id);
  assert.ok(logs.some((l) => l.type === 'backup_restored'));
});

test('checkGameAvailability and setSimulatedGameMissing toggle missing state accurately', async () => {
  const adapter = new IndexedDBBridgeAdapter();
  await adapter.saveGame(sampleGame);

  assert.equal(await adapter.checkGameAvailability(sampleGame), true);

  await adapter.setSimulatedGameMissing(sampleGame.id, true);
  assert.equal(await adapter.checkGameAvailability(sampleGame), false);
  const persistedMissing = await adapter.getGame(sampleGame.id);
  assert.equal(persistedMissing?.isMissing, true);

  await adapter.setSimulatedGameMissing(sampleGame.id, false);
  assert.equal(await adapter.checkGameAvailability(sampleGame), true);
  const restored = await adapter.getGame(sampleGame.id);
  assert.equal(restored?.isMissing, false);

  // Empty launchTarget is always unavailable
  assert.equal(
    await adapter.checkGameAvailability({ ...sampleGame, launchTarget: '   ' }),
    false
  );
});

test('deleteGame supports smart delete options (keep profiles/backups vs delete everything)', async () => {
  // Mode 1: library_only (deleteFilesAndBackups: false) preserves profiles and backups
  {
    const adapter = new IndexedDBBridgeAdapter();
    await adapter.saveGame(sampleGame);
    await adapter.saveProfile(profile1);
    await adapter.createBackup({
      id: 'bak-keep',
      gameId: sampleGame.id,
      gameName: sampleGame.name,
      profileId: profile1.id,
      profileName: profile1.name,
      fileName: sampleGame.saveFileName,
      createdAt: 1000,
      fileSizeBytes: 5_000_000,
      fileHash: 'aaaa',
      reason: 'pre_swap',
    });

    await adapter.deleteGame(sampleGame.id, { deleteFilesAndBackups: false });

    assert.equal(await adapter.getGame(sampleGame.id), null);
    assert.equal((await adapter.listProfiles(sampleGame.id)).length, 1);
    assert.equal((await adapter.listBackups(sampleGame.id)).length, 1);
  }

  // Mode 2: all_data (deleteFilesAndBackups: true) removes game, profiles, backups, and folder state
  {
    const adapter = new IndexedDBBridgeAdapter();
    await adapter.saveGame(sampleGame);
    await adapter.saveProfile(profile1);
    await adapter.saveProfile(profile2);
    await adapter.writeGameFolderFile(sampleGame.id, folderMatchingProfile1);
    await adapter.createBackup({
      id: 'bak-remove',
      gameId: sampleGame.id,
      gameName: sampleGame.name,
      profileId: profile1.id,
      profileName: profile1.name,
      fileName: sampleGame.saveFileName,
      createdAt: 2000,
      fileSizeBytes: 5_000_000,
      fileHash: 'bbbb',
      reason: 'pre_swap',
    });

    await adapter.deleteGame(sampleGame.id, { deleteFilesAndBackups: true });

    assert.equal(await adapter.getGame(sampleGame.id), null);
    assert.equal((await adapter.listProfiles(sampleGame.id)).length, 0);
    assert.equal((await adapter.listBackups(sampleGame.id)).length, 0);
    assert.equal(await adapter.inspectGameFolder(sampleGame.id), null);
  }
});

test('formatBridgeError maps locked-file and missing-file errors cleanly to Ukrainian messages', () => {
  const lockedMsg =
    'Файл сейву зараз зайнятий іншою програмою — закрийте гру перед підміною або відновленням.';
  const notFoundMsg = 'Не вдалося знайти файл або папку за вказаним шляхом.';

  const ebusyErr = Object.assign(new Error('resource busy or locked'), { code: 'EBUSY' });
  assert.equal(formatBridgeError(ebusyErr), lockedMsg);

  const epermErr = Object.assign(new Error('operation not permitted'), { code: 'EPERM' });
  assert.equal(formatBridgeError(epermErr), lockedMsg);

  assert.equal(
    formatBridgeError(new Error('EACCES: permission denied, open DS30000.co2')),
    lockedMsg
  );
  assert.equal(formatBridgeError(new Error('FILE_LOCKED: DS30000.co2')), lockedMsg);

  const enoentErr = Object.assign(new Error('no such file or directory'), { code: 'ENOENT' });
  assert.equal(formatBridgeError(enoentErr), notFoundMsg);

  assert.equal(
    formatBridgeError(new Error('У папці гри не знайдено файл сейву для синхронізації.')),
    'У папці гри не знайдено файл сейву для синхронізації.'
  );

  assert.equal(
    formatBridgeError(new Error('Unexpected low-level crash')),
    'Сталася помилка під час роботи з файлами збережень. Перевірте шляхи та спробуйте ще раз.'
  );
});

test('seedDemoProjects and clearDemoProjects remove only demo projects while preserving user items', async () => {
  const adapter = new IndexedDBBridgeAdapter();

  // Add a real user game and real user app with their own profile, backup, and log
  const userGame: GameProject = {
    ...sampleGame,
    id: 'game-user-hollow-knight',
    slug: 'hollow-knight',
    name: 'Hollow Knight',
    isDemo: undefined,
  };
  const userApp: GameProject = {
    ...sampleGame,
    id: 'app-user-vscode',
    slug: 'vs-code',
    name: 'Visual Studio Code',
    itemType: 'app',
    saveBridgeEnabled: false,
    isDemo: undefined,
  };
  await adapter.saveGame(userGame);
  await adapter.saveGame(userApp);
  await adapter.saveProfile({
    ...profile1,
    id: 'prof-user-hk',
    gameId: userGame.id,
  });
  await adapter.createBackup({
    id: 'bak-user-hk',
    gameId: userGame.id,
    gameName: userGame.name,
    profileId: 'prof-user-hk',
    profileName: profile1.name,
    fileName: 'user.dat',
    createdAt: 10_000,
    fileSizeBytes: 2048,
    fileHash: 'userhash',
    reason: 'pre_swap',
  });
  await adapter.addLog({
    id: 'log-user-hk',
    gameId: userGame.id,
    gameName: userGame.name,
    type: 'launch',
    message: 'Запуск Hollow Knight',
    timestamp: 10_000,
  });

  // Seed demo projects explicitly (5 demo items: 3 games + 2 apps)
  const seededCount = await adapter.seedDemoProjects();
  assert.equal(seededCount, 5);
  assert.equal((await adapter.listGames()).length, 7);

  // Calling seedDemoProjects again adds 0 duplicates
  assert.equal(await adapter.seedDemoProjects(), 0);

  // Add a demo backup & demo log, plus a legacy demo item without isDemo flag
  await adapter.createBackup({
    id: 'bak-demo-ds3',
    gameId: 'game-ds3',
    gameName: 'Dark Souls III',
    profileId: 'prof-ds3-coop',
    profileName: 'Co-op з другом',
    fileName: 'DS30000.co2',
    createdAt: 11_000,
    fileSizeBytes: 4096,
    fileHash: 'demohash',
    reason: 'pre_swap',
  });
  await adapter.addLog({
    id: 'log-demo-ds3',
    gameId: 'game-ds3',
    gameName: 'Dark Souls III',
    type: 'launch',
    message: 'Запуск Dark Souls III',
    timestamp: 11_000,
  });
  await adapter.saveGame({
    ...sampleGame,
    id: 'game-ds3', // legacy demo ID without isDemo flag
    isDemo: undefined,
  });

  // Clear demo projects -> removes all 5 demo projects + their profiles, backups, logs
  const removedCount = await adapter.clearDemoProjects();
  assert.equal(removedCount, 5);

  const remainingGames = await adapter.listGames();
  assert.deepEqual(
    remainingGames.map((g) => g.id).sort(),
    ['app-user-vscode', 'game-user-hollow-knight']
  );
  assert.equal((await adapter.listProfiles('game-ds3')).length, 0);
  assert.equal((await adapter.listProfiles(userGame.id)).length, 1);
  assert.deepEqual(
    (await adapter.listBackups()).map((b) => b.id),
    ['bak-user-hk']
  );
  assert.deepEqual(
    (await adapter.listLogs()).map((l) => l.id),
    ['log-user-hk']
  );
});

test('computeFolderManifestHash is order-independent and sensitive to file changes', async () => {
  const entryA = { name: 'autosave1.ess', size: 120_000, hash: 'aaa111' };
  const entryB = { name: 'quicksave0.ess', size: 145_000, hash: 'bbb222' };
  const entryC = { name: 'save003.ess', size: 180_000, hash: 'ccc333' };

  const hashOrder1 = await computeFolderManifestHash([entryA, entryB, entryC]);
  const hashOrder2 = await computeFolderManifestHash([entryC, entryA, entryB]);
  assert.equal(hashOrder1, hashOrder2);
  assert.equal(hashOrder1.length, 64);

  const hashChangedContent = await computeFolderManifestHash([
    entryA,
    { ...entryB, hash: 'bbb999' },
    entryC,
  ]);
  assert.notEqual(hashOrder1, hashChangedContent);

  const hashChangedSize = await computeFolderManifestHash([
    entryA,
    { ...entryB, size: 145_001 },
    entryC,
  ]);
  assert.notEqual(hashOrder1, hashChangedSize);

  const hashChangedName = await computeFolderManifestHash([
    entryA,
    { ...entryB, name: 'quicksave1.ess' },
    entryC,
  ]);
  assert.notEqual(hashOrder1, hashChangedName);

  assert.equal(formatFileCount(0), '0 файлів');
  assert.equal(formatFileCount(1), '1 файл');
  assert.equal(formatFileCount(2), '2 файли');
  assert.equal(formatFileCount(4), '4 файли');
  assert.equal(formatFileCount(5), '5 файлів');
  assert.equal(formatFileCount(11), '11 файлів');
  assert.equal(formatFileCount(21), '21 файл');
});

test('folder-mode analyzeGameFolderState, swap, backup, and restore preserve fileCount end-to-end', async () => {
  const folderGame: GameProject = {
    ...sampleGame,
    id: 'game-skyrim',
    slug: 'skyrim-special-edition',
    name: 'Skyrim Special Edition',
    gameSaveDir: 'C:\\Users\\User\\Documents\\My Games\\Skyrim Special Edition\\Saves',
    saveFileName: '',
    saveMode: 'folder',
    activeProfileId: 'prof-sky-1',
    lastLaunchAt: '2026-12-04T10:00:00.000Z',
    lastSyncedMtime: 1_700_000_000_000,
    lastSyncedHash: 'folderhash1111111111111111111111',
  };

  const skyProfile1: SaveProfile = {
    id: 'prof-sky-1',
    gameId: folderGame.id,
    slug: 'nord-warrior',
    name: 'Норд-воїн',
    updatedAt: '2026-12-04T10:00:00.000Z',
    lastLaunchAt: '2026-12-04T10:00:00.000Z',
    fileSizeBytes: 12_500_000,
    fileHash: 'folderhash1111111111111111111111',
    mtime: 1_700_000_000_000,
    fileCount: 3,
  };

  const skyProfile2: SaveProfile = {
    id: 'prof-sky-2',
    gameId: folderGame.id,
    slug: 'mage-run',
    name: 'Маг Колегії',
    updatedAt: '2026-12-03T10:00:00.000Z',
    lastLaunchAt: null,
    fileSizeBytes: 8_200_000,
    fileHash: 'folderhash2222222222222222222222',
    mtime: 1_699_500_000_000,
    fileCount: 2,
  };

  const syncedFolder: VirtualSaveFile = {
    fileName: FOLDER_MODE_LABEL,
    mtime: 1_700_000_000_000,
    fileHash: skyProfile1.fileHash!,
    fileSizeBytes: skyProfile1.fileSizeBytes,
    fileCount: 3,
    isExternalUnknown: false,
  };

  // Folder-mode analyzeGameFolderState checks
  assert.equal(
    analyzeGameFolderState(folderGame, [skyProfile1, skyProfile2], syncedFolder),
    'synced'
  );
  assert.equal(
    analyzeGameFolderState(folderGame, [skyProfile1, skyProfile2], {
      ...syncedFolder,
      mtime: 1_700_001_000_000,
      fileHash: 'folderhash3333333333333333333333',
      fileCount: 4,
    }),
    'modified_by_game'
  );
  assert.equal(
    analyzeGameFolderState(folderGame, [skyProfile1, skyProfile2], {
      ...syncedFolder,
      fileHash: 'foreignfolderhash444444444444444',
      fileCount: 5,
      isExternalUnknown: true,
    }),
    'unknown_conflict'
  );

  // Full end-to-end simulation via adapter
  const adapter = new IndexedDBBridgeAdapter();
  await adapter.saveGame(folderGame);
  await adapter.saveProfile(skyProfile1);
  await adapter.saveProfile(skyProfile2);
  await adapter.writeGameFolderFile(folderGame.id, syncedFolder);

  // Simulate game creating an extra autosave -> fileCount increments from 3 to 4
  const afterGameSave = await adapter.simulateGameSaveUpdate(folderGame.id);
  assert.equal(afterGameSave.fileCount, 4);
  assert.equal(afterGameSave.fileName, FOLDER_MODE_LABEL);

  const settings: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
  };

  // Swap to profile 2 -> auto sync-back (profile 1 gets fileCount 4) + backup (fileCount 4) + swap (folder gets fileCount 2)
  const swapRes = await executeSwapAndLaunch({
    adapter,
    game: folderGame,
    profiles: [skyProfile1, skyProfile2],
    targetProfile: skyProfile2,
    settings,
  });
  assert.equal(swapRes.status, 'completed');
  if (swapRes.status !== 'completed') return;

  assert.equal(swapRes.didSyncBack, true);
  assert.equal(swapRes.didBackup, true);
  assert.equal(swapRes.didSwap, true);
  assert.equal(
    swapRes.profiles.find((p) => p.id === skyProfile1.id)?.fileCount,
    4
  );
  assert.equal(swapRes.gameFolderFile?.fileCount, 2);
  assert.equal(swapRes.gameFolderFile?.fileName, FOLDER_MODE_LABEL);

  const backups = await adapter.listBackups(folderGame.id);
  assert.equal(backups.length, 1);
  assert.equal(backups[0].fileCount, 4);
  assert.equal(backups[0].fileName, FOLDER_MODE_LABEL);

  // Restore backup -> restores fileCount 4 into folder & profile 1, creates pre_restore safety backup with fileCount 2
  const restoreRes = await adapter.restoreBackup(backups[0].id);
  assert.equal(restoreRes.safetyBackupCreated, true);
  assert.equal(restoreRes.gameFolderFile.fileCount, 4);
  assert.equal(restoreRes.restoredProfile?.fileCount, 4);

  const backupsAfterRestore = await adapter.listBackups(folderGame.id);
  const preRestoreBackup = backupsAfterRestore.find(
    (b) => b.reason === 'pre_restore'
  );
  assert.equal(preRestoreBackup?.fileCount, 2);
});

test('IndexedDBBridgeAdapter.deleteCategory removes category and unassigns categoryId without deleting games or apps', async () => {
  const adapter = new IndexedDBBridgeAdapter();

  const category = await adapter.saveCategory({
    id: 'cat-work',
    slug: 'robota',
    name: 'Робота',
    coverDataUrl: null,
    defaultItemType: 'app',
    createdAt: 1000,
    updatedAt: 1000,
  });

  const workApp: GameProject = {
    ...sampleGame,
    id: 'app-figma',
    slug: 'figma',
    name: 'Figma',
    itemType: 'app',
    categoryId: category.id,
    saveBridgeEnabled: false,
    saveMode: 'file',
    activeProfileId: null,
  };
  const workGame: GameProject = {
    ...sampleGame,
    id: 'game-coop',
    categoryId: category.id,
  };
  const otherItem: GameProject = {
    ...sampleGame,
    id: 'game-other',
    categoryId: 'cat-other',
  };

  await adapter.saveGame(workApp);
  await adapter.saveGame(workGame);
  await adapter.saveGame(otherItem);

  const catsBefore = await adapter.listCategories();
  assert.equal(catsBefore.length, 1);
  assert.equal(catsBefore[0].name, 'Робота');

  await adapter.deleteCategory(category.id);

  const catsAfter = await adapter.listCategories();
  assert.equal(catsAfter.length, 0);

  const itemsAfter = await adapter.listGames();
  assert.equal(itemsAfter.length, 3);
  assert.equal(
    itemsAfter.find((i) => i.id === 'app-figma')?.categoryId,
    null
  );
  assert.equal(
    itemsAfter.find((i) => i.id === 'game-coop')?.categoryId,
    null
  );
  // Items in other categories keep their categoryId intact
  assert.equal(
    itemsAfter.find((i) => i.id === 'game-other')?.categoryId,
    'cat-other'
  );
});

