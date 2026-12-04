import type {
  GameProject,
  SaveProfile,
  VirtualSaveFile,
} from '../types/bridge';
import {
  createBaldursGate3Cover,
  createDarkSouls3Cover,
  createDiscordCover,
  createEldenRingCover,
  createObsStudioCover,
} from '../utils/defaultCovers';

export const DEMO_PROJECT_IDS: ReadonlySet<string> = new Set([
  'game-ds3',
  'game-elden-ring',
  'game-bg3',
  'app-obs-studio',
  'app-discord',
]);

export function isDemoProject(
  project: Pick<GameProject, 'id' | 'isDemo'>
): boolean {
  return project.isDemo === true || DEMO_PROJECT_IDS.has(project.id);
}

export function createDemoAppsSeed(now = new Date()): GameProject[] {
  const nowIso = now.toISOString();
  const yesterdayIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const twoDaysAgoMs = now.getTime() - 48 * 60 * 60 * 1000;

  return [
    {
      id: 'app-obs-studio',
      slug: 'obs-studio',
      name: 'OBS Studio',
      itemType: 'app',
      isDemo: true,
      coverDataUrl: createObsStudioCover(),
      gameSaveDir: '',
      saveFileName: '',
      storageRootDir: 'D:\\Games\\ProjectSiena',
      launchTarget: 'C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe',
      saveBridgeEnabled: false,
      saveMode: 'file',
      activeProfileId: null,
      lastLaunchAt: nowIso,
      lastSyncedMtime: null,
      lastSyncedHash: null,
      createdAt: new Date(twoDaysAgoMs - 500).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: 'app-discord',
      slug: 'discord',
      name: 'Discord',
      itemType: 'app',
      isDemo: true,
      coverDataUrl: createDiscordCover(),
      gameSaveDir: '',
      saveFileName: '',
      storageRootDir: 'D:\\Games\\ProjectSiena',
      launchTarget: 'C:\\Users\\User\\AppData\\Local\\Discord\\Update.exe',
      saveBridgeEnabled: false,
      saveMode: 'file',
      activeProfileId: null,
      lastLaunchAt: yesterdayIso,
      lastSyncedMtime: null,
      lastSyncedHash: null,
      createdAt: new Date(twoDaysAgoMs - 400).toISOString(),
      updatedAt: yesterdayIso,
    },
  ];
}

