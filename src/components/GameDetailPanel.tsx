import React, { useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  FolderOpen,
  FolderSearch,
  HardDriveDownload,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Settings,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type {
  GameProject,
  LibraryItemType,
  SaveProfile,
  VirtualSaveFile,
} from '../types/bridge';
import {
  analyzeGameFolderState,
  formatBytes,
  formatDateTime,
  formatFileCount,
  shortHash,
} from '../utils/bridgeEngine';
import { generateFallbackCover } from '../utils/defaultCovers';
import {
  formatProfileSubtitle,
  formatRelativeTimestamp,
  getSyncStatusMeta,
} from '../utils/syncStatus';

interface GameDetailPanelProps {
  itemType?: LibraryItemType;
  game: GameProject | null;
  profiles: SaveProfile[];
  gameFolderFile: VirtualSaveFile | null;
  selectedProfileId: string | null;
  isNative: boolean;
  devModeEnabled?: boolean;
  isSyncing: boolean;
  isLaunching: boolean;
  isCheckingAvailability: boolean;
  onSelectProfile: (profileId: string) => void;
  onNewSaveClick: () => void;
  onRenameProfile: (profile: SaveProfile) => void;
  onDeleteProfile: (profile: SaveProfile) => void;
  onSyncNow: () => void;
  onOpenSaveFolder: (game: GameProject) => void;
  onOpenSettings: () => void;
  onRecheckAvailability: (game: GameProject) => void;
  onRequestDeleteGame: (game: GameProject) => void;
  onLaunchClick: (willSwap: boolean, targetProfile: SaveProfile | null) => void;
  onSimulateGameSave: () => void;
  onSimulateExternalUnknown: () => void;
  onToggleSimulatedMissing: (game: GameProject) => void;
}

export const GameDetailPanel: React.FC<GameDetailPanelProps> = ({
  itemType = 'game',
  game,
  profiles,
  gameFolderFile,
  selectedProfileId,
  isNative,
  devModeEnabled = false,
  isSyncing,
  isLaunching,
  isCheckingAvailability,
  onSelectProfile,
  onNewSaveClick,
  onRenameProfile,
  onDeleteProfile,
  onSyncNow,
  onOpenSaveFolder,
  onOpenSettings,
  onRecheckAvailability,
  onRequestDeleteGame,
  onLaunchClick,
  onSimulateGameSave,
  onSimulateExternalUnknown,
  onToggleSimulatedMissing,
}) => {
  const [coverErrorGameId, setCoverErrorGameId] = useState<string | null>(null);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [expandedNotesByProfileId, setExpandedNotesByProfileId] = useState<
    Record<string, boolean>
  >({});

  const toggleProfileNote = (profileId: string) => {
    setExpandedNotesByProfileId((prev) => ({
      ...prev,
      [profileId]: !prev[profileId],
    }));
  };

  if (!game) {
    const emptyIsApp = itemType === 'app';
    return (
      <aside
        aria-label={emptyIsApp ? 'Деталі програми' : 'Деталі гри'}
        className="w-[340px] xl:w-[372px] shrink-0 border-l border-[var(--siena-border)] bg-[var(--siena-surface)] flex flex-col items-center justify-center p-6 text-center transition-colors duration-200"
      >
        <div className="w-12 h-12 rounded-2xl bg-[var(--siena-surface-2)] border border-[var(--siena-border)] flex items-center justify-center mb-3">
          <FolderOpen className="w-5 h-5 text-[var(--siena-text-muted)]" aria-hidden="true" />
        </div>
        <p className="text-[14px] font-medium text-[var(--siena-text-secondary)]">
          {emptyIsApp ? 'Програму не вибрано' : 'Гру не вибрано'}
        </p>
        <p className="mt-1 text-[12.5px] text-[var(--siena-text-muted)] max-w-[240px]">
          {emptyIsApp
            ? 'Оберіть програму у бібліотеці або додайте нову для швидкого запуску.'
            : 'Оберіть гру у бібліотеці або додайте нову, щоб керувати профілями збережень.'}
        </p>
      </aside>
    );
  }

  const isApp = game.itemType === 'app';
  const isLauncherOnly = isApp || game.saveBridgeEnabled === false;
  const isFolderMode = !isLauncherOnly && game.saveMode === 'folder';
  const isMissing = game.isMissing === true;

  const effectiveSelectedId = isLauncherOnly
    ? null
    : selectedProfileId && profiles.some((p) => p.id === selectedProfileId)
      ? selectedProfileId
      : game.activeProfileId ?? profiles[0]?.id ?? null;

  const targetProfile = isLauncherOnly
    ? null
    : profiles.find((p) => p.id === effectiveSelectedId) ?? null;

  const willSwap = Boolean(
    !isLauncherOnly && targetProfile && targetProfile.id !== game.activeProfileId
  );

  const folderState = isLauncherOnly
    ? 'no_profiles'
    : analyzeGameFolderState(game, profiles, gameFolderFile);
  const displaySyncState =
    folderState === 'synced' && willSwap ? 'needs_swap' : folderState;
  const statusMeta = getSyncStatusMeta(displaySyncState, game.updatedAt);

  const statusDotClass =
    statusMeta.dotTone === 'emerald'
      ? 'bg-[#34D399]'
      : statusMeta.dotTone === 'amber'
        ? 'bg-[#F59E0B]'
        : 'bg-slate-500';

  const headerCoverSrc =
    coverErrorGameId !== game.id && game.coverDataUrl
      ? game.coverDataUrl
      : generateFallbackCover(game.name, game.itemType);

  return (
    <aside
      aria-label={
        isApp ? `Деталі програми ${game.name}` : `Деталі гри ${game.name}`
      }
      className="w-[340px] xl:w-[372px] shrink-0 border-l border-[var(--siena-border)] bg-[var(--siena-surface)] flex flex-col overflow-hidden transition-colors duration-200"
    >
      {/* Atmospheric Cover Header */}
      <div className="relative h-[156px] shrink-0 overflow-hidden flex flex-col justify-end px-5 pb-4">
        <img
          src={headerCoverSrc}
          alt=""
          aria-hidden="true"
          onError={() => setCoverErrorGameId(game.id)}
          className={`absolute inset-0 w-full h-full object-cover blur-md scale-110 ${
            isMissing ? 'opacity-30 grayscale' : 'opacity-55 light:opacity-35'
          }`}
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-[var(--siena-surface)]/30 via-[var(--siena-surface)]/75 to-[var(--siena-surface)]"
          aria-hidden="true"
        />

        <div className="relative z-10 min-w-0">
          <h1
            title={game.name}
            className="text-[22px] font-bold tracking-tight text-[var(--siena-text)] leading-tight truncate"
          >
            {game.name}
          </h1>

          {isMissing ? (
            <div className="mt-2">
              <div
                data-testid="detail-missing-badge"
                className="inline-flex items-center gap-2 max-w-full px-2.5 py-1 rounded-full bg-red-500/[0.14] border border-red-500/40 text-[12px] font-medium text-red-200 light:text-red-800 backdrop-blur-sm"
              >
                <span
                  className="w-2 h-2 rounded-full bg-red-500 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {isApp ? 'Програма відсутня на диску' : 'Гра відсутня на диску'}
                </span>
              </div>
            </div>
          ) : (
            !isLauncherOnly && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <div
                  data-testid="detail-sync-badge"
                  className="inline-flex items-center gap-2 max-w-full px-2.5 py-1 rounded-full bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border)] text-[12px] text-[var(--siena-text-secondary)] backdrop-blur-sm"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{statusMeta.label}</span>
                </div>

                {isFolderMode && (
                  <div
                    data-testid="detail-folder-mode-badge"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[rgba(var(--siena-accent-rgb),0.12)] border border-[rgba(var(--siena-accent-rgb),0.3)] text-[11.5px] font-medium text-[var(--siena-accent-text)] backdrop-blur-sm whitespace-nowrap"
                  >
                    <FolderOpen
                      className="w-3 h-3 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Режим папки</span>
                  </div>
                )}

                {folderState === 'modified_by_game' && (
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={onSyncNow}
                    className="px-2.5 py-1 rounded-full bg-[rgba(var(--siena-accent-rgb),0.18)] hover:bg-[rgba(var(--siena-accent-rgb),0.28)] border border-[rgba(var(--siena-accent-rgb),0.45)] text-[11.5px] font-medium text-[var(--siena-accent-text)] inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Синхронізувати зараз</span>
                  </button>
                )}
              </div>
            )
          )}
        </div>
      </div>

      {/* Scrollable Middle: Launcher Info Block OR Save Profiles */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-3 pb-4">
        {isLauncherOnly ? (
          <div
            data-testid="launcher-only-panel"
            className="flex flex-col gap-3.5"
          >
            <div className="rounded-xl bg-[var(--siena-surface-2)] border border-[var(--siena-border-subtle)] p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--siena-surface-inset)] border border-[var(--siena-border)] flex items-center justify-center shrink-0">
                  {isApp ? (
                    <AppWindow
                      className="w-4 h-4 text-[var(--siena-accent)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Rocket
                      className="w-4 h-4 text-[var(--siena-accent)]"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-[13.5px] font-semibold text-[var(--siena-text)] leading-tight">
                    {isApp ? 'Десктопна програма' : 'Режим лаунчера'}
                  </h2>
                  <p className="text-[11.5px] text-[var(--siena-text-muted)]">
                    {isApp
                      ? 'Швидкий запуск програми без підміни сейвів'
                      : 'Прямий запуск без підміни сейвів та бекапів'}
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-[var(--siena-surface-inset-soft)] border border-[var(--siena-border-subtle)] px-3 py-2.5 flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--siena-text-muted)]">
                  Ціль запуску
                </span>
                <code className="text-[12px] font-mono text-[var(--siena-text-secondary)] break-all leading-relaxed">
                  {game.launchTarget}
                </code>
              </div>

              {game.lastLaunchAt && (
                <div className="text-[12px] text-[var(--siena-text-muted)] tabular-nums">
                  Останній запуск: {formatRelativeTimestamp(game.lastLaunchAt)}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[13px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
            >
              <Settings className="w-4 h-4 text-[var(--siena-text-muted)]" aria-hidden="true" />
              <span>
                {isApp ? 'Налаштування програми' : 'Налаштування гри'}
              </span>
            </button>
          </div>
        ) : (
          <>
            <h2 className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[var(--siena-text-muted)] mb-3">
              ПРОФІЛІ ЗБЕРЕЖЕНЬ
            </h2>

            {profiles.length === 0 ? (
              <div className="rounded-xl bg-[var(--siena-surface-2)] border border-[var(--siena-border-subtle)] p-4 text-[13px] text-[var(--siena-text-muted)] leading-relaxed">
                Профілів збережень ще немає. Натисніть «+ Новий сейв», щоб створити перший профіль.
              </div>
            ) : (
              <div
                className="space-y-2.5"
                role="listbox"
                aria-label="Профілі збережень"
              >
                {profiles.map((profile) => {
                  const isActive = profile.id === game.activeProfileId;
                  const isSelected = profile.id === effectiveSelectedId;
                  const subtitle = formatProfileSubtitle(profile, isActive);
                  const trimmedNote = profile.note?.trim() ?? '';
                  const hasNote = trimmedNote.length > 0;
                  const isNoteExpanded = Boolean(
                    expandedNotesByProfileId[profile.id]
                  );

                  return (
                    <div
                      key={profile.id}
                      role="option"
                      aria-selected={isSelected}
                      className={`group relative rounded-xl border transition-all duration-150 flex flex-col ${
                        isSelected
                          ? 'bg-[rgba(var(--siena-accent-rgb),0.09)] border-[var(--siena-accent)] shadow-[0_0_16px_rgba(var(--siena-accent-rgb),0.12)]'
                          : 'bg-[var(--siena-surface-2)] border-[var(--siena-border-subtle)] hover:border-[var(--siena-border-hover)] hover:bg-[var(--siena-surface-2-hover)]'
                      }`}
                    >
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() => onSelectProfile(profile.id)}
                          className="flex-1 min-w-0 text-left px-4 py-3 flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                        >
                          {isActive ? (
                            <span
                              className="w-2.5 h-2.5 rounded-full bg-[var(--siena-accent)] shadow-[0_0_8px_rgba(var(--siena-accent-rgb),0.85)] shrink-0"
                              title="Активний профіль у папці гри"
                              aria-hidden="true"
                            />
                          ) : isSelected ? (
                            <span
                              className="w-2.5 h-2.5 rounded-full border-2 border-[var(--siena-accent)] shrink-0"
                              aria-hidden="true"
                            />
                          ) : null}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[14px] font-semibold text-[var(--siena-text)] truncate">
                                {profile.name}
                              </span>
                              {isActive && !isSelected && (
                                <span className="text-[10.5px] font-medium text-[var(--siena-accent-text)] shrink-0">
                                  Активний
                                </span>
                              )}
                            </div>
                            <span className="mt-0.5 block text-[12px] text-[var(--siena-text-muted)] tabular-nums truncate">
                              {subtitle}
                            </span>
                            {isFolderMode && (
                              <span
                                data-testid={`profile-folder-meta-${profile.id}`}
                                className="mt-1 block text-[11px] font-mono text-[var(--siena-text-muted)] tabular-nums truncate"
                              >
                                {formatFileCount(
                                  profile.fileCount ?? (profile.fileHash ? 1 : 0)
                                )}
                                {' • '}
                                {formatBytes(profile.fileSizeBytes)}
                                {profile.fileHash
                                  ? ` • ${shortHash(profile.fileHash)}`
                                  : ''}
                              </span>
                            )}
                          </div>
                        </button>

                        {/* Note toggle + Rename / Delete icon buttons */}
                        <div className="pr-2.5 flex items-center gap-0.5 shrink-0">
                          {hasNote && (
                            <button
                              type="button"
                              aria-expanded={isNoteExpanded}
                              aria-label={`Нотатка профілю ${profile.name}`}
                              title={
                                isNoteExpanded
                                  ? 'Згорнути нотатку'
                                  : 'Показати нотатку'
                              }
                              data-testid={`profile-note-toggle-${profile.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleProfileNote(profile.id);
                              }}
                              className={`h-7 px-1.5 rounded-lg inline-flex items-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)] ${
                                isNoteExpanded
                                  ? 'bg-[rgba(var(--siena-accent-rgb),0.18)] text-[var(--siena-accent-text)]'
                                  : 'text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay-2)]'
                              }`}
                            >
                              <StickyNote
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              {isNoteExpanded ? (
                                <ChevronUp
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ChevronDown
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          )}

                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRenameProfile(profile);
                              }}
                              aria-label={`Редагувати профіль ${profile.name}`}
                              title="Редагувати"
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay-2)] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteProfile(profile);
                              }}
                              aria-label={`Видалити профіль ${profile.name}`}
                              title="Видалити"
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--siena-text-muted)] hover:text-rose-300 light:hover:text-rose-700 hover:bg-rose-500/15 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Collapsible Per-Profile Note (collapsed by default) */}
                      {hasNote && isNoteExpanded && (
                        <div
                          data-testid={`profile-note-content-${profile.id}`}
                          className="mx-3.5 mb-2.5 pt-2 border-t border-[var(--siena-border-subtle)] text-[12px] text-[var(--siena-text-subtle)] leading-snug line-clamp-2 break-words"
                        >
                          {trimmedNote}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Secondary Action Row */}
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={onNewSaveClick}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[13px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
              >
                <Plus className="w-4 h-4 text-[var(--siena-text-muted)]" aria-hidden="true" />
                <span>Новий сейв</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenSaveFolder(game)}
                aria-label="Відкрити папку сейвів"
                title="Відкрити папку сейвів"
                data-testid="open-save-folder-btn"
                className="w-10 h-10 rounded-xl bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[var(--siena-text-muted)] hover:text-[var(--siena-accent-text)] flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
              >
                <FolderOpen className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Налаштування гри"
                title="Налаштування гри"
                className="w-10 h-10 rounded-xl bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--siena-accent)]"
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Collapsible Web-Sandbox Simulator (Web only + Testing Mode enabled) */}
      {!isNative && devModeEnabled && (
        <div
          data-testid="web-simulator-section"
          className="px-5 pt-2.5 pb-1 border-t border-[var(--siena-border-subtle)] bg-[var(--siena-surface-footer)] shrink-0"
        >
          <button
            type="button"
            aria-expanded={simulatorOpen}
            onClick={() => setSimulatorOpen((prev) => !prev)}
            className="w-full py-1.5 flex items-center justify-between text-[11.5px] font-medium text-[var(--siena-text-muted)] hover:text-[var(--siena-text-secondary)] transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <FlaskConical
                className="w-3.5 h-3.5 text-[var(--siena-accent-text)]"
                aria-hidden="true"
              />
              <span>
                {isApp
                  ? 'Симуляція стану програми (Web)'
                  : isLauncherOnly
                    ? 'Симуляція стану гри (Web)'
                    : 'Симуляція папки гри (Web)'}
              </span>
            </span>
            {simulatorOpen ? (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          {simulatorOpen && (
            <div className="mt-2 mb-2.5 p-3 rounded-xl bg-[var(--siena-surface-inset)] border border-[var(--siena-border-subtle)] flex flex-col gap-2.5">
              {!isLauncherOnly && (
                <div className="text-[11px] font-mono text-[var(--siena-text-muted)] flex items-center justify-between gap-2">
                  {gameFolderFile ? (
                    <>
                      <span className="truncate">
                        {isFolderMode && (
                          <>
                            <span className="text-[var(--siena-text-secondary)]">
                              {formatFileCount(gameFolderFile.fileCount ?? 1)}
                            </span>
                            {' • '}
                          </>
                        )}
                        SHA:{' '}
                        <span className="text-[var(--siena-accent-text)]">
                          {shortHash(gameFolderFile.fileHash)}
                        </span>{' '}
                        • {formatBytes(gameFolderFile.fileSizeBytes)}
                      </span>
                      <span className="tabular-nums shrink-0">
                        {formatDateTime(gameFolderFile.mtime)}
                      </span>
                    </>
                  ) : (
                    <span>
                      {isFolderMode
                        ? 'Папка сейвів порожня (0 файлів)'
                        : 'Папка гри порожня (немає файлу)'}
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-1.5">
                {!isLauncherOnly && (
                  <>
                    <button
                      type="button"
                      onClick={onSimulateGameSave}
                      className="w-full px-3 py-1.5 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[12px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <RefreshCw
                        className="w-3.5 h-3.5 text-[#34D399] light:text-emerald-600"
                        aria-hidden="true"
                      />
                      <span>Зімітувати гру (оновити сейв)</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSimulateExternalUnknown}
                      className="w-full px-3 py-1.5 rounded-lg bg-amber-500/[0.09] hover:bg-amber-500/[0.16] border border-amber-500/25 text-[12px] font-medium text-amber-200 light:text-amber-800 inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <AlertTriangle
                        className="w-3.5 h-3.5 text-amber-400 light:text-amber-600"
                        aria-hidden="true"
                      />
                      <span>
                        {isFolderMode
                          ? 'Підкласти чужі файли'
                          : 'Підкласти чужий файл'}
                      </span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  data-testid="simulate-missing-toggle-btn"
                  onClick={() => onToggleSimulatedMissing(game)}
                  className={`w-full px-3 py-1.5 rounded-lg border text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                    isMissing
                      ? 'bg-emerald-500/[0.1] hover:bg-emerald-500/[0.18] border-emerald-500/30 text-emerald-200 light:text-emerald-800'
                      : 'bg-red-500/[0.09] hover:bg-red-500/[0.16] border-red-500/25 text-red-200 light:text-red-800'
                  }`}
                >
                  <HardDriveDownload
                    className={`w-3.5 h-3.5 ${
                      isMissing
                        ? 'text-emerald-400 light:text-emerald-600'
                        : 'text-red-400 light:text-red-600'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {isApp
                      ? isMissing
                        ? 'Повернути програму на диск'
                        : 'Зімітувати відсутність програми'
                      : isMissing
                        ? 'Повернути гру на диск'
                        : 'Зімітувати відсутність гри'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pinned Bottom Area: Missing Item Recovery Block OR Launch CTA */}
      <div className="px-5 py-4 border-t border-[var(--siena-border-subtle)] bg-[var(--siena-surface)] shrink-0">
        {isMissing ? (
          <div
            data-testid="missing-game-recovery"
            className="rounded-xl bg-red-500/[0.08] border border-red-500/30 p-3.5 flex flex-col gap-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                className="w-4 h-4 text-red-400 light:text-red-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="text-[12.5px] text-red-100 light:text-red-900 leading-snug">
                {isApp
                  ? 'Файл або ярлик програми не знайдено за вказаним шляхом'
                  : 'Файл або ярлик гри не знайдено за вказаним шляхом'}
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full py-2 px-3 rounded-lg bg-gradient-to-b from-[var(--siena-accent)] to-[var(--siena-accent-dark)] hover:from-[var(--siena-accent-light)] hover:to-[var(--siena-accent)] text-[var(--siena-accent-contrast)] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all"
            >
              <FolderSearch className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Вказати новий шлях</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isCheckingAvailability}
                onClick={() => onRecheckAvailability(game)}
                className="py-2 px-2 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[11.5px] font-medium text-[var(--siena-text-secondary)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[var(--siena-text-muted)] shrink-0 ${
                    isCheckingAvailability ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>Перевірити знову</span>
              </button>

              <button
                type="button"
                onClick={() => onRequestDeleteGame(game)}
                className="py-2 px-2 rounded-lg bg-rose-500/[0.12] hover:bg-rose-500/[0.2] border border-rose-500/30 text-[11.5px] font-medium text-rose-200 light:text-rose-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isApp ? 'Видалити програму' : 'Видалити проєкт'}</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={isLaunching}
            onClick={() => onLaunchClick(willSwap, targetProfile)}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-b from-[var(--siena-accent)] to-[var(--siena-accent-dark)] hover:from-[var(--siena-accent-light)] hover:to-[var(--siena-accent)] active:scale-[0.99] disabled:opacity-60 text-[var(--siena-accent-contrast)] font-semibold text-[14px] flex items-center justify-center gap-2.5 shadow-[0_6px_20px_rgba(var(--siena-accent-rgb),0.22)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--siena-accent-light)]"
          >
            <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
            <span>
              {isLaunching
                ? 'Виконання...'
                : isApp
                  ? 'Запустити програму'
                  : willSwap
                    ? 'Підмінити та запустити'
                    : 'Запустити гру'}
            </span>
          </button>
        )}
      </div>
    </aside>
  );
};
