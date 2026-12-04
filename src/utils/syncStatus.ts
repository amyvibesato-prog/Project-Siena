import type { GameFormValues, GameProject, SaveProfile, SyncState } from '../types/bridge';

export interface SyncStatusMeta {
  state: SyncState;
  label: string;
  dotTone: 'emerald' | 'amber' | 'muted';
}

export function deriveGameSyncState(
  game: GameProject,
  profiles: SaveProfile[],
  selectedProfileId?: string | null
): SyncState {
  if (profiles.length === 0 || !game.activeProfileId) {
    return 'no_profiles';
  }

  const activeProfile = profiles.find((p) => p.id === game.activeProfileId);
  if (!activeProfile) {
    return 'unknown_conflict';
  }

  if (
    game.lastSyncedHash &&
    activeProfile.fileHash &&
    game.lastSyncedHash !== activeProfile.fileHash
  ) {
    return 'modified_by_game';
  }

  if (
    game.lastSyncedMtime !== null &&
    activeProfile.mtime !== null &&
    activeProfile.mtime > game.lastSyncedMtime
  ) {
    return 'modified_by_game';
  }

  if (selectedProfileId && selectedProfileId !== game.activeProfileId) {
    return 'needs_swap';
  }

  return 'synced';
}

export function getSyncStatusMeta(
  state: SyncState,
  lastUpdatedIso?: string | null
): SyncStatusMeta {
  switch (state) {
    case 'synced': {
      const timeHint = formatRelativeTimestamp(lastUpdatedIso);
      return {
        state,
        label: timeHint ? `Синхронізовано • ${timeHint}` : 'Синхронізовано',
        dotTone: 'emerald',
      };
    }
    case 'modified_by_game':
      return {
        state,
        label: 'Оновлено грою',
        dotTone: 'amber',
      };
    case 'needs_swap':
      return {
        state,
        label: 'Готово до підміни профілю',
        dotTone: 'amber',
      };
    case 'unknown_conflict':
      return {
        state,
        label: 'Виявлено чужий файл',
        dotTone: 'amber',
      };
    case 'no_profiles':
      return {
        state,
        label: 'Профілів ще немає',
        dotTone: 'muted',
      };
  }
}

export function formatRelativeTimestamp(isoString?: string | null): string {
  if (!isoString) {
    return 'щойно';
  }
  const timestamp = Date.parse(isoString);
  if (Number.isNaN(timestamp)) {
    return 'щойно';
  }

  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 2) {
    return 'щойно';
  }
  if (diffMin < 60) {
    return `${diffMin} хв тому`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return `${diffHours} год тому`;
  }
  return 'вчора';
}

export function formatProfileSubtitle(
  profile: SaveProfile,
  isActive: boolean
): string {
  if (isActive) {
    const d = new Date(profile.updatedAt);
    if (!Number.isNaN(d.getTime())) {
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `Оновлено: ${hh}:${mm}`;
    }
    return 'Оновлено: щойно';
  }

  if (profile.lastLaunchAt) {
    const rel = formatRelativeTimestamp(profile.lastLaunchAt);
    return `Останній запуск: ${rel}`;
  }

  return 'Неактивний';
}

export type GameFormErrors = Partial<Record<keyof GameFormValues, string>>;

export function validateGameForm(values: GameFormValues): GameFormErrors {
  const errors: GameFormErrors = {};
  const isApp = values.itemType === 'app';

  if (!values.name.trim()) {
    errors.name = isApp ? 'Вкажіть назву програми' : 'Вкажіть назву гри';
  } else if (values.name.trim().length > 80) {
    errors.name = isApp
      ? 'Назва програми не повинна перевищувати 80 символів'
      : 'Назва гри не повинна перевищувати 80 символів';
  }

  if (!isApp && values.saveBridgeEnabled !== false) {
    if (!values.gameSaveDir.trim()) {
      errors.gameSaveDir = 'Вкажіть папку збережень гри';
    }

    if (values.saveMode !== 'folder') {
      const cleanFileName = values.saveFileName.trim();
      if (!cleanFileName) {
        errors.saveFileName = 'Вкажіть назву файлу сейву';
      } else if (/[\\/]/.test(cleanFileName)) {
        errors.saveFileName =
          'Вкажіть лише ім’я файлу без шляху (напр. DS30000.co2)';
      }
    }

    if (!values.storageRootDir.trim()) {
      errors.storageRootDir = 'Вкажіть базову папку-сховище';
    }
  }

  if (!values.launchTarget.trim()) {
    errors.launchTarget = isApp
      ? 'Вкажіть шлях до файлу або ярлика програми'
      : 'Вкажіть файл запуску або steam:// посилання';
  }

  return errors;
}