export function createDemoSeedData(): {
  games: GameProject[];
  profiles: SaveProfile[];
  gameFolderFiles: Record<string, VirtualSaveFile>;
} {
  const now = new Date();
  const nowIso = now.toISOString();
  const yesterdayIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const twoDaysAgoMs = now.getTime() - 48 * 60 * 60 * 1000;
  const ds3CreatedIso = new Date(twoDaysAgoMs - 3000).toISOString();
  const erCreatedIso = new Date(twoDaysAgoMs - 2000).toISOString();
  const bg3CreatedIso = new Date(twoDaysAgoMs - 1000).toISOString();
  const twoDaysAgoIso = new Date(twoDaysAgoMs).toISOString();

  // Fixed afternoon timestamp matching visual rhythm ("Оновлено: 14:20")
  const ds3Updated = new Date(now);
  ds3Updated.setHours(14, 20, 0, 0);
  const ds3UpdatedIso = ds3Updated.toISOString();

  const ds3CoopHash =
    'a7f4c91e83b02d65e14a7c9b38f2014d9c5e7a10b34f82d6c1e904a7b5d2f813';
  const ds3SoloHash =
    '3c9b18f204e67a15d82c4f09b7e1a5308d6c2f419e0b7a53d1c8e4f209a6b317';
  const ds3Coop2Hash =
    '7e2d90a415c83b62f19d4e70a3b8c5126f0e9d34a1c7b825e4f609d218a3c740';
  const erSoloHash =
    'd4e812f96a30c7b514e902a8f6c3d157b28a4f09e6c1d385a7b204f9c8e1d632';
  const bg3SyncedHash =
    '5b1a8e40c93d72f618a04e9b2d5c7f31e804a9b6c2d7f1358e0a4c9b6d2f7148';
  const bg3ModifiedHash =
    'f92c6a18d04e73b591f2a8c4e6d03b75a19f4c82d6e0b3759a2c8f41e7d0b563';

  const games: GameProject[] = [
    {
      id: 'game-ds3',
      slug: 'dark-souls-iii',
      name: 'Dark Souls III',
      itemType: 'game',
      isDemo: true,
      coverDataUrl: createDarkSouls3Cover(),
      gameSaveDir: 'C:\\Users\\User\\AppData\\Roaming\\DarkSoulsIII\\0110000100000001',
      saveFileName: 'DS30000.co2',
      storageRootDir: 'D:\\Games\\ProjectSiena',
      launchTarget: 'D:\\Games\\Dark Souls III\\ersc_launcher.exe',
      saveBridgeEnabled: true,
      saveMode: 'file',
      activeProfileId: 'prof-ds3-coop',
      lastLaunchAt: nowIso,
      lastSyncedMtime: 1733314800000,
      lastSyncedHash: ds3CoopHash,
      createdAt: ds3CreatedIso,
      updatedAt: nowIso,
    },
    {
      id: 'game-elden-ring',
      slug: 'elden-ring',
      name: 'Elden Ring',
      itemType: 'game',
      isDemo: true,
      coverDataUrl: createEldenRingCover(),
      gameSaveDir: 'C:\\Users\\User\\AppData\\Roaming\\EldenRing\\76561198000000001',
      saveFileName: 'ER0000.sl2',
      storageRootDir: 'D:\\Games\\ProjectSiena',
      launchTarget: 'steam://rungameid/1245620',
      saveBridgeEnabled: true,
      saveMode: 'file',
      activeProfileId: 'prof-er-solo',
      lastLaunchAt: yesterdayIso,
      lastSyncedMtime: 1733228400000,
      lastSyncedHash: erSoloHash,
      createdAt: erCreatedIso,
      updatedAt: nowIso,
    },
    {
      id: 'game-bg3',
      slug: 'baldurs-gate-3',
      name: "Baldur's Gate 3",
      itemType: 'game',
      isDemo: true,
      coverDataUrl: createBaldursGate3Cover(),
      gameSaveDir: 'C:\\Users\\User\\AppData\\Local\\Larian Studios\\Baldur\'s Gate 3\\PlayerProfiles\\Public\\Savegames\\Story',
      saveFileName: 'HonourMode.lsv',
      storageRootDir: 'D:\\Games\\ProjectSiena',
      launchTarget: 'steam://rungameid/1086940',
      saveBridgeEnabled: true,
      saveMode: 'file',
      activeProfileId: 'prof-bg3-solo',
      lastLaunchAt: yesterdayIso,
      lastSyncedMtime: 1733142000000,
      lastSyncedHash: bg3SyncedHash,
      createdAt: bg3CreatedIso,
      updatedAt: yesterdayIso,
    },
    ...createDemoAppsSeed(now),
  ];

  const profiles: SaveProfile[] = [
    {
      id: 'prof-ds3-coop',
      gameId: 'game-ds3',
      slug: 'co-op-z-druhom',
      name: 'Co-op з другом',
      updatedAt: ds3UpdatedIso,
      lastLaunchAt: nowIso,
      fileSizeBytes: 8_421_376,
      fileHash: ds3CoopHash,
      mtime: 1733314800000,
    },
    {
      id: 'prof-ds3-solo',
      gameId: 'game-ds3',
      slug: 'solo-prokhodzhennya',
      name: 'Соло проходження',
      updatedAt: yesterdayIso,
      lastLaunchAt: yesterdayIso,
      fileSizeBytes: 6_120_448,
      fileHash: ds3SoloHash,
      mtime: 1733228400000,
    },
    {
      id: 'prof-ds3-coop2',
      gameId: 'game-ds3',
      slug: 'co-op-2-novyy-bild',
      name: 'Co-op #2 (новий білд)',
      updatedAt: twoDaysAgoIso,
      lastLaunchAt: null,
      fileSizeBytes: 4_194_304,
      fileHash: ds3Coop2Hash,
      mtime: 1733142000000,
    },
    {
      id: 'prof-er-solo',
      gameId: 'game-elden-ring',
      slug: 'solo',
      name: 'Соло',
      updatedAt: nowIso,
      lastLaunchAt: yesterdayIso,
      fileSizeBytes: 28_311_552,
      fileHash: erSoloHash,
      mtime: 1733228400000,
    },
    {
      id: 'prof-bg3-solo',
      gameId: 'game-bg3',
      slug: 'solo',
      name: 'Соло',
      updatedAt: yesterdayIso,
      lastLaunchAt: yesterdayIso,
      fileSizeBytes: 15_728_640,
      fileHash: bg3SyncedHash,
      mtime: 1733142000000,
    },
  ];

  const gameFolderFiles: Record<string, VirtualSaveFile> = {
    'game-ds3': {
      fileName: 'DS30000.co2',
      mtime: 1733314800000,
      fileHash: ds3CoopHash,
      fileSizeBytes: 8_421_376,
      isExternalUnknown: false,
    },
    'game-elden-ring': {
      fileName: 'ER0000.sl2',
      mtime: 1733228400000,
      fileHash: erSoloHash,
      fileSizeBytes: 28_311_552,
      isExternalUnknown: false,
    },
    'game-bg3': {
      fileName: 'HonourMode.lsv',
      mtime: 1733229900000,
      fileHash: bg3ModifiedHash,
      fileSizeBytes: 15_990_784,
      isExternalUnknown: false,
    },
  };

  return { games, profiles, gameFolderFiles };
}
