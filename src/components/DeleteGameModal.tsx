import React, { useEffect, useId, useState } from 'react';
import { HardDrive, Trash2, X } from 'lucide-react';
import type { DeleteGameOptions, GameProject } from '../types/bridge';

interface DeleteGameModalProps {
  isOpen: boolean;
  game: GameProject | null;
  profileCount: number;
  backupCount: number;
  onConfirm: (options: DeleteGameOptions) => Promise<void>;
  onCancel: () => void;
}

type DeleteScope = 'library_only' | 'all_data';

export const DeleteGameModal: React.FC<DeleteGameModalProps> = ({
  isOpen,
  game,
  profileCount,
  backupCount,
  onConfirm,
  onCancel,
}) => {
  const [scope, setScope] = useState<DeleteScope>('library_only');
  const [isDeleting, setIsDeleting] = useState(false);
  const titleId = useId();

  useEffect(() => {
    if (isOpen) {
      setScope('library_only');
      setIsDeleting(false);
    }
  }, [isOpen, game?.id]);

  if (!isOpen || !game) {
    return null;
  }

  const isApp = game.itemType === 'app';

  const handleConfirm = async () => {
    setIsDeleting(true);
    try {
      await onConfirm({
        deleteFilesAndBackups: isApp ? false : scope === 'all_data',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const options: Array<{
    id: DeleteScope;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    tone: 'neutral' | 'danger';
  }> = [
    {
      id: 'library_only',
      title: 'Видалити тільки з Project Siena',
      description:
        'Прибирає картку гри з бібліотеки. Збережені профілі, страхувальні бекапи та папка сховища на диску залишаться недоторканими.',
      icon: HardDrive,
      tone: 'neutral',
    },
    {
      id: 'all_data',
      title: 'Видалити разом з усіма даними та бекапами',
      description: `Назавжди видаляє гру, усі її профілі (${profileCount}), бекапи (${backupCount}) та підпапку сховища на диску. Цю дію неможливо скасувати.`,
      icon: Trash2,
      tone: 'danger',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--siena-backdrop)] backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="delete-game-modal"
        className="w-full max-w-[520px] rounded-2xl bg-[var(--siena-surface)] border border-[var(--siena-border-strong)] shadow-[var(--siena-shadow-modal)] overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--siena-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 light:text-rose-700 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2
              id={titleId}
              className="text-[16.5px] font-semibold text-[var(--siena-text)] truncate"
            >
              {isApp
                ? `Видалити програму «${game.name}»?`
                : `Видалити гру «${game.name}»?`}
            </h2>
          </div>

          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            aria-label="Закрити вікно"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--siena-text-muted)] hover:text-[var(--siena-text)] hover:bg-[var(--siena-hover-overlay)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {isApp ? (
            <p className="text-[13.5px] text-[var(--siena-text-subtle)] leading-relaxed">
              Картку програми «{game.name}» буде видалено з бібліотеки Project Siena. Встановлена програма та її файли на диску залишаться недоторканими.
            </p>
          ) : (
            <>
              <p className="text-[13px] text-[var(--siena-text-muted)] leading-relaxed mb-4">
                Оберіть, як видалити проєкт. Оригінальні файли встановленої гри ніколи не видаляються.
              </p>

              <div
                role="radiogroup"
                aria-label="Спосіб видалення гри"
                className="flex flex-col gap-2.5"
              >
                {options.map((option) => {
                  const Icon = option.icon;
                  const isSelected = scope === option.id;
                  const isDanger = option.tone === 'danger';

                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      data-testid={`delete-option-${option.id}`}
                      onClick={() => setScope(option.id)}
                      className={`w-full text-left px-4 py-3.5 rounded-xl border flex items-start gap-3 transition-all focus-visible:outline-none focus-visible:ring-1 ${
                        isSelected
                          ? isDanger
                            ? 'bg-rose-500/[0.1] border-rose-500/75 shadow-[0_0_16px_rgba(244,63,94,0.14)] focus-visible:ring-rose-400'
                            : 'bg-[rgba(var(--siena-accent-rgb),0.09)] border-[var(--siena-accent)] shadow-[0_0_16px_rgba(var(--siena-accent-rgb),0.12)] focus-visible:ring-[var(--siena-accent)]'
                          : 'bg-[var(--siena-surface-2)] border-[var(--siena-border-subtle)] hover:border-[var(--siena-border-hover)] focus-visible:ring-[var(--siena-accent)]'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          isSelected
                            ? isDanger
                              ? 'bg-rose-500/20 text-rose-300 light:text-rose-700'
                              : 'bg-[rgba(var(--siena-accent-rgb),0.2)] text-[var(--siena-accent)]'
                            : 'bg-[var(--siena-surface-inset)] text-[var(--siena-text-muted)]'
                        }`}
                      >
                        <Icon className="w-4 h-4" aria-hidden={true} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="block text-[13.5px] font-semibold text-[var(--siena-text)] leading-snug">
                            {option.title}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? isDanger
                                  ? 'border-rose-400 bg-rose-500/20'
                                  : 'border-[var(--siena-accent)] bg-[rgba(var(--siena-accent-rgb),0.2)]'
                                : 'border-[var(--siena-border-strong)] bg-transparent'
                            }`}
                          >
                            {isSelected && (
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  isDanger ? 'bg-rose-400' : 'bg-[var(--siena-accent)]'
                                }`}
                              />
                            )}
                          </span>
                        </div>
                        <span className="mt-1 block text-[12px] text-[var(--siena-text-muted)] leading-relaxed">
                          {option.description}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[var(--siena-border)] bg-[var(--siena-surface-footer)] flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="px-4 py-2 rounded-lg bg-[var(--siena-surface-2)] hover:bg-[var(--siena-surface-2-hover)] border border-[var(--siena-border)] text-[13px] font-medium text-[var(--siena-text-secondary)] transition-colors"
          >
            Скасувати
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => void handleConfirm()}
            data-testid="confirm-smart-delete-btn"
            className={`px-4.5 py-2 rounded-lg text-[13px] font-semibold transition-colors disabled:opacity-60 ${
              scope === 'all_data'
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/45 text-rose-200 light:bg-rose-500/15 light:hover:bg-rose-500/25 light:text-rose-700'
            }`}
          >
            {isDeleting
              ? 'Видалення...'
              : scope === 'all_data'
                ? 'Видалити назавжди'
                : 'Видалити з бібліотеки'}
          </button>
        </div>
      </div>
    </div>
  );
};
