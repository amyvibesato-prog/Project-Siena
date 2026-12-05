import React, { useState } from 'react';
import { AlertTriangle, AppWindow, Gamepad2 } from 'lucide-react';
import type {
  CategoryDisplayMode,
  GameProject,
  SaveProfile,
  VirtualSaveFile,
} from '../types/bridge';
import { analyzeGameFolderState } from '../utils/bridgeEngine';
import { generateFallbackCover } from '../utils/defaultCovers';
import { deriveGameSyncState } from '../utils/syncStatus';

interface GameCardProps {
  game: GameProject;
  profiles: SaveProfile[];
  gameFolderFile?: VirtualSaveFile | null;
  isSelected: boolean;
  variant?: CategoryDisplayMode;
  showLabel?: boolean;
  onSelect: (gameId: string) => void;
  onDoubleClick: (game: GameProject) => void;
}

export const GameCard: React.FC<GameCardProps> = ({
  game,
  profiles,
  gameFolderFile,
  isSelected,
  variant = 'cards',
  showLabel = true,
  onSelect,
  onDoubleClick,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const isApp = game.itemType === 'app';
  const isLauncherOnly = isApp || game.saveBridgeEnabled === false;
  const isMissing = game.isMissing === true;

  const activeProfile = isLauncherOnly
    ? null
    : profiles.find((p) => p.id === game.activeProfileId) ?? null;
  const syncState = isLauncherOnly
    ? 'no_profiles'
    : gameFolderFile !== undefined
      ? analyzeGameFolderState(game, profiles, gameFolderFile)
      : deriveGameSyncState(game, profiles);

  const dotClass = isMissing
    ? 'bg-red-500'
    : isLauncherOnly
      ? 'bg-slate-400'
      : syncState === 'synced'
        ? 'bg-[#34D399]'
        : syncState === 'no_profiles'
          ? 'bg-slate-500'
          : 'bg-[#F59E0B]';

  const badgeText = isMissing
    ? isApp
      ? 'Програма відсутня'
      : 'Гра відсутня'
    : isApp
      ? 'Програма'
      : isLauncherOnly
        ? 'Лаунчер'
        : activeProfile
          ? activeProfile.name
          : 'Без профілів';

  const hasCustomCover = Boolean(!imgFailed && game.coverDataUrl);
  const coverSrc = hasCustomCover
    ? (game.coverDataUrl as string)
    : generateFallbackCover(game.name, game.itemType);

  const posterBorderClass = isMissing
    ? isSelected
      ? 'border-2 border-red-500 shadow-[0_0_22px_rgba(239,68,68,0.34)]'
      : 'border-2 border-red-500/80 shadow-[0_0_16px_rgba(239,68,68,0.22)] group-hover:-translate-y-0.5'
    : isSelected
      ? 'border-2 border-[#E5A93C] shadow-[0_0_24px_rgba(229,169,60,0.22)]'
      : 'border border-white/[0.08] group-hover:border-white/25 group-hover:-translate-y-0.5 group-focus-visible:border-[#E5A93C]/70';

  if (variant === 'icons') {
    const FallbackIcon = isApp ? AppWindow : Gamepad2;
    return (
      <button
        type="button"
        onClick={() => onSelect(game.id)}
        onDoubleClick={() => onDoubleClick(game)}
        aria-pressed={isSelected}
        aria-label={game.name}
        title={game.name}
        data-testid={`game-card-${game.id}`}
        data-view-variant="icon"
        data-missing={isMissing ? 'true' : 'false'}
        className="group text-center flex flex-col items-center w-full focus-visible:outline-none"
      >
        <div
          className={`relative w-full aspect-square rounded-2xl overflow-hidden bg-[#131720] transition-all duration-150 ${posterBorderClass}`}
        >
          {hasCustomCover ? (
            <img
              src={coverSrc}
              alt={game.name}
              onError={() => setImgFailed(true)}
              draggable={false}
              className={`w-full h-full object-cover object-center transition-transform duration-200 ${
                isMissing
                  ? 'brightness-40 grayscale-[50%]'
                  : 'group-hover:scale-[1.04]'
              }`}
            />
          ) : (
            <div
              className={`w-full h-full flex items-center justify-center bg-[radial-gradient(circle_at_50%_35%,rgba(229,169,60,0.14),rgba(19,23,32,0.96)_72%,#0B0D12_100%)] transition-transform duration-200 ${
                isMissing
                  ? 'opacity-45 grayscale-[50%]'
                  : 'group-hover:scale-[1.04]'
              }`}
            >
              <FallbackIcon
                className="w-9 h-9 text-[#E5A93C]/85"
                aria-hidden="true"
              />
            </div>
          )}

          {isMissing && (
            <div
              data-testid={`game-missing-overlay-${game.id}`}
              className="pointer-events-none absolute inset-0 flex items-center justify-center bg-red-950/30"
            >
              <div className="w-8 h-8 rounded-full bg-[#140B0D]/90 border border-red-500/60 flex items-center justify-center shadow-lg">
                <AlertTriangle
                  className="w-4 h-4 text-red-400"
                  aria-hidden="true"
                />
              </div>
            </div>
          )}
        </div>

        {showLabel && (
          <span
            data-testid={`game-icon-label-${game.id}`}
            className="mt-2 px-0.5 text-[12.5px] font-medium leading-tight text-slate-200 group-hover:text-white truncate w-full block transition-colors"
          >
            {game.name}
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(game.id)}
      onDoubleClick={() => onDoubleClick(game)}
      aria-pressed={isSelected}
      aria-label={game.name}
      title={game.name}
      data-testid={`game-card-${game.id}`}
      data-view-variant="card"
      data-missing={isMissing ? 'true' : 'false'}
      className="group text-left flex flex-col w-full focus-visible:outline-none"
    >
      {/* 2:3 Poster Cover */}
      <div
        className={`relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-[#131720] transition-all duration-150 ${posterBorderClass}`}
      >
        <img
          src={coverSrc}
          alt={`Обкладинка ${game.name}`}
          onError={() => setImgFailed(true)}
          draggable={false}
          className={`w-full h-full object-cover transition-transform duration-200 ${
            isMissing
              ? 'brightness-40 grayscale-[50%]'
              : 'group-hover:scale-[1.02]'
          }`}
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent"
          aria-hidden="true"
        />

        {isMissing && (
          <div
            data-testid={`game-missing-overlay-${game.id}`}
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-3 bg-red-950/25"
          >
            <div className="px-3 py-1.5 rounded-lg bg-[#140B0D]/90 border border-red-500/55 shadow-[0_6px_18px_rgba(0,0,0,0.6)] inline-flex items-center gap-1.5 text-[12px] font-semibold text-red-200 tracking-wide">
              <AlertTriangle
                className="w-3.5 h-3.5 text-red-400 shrink-0"
                aria-hidden="true"
              />
              <span>{isApp ? 'Програма відсутня' : 'Гра відсутня'}</span>
            </div>
          </div>
        )}
      </div>

      {/* Minimal Metadata: Title + Active Profile / Launcher / Missing Pill */}
      {showLabel && (
        <div
          data-testid={`game-card-meta-${game.id}`}
          className="mt-2.5 px-0.5 flex flex-col gap-1.5 min-w-0 w-full"
        >
          <span
            data-testid={`game-card-label-${game.id}`}
            className="text-[14px] font-semibold leading-snug text-slate-100 truncate block"
          >
            {game.name}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 self-start max-w-full px-2.5 py-0.5 rounded-full border text-[11.5px] font-medium ${
              isMissing
                ? 'bg-red-500/[0.12] border-red-500/35 text-red-200'
                : 'bg-[#181D27] border-white/[0.07] text-[#C5CCD9]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
              aria-hidden="true"
            />
            <span className="truncate">{badgeText}</span>
          </span>
        </div>
      )}
    </button>
  );
};
