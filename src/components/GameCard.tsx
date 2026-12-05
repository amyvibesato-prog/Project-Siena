import React, { useState } from 'react';
import { AlertTriangle, AppWindow, Gamepad2 } from 'lucide-react';
import type {
  CategoryDisplayMode,
  GameProject,
  IconFrameMode,
  SaveProfile,
  VirtualSaveFile,
} from '../types/bridge';
import {
  getAppIconFramePresentation,
  isWrappedIconPoster,
} from '../utils/appIcons';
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
  iconFrameMode?: IconFrameMode;
  onSelect: (
    gameId: string,
    modifiers?: { ctrlKey: boolean; shiftKey: boolean }
  ) => void;
  onDoubleClick: (game: GameProject) => void;
  onEdit?: (game: GameProject) => void;
}

export const GameCard: React.FC<GameCardProps> = ({
  game,
  profiles,
  gameFolderFile,
  isSelected,
  variant = 'cards',
  showLabel = true,
  iconFrameMode = 'ambient_poster',
  onSelect,
  onDoubleClick,
  onEdit,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [isWrapped400x600, setIsWrapped400x600] = useState(false);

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
      ? 'border-2 border-[var(--siena-accent)] shadow-[0_0_24px_rgba(var(--siena-accent-rgb),0.22)]'
      : 'border border-[var(--siena-border)] group-hover:border-[var(--siena-border-hover)] group-hover:-translate-y-0.5 group-focus-visible:border-[rgba(var(--siena-accent-rgb),0.7)]';

  if (variant === 'icons') {
    const FallbackIcon = isApp ? AppWindow : Gamepad2;
    const dedicatedIcon =
      typeof game.iconDataUrl === 'string' && game.iconDataUrl.trim()
        ? game.iconDataUrl.trim()
        : null;
    const iconSrc = dedicatedIcon ?? coverSrc;
    const hasIconImage = Boolean(dedicatedIcon || hasCustomCover);
    const iconFrame = getAppIconFramePresentation(
      {
        itemType: game.itemType,
        coverDataUrl: hasIconImage ? iconSrc : null,
      },
      iconFrameMode
    );
    const shouldZoomInnerPoster = isWrapped400x600 && (iconFrame.isBorderless || iconFrame.isObsidianBadge);
    const shouldRenderDynamicAmbient =
      iconFrameMode === 'ambient_poster' && !isWrapped400x600;
    const shouldRenderObsidianInset =
      iconFrame.isObsidianBadge && !isWrapped400x600;
    const iconBoxBorderClass = iconFrame.isBorderless
      ? isMissing
        ? isSelected
          ? 'ring-2 ring-red-500 shadow-[0_10px_26px_rgba(0,0,0,0.45)]'
          : 'ring-2 ring-red-500/80 shadow-[0_10px_26px_rgba(0,0,0,0.45)] group-hover:-translate-y-0.5'
        : isSelected
          ? 'ring-2 ring-[var(--siena-accent)] shadow-[0_10px_26px_rgba(0,0,0,0.45)]'
          : 'shadow-[0_10px_26px_rgba(0,0,0,0.45)] group-hover:-translate-y-0.5'
      : iconFrame.isObsidianBadge
        ? isMissing
          ? isSelected
            ? 'ring-2 ring-red-500 shadow-[0_0_22px_rgba(239,68,68,0.34)]'
            : 'ring-2 ring-red-500/80 shadow-[0_0_16px_rgba(239,68,68,0.22)] group-hover:-translate-y-0.5'
          : isSelected
            ? 'ring-2 ring-[var(--siena-accent)] shadow-[0_0_24px_rgba(var(--siena-accent-rgb),0.22)]'
            : 'ring-1 ring-[var(--siena-border-strong)] group-hover:ring-[rgba(var(--siena-accent-rgb),0.8)] group-hover:-translate-y-0.5 group-focus-visible:ring-2 group-focus-visible:ring-[var(--siena-accent)]'
        : posterBorderClass;

    return (
      <button
        type="button"
        onClick={(e) =>
          onSelect(game.id, {
            ctrlKey: e.ctrlKey || e.metaKey,
            shiftKey: e.shiftKey,
          })
        }
        onDoubleClick={() => onDoubleClick(game)}
        onContextMenu={(e) => {
          if (onEdit) {
            e.preventDefault();
            onEdit(game);
          }
        }}
        aria-pressed={isSelected}
        aria-label={game.name}
        title={game.name}
        data-testid={`game-card-${game.id}`}
        data-game-card-id={game.id}
        data-view-variant="icon"
        data-missing={isMissing ? 'true' : 'false'}
        className="group text-center flex flex-col items-center w-full focus-visible:outline-none"
      >
        <div
          data-icon-frame={
            iconFrame.isBorderless
              ? 'borderless'
              : iconFrame.useZoomCrop
                ? 'obsidian_badge'
                : 'ambient_poster'
          }
          className={`relative w-full aspect-square ${
            iconFrame.isBorderless
              ? 'rounded-2xl bg-transparent'
              : iconFrame.isObsidianBadge
                ? 'rounded-[21.5%] bg-[#121723]'
                : 'rounded-2xl bg-[var(--siena-surface)]'
          } overflow-hidden transition-all duration-150 ${iconBoxBorderClass}`}
        >
          {hasIconImage ? (
            shouldRenderDynamicAmbient ? (
              <div className="relative w-full h-full flex items-center justify-center bg-[#0D1017]">
                <img
                  src={iconSrc}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-125 blur-xl opacity-55"
                />
                <div className="relative z-10 w-[64%] h-[64%] rounded-[22%] bg-[#121723]/90 ring-1 ring-white/[0.14] shadow-[0_8px_20px_rgba(0,0,0,0.55)] p-[10%] flex items-center justify-center overflow-hidden">
                  <img
                    src={iconSrc}
                    alt={game.name}
                    onLoad={(e) => {
                      setIsWrapped400x600(
                        isWrappedIconPoster(e.currentTarget, iconSrc)
                      );
                    }}
                    onError={() => setImgFailed(true)}
                    draggable={false}
                    className={`w-full h-full object-cover rounded-[18%] transition-transform duration-200 ${
                      isMissing
                        ? 'brightness-40 grayscale-[50%]'
                        : 'group-hover:scale-[1.04]'
                    }`}
                  />
                </div>
              </div>
            ) : shouldRenderObsidianInset ? (
              <div className="w-full h-full p-[16%] flex items-center justify-center bg-[#121723]">
                <img
                  src={iconSrc}
                  alt={game.name}
                  onLoad={(e) => {
                    setIsWrapped400x600(
                      isWrappedIconPoster(e.currentTarget, iconSrc)
                    );
                  }}
                  onError={() => setImgFailed(true)}
                  draggable={false}
                  className={`w-full h-full object-cover rounded-[18%] transition-transform duration-200 ${
                    isMissing
                      ? 'brightness-40 grayscale-[50%]'
                      : 'group-hover:scale-[1.04]'
                  }`}
                />
              </div>
            ) : (
              <img
                src={iconSrc}
                alt={game.name}
                onLoad={(e) => {
                  setIsWrapped400x600(
                    isWrappedIconPoster(e.currentTarget, iconSrc)
                  );
                }}
                onError={() => setImgFailed(true)}
                draggable={false}
                className={`w-full h-full object-cover object-center transition-transform duration-200 ${
                  shouldZoomInnerPoster
                    ? isMissing
                      ? 'scale-[1.84] origin-center brightness-40 grayscale-[50%]'
                      : 'scale-[1.84] origin-center group-hover:scale-[1.91]'
                    : isMissing
                      ? 'brightness-40 grayscale-[50%]'
                      : 'group-hover:scale-[1.04]'
                }`}
              />
            )
          ) : (
            <div
              className={`w-full h-full flex items-center justify-center transition-transform duration-200 ${
                iconFrame.isBorderless
                  ? 'bg-transparent'
                  : iconFrame.isObsidianBadge
                    ? 'bg-[#121723]'
                    : 'bg-[radial-gradient(circle_at_50%_35%,rgba(var(--siena-accent-rgb),0.14),rgba(19,23,32,0.96)_72%,#0B0D12_100%)] light:bg-[radial-gradient(circle_at_50%_35%,rgba(var(--siena-accent-rgb),0.16),rgba(234,238,245,0.98)_72%,#E2E8F0_100%)]'
              } ${
                isMissing
                  ? 'opacity-45 grayscale-[50%]'
                  : 'group-hover:scale-[1.04]'
              }`}
            >
              <FallbackIcon
                className={`${
                  iconFrame.isObsidianBadge ? 'w-[44%] h-[44%]' : 'w-[36%] h-[36%]'
                } text-[rgba(var(--siena-accent-rgb),0.85)]`}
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
            className="mt-2 px-0.5 text-[12.5px] font-medium leading-tight text-[var(--siena-text-secondary)] group-hover:text-[var(--siena-text)] truncate w-full block transition-colors"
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
      onClick={(e) =>
        onSelect(game.id, {
          ctrlKey: e.ctrlKey || e.metaKey,
          shiftKey: e.shiftKey,
        })
      }
      onDoubleClick={() => onDoubleClick(game)}
      onContextMenu={(e) => {
        if (onEdit) {
          e.preventDefault();
          onEdit(game);
        }
      }}
      aria-pressed={isSelected}
      aria-label={game.name}
      data-game-card-id={game.id}
      title={game.name}
      data-testid={`game-card-${game.id}`}
      data-view-variant="card"
      data-missing={isMissing ? 'true' : 'false'}
      className="group text-left flex flex-col w-full focus-visible:outline-none"
    >
      {/* 2:3 Poster Cover */}
      <div
        className={`relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-[var(--siena-surface)] transition-all duration-150 ${posterBorderClass}`}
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
            className="text-[14px] font-semibold leading-snug text-[var(--siena-text)] truncate block"
          >
            {game.name}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 self-start max-w-full px-2.5 py-0.5 rounded-full border text-[11.5px] font-medium ${
              isMissing
                ? 'bg-red-500/[0.12] border-red-500/35 text-red-200 light:text-red-800'
                : 'bg-[var(--siena-surface-2)] border-[var(--siena-border-subtle)] text-[var(--siena-text-secondary)]'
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
