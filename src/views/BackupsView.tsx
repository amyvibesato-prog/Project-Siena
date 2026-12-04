import React, { useMemo, useState } from 'react';
import { Archive, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import type { BackupReason, GameProject, SaveBackup } from '../types/bridge';
import {
  formatBytes,
  formatDateTime,
  formatFileCount,
  shortHash,
} from '../utils/bridgeEngine';

interface BackupsViewProps {
  backups: SaveBackup[];
  games: GameProject[];
  maxBackupsPerGame: number;
  isRestoring?: boolean;
  onRequestRestoreBackup: (backup: SaveBackup) => void;
  onRequestDeleteBackup: (backup: SaveBackup) => void;
}

const BACKUP_REASON_META: Record<
  BackupReason,
  { label: string; className: string }
> = {
  pre_swap: {
    label: 'Перед підміною',
    className: 'bg-violet-500/15 text-violet-300 border border-violet-500/30',
  },
  conflict_override: {
    label: 'Конфлікт',
    className: 'bg-amber-500/15 text-amber-300 border border-amber-500/35',
  },
  pre_restore: {
    label: 'Перед відновленням',
    className: 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30',
  },
};

export const BackupsView: React.FC<BackupsViewProps> = ({
  backups,
  games,
  maxBackupsPerGame,
  isRestoring = false,
  onRequestRestoreBackup,
  onRequestDeleteBackup,
}) => {
  const [selectedGameId, setSelectedGameId] = useState<string>('all');

  const gamesOnly = useMemo(
    () => games.filter((game) => game.itemType !== 'app'),
    [games]
  );

  const filterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const game of gamesOnly) {
      map.set(game.id, game.name);
    }
    for (const bak of backups) {
      if (!map.has(bak.gameId)) {
        map.set(bak.gameId, bak.gameName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [gamesOnly, backups]);

  const filteredBackups = useMemo(() => {
    if (selectedGameId === 'all') {
      return backups;
    }
    return backups.filter((b) => b.gameId === selectedGameId);
  }, [backups, selectedGameId]);

  const existingGameIds = useMemo(
    () => new Set(gamesOnly.map((g) => g.id)),
    [gamesOnly]
  );

  return (
    <section
      aria-label="Бекапи збережень"
      className="flex-1 min-h-0 overflow-y-auto bg-[#0B0D12] px-8 pt-7 pb-24"
    >
      <div className="max-w-4xl mx-auto flex flex-col gap-5">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-bold tracking-tight text-slate-100">
              Бекапи збережень
            </h1>
            <p className="mt-1.5 text-[13.5px] text-[#8B94A6]">
              Автоматичні страхувальні копії у{' '}
              <code className="font-mono text-[12px] text-[#E5A93C]/90">
                _backups/
              </code>{' '}
              (ліміт: до {maxBackupsPerGame} на гру).
            </p>
          </div>
        </header>

        {/* Game Filter Pills */}
        {backups.length > 0 && (
          <div
            role="group"
            aria-label="Фільтр бекапів за грою"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              aria-pressed={selectedGameId === 'all'}
              onClick={() => setSelectedGameId('all')}
              className={`px-3 py-1.5 rounded-full text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                selectedGameId === 'all'
                  ? 'bg-[#E5A93C]/[0.16] border border-[#E5A93C]/45 text-[#F3C264]'
                  : 'bg-[#131720] border border-white/[0.08] text-[#9AA3B5] hover:text-slate-100 hover:border-white/[0.16]'
              }`}
            >
              Усі ігри ({backups.length})
            </button>

            {filterOptions.map((opt) => {
              const count = backups.filter((b) => b.gameId === opt.id).length;
              if (count === 0) return null;
              const isSelected = selectedGameId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedGameId(opt.id)}
                  className={`px-3 py-1.5 rounded-full text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#E5A93C]/[0.16] border border-[#E5A93C]/45 text-[#F3C264]'
                      : 'bg-[#131720] border border-white/[0.08] text-[#9AA3B5] hover:text-slate-100 hover:border-white/[0.16]'
                  }`}
                >
                  {opt.name} ({count})
                </button>
              );
            })}
          </div>
        )}

        {/* Backups List or Empty State */}
        {filteredBackups.length === 0 ? (
          <div className="rounded-2xl bg-[#131720] border border-white/[0.08] p-8 flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#181D27] border border-white/[0.08] flex items-center justify-center mb-4">
              <Archive
                className="w-6 h-6 text-[#E5A93C]"
                aria-hidden="true"
              />
            </div>

            <h2 className="text-[16px] font-semibold text-slate-100">
              Страхувальних бекапів ще немає
            </h2>

            <p className="mt-2 text-[13.5px] text-[#8B94A6] max-w-md leading-relaxed">
              Бекапи створюються автоматично перед кожною підміною профілю,
              перезаписом конфліктного файлу або відновленням іншої копії.
            </p>

            <div className="mt-6 inline-flex items-center gap-2 text-[12.5px] text-[#8B94A6] bg-[#181D27] border border-white/[0.06] rounded-xl px-4 py-2.5">
              <ShieldCheck
                className="w-4 h-4 text-[#34D399] shrink-0"
                aria-hidden="true"
              />
              <span>
                Авторотація зберігає {maxBackupsPerGame} найновіших копій для
                кожної гри
              </span>
            </div>
          </div>
        ) : (
          <div
            data-testid="backups-list"
            className="rounded-2xl bg-[#131720] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden"
          >
            {filteredBackups.map((backup) => {
              const reasonMeta = BACKUP_REASON_META[backup.reason];
              const gameExists = existingGameIds.has(backup.gameId);

              return (
                <div
                  key={backup.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-slate-100 truncate">
                        {backup.gameName}
                      </span>
                      <span className="text-[#5B6475]" aria-hidden="true">
                        •
                      </span>
                      <span className="text-[13px] text-[#CBD5E1] truncate">
                        {backup.profileName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${reasonMeta.className}`}
                      >
                        {reasonMeta.label}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[12px] text-[#8B94A6] font-mono tabular-nums">
                      <span>{backup.fileName}</span>
                      {typeof backup.fileCount === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-300">
                            {formatFileCount(backup.fileCount)}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(backup.fileSizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#E5A93C]/90">
                        SHA-256: {shortHash(backup.fileHash)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(backup.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isRestoring || !gameExists}
                      title={
                        gameExists
                          ? `Відновити бекап для «${backup.gameName}»`
                          : 'Гру видалено з бібліотеки'
                      }
                      onClick={() => onRequestRestoreBackup(backup)}
                      className="px-3.5 py-1.5 rounded-lg border border-[#E5A93C]/45 bg-[#E5A93C]/[0.1] hover:bg-[#E5A93C]/[0.18] hover:border-[#E5A93C]/75 disabled:opacity-45 disabled:cursor-not-allowed text-[#F3C264] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Відновити</span>
                    </button>

                    <button
                      type="button"
                      disabled={isRestoring}
                      onClick={() => onRequestDeleteBackup(backup)}
                      aria-label={`Видалити бекап ${backup.gameName} (${shortHash(backup.fileHash)})`}
                      title="Видалити бекап"
                      className="w-8 h-8 rounded-lg border border-white/[0.07] bg-[#181D27] hover:bg-rose-500/15 hover:border-rose-500/35 text-[#8B94A6] hover:text-rose-300 disabled:opacity-45 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
