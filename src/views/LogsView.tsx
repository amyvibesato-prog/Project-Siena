import React, { useMemo, useState } from 'react';
import { ScrollText, Trash2 } from 'lucide-react';
import type {
  BridgeLogEntry,
  BridgeLogType,
  GameProject,
} from '../types/bridge';
import { formatDateTime } from '../utils/bridgeEngine';

interface LogsViewProps {
  logs: BridgeLogEntry[];
  games: GameProject[];
  onRequestClearLogs: () => void;
}

const LOG_BADGE_META: Record<
  BridgeLogType,
  { label: string; className: string }
> = {
  sync_back: {
    label: 'Синхронізація',
    className:
      'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
  },
  swap: {
    label: 'Підміна',
    className: 'bg-[#E5A93C]/15 text-[#F3C264] border border-[#E5A93C]/35',
  },
  launch: {
    label: 'Запуск',
    className: 'bg-sky-500/15 text-sky-300 border border-sky-500/30',
  },
  backup: {
    label: 'Бекап',
    className: 'bg-violet-500/15 text-violet-300 border border-violet-500/30',
  },
  backup_restored: {
    label: 'Відновлення',
    className: 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30',
  },
  conflict_resolved: {
    label: 'Конфлікт',
    className: 'bg-amber-500/15 text-amber-300 border border-amber-500/35',
  },
  profile_created: {
    label: 'Профіль',
    className: 'bg-teal-500/15 text-teal-300 border border-teal-500/30',
  },
  profile_deleted: {
    label: 'Видалення',
    className: 'bg-rose-500/15 text-rose-300 border border-rose-500/30',
  },
};

export const LogsView: React.FC<LogsViewProps> = ({
  logs,
  games,
  onRequestClearLogs,
}) => {
  const [selectedGameId, setSelectedGameId] = useState<string>('all');

  const filterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const game of games) {
      map.set(game.id, game.name);
    }
    for (const log of logs) {
      if (!map.has(log.gameId)) {
        map.set(log.gameId, log.gameName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [games, logs]);

  const filteredLogs = useMemo(() => {
    if (selectedGameId === 'all') {
      return logs;
    }
    return logs.filter((entry) => entry.gameId === selectedGameId);
  }, [logs, selectedGameId]);

  return (
    <section
      aria-label="Журнал операцій"
      className="flex-1 min-h-0 overflow-y-auto bg-[#0B0D12] px-8 pt-7 pb-24"
    >
      <div className="max-w-4xl mx-auto flex flex-col gap-5">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-bold tracking-tight text-slate-100">
              Журнал операцій
            </h1>
            <p className="mt-1.5 text-[13.5px] text-[#8B94A6]">
              Історія підмін сейвів, синхронізацій, бекапів та запусків ігор.
            </p>
          </div>

          {logs.length > 0 && (
            <button
              type="button"
              onClick={onRequestClearLogs}
              className="px-3.5 py-2 rounded-lg border border-rose-500/25 bg-rose-500/[0.08] hover:bg-rose-500/[0.15] text-rose-300 text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Очистити журнал</span>
            </button>
          )}
        </header>

        {/* Game Filter Pills */}
        {logs.length > 0 && (
          <div
            role="group"
            aria-label="Фільтр журналу за грою"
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
              Усі ігри ({logs.length})
            </button>

            {filterOptions.map((opt) => {
              const count = logs.filter((l) => l.gameId === opt.id).length;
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

        {/* Log Entries or Empty State */}
        {filteredLogs.length === 0 ? (
          <div className="rounded-2xl bg-[#131720] border border-white/[0.08] p-8 flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#181D27] border border-white/[0.08] flex items-center justify-center mb-4">
              <ScrollText
                className="w-6 h-6 text-[#E5A93C]"
                aria-hidden="true"
              />
            </div>

            <h2 className="text-[16px] font-semibold text-slate-100">
              Журнал операцій порожній
            </h2>

            <p className="mt-2 text-[13.5px] text-[#8B94A6] max-w-md leading-relaxed">
              Тут автоматично з’являтимуться записи про синхронізацію прогресу,
              створення страхувальних бекапів, підміну сейвів та запуск ігор.
            </p>
          </div>
        ) : (
          <div
            data-testid="logs-list"
            className="rounded-2xl bg-[#131720] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden"
          >
            {filteredLogs.map((entry) => {
              const badge = LOG_BADGE_META[entry.type];
              return (
                <div
                  key={entry.id}
                  className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-[12.5px] font-semibold text-slate-200 truncate">
                        {entry.gameName}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#B8C0D0] leading-snug">
                      {entry.message}
                    </p>
                  </div>

                  <time
                    dateTime={new Date(entry.timestamp).toISOString()}
                    className="text-[11.5px] font-mono text-[#8B94A6] tabular-nums whitespace-nowrap shrink-0 pt-0.5"
                  >
                    {formatDateTime(entry.timestamp)}
                  </time>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
